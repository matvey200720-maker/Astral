/*
 * Правка листов мода арены каталога (вердикт безопасности 03.12.2026, вариант «Б с заменой»).
 *
 * Зачем. Правка листов арены из каталога меняет файлы САМОГО МОДА (`x64/astral/<контейнер>.rpf/<файл>`), а не файлы штатного набора `arenas`; в список набора имён мода нет, и
 * `isLocalRecolorManifest` (recolor-manifest-trust.js) такой манифест отвергает. Список набора не расширяется: у правки мода своя закрытая форма и своя метка доверия.
 *
 * Источник истины — ПОДПИСАННЫЙ манифест самого мода (проверяется ключом каталога, `verifyManifest`, как в `catalog-part-files.js`). Он лежит внутри манифеста правки (`arenaMod.base`), поэтому
 * подпись проверяется при КАЖДОЙ проверке доверия — и при установке, и при переигрывании. Имена, контейнер и размер берутся только из него; состояние установок отвечает лишь на вопрос «этот мод этой
 * версии сейчас стоит в этой игре» (`arenaModStands`) и имён не даёт. Нет подписанного манифеста — отказ словами (код `ARENA_MOD_UNSIGNED`), обхода нет.
 *
 * Манифест правки собирает только главный процесс (`buildArenaModOverlayManifest`); из окна приходят подписанный манифест мода, его адрес и сами правки листов. Метка доверия (`LOCAL_ARENA_MOD_TRUST`) —
 * внутренний символ install-engine: подложить её снаружи нельзя. Форма закрытая (`hasExactKeys`), как у `isLocalArenaManifest`.
 *
 * Условия приёмки (лид безопасности): каждая запись правки совпадает с записью подписанного манифеста по target и entry целиком, action только import; один контейнер мода; расширения только
 * .ytd/.ydr/.yft/.ydd (равны расширению записи мода); имя — простое имя по правилу путей движка, без повторов, без учёта регистра; size и sha256 обязательны, size ≤ `maxBytes` набора арен;
 * записей не больше подходящих записей мода; перед установкой каждый файл начинается с заголовка RSC7; исходные листы сверяются по sha256 записи подписанного манифеста.
 */
import { createHash } from "node:crypto";
import { LOCAL_ARENA_MOD_TRUST } from "./container-trust-symbols.js";
import { canonicalManifest, verifyManifest } from "./manifest.js";
import { cleanId } from "./state-record.js";

export { LOCAL_ARENA_MOD_TRUST };

/** Коды отказов: главный процесс отдаёт код (`error.code`), окно переводит (`locales/ui-text/zone-arena-mod-trust.js`, как PART_*). */
export const ARENA_MOD_REFUSALS = Object.freeze({
  UNSIGNED: "ARENA_MOD_UNSIGNED",
  SIGNATURE: "ARENA_MOD_SIGNATURE",
  VERSION: "ARENA_MOD_VERSION",
  NOT_INSTALLED: "ARENA_MOD_NOT_INSTALLED",
  NAME: "ARENA_MOD_NAME",
  CONTAINER: "ARENA_MOD_CONTAINER",
  EXTENSION: "ARENA_MOD_EXTENSION",
  DUPLICATE: "ARENA_MOD_DUPLICATE",
  TOO_LARGE: "ARENA_MOD_TOO_LARGE",
  NOT_RSC7: "ARENA_MOD_NOT_RSC7",
  SOURCE: "ARENA_MOD_SOURCE",
  EMPTY: "ARENA_MOD_EMPTY",
  FORM: "ARENA_MOD_FORM",
  /* Подключение к приложению (04.12.2026): каталог не отдал манифест, мод не арена, вложенный манифест больше потолка. */
  CATALOG: "ARENA_MOD_CATALOG",
  NOT_ARENA: "ARENA_MOD_NOT_ARENA",
  MANIFEST_SIZE: "ARENA_MOD_MANIFEST_SIZE",
});

/** Потолок на размер подписанного манифеста мода внутри правки (как у выдачи ссылки каталога: `download-grant-v1.js`, 2 МиБ). */
export const ARENA_MOD_MAX_MANIFEST_BYTES = 2 * 1024 * 1024;

