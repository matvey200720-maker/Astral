/*
 * Файлы интерфейса для главного процесса (26.11.2026).
 *
 * Готовые сцены мастерской (лампы и окружение арены, оглавление ангара, карта штата) лежат в `apps/web/public/assets/…`. Главный процесс читал их по пути от исходника, а в
 * собранном лаунчере такого пути нет: у беты и релиза интерфейс едет зашифрованным pak и открытой папки на диске нет вовсе, у открытой сборки `resources/web` — это `dist` интерфейса.
 * Зал арены мода в редакторе молча собирался без ламп штатной сцены и без окружения.
 *
 * Один поставщик, три источника, по порядку:
 *   1. pak в памяти — набор файлов, который `packaged-services.js` отдаёт серверу (`provideWebAssets`); запись — `{ data }` или `{ load() }` с проверкой sha256 (`packages/beta-pak`);
 *      pak открыт — читается только он: открытой папки у беты нет, и подменять нечем;
 *   2. `MODOVIK_WEB_ROOT` — папка открытой упакованной сборки (`resources/web`), файл `<папка>/<ключ>`;
 *   3. разработка (не упаковано) — `apps/web/public/<ключ>` от исходника. Только здесь и нигде больше в `apps/desktop/src`.
 * Ключ — путь внутри интерфейса, как в `dist`: `assets/workshop/arenas/gta5rp-inside.bin`. Без `..`, обратных косых и ведущей `/` (так же `bundleKey` в `apps/api/src/memory-web.js`).
 *
 * Не прочиталось — ошибка с кодом; тем, кто молча живёт без файла (`readWebAssetOrNull`), — одна запись в журнал приложения на файл.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { appLog } from "./app-log.js";

export const WEB_ASSET_KEY = "WEB_ASSET_KEY";
export const WEB_ASSET_MISSING = "WEB_ASSET_MISSING";
export const WEB_ASSET_UNREADABLE = "WEB_ASSET_UNREADABLE";

/* Исходники интерфейса рядом с исходниками лаунчера: источник только для разработки. */
const DEV_ROOT = fileURLToPath(new URL("../../web/public/", import.meta.url));

/* Файлы pak, открытого в этом запуске (`null` — pak нет). */
let pakFiles = null;
/* Файлы, о которых журналу уже сказано: на файл — одна запись, сколько бы раз его ни просили. */
const reported = new Set();

const failure = (code, message, cause) => Object.assign(new Error(message), { code, ...(cause ? { cause } : {}) });

/** Набор файлов pak (`Map` путь → запись) — после того, как pak открыт; `null` снимает его. */
export function provideWebAssets(files) {
  pakFiles = files instanceof Map ? files : files ? new Map(Object.entries(files)) : null;
  reported.clear();
}

/** Ключ файла интерфейса из пути, или `null`, если путь негодный (точечные и пустые части, обратные косые, нулевой байт). */
export function webAssetKey(requested) {
  const text = String(requested ?? "");
  if (!text || text.includes("\0") || text.includes("\\")) return null;
  const key = text.replace(/^\/+/, "");
  return key && key.split("/").every((part) => part.length > 0 && !part.startsWith(".")) ? key : null;
}

const asBuffer = (bytes) => (Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));

async function fromPak(files, key) {
  const entry = files instanceof Map ? files.get(key) : files[key];
  if (!entry) throw failure(WEB_ASSET_MISSING, `В pak интерфейса нет файла ${key}.`);
  try {
    return asBuffer(entry.data ?? (await entry.load()));
  } catch (error) {
    throw failure(WEB_ASSET_UNREADABLE, `Файл интерфейса ${key} не прочитан из pak (${error?.message}).`, error);
  }
}

async function fromFolder(root, key) {
  const file = path.join(root, ...key.split("/"));
  try {
    return await fs.readFile(file);
  } catch (error) {
    throw failure(error?.code === "ENOENT" ? WEB_ASSET_MISSING : WEB_ASSET_UNREADABLE, `Файл интерфейса ${key} не прочитан (${error?.code || error?.message}).`, error);
  }
}

/**
 * Байты файла интерфейса. Ошибка — с `code`: `WEB_ASSET_KEY` (негодный путь), `WEB_ASSET_MISSING` (нет файла в источнике),
 * `WEB_ASSET_UNREADABLE` (источник отдал ошибку, в том числе несошедшийся sha256 записи pak).
 * `deps` — подмена для проверок: `{ files, root, devRoot }`.
 */
export async function readWebAsset(requested, deps = {}) {
  const key = webAssetKey(requested);
  if (!key) throw failure(WEB_ASSET_KEY, `Негодный путь файла интерфейса: ${String(requested)}.`);
  const files = "files" in deps ? deps.files : pakFiles;
  if (files) return fromPak(files, key);
  const root = "root" in deps ? deps.root : process.env.MODOVIK_WEB_ROOT;
  if (root) return fromFolder(root, key);
  return fromFolder(deps.devRoot || DEV_ROOT, key);
}

/**
 * Как `readWebAsset`, но без исключения: не прочиталось — `null`, и в журнале приложения одна запись на файл
 * (`what` — чем файл нужен, для строки журнала; `log` — подмена для проверок).
 */
export async function readWebAssetOrNull(requested, { what = "", log = (entry) => appLog.record(entry), ...deps } = {}) {
  try {
    return await readWebAsset(requested, deps);
  } catch (error) {
    reportWebAssetFailure(requested, error, { what, log });
    return null;
  }
}

/** Одна запись в журнал на файл: чем он нужен, код и причина. Сам журнал не должен ронять того, кто читает. */
export function reportWebAssetFailure(requested, error, { what = "", log = (entry) => appLog.record(entry) } = {}) {
  const key = String(requested ?? "");
  if (reported.has(key)) return false;
  reported.add(key);
  try {
    log({
      level: "warn",
      source: "web-assets",
      message: `файл интерфейса не прочитан: ${key}${what ? ` (${what})` : ""} — ${error?.code || "ERROR"}`,
      detail: String(error?.message || error || ""),
    });
  } catch {
    /* журнал недоступен — читающему это не мешает */
  }
  return true;
}
