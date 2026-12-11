import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { downloadSignedPackage, trustedPackageUrl, verifyManifest } from "@modovik/install-engine";
import { BLANK_MODEL_BYTES, BLANK_MODEL_FILE } from "./arena-blank.js";

const MAX_FILES = 40;
const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
const MAX_BLANK_CANDIDATES = 160;
const PACKAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;

const raw = String.raw;
const anyOf = (...names) => `(${names.join("|")})`;
const wholeName = (body) => new RegExp(`^${body}$`, "i");

// Белый список имён файлов по видам части (то же, что у окна и у разбора обложек): [вид, шаблон].
const KIND_PATTERNS = [
  ["timecycle", wholeName(anyOf(raw`w_[a-z0-9_]+\.xml`, raw`clouds\.xml`, raw`cloudkeyframes\.xml`, raw`weather\.xml`, raw`timecycle_mods_\d+\.xml`, raw`visualsettings\.dat`))],
  ["kill-effects", wholeName(anyOf(raw`timecycle_mods_\d+\.xml`, raw`visualsettings\.dat`))],
  ["minimap", wholeName(raw`minimap\.gfx`)],
  /* Нетронутые файлы автора, что ставятся вместе с работой («большой режим»): редактор их не читает, а ставит как есть. */
  ["minimap-author", wholeName(anyOf(raw`minimap\.ytd`, raw`int[0-9a-z_]+\.gfx`))],
  ["timecycle-author", wholeName(anyOf(raw`timecycle_mods_\d+\.xml`, raw`visualsettings\.dat`))],
  ["crosshair", wholeName(raw`hud_reticle\.gfx`)],
  ["sniper-crosshair", wholeName(raw`hud_reticle\.gfx`)],
  ["large-map", wholeName(raw`minimap(_sea)?_\d+_\d+\.ytd`)],
  ["water", wholeName(raw`water\.xml`)],
  ["weather", wholeName(raw`weather\.xml`)],
  ["clouds", wholeName(anyOf("clouds", "cloudkeyframes") + raw`\.xml`)],
  ["minimap-position", wholeName(raw`frontend\.xml`)],
  ["blood-routing", wholeName(anyOf(raw`bloodfx\.dat`, raw`bloodfx-routing\.json`, raw`bloodfx-base\.dat`))],
  ["screen", wholeName(raw`graphics\.ytd`)],
  ["tracers", wholeName(anyOf(raw`tracer\.dds`, raw`tracer-work\.code`, raw`ptfx_bullet_tr?acer[a-z0-9_]*\.dds`))],
  ["weapon-sounds", wholeName(raw`[a-z0-9_]+\.awc`)],
  ["arena-blank", BLANK_MODEL_FILE],
  [
    "climbing",
    wholeName(
      anyOf(
        // Имя метки может нести приставку автора через «_» или «-» (`kifin_arrow.ydr`).
        raw`([a-z0-9]+[_-])*` + anyOf(...["arrow", "stay", "jump", "firstpov", "thirdpov", "rightclick", "car", "teamneed", "hit", "q"]),
        ...["spex1", "spex3", "spex4", "spexh", "spexpov3", "spexq", "spexrgcl", "spexst"],
      ) + raw`\.ydr`,
    ),
  ],
];

export const PART_FILE_KINDS = Object.freeze(Object.fromEntries(KIND_PATTERNS));

/* Виды «большого режима»: файлы автора ставятся как есть, поэтому читаются только с проверенной подписью и версией из ссылки. */
export const AUTHOR_FILE_KINDS = Object.freeze(["minimap-author", "timecycle-author"]);
const isAuthorKind = (kind) => AUTHOR_FILE_KINDS.includes(kind);

const REFUSALS = {
  kind: ["PART_KIND", "Эту часть мастерская не открывает."],
  noPackage: ["PART_PACKAGE", "У этой части нет пакета."],
  badSignature: ["PART_PACKAGE", "Цифровая подпись пакета недействительна."],
  version: ["PART_VERSION", "Файлы автора обновились — откройте часть заново."],
  tooLarge: ["PART_TOO_LARGE", "Файлы части слишком большие для мастерской."],
  empty: ["PART_EMPTY", "В пакете части нет файлов для мастерской."],
};

