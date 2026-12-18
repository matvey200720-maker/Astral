/*
 * Файл настроек Astral ReShade на диске (15.12.2026, только альфа):
 * `%LOCALAPPDATA%\Astral\reshade\settings.json`, схема 1 (UTF-8 без BOM). Его
 * читают и пишут двое — приложение (`by: "app"`) и панель в игре (`by:
 * "panel"`), поэтому: перед каждой записью файл читается заново, меняются
 * только поля приложения (`@modovik/optimizer/astral-reshade-settings.js`),
 * `rev` растёт на единицу, незнакомые поля остаются; запись атомарная —
 * `settings.json.<pid>.tmp`, затем переименование. Битый файл и файл новее
 * известной схемы НЕ перезаписываются: окно читает умолчания, в журнал уходит
 * одна строка. Файл, который в этот миг держит панель в игре (переименовывает
 * его), — не «повреждён», а «занят»: чтение повторяется (три раза по ~120 мс),
 * не вышло — статус `busy`, запись приложения пропускается, окно просит
 * повторить. Само чтение и правка полей — чистые функции пакета.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  astralSettingsTooNew,
  patchAstralSettings,
  readAstralSettings,
} from "@modovik/optimizer/astral-reshade-settings.js";
import { appLog } from "./app-log.js";

/** Файл настроек: `%LOCALAPPDATA%\Astral\reshade\settings.json`. */
export function astralSettingsFile(env = process.env) {
  const local = env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  return path.join(local, "Astral", "reshade", "settings.json");
}

const isObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const NOTES = Object.freeze({
  broken:
    "Astral ReShade: файл настроек повреждён — приложение и панель работают на умолчаниях, файл не тронут",
  newer:
    "Astral ReShade: файл настроек записан более новой версией — читается на умолчаниях, файл не тронут",
  busy: "Astral ReShade: файл настроек занят (его держит панель в игре) — запись приложения пропущена, файл не тронут",
});
/* Одна строка на состояние, пока оно не прошло: окно читает файл при каждом возвращении в него. */
const noted = new Set();
const defaultLog = (entry) => appLog.record(entry);

function note(status, log) {
  if (!(status in NOTES)) {
    noted.clear();
    return;
  }
  if (noted.has(status)) return;
  noted.add(status);
  log({ level: "warn", source: "astral-reshade", message: NOTES[status] });
}

/* Файл держит другой процесс (панель в игре переименовывает его): это «занят», а не «повреждён». */
const BUSY_CODES = new Set(["EBUSY", "EPERM", "EACCES"]);
const BUSY_RETRIES = 3;
const BUSY_PAUSE_MS = 120;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Прочитать файл: `{ raw, status }`. `missing` — файла нет, `broken` — не JSON-объект, `newer` — схема новее
 * известной, `busy` — занят даже после повторов, `ok` — читается. `raw` — разобранный документ только при `ok`.
 * `io` — подмена чтения и ожидания для проверок.
 */
async function load(file, io = {}) {
  const read = io.readFile || fs.readFile;
  const pause = io.pause || sleep;
  let text;
  for (let attempt = 0; text === undefined; attempt += 1) {
    try {
      text = await read(file, "utf8");
    } catch (error) {
      if (error?.code === "ENOENT" || error?.code === "ENOTDIR")
        return { raw: null, status: "missing" };
      if (!BUSY_CODES.has(error?.code)) return { raw: null, status: "broken" };
      if (attempt >= BUSY_RETRIES) return { raw: null, status: "busy" };
      await pause(BUSY_PAUSE_MS);
    }
  }
  try {
    const raw = JSON.parse(text.replace(/^\uFEFF/, ""));
    if (!isObject(raw)) return { raw: null, status: "broken" };
    if (astralSettingsTooNew(raw)) return { raw: null, status: "newer" };
    return { raw, status: "ok" };
  } catch {
    return { raw: null, status: "broken" };
  }
}

/** Для окна: `{ settings, status }`, `settings` — то, что приложение знает о файле (умолчания, если его нет или он нечитаем). */
export async function readAstralSettingsFile(
  file,
  { log = defaultLog, io } = {},
) {
  const { raw, status } = await load(file, io);
  note(status, log);
  return { settings: readAstralSettings(raw), status };
}

/* Записи одного файла идут по очереди: окно шлёт их чередой (клавиша, ползунок), и «прочитал — изменил — записал» не должно перемешиваться. */
const queues = new Map();

async function replaceFile(file, bytes) {
  const staged = `${file}.${process.pid}.tmp`;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(staged, bytes);
  /* Панель в игре может держать файл открытым на чтение долю секунды: переименование повторяется. */
  for (let attempt = 0; ; attempt += 1) {
    try {
      await fs.rename(staged, file);
      return;
    } catch (error) {
      if (attempt >= 4 || !["EPERM", "EBUSY", "EACCES"].includes(error?.code)) {
        await fs.rm(staged, { force: true }).catch(() => {});
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
    }
  }
}

async function write(file, patch, { language, by, log, io }) {
  const { raw, status } = await load(file, io);
  note(status, log);
  /* Битый файл, файл новее и занятый файл не затираются: правка не записывается, окно видит причину. */
  if (status === "broken" || status === "newer" || status === "busy")
    return { settings: readAstralSettings(null), status, skipped: [] };
  const { settings, skipped } = patchAstralSettings(raw, patch, {
    by,
    language,
  });
  const bytes = Buffer.from(`${JSON.stringify(settings, null, 2)}\n`, "utf8");
  await replaceFile(file, bytes);
  return { settings: readAstralSettings(settings), status: "ok", skipped };
}

/**
 * Записать правку приложения (форма `readAstralSettings`) и вернуть `{ settings, status, skipped }`. Пустая правка
 * тоже пишет файл: создаёт его при подключении и сообщает панели язык приложения.
 */
export function writeAstralSettingsFile(
  file,
  patch,
  { language = null, by = "app", log = defaultLog, io } = {},
) {
  const previous = queues.get(file) || Promise.resolve();
  const next = previous.then(
    () => write(file, patch, { language, by, log, io }),
    () => write(file, patch, { language, by, log, io }),
  );
  queues.set(file, next);
  const forget = () => {
    if (queues.get(file) === next) queues.delete(file);
  };
  next.then(forget, forget);
  return next;
}

/** Для проверок: забыть, о чём уже писали в журнал. */
export const resetAstralSettingsNotes = () => noted.clear();