const MESSAGES = Object.freeze({
  ARENA_MOD_UNSIGNED: "У этого мода нет подписанного манифеста каталога: правка его листов не ложится.",
  ARENA_MOD_SIGNATURE: "Подпись манифеста мода не сошлась с ключом каталога.",
  ARENA_MOD_VERSION: "Версия мода в игре не та, что в манифесте: откройте мод заново.",
  ARENA_MOD_NOT_INSTALLED: "Мод арены не поставлен: правка его листов ложится поверх его файлов.",
  ARENA_MOD_NAME: "Файл правки не из списка файлов мода.",
  ARENA_MOD_CONTAINER: "Файл правки не из контейнера мода.",
  ARENA_MOD_EXTENSION: "У файла правки не то расширение.",
  ARENA_MOD_DUPLICATE: "Файл правки повторяется.",
  ARENA_MOD_TOO_LARGE: "Файл правки больше допустимого размера.",
  ARENA_MOD_NOT_RSC7: "Файл правки не ресурс игры.",
  ARENA_MOD_SOURCE: "Файл мода в игре не совпадает с его подписанным манифестом.",
  ARENA_MOD_EMPTY: "Правок листов мода нет.",
  ARENA_MOD_FORM: "Собранная правка не прошла строгую проверку доверия.",
  ARENA_MOD_CATALOG: "Каталог не отдал манифест мода: проверьте вход и сеть.",
  ARENA_MOD_NOT_ARENA: "Этот мод не арена: правка листов только для арен.",
  ARENA_MOD_MANIFEST_SIZE: "Манифест мода больше допустимого размера.",
});

/**
 * Ошибка с кодом: `error.code` — один из `ARENA_MOD_REFUSALS`. Код стоит и в тексте: свой `code` ошибки через границу окон Electron не доезжает, окно ищет код в сообщении
 * (`arena-mod-refusal.js`, как `PART_*`). Неизвестный код — `ARENA_MOD_FORM`.
 */
export function arenaModRefusal(code) {
  const known = Object.hasOwn(MESSAGES, code) ? code : ARENA_MOD_REFUSALS.FORM;
  return Object.assign(new Error(`${MESSAGES[known]} (${known})`), { code: known });
}

/** Расширения листов (равны расширению записи мода). */
export const ARENA_MOD_EXTENSIONS = Object.freeze([".ytd", ".ydr", ".yft", ".ydd"]);
/** Имя файла по правилу путей движка (`ASTRAL_CONTENT_ENTRY_PATTERN`: segment). */
const NAME_PATTERN = /^[a-z0-9][a-z0-9._+~-]{0,119}$/;
const CONTAINER_ENTRY = /^x64\/astral\/([a-z0-9_]+\.rpf)\/([^/]+)$/;
const ID_PATTERN = /^local-legacy-arenamod-([a-f0-9]{12})$/;
/** Потолок на файл — `RECOLOR_SETS.arenas.maxBytes` (recolor-manifest-trust.js): 16 МиБ − 1. Копия, чтобы проверка оставалась замкнутой (совпадение держит тест). */
export const ARENA_MOD_MAX_FILE_BYTES = 16 * 1024 * 1024 - 1;
/** Общий потолок правки. */
export const ARENA_MOD_MAX_TOTAL_BYTES = 256 * 1024 * 1024;
const MAX_RECORDS = 512;

const CAPABILITIES = Object.freeze(["rpf-container-entry-v1", "astral-content-rpf-v1", "direct-update-rpf-v1", "direct-update-entries-v1"]);
const MANIFEST_KEYS = Object.freeze(["id", "version", "name", "editions", "scope", "adapter", "requiresLoader", "gameplayChanges", "capabilities", "slots", "arenaMod", "files"]);
const ARENA_MOD_KEYS = Object.freeze(["schemaVersion", "modId", "modVersion", "baseDigest", "container", "sourceDigest", "resourceCount", "base"]);
const FILE_KEYS = Object.freeze(["source", "target", "action", "entry", "merge", "size", "sha256"]);

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const hasExactKeys = (value, keys) => isPlainObject(value) && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const sha256Hex = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const extensionOf = (name) => (name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "");

