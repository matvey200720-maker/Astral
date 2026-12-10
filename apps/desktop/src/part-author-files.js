/*
 * Нетронутые файлы автора части, что ставятся вместе с работой («большой режим», 01.12.2026).
 *
 * Работа из части каталога (мини-карта, таймцикл) раньше ставилась одним проектом редактора: файлы, которые редактор не пишет
 * (`minimap.ytd`, `int*.gfx`, `timecycle_mods_*`, `visualsettings.dat`), терялись. Теперь окно читает их у автора через
 * `readCatalogPartFiles` (подпись и версия проверены там) и присылает установке вместе с проектом; здесь они проверяются ещё раз
 * по закрытым спискам имён и мест и становятся записями того же патча, что собирает редактор: снизу файлы автора, сверху файлы
 * редактора (если файл есть и там и там, побеждает редактор). Записей-удалений у автора мы не ставим вовсе: их в выборку не берут.
 *
 * Развод с килл-эффектом: части, что несут `timecycle_mods_4.xml` или `visualsettings.dat`, делят их с мастерской килл-эффекта.
 * Поверх файла автора ложатся только ключи поставленного килл-эффекта — модификатор `hud_def_desat_cold_kill` и
 * `misc.PedKillOverlay.duration`, — остальное в файле остаётся авторским. Снимает килл-эффект перемотка архива и пересборка работ,
 * что лежали над ним (`patch-recompose.js`): ключи при этом возвращаются к значениям файла автора (см. `standingKillKeys`).
 */

import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import {
  KILL_DURATION_KEY,
  KILL_MODIFIER_FILE,
  VISUAL_SETTINGS_FILE,
  parseKillEffectProject,
  resolveKillEffectFields,
} from "@modovik/kill-effects";
import {
  compileKillModifierXml,
  compileVisualSettings,
  readKillEffectBase,
  readVisualSettingsValue,
} from "@modovik/kill-effects/compile.js";

export const MINIMAP_AUTHOR_DIR = "x64/patch/data/cdimages/scaleform_minimap.rpf/";
const SKY_AUTHOR_DIR = "common/data/timecycle/";
const VISUAL_SETTINGS_ENTRY = "common/data/visualsettings.dat";

const MAX_FILES = 40;
const MAX_TOTAL_BYTES = 64 * 1024 * 1024;

const isVisualSettings = (name) => name.toLowerCase() === VISUAL_SETTINGS_FILE;
const isKillModifierFile = (name) => name.toLowerCase() === KILL_MODIFIER_FILE;

/* Что принимает каждый вид и куда в архиве это ложится: закрытый список, а не «любой путь в update.rpf». */
const KINDS = Object.freeze({
  minimap: {
    name: /^(minimap\.ytd|int[0-9a-z_]+\.gfx)$/i,
    entryOf: (name) => `${MINIMAP_AUTHOR_DIR}${name}`,
  },
  sky: {
    name: /^(timecycle_mods_\d+\.xml|visualsettings\.dat)$/i,
    entryOf: (name) => (isVisualSettings(name) ? VISUAL_SETTINGS_ENTRY : `${SKY_AUTHOR_DIR}${name}`),
  },
});

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const normalizeEntry = (value) => String(value || "").replaceAll("\\", "/").replace(/^\/+/, "").toLowerCase();
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** Цель записи в патче: `update:/…`. */
export const authorTarget = (kind, name) => `update:/${KINDS[kind].entryOf(name)}`;

/**
 * Файлы автора от окна → проверенные байты. `list` — `[{ name, entry, data }]`, где `data` — base64.
 * Файл с неподходящим именем или не на своём месте в архиве не берётся (он попадает в `skipped`), а не ставится «как придётся».
 * @returns {{ files: Array<{ name: string, entry: string, target: string, bytes: Buffer }>, skipped: string[] }}
 */
export function readAuthorFiles(kind, list) {
  const spec = KINDS[kind];
  if (!spec) throw new TypeError("Вид файлов автора назван не по правилам.");
  if (list === undefined || list === null) return { files: [], skipped: [] };
  if (!Array.isArray(list)) throw new TypeError("Файлы автора должны приходить списком.");
  if (list.length > MAX_FILES) throw new RangeError(`Файлов автора больше ${MAX_FILES}.`);

  const files = [];
  const skipped = [];
  const seen = new Set();
  let total = 0;
  for (const item of list) {
    // Имя приводится к нижнему регистру: правило «побеждает редактор» сравнивает цели точно, регистром его не обойти.
    const name = String(item?.name || "").toLowerCase();
    const data = String(item?.data || "");
    if (!spec.name.test(name) || normalizeEntry(item?.entry) !== spec.entryOf(name).toLowerCase()) {
      skipped.push(name);
      continue;
    }
    if (!BASE64.test(data) || data.length % 4 === 1) throw new TypeError(`Файл автора «${name}» не читается.`);
    if (seen.has(name.toLowerCase())) throw new Error(`В файлах автора два файла «${name}».`);
    seen.add(name.toLowerCase());
    const bytes = Buffer.from(data, "base64");
    total += bytes.byteLength;
    if (total > MAX_TOTAL_BYTES) throw new RangeError("Файлы автора слишком большие.");
    files.push({ name, entry: spec.entryOf(name), target: authorTarget(kind, name), bytes });
  }
  return { files, skipped };
}

/* ------------------------------------------------------------------ килл-эффект */

/** Проект килл-эффекта от окна: разобранный, или `null`, если килл-эффект не стоит. */
export function readKillProject(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) throw new TypeError("Проект килл-эффекта обязателен.");
  return parseKillEffectProject(JSON.parse(JSON.stringify(value)));
}

