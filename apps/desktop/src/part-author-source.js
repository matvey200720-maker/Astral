/*
 * Откуда установка берёт нетронутые файлы автора части («большой режим»).
 *
 * Файлы не ходят «главный → окно → главный»: окно в «Применить» присылает только ссылку на часть (`partOrigin`:
 * мод, часть, версия), а главный процесс сам просит у облака разрешение, сверяет версию и читает файлы через
 * `readCatalogPartFiles` (подпись, версия и закрытые списки имён — там). Что окно прислало в `authorFiles`, затирается.
 */

import { Buffer } from "node:buffer";
import { PART_FILE_KINDS, readCatalogPartFiles } from "./catalog-part-files.js";

const KINDS = Object.freeze({ minimap: "minimap-author", sky: "timecycle-author" });

/*
 * Исходы чтения файлов автора отдаются окну КОДОМ, а не русским текстом: текст на шести языках собирает окно по своему словарю
 * (`work-install/part-author-files.js`). Код едет в самом сообщении отказа (`PART_SIGNATURE`, `PART_READ_FAILED: подробность`):
 * свой `code` ошибки через границу окон Electron не доезжает. `PART_VERSION` — не отказ, а `status: "outdated"` в отчёте установки.
 */
export const AUTHOR_OUTCOME_CODES = Object.freeze(["PART_VERSION", "PART_SIGNATURE", "PART_READ_FAILED", "PART_FILE_BROKEN"]);

const NONE = Object.freeze({ files: Object.freeze([]), status: "none" });

const text = (value, limit) => String(value ?? "").trim().slice(0, limit);

/* Абсолютные пути (`C:\...`, `\\сервер\...`, `/...`) в тексте ошибки заменяются именем файла: окно видит суть, а не папки человека. */
const WINDOWS_PATH = /(?:[A-Za-z]:|\\\\[^\\/\s]+)[\\/](?:[^\\/:*?"'`<>|\r\n]+[\\/])*([^\\/:*?"'`<>|\s]*)/g;
const POSIX_PATH = /(?<![\w.:/\\])(?:\/[^/\s:*?"<>|]+)+/g;
const withoutPaths = (value) =>
  value.replace(WINDOWS_PATH, "$1").replace(POSIX_PATH, (path) => path.slice(path.lastIndexOf("/") + 1));

/** Ссылка на часть от окна: нужны часть и версия. */
function normalizeOrigin(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const partId = text(value.partId, 160);
  const version = text(value.version, 64);
  if (!partId || !version) return null;
  return { partId, version, local: value.local === true };
}

const carries = (manifest, pattern) =>
  (manifest?.files || []).some(
    (record) => record?.source && record.action !== "delete" && pattern.test(String(record.entry || record.target || "").split(/[\\/]/).pop()),
  );

/**
 * @param {{ side: "minimap"|"sky", origin: object|null, tolerant?: boolean,
 *   grant: (partId: string) => Promise<{ manifest: object, packageBaseUrl: string }>,
 *   trust: { publicKey: string, allowedHosts?: string[]|null, allowInsecureLocalhost?: boolean },
 *   stateDir: string, downloadsDir?: string, read?: Function }} input
 * @returns {Promise<{ files: Array<{ name: string, entry: string, data: string }>, status: "none"|"ok"|"outdated"|"local" }>}
 *   `tolerant` — сбой не отказ, а «только проект» (пересборка при запуске: файлы автора с первой установки в архиве уже лежат).
 */
export async function resolveAuthorFiles({ side, origin, tolerant = false, grant, trust, stateDir, downloadsDir, read = readCatalogPartFiles, log }) {
  const kind = KINDS[side];
  const link = normalizeOrigin(origin);
  if (!kind || !link) return NONE;
  if (link.local) return { files: [], status: "local" };
  try {
    const answer = await grant(link.partId);
    const manifest = answer?.manifest;
    if (String(manifest?.version ?? "") !== link.version) return { files: [], status: "outdated" };
    if (!carries(manifest, PART_FILE_KINDS[kind])) return NONE;
    const found = await read(
      { manifest, baseUrl: answer.packageBaseUrl, kind, expectVersion: link.version },
      null,
      { ...trust, stateDir, downloadsDir },
    );
    const files = (found?.files || []).map(({ name, entry, bytes }) => ({ name, entry, data: Buffer.from(bytes).toString("base64") }));
    return { files, status: "ok" };
  } catch (error) {
    if (error?.code === "PART_VERSION") return { files: [], status: "outdated" };
    const signature = error?.code === "PART_PACKAGE" && /подпись/i.test(String(error.message));
    // Сначала обрезка, потом чистка: текст ошибки чужой, длинный ни к чему.
    const detail = withoutPaths(String(error?.message || error).slice(0, 2000)).slice(0, 300);
    // В журнал уходит исход и в тихом режиме: сбой подписи не должен пропасть бесследно.
    log?.("warn", `${signature ? "PART_SIGNATURE" : "PART_READ_FAILED"}: ${side}, часть ${link.partId}${tolerant ? " (тихо)" : ""}: ${detail}`);
    if (tolerant) return NONE;
    if (signature) throw new Error("PART_SIGNATURE");
    throw new Error(`PART_READ_FAILED: ${detail}`);
  }
}

/** Сборка зависимостей из главного процесса: облачный вход (`auth.downloadGrant`), доверие каталога и папки состояния. */
export async function partAuthorFilesFor({ side, origin, tolerant, auth, catalog, installOptions, log }) {
  const { stateDir, downloadsDir } = await installOptions();
  return resolveAuthorFiles({
    side,
    origin,
    tolerant,
    log,
    grant: (partId) => auth.downloadGrant(partId),
    trust: {
      publicKey: await catalog.publicKey(),
      allowedHosts: catalog.allowedHosts,
      allowInsecureLocalhost: catalog.allowInsecureLocalhost,
    },
    stateDir,
    downloadsDir,
  });
}

/**
 * Вход «Применить» без чужих файлов: что окно прислало в `authorFiles` и `authorStatus`, выбрасывается, а файлы приходят от
 * главного процесса по ссылке `partOrigin`. Без источника (`resolve` не задан) файлов автора нет вовсе.
 */
export async function withResolvedAuthorFiles(input, side, resolve) {
  const { authorFiles: _fromWindow, authorStatus: _status, partOrigin, authorTolerant, ...rest } = input || {};
  if (typeof resolve !== "function") return rest;
  const found = await resolve(side, partOrigin, authorTolerant === true);
  return {
    ...rest,
    ...(found.files.length ? { authorFiles: found.files } : {}),
    authorStatus: found.status,
  };
}