/*
 * Ключ каталога, которым проверяется подписанный манифест мода. Ставит ТОЛЬКО главный процесс при старте (тот же PEM, что у `catalog-part-files.js`); окно этого вызова не достаёт.
 * Не задан — подпись не подтверждается, правка отвергается (закрыто по умолчанию). Проверки принимают ключ и параметром (тесты).
 */
let catalogKey = "";
export function setArenaModCatalogKey(pem) {
  catalogKey = typeof pem === "string" ? pem : "";
}

/** Сумма канонического подписанного манифеста мода: связывает правку с ЭТИМ манифестом. */
export const arenaModBaseDigest = (base) => `sha256:${sha256Hex(canonicalManifest(base))}`;

/** Один и тот же id на мод: одна правка на мод, новая заменяет прежнюю. */
export const arenaModOverlayId = (modId) => `local-legacy-arenamod-${sha256Hex(`arena-mod:${modId}`).slice(0, 12)}`;

/** Метка версии мода в версии правки (`1.0.0-<сумма файлов>.<метка>`): по записи установки видно, на какой версии мода собрана правка (`overlayBuiltOn`), без отдельного файла. */
export const arenaModVersionTag = (modVersion) => sha256Hex(`arena-mod-version:${stateVersionOf(modVersion)}`).slice(0, 12);

/** Версия мода так, как её хранит состояние установок (`cleanId` движка: a-z 0-9 . _ -, до 96 знаков; пусто — «1.0.0»): «1.0.0+b1» стоит в состоянии как «1.0.0-b1». Все сверки идут через неё. */
export const stateVersionOf = (modVersion) => cleanId(modVersion) || "1.0.0";

/** Собрана ли правка с такой версией (`version` — из записи установки) на этой версии мода. Записи без метки (нет сведений о версии) — нет. */
export const overlayBuiltOn = (overlayVersion, modVersion) => typeof modVersion === "string" && String(overlayVersion || "").endsWith(`.${arenaModVersionTag(modVersion)}`);

/** Лежит ли поверх слоя правки чужой слой: верхний слой хотя бы одной её записи архива принадлежит не ей. Слоёв в состоянии нет — неизвестно, не «поверх». Порядок слоёв, а не часы ПК. */
const buriedUnder = (target, item) =>
  (Array.isArray(item?.archiveEntries) ? item.archiveEntries : []).some((entry) => {
    const layers = target?.archives?.[entry?.target]?.entries?.[entry?.entry]?.layers;
    return Array.isArray(layers) && layers.length > 0 && layers.at(-1)?.modId !== item.modId;
  });

/** Правки мода, что стоят в игре, но без своего мода этой версии (мода нет, версия другая или сведений о версии нет): их id. Чистая сверка по состоянию установок. */
export function orphanedOverlays(state, targetId) {
  const installed = state?.targets?.[targetId]?.installed;
  const items = Array.isArray(installed) ? installed : [];
  const modVersions = new Map(items.map((item) => [item?.modId, item?.version]));
  const orphans = [];
  for (const item of items) {
    if (!ID_PATTERN.test(String(item?.modId || ""))) continue;
    const owner = items.find((candidate) => !ID_PATTERN.test(String(candidate?.modId || "")) && arenaModOverlayId(candidate?.modId) === item.modId);
    /* Мод положен ПОВЕРХ правки (переустановка, обновление): слой правки под слоем мода не виден. */
    if (!owner || buriedUnder(state.targets[targetId], item) ||!overlayBuiltOn(item.version, modVersions.get(owner.modId))) orphans.push(item.modId);
  }
  return orphans;
}

/**
 * Записи подписанного манифеста мода, где бывают листы: `{ container, records: Map(имя строчными → { entry, target, size, sha256, ext }) }`. Контейнер один: записи в
 * `update/update.rpf` вида `x64/astral/<имя>.rpf/<файл>`; расширение из ARENA_MOD_EXTENSIONS. Нет таких записей или контейнеров несколько — отказ.
 */