/* Код исхода, а не текст: окно переводит его по словарю (`part-author-source.js`, `AUTHOR_OUTCOME_CODES`). */
const brokenAuthorFile = (name) => new Error(`PART_FILE_BROKEN: ${name}`);

/**
 * Ключи килл-эффекта поверх файлов автора: модификатор — в `timecycle_mods_4.xml`, длительность — в `visualsettings.dat`.
 * `only` — какие из двух слоёв накладывать (`{ modifier, duration }`, по умолчанию оба): пересборка после снятия чужой работы
 * накладывает только те, что в игре ещё стоят. Остальные файлы и остальные ключи остаются авторскими байт в байт.
 * @returns {{ files: Array, layered: string[] }}
 */
export function layerKillEffect(files, project, only = { modifier: true, duration: true }) {
  if (!project) return { files, layered: [] };
  const layered = [];
  const result = files.map((file) => {
    if (isKillModifierFile(file.name) && only.modifier !== false) {
      try {
        const xml = compileKillModifierXml({ baseXml: file.bytes.toString("utf8"), project }).xml;
        layered.push(file.name);
        return { ...file, bytes: Buffer.from(xml, "utf8") };
      } catch (error) {
        throw brokenAuthorFile(file.name, error);
      }
    }
    if (isVisualSettings(file.name) && only.duration !== false) {
      try {
        const text = compileVisualSettings({ baseText: file.bytes.toString("utf8"), project }).text;
        layered.push(file.name);
        return { ...file, bytes: Buffer.from(text, "utf8") };
      } catch (error) {
        throw brokenAuthorFile(file.name, error);
      }
    }
    return file;
  });
  return { files: result, layered };
}

const sameNumber = (left, right) => Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) < 1e-6;

/**
 * Стоят ли ключи килл-эффекта в файлах игры прямо сейчас. Нужно пересборке: после перемотки архива (снят килл-эффект или то, что
 * лежало под ним) работа автора не знает, жив ли килл-эффект, — это видно по файлам. Нечитаемый файл — «не стоят».
 * @returns {{ modifier: boolean, duration: boolean }}
 */
export function standingKillKeys({ timecycleXml, visualSettingsText, project }) {
  if (!project) return { modifier: false, duration: false };
  let modifier = false;
  try {
    const wanted = resolveKillEffectFields(project);
    const base = timecycleXml ? readKillEffectBase(timecycleXml) : null;
    modifier =
      Boolean(base?.present) &&
      base.fields.length === wanted.length &&
      wanted.every(([name, first, second], at) => {
        const [liveName, liveFirst, liveSecond] = base.fields[at];
        return liveName === name && sameNumber(liveFirst, first) && sameNumber(liveSecond, second);
      });
  } catch {
    modifier = false;
  }
  let duration = false;
  try {
    const stored = visualSettingsText ? readVisualSettingsValue(visualSettingsText, KILL_DURATION_KEY) : null;
    /* В файл длительность пишется с одним знаком после точки (`compileVisualSettings`). */
    duration = Boolean(stored) && sameNumber(stored.number, Number(Number(project.duration).toFixed(1)));
  } catch {
    duration = false;
  }
  return { modifier, duration };
}

/* ------------------------------------------------------------------ записи патча */

/** Запись патча неба из файла автора: `Import` кладёт файл, а если он в архиве уже есть, заменяет. */
export const skyPatchRecord = (file) => ({
  kind: "author",
  id: file.name,
  file: file.name,
  target: file.target,
  action: "Import",
  xml: file.bytes,
  size: file.bytes.byteLength,
  sha256: sha256(file.bytes),
  applied: 0,
});

/**
 * Файлы автора для патча неба: только те, которых редактор сам не пишет (если цель совпала — побеждает редактор).
 * @returns {{ records: Array, files: Array, overridden: string[], layered: string[] }}
 */
export function skyAuthorPatch({ authorFiles, killProject, only, editorTargets }) {
  const taken = new Set(editorTargets);
  const free = authorFiles.filter((file) => !taken.has(file.target));
  const overridden = authorFiles.filter((file) => taken.has(file.target)).map((file) => file.name);
  const { files, layered } = layerKillEffect(free, killProject, only);
  return { records: files.map(skyPatchRecord), files, overridden, layered };
}

/**
 * Файлы автора мини-карты в виде дополнительных файлов её патча (`extraFiles` сборщика): без тех, что редактор пишет сам
 * (метка GPS кладёт свой `minimap.ytd` — он побеждает).
 * @returns {{ extras: Array, overridden: string[] }}
 */
export function minimapAuthorExtras({ authorFiles, editorFiles }) {
  const taken = new Set(editorFiles.map((name) => String(name).toLowerCase()));
  const free = authorFiles.filter((file) => !taken.has(file.name.toLowerCase()));
  return {
    extras: free.map((file) => ({ file: file.name, target: file.target, bytes: file.bytes, action: "Import" })),
    overridden: authorFiles.filter((file) => taken.has(file.name.toLowerCase())).map((file) => file.name),
  };
}

/** Что установка рассказывает окну: сколько файлов автора ушло, какие уступили редактору, какие не подошли. */
export const authorFilesReport = ({ written, overridden = [], skipped = [], layered = [], status = "none" }) => ({
  /* `status` — чем кончилось чтение файлов автора (`part-author-source.js`): none, ok, outdated (версия другая), local (пакет не проверен). */
  status: ["none", "ok", "outdated", "local"].includes(status) ? status : "none",
  written,
  overridden,
  skipped,
  layered,
});