function refusal(which) {
  const [code, message] = REFUSALS[which];
  return Object.assign(new Error(message), { code });
}

const entryOf = (file) => String(file.entry || file.target || "");
const lastSegment = (text) => text.split(/[/\\]/).pop();
const hasUsableSource = (file) => file?.source && file.action !== "delete";
const copyOut = (view) => new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;

// Параметры загрузки пакета: порядок строк — порядок ключей и порядок чтения полей.
const DOWNLOAD_FIELDS = [
  ["manifest", ({ manifest }) => manifest],
  ["baseUrl", ({ input }) => String(input?.baseUrl || "")],
  ["publicKey", ({ deps }) => deps.publicKey],
  ["stateDir", ({ deps }) => deps.stateDir],
  ["downloadsDir", ({ deps }) => deps.downloadsDir || null],
  ["allowInsecureLocalhost", ({ deps }) => Boolean(deps.allowInsecureLocalhost)],
  ["allowedHosts", ({ deps }) => deps.allowedHosts ?? null],
  ["onProgress", ({ context }) => context?.onProgress || null],
];

const downloadRequest = (source) => Object.fromEntries(DOWNLOAD_FIELDS.map(([key, read]) => [key, read(source)]));

/* Слой следа Astral (`astral-tracer-v1`): одна картинка `payload/tracer.dds` записана в манифесте под именами игры (`core.ypt`, `weapons.meta`),
   имя для вида даёт источник — как у окна и у печи обложек. */
const isTracerLayer = (file) => file?.merge?.strategy === "astral-tracer-v1" && lastSegment(String(file.source || "")).toLowerCase() === "tracer.dds";
const nameOf = (file) => (isTracerLayer(file) ? "tracer.dds" : lastSegment(entryOf(file)));

// Нужна ли запись виду: одно правило и для «что качаем», и для «что читаем» (в `PartCollector.consider` тот же отбор).
const isWantedEntry = (file, pattern) => Boolean(hasUsableSource(file) && pattern.test(nameOf(file)));

// Картинка слоя следа записана несколько раз с одним источником: в объём и в ответ она идёт один раз.
const isRepeatedLayer = (file, at, files) => isTracerLayer(file) && files.findIndex((other) => isTracerLayer(other) && other.source === file.source) < at;

// Собирает файлы вида из скачанного пакета: по одному, строго внутри корня, с общим потолком размера.
class PartCollector {
  files = [];
  #total = 0;

  constructor(root, pattern) {
    this.root = root;
    this.pattern = pattern;
  }

  get full() {
    return this.files.length >= MAX_FILES;
  }