export function arenaModRecordsOf(base) {
  const records = new Map();
  let container = "";
  for (const file of Array.isArray(base?.files) ? base.files : []) {
    if (!file || file.action === "delete") continue;
    if (String(file.target || "").toLowerCase() !== "update/update.rpf") continue;
    const match = CONTAINER_ENTRY.exec(String(file.entry || "").toLowerCase());
    if (!match) continue;
    const name = match[2];
    const ext = extensionOf(name);
    if (!ARENA_MOD_EXTENSIONS.includes(ext) || !NAME_PATTERN.test(name)) continue;
    if (container && container !== match[1]) throw arenaModRefusal(ARENA_MOD_REFUSALS.CONTAINER);
    container = match[1];
    if (records.has(name)) throw arenaModRefusal(ARENA_MOD_REFUSALS.DUPLICATE);
    records.set(name, { entry: String(file.entry), target: String(file.target), size: file.size, sha256: String(file.sha256 || "").toLowerCase(), ext });
  }
  if (!records.size) throw arenaModRefusal(ARENA_MOD_REFUSALS.EMPTY);
  return { container, records };
}

/** Подписанный манифест мода годен: есть, подпись сошлась с ключом каталога, id/версия — те, что названы. Иначе исключение с кодом. */
export function assertSignedMod(base, { modId, modVersion, publicKey = catalogKey } = {}) {
  if (!isPlainObject(base) || !base.signature) throw arenaModRefusal(ARENA_MOD_REFUSALS.UNSIGNED);
  /* Потолок на вложенный манифест: правка носит его целиком и проверяет при каждом вызове. */
  if (Buffer.byteLength(JSON.stringify(base), "utf8") > ARENA_MOD_MAX_MANIFEST_BYTES) throw arenaModRefusal(ARENA_MOD_REFUSALS.MANIFEST_SIZE);
  if (!verifyManifest(base, publicKey)) throw arenaModRefusal(ARENA_MOD_REFUSALS.SIGNATURE);
  if (base.id !== modId || base.version !== modVersion) throw arenaModRefusal(ARENA_MOD_REFUSALS.VERSION);
  return base;
}

/**
 * Состояние установок отвечает ТОЛЬКО на «этот мод этой версии сейчас стоит в этой игре»: `state` — разобранный install-state (`targets[id].installed[]`). Имён и путей из него не берётся.
 */
export function arenaModStands(state, targetId, modId, modVersion) {
  const installed = state?.targets?.[targetId]?.installed;
  /* Состояние хранит версию через `cleanId`: сравнивается она же, а не сырая версия манифеста. */
  return (Array.isArray(installed) ? installed : []).some((item) => item?.modId === modId && item?.version === stateVersionOf(modVersion));
}

/** Заголовок ресурса RSC7 (0x37 0x43 0x53 0x52 в порядке игры: «RSC7» в первых четырёх байтах). */
export function isRsc7(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  return view.length >= 4 && view[0] === 0x52 && view[1] === 0x53 && view[2] === 0x43 && view[3] === 0x37;
}

/** Файл мода, прочитанный из игры, совпадает с записью подписанного манифеста (исходник перекраски — те самые байты мода). Иначе исключение `ARENA_MOD_SOURCE`. */
export function assertSourceMatchesBase(record, bytes) {
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (!record || bytes?.length !== record.size || digest !== record.sha256) throw arenaModRefusal(ARENA_MOD_REFUSALS.SOURCE);
}

/** Сумма набора правки: отсортированные пары `имя\nsha256`. */
export function arenaModSourceDigest(files) {
  const lines = files.map((file) => `${file.name}\n${file.sha256}`).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return sha256Hex(lines.join("\n"));
}

/**
 * Собрать манифест правки. Только главный процесс. `files` — `[{ name, bytes }]` (байты правки; размер и sha256 считаются здесь). Проверки — все условия приёмки; ошибка — с кодом.
 * `installedOk` — ответ `arenaModStands` (мод этой версии стоит в этой игре) — спрашивает вызывающий.
 */
export function buildArenaModOverlayManifest({ base, modId, modVersion, files, installedOk, publicKey = catalogKey, maxFileBytes = ARENA_MOD_MAX_FILE_BYTES }) {
  assertSignedMod(base, { modId, modVersion, publicKey });
  if (!installedOk) throw arenaModRefusal(ARENA_MOD_REFUSALS.NOT_INSTALLED);
  const { container, records } = arenaModRecordsOf(base);
  if (!Array.isArray(files) || !files.length) throw arenaModRefusal(ARENA_MOD_REFUSALS.EMPTY);
  if (files.length > Math.min(records.size, MAX_RECORDS)) throw arenaModRefusal(ARENA_MOD_REFUSALS.NAME);
  const seen = new Set();
  const described = [];
  let total = 0;
  for (const file of files) {
    const name = String(file?.name || "").toLowerCase();
    if (!NAME_PATTERN.test(name) || !records.has(name)) throw arenaModRefusal(ARENA_MOD_REFUSALS.NAME);
    if (seen.has(name)) throw arenaModRefusal(ARENA_MOD_REFUSALS.DUPLICATE);
    seen.add(name);
    const record = records.get(name);
    if (extensionOf(name) !== record.ext) throw arenaModRefusal(ARENA_MOD_REFUSALS.EXTENSION);
    const bytes = file.bytes;
    if (!(bytes instanceof Uint8Array) || !bytes.length) throw arenaModRefusal(ARENA_MOD_REFUSALS.EMPTY);
    if (bytes.length > maxFileBytes) throw arenaModRefusal(ARENA_MOD_REFUSALS.TOO_LARGE);
    if (!isRsc7(bytes)) throw arenaModRefusal(ARENA_MOD_REFUSALS.NOT_RSC7);
    total += bytes.length;
    if (total > ARENA_MOD_MAX_TOTAL_BYTES) throw arenaModRefusal(ARENA_MOD_REFUSALS.TOO_LARGE);
    described.push({ name, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), record });
  }
  const sourceDigest = arenaModSourceDigest(described);
  const suffix = sourceDigest.slice(0, 12);
  const manifest = {
    id: arenaModOverlayId(modId),
    version: `1.0.0-${suffix}.${arenaModVersionTag(modVersion)}`,
    name: "Правка листов мода арены",
    editions: ["Legacy"],
    scope: "game-root",
    adapter: "rpf-entry",
    requiresLoader: false,
    gameplayChanges: true,
    capabilities: [...CAPABILITIES],
    slots: [`recolor-arenamod-${arenaModOverlayId(modId).slice("local-legacy-arenamod-".length)}`],
    arenaMod: { schemaVersion: 1, modId, modVersion, baseDigest: arenaModBaseDigest(base), container, sourceDigest: `sha256:${sourceDigest}`, resourceCount: described.length, base },
    files: described
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map((item) => ({ source: `payload/${item.name}`, target: item.record.target, action: "import", entry: item.record.entry, merge: { strategy: "rpf-resource-layer-v1" }, size: item.size, sha256: item.sha256 })),
  };
  if (!isArenaModOverlayManifest(manifest, "Legacy", { publicKey, maxFileBytes })) throw arenaModRefusal(ARENA_MOD_REFUSALS.FORM);
  return manifest;
}