  async consider(file) {
    const { root, pattern } = this;
    if (!isWantedEntry(file, pattern)) return;
    const entry = entryOf(file);
    const name = nameOf(file);

    const source = resolve(root, file.source);
    if (!source.startsWith(root + sep)) return;

    // Размер узнаём до чтения: файл, с которым общий предел будет превышен, в память не берём (предел тот же,
    // что был, честные части он не задевает); размер из манифеста обязан сойтись с диском.
    const info = await stat(source);
    if (!info.isFile()) throw refusal("noPackage");
    if (this.#total + info.size > MAX_TOTAL_BYTES) throw refusal("tooLarge");
    if (Number.isFinite(file.size) && file.size !== info.size) throw refusal("noPackage");

    const data = await readFile(source);
    this.#total += data.byteLength;
    if (this.#total > MAX_TOTAL_BYTES) throw refusal("tooLarge");
    this.files.push({ entry, name, bytes: copyOut(data) });
  }
}

async function readPlainKind({ input, context, deps, manifest, id, pattern }) {
  const source = { input, context, deps, manifest };
  // Качаем только нужные записи, не весь пакет: нужных нет — сети не трогаем (исход тот же, PART_EMPTY).
  const wanted = (manifest.files || []).filter((file) => isWantedEntry(file, pattern));
  if (wanted.length === 0) throw refusal("empty");
  // Заявленный размер нужных записей выше общего предела — отказ до скачивания; без числового размера проверит диск.
  const declared = wanted
    .filter((file, at) => !isRepeatedLayer(file, at, wanted))
    .reduce((sum, file) => sum + (Number.isFinite(file.size) && file.size > 0 ? file.size : 0), 0);
  if (declared > MAX_TOTAL_BYTES) throw refusal("tooLarge");
  const request = { ...downloadRequest(source), only: (file) => isWantedEntry(file, pattern) };
  const downloaded = await (deps.download || downloadSignedPackage)(request);
  const collector = new PartCollector(resolve(downloaded.packageRoot), pattern);
  const listed = downloaded.manifest?.files || manifest.files || [];
  for (const [at, file] of listed.entries()) {
    if (collector.full) break;
    if (!isRepeatedLayer(file, at, listed)) await collector.consider(file);
  }
  if (collector.files.length === 0) throw refusal("empty");
  return { id, files: collector.files };
}

/*
 * Файлы автора для большого режима: подпись манифеста проверяется до скачивания (и ещё раз внутри `downloadSignedPackage`),
 * версия пакета обязана совпасть с версией из ссылки работы на часть (`input.expectVersion`) — чужую версию молча не кладём.
 */
async function readAuthorFiles(job) {
  const { input, deps, manifest } = job;
  const verify = deps.verify || verifyManifest;
  if (!verify(manifest, deps.publicKey)) throw refusal("badSignature");
  const expected = String(input?.expectVersion ?? "");
  if (!expected || String(manifest.version) !== expected) throw refusal("version");
  return readPlainKind(job);
}

const importSheets = () => import("./part-sheets.js");

// Мелкая модель подходит в кандидаты, если у неё есть источник, хэш, имя модели и размер в пределах пустышки.
function isBlankCandidate(file) {
  if (!hasUsableSource(file) || !file.sha256) return false;
  if (!BLANK_MODEL_FILE.test(entryOf(file))) return false;
  return typeof file.size === "number" && file.size > 0 && file.size <= BLANK_MODEL_BYTES;
}

const digestOf = (bytes) => createHash("sha256").update(bytes).digest("hex");
const bytesConfirmed = (bytes, file) => bytes.byteLength === file.size && digestOf(bytes) === file.sha256;

// Один кандидат: адрес внутри папки пакета, запрос без переходов, ответ, байты. Не подошёл — null.
async function fetchBlank(file, { base, folder, load }) {
  const address = new URL(file.source, base);
  if (!address.href.startsWith(folder)) return null;

  const response = await load(address, { redirect: "error" }).catch(() => null);
  if (!response?.ok) return null;

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytesConfirmed(bytes, file)) return null;
  const entry = entryOf(file);
  return { entry, name: lastSegment(entry), bytes };
}

// Арена: пакет в сотни мегабайт не качаем, берём по подписанному манифесту только мелкие модели-кандидаты.
async function readArenaBlanks({ input, deps, manifest, id }) {
  const verify = deps.verify || verifyManifest;
  if (!verify(manifest, deps.publicKey)) throw refusal("badSignature");

  const base = trustedPackageUrl(String(input?.baseUrl || ""), {
    allowInsecureLocalhost: Boolean(deps.allowInsecureLocalhost),
    allowedHosts: deps.allowedHosts ?? null,
  });
  const fetching = { base, folder: new URL(".", base).href, load: deps.fetch || fetch };

  const candidates = (manifest.files || []).filter(isBlankCandidate).slice(0, MAX_BLANK_CANDIDATES);
  const accepted = [];
  for (const file of candidates) {
    const found = await fetchBlank(file, fetching);
    if (found) accepted.push(found);
  }

  const { blankModelsOf } = await (deps.sheets || importSheets)();
  const blanks = new Set(await blankModelsOf({ files: accepted }));
  const isBlank = (file) => blanks.has(file.name.toLowerCase());
  return { id, files: accepted.filter(isBlank).map((file) => ({ ...file, bytes: copyOut(file.bytes) })) };
}

export async function readCatalogPartFiles(input, context, deps) {
  const kind = String(input?.kind || "");
  const pattern = PART_FILE_KINDS[kind];
  if (!pattern) throw refusal("kind");

  const manifest = input?.manifest;
  const id = String(manifest?.id || "");
  if (!PACKAGE_ID.test(id) || !manifest?.version) throw refusal("noPackage");

  const job = { input, context, deps, manifest, id };
  if (isAuthorKind(kind)) return readAuthorFiles({ ...job, pattern });
  return kind === "arena-blank" ? readArenaBlanks(job) : readPlainKind({ ...job, pattern });
}