/** Первая причина отказа строгой проверки (код) или `""`: те же правила, что у `isArenaModOverlayManifest`, но с названием причины (для пробы и сообщений главного процесса). */
export function arenaModOverlayProblem(manifest, edition, { publicKey = catalogKey, maxFileBytes = ARENA_MOD_MAX_FILE_BYTES } = {}) {
  const R = ARENA_MOD_REFUSALS;
  if (String(edition || "").toLowerCase() !== "legacy") return R.FORM;
  if (!hasExactKeys(manifest, MANIFEST_KEYS) || !hasExactKeys(manifest.arenaMod, ARENA_MOD_KEYS)) return R.FORM;
  const idMatch = ID_PATTERN.exec(String(manifest.id || ""));
  if (!idMatch) return R.FORM;
  const meta = manifest.arenaMod;
  if (manifest.id !== arenaModOverlayId(meta.modId)) return R.FORM;
  if (manifest.editions?.length !== 1 || manifest.editions[0] !== "Legacy") return R.FORM;
  if (manifest.scope !== "game-root" || manifest.adapter !== "rpf-entry" || manifest.requiresLoader !== false || manifest.gameplayChanges !== true) return R.FORM;
  if (JSON.stringify(manifest.capabilities) !== JSON.stringify(CAPABILITIES)) return R.FORM;
  if (JSON.stringify(manifest.slots) !== JSON.stringify([`recolor-arenamod-${idMatch[1]}`])) return R.FORM;
  if (typeof manifest.name !== "string" || !manifest.name.trim() || manifest.name.length > 120) return R.FORM;
  if (meta.schemaVersion !== 1 || typeof meta.modId !== "string" || typeof meta.modVersion !== "string") return R.FORM;
  /* Подписанный манифест мода — внутри и проверяется КАЖДЫЙ РАЗ. */
  let base;
  try {
    base = assertSignedMod(meta.base, { modId: meta.modId, modVersion: meta.modVersion, publicKey });
  } catch (error) {
    return error.code || R.SIGNATURE;
  }
  if (meta.baseDigest !== arenaModBaseDigest(base)) return R.SIGNATURE;
  let parsed;
  try {
    parsed = arenaModRecordsOf(base);
  } catch (error) {
    return error.code || R.CONTAINER;
  }
  if (meta.container !== parsed.container) return R.CONTAINER;
  const files = manifest.files;
  if (!Array.isArray(files) || !files.length || files.length > Math.min(parsed.records.size, MAX_RECORDS)) return R.NAME;
  if (meta.resourceCount !== files.length) return R.FORM;
  const seen = new Set();
  const digestInput = [];
  let total = 0;
  for (const file of files) {
    if (!hasExactKeys(file, FILE_KEYS)) return R.FORM;
    if (typeof file.source !== "string" || !file.source.startsWith("payload/")) return R.FORM;
    const name = file.source.slice("payload/".length);
    if (name !== name.toLowerCase() || !NAME_PATTERN.test(name)) return R.NAME;
    const record = parsed.records.get(name);
    if (!record) return R.NAME;
    if (seen.has(name)) return R.DUPLICATE;
    seen.add(name);
    if (extensionOf(name) !== record.ext || !ARENA_MOD_EXTENSIONS.includes(extensionOf(name))) return R.EXTENSION;
    if (file.target !== record.target) return R.CONTAINER;
    if (file.entry !== record.entry) return R.CONTAINER;
    if (!CONTAINER_ENTRY.test(String(file.entry).toLowerCase()) || CONTAINER_ENTRY.exec(String(file.entry).toLowerCase())[1] !== parsed.container) return R.CONTAINER;
    if (file.action !== "import") return R.FORM;
    if (!hasExactKeys(file.merge, ["strategy"]) || file.merge.strategy !== "rpf-resource-layer-v1") return R.FORM;
    if (!Number.isInteger(file.size) || file.size < 1) return R.FORM;
    if (file.size > maxFileBytes) return R.TOO_LARGE;
    if (!/^[a-f0-9]{64}$/.test(file.sha256 || "")) return R.FORM;
    total += file.size;
    digestInput.push({ name, sha256: file.sha256 });
  }
  if (total > ARENA_MOD_MAX_TOTAL_BYTES) return R.TOO_LARGE;
  const digest = arenaModSourceDigest(digestInput);
  if (meta.sourceDigest !== `sha256:${digest}`) return R.FORM;
  if (manifest.version !== `1.0.0-${digest.slice(0, 12)}.${arenaModVersionTag(meta.modVersion)}`) return R.VERSION;
  return "";
}

/** Строгая проверка формы (запись реестра local-trust.js): `true` только если причины отказа нет. Подписанный манифест мода проверяется при каждом вызове. */
export function isArenaModOverlayManifest(manifest, edition, options = {}) {
  return arenaModOverlayProblem(manifest, edition, options) === "";
}

/** Перед установкой: байты каждого файла правки — RSC7, размер и sha256 те же, что в манифесте. Иначе исключение с кодом. */
export function assertOverlayBytes(manifest, filesByName) {
  for (const file of manifest.files) {
    const name = file.source.slice("payload/".length);
    const bytes = filesByName instanceof Map ? filesByName.get(name) : filesByName?.[name];
    if (!(bytes instanceof Uint8Array) || !isRsc7(bytes)) throw arenaModRefusal(ARENA_MOD_REFUSALS.NOT_RSC7);
    if (bytes.length !== file.size || createHash("sha256").update(bytes).digest("hex") !== file.sha256) throw arenaModRefusal(ARENA_MOD_REFUSALS.FORM);
  }
}
