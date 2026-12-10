/*
 * Оптика автора для «Прицела на снайперку» из каталога (задача владельца 07.12.2026: снайперский прицел мода ставится отдельно от
 * прицела для остального оружия; разбор — `docs/reticle-gfx-live.md`).
 *
 * Работа из части несёт в модуле `sniper-scope` ссылку на файл автора (`authorFile`: мод, часть, версия пакета, sha256
 * `hud_reticle.gfx`). Сам файл через окно не ходит: главный процесс просит у облака разрешение на часть, читает `hud_reticle.gfx`
 * подписанного пакета (`readCatalogPartFiles`, подпись проверяет `downloadSignedPackage`) и сверяет версию и sha256. Что окно
 * прислало бы байтами (`sniperDonor`), выбрасывается. Сборка прицела потом переносит из этого файла кадры оптики
 * (`reticle-sniper-transplant.js`) в прицел, собранный как обычно.
 *
 * Исходы отдаются окну КОДОМ в сообщении (`PART_VERSION`, `RETICLE_SNIPER_SHA`, …), текст на шести языках собирает окно
 * (`install-queue/tasks/reticle-sniper-words.js`): свой `code` ошибки через границу окон Electron не доезжает.
 */

import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/* Чтение пакета (и движок установки за ним) грузится только по нажатию: сборщик прицела берёт из этого модуля лишь имя файла. */
const defaultRead = async (...args) => (await import("./catalog-part-files.js")).readCatalogPartFiles(...args);

/** Поле ссылки в модуле `sniper-scope`. */
export const SNIPER_AUTHOR_FIELD = "authorFile";
/** Вид части в белом списке `catalog-part-files.js`: тот же `hud_reticle.gfx`, что у обложки части. */
export const SNIPER_PART_KIND = "sniper-crosshair";
/** Файл автора рядом с патчем (не в `payload`, в игру не пишется): пересборка после снятия того, что под прицелом, берёт его отсюда. */
export const SNIPER_DONOR_FILE = "sniper-author.gfx";

/*
 * Коды исходов. PART_VERSION — пакет части обновился; PART_SIGNATURE — подпись не сошлась; PART_READ_FAILED — не скачалось или не
 * прочиталось; RETICLE_SNIPER_SHA — файл автора не тот, что был при открытии части; RETICLE_SNIPER_LOCAL — часть из локального пакета,
 * подпись не проверена; RETICLE_SNIPER_MISSING — ссылка повреждена или файла нет (пересборка без файла рядом с патчем).
 * RETICLE_SNIPER_TRANSPLANT — у отказа переноса (`reticle-sniper-transplant.js`).
 */
export const SNIPER_OUTCOME_CODES = Object.freeze([
  "PART_VERSION",
  "PART_SIGNATURE",
  "PART_READ_FAILED",
  "RETICLE_SNIPER_SHA",
  "RETICLE_SNIPER_LOCAL",
  "RETICLE_SNIPER_MISSING",
  "RETICLE_SNIPER_TRANSPLANT",
]);

const SHA256 = /^[0-9a-f]{64}$/;
const text = (value, limit) => String(value ?? "").trim().slice(0, limit);
const outcome = (code, detail = "") => new Error(detail ? `${code}: ${detail}` : code);

export const sha256Of = (bytes) => createHash("sha256").update(bytes).digest("hex");

/* Абсолютные пути в тексте чужой ошибки заменяются именем файла: окно видит суть, а не папки человека (как `part-author-source.js`). */
const WINDOWS_PATH = /(?:[A-Za-z]:|\\\\[^\\/\s]+)[\\/](?:[^\\/:*?"'`<>|\r\n]+[\\/])*([^\\/:*?"'`<>|\s]*)/g;
const POSIX_PATH = /(?<![\w.:/\\])(?:\/[^/\s:*?"<>|]+)+/g;
const withoutPaths = (value) =>
  value.replace(WINDOWS_PATH, "$1").replace(POSIX_PATH, (found) => found.slice(found.lastIndexOf("/") + 1));

/** Есть ли у модуля `sniper-scope` ссылка на файл автора — любая, даже повреждённая. */
export const hasSniperAuthorField = (sniper) =>
  Boolean(sniper && typeof sniper === "object" && Object.hasOwn(sniper, SNIPER_AUTHOR_FIELD) && sniper[SNIPER_AUTHOR_FIELD] != null);

/** Ссылка в каноничном виде или `null`, если она неполная: нет части, версии или sha256. */
export function sniperAuthorLink(sniper) {
  const value = hasSniperAuthorField(sniper) ? sniper[SNIPER_AUTHOR_FIELD] : null;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const partId = text(value.partId, 160);
  const version = text(value.version, 64);
  const sha256 = text(value.sha256, 64).toLowerCase();
  if (!partId || !version || !SHA256.test(sha256)) return null;
  return {
    modId: text(value.modId, 160) || partId,
    partId,
    version,
    sha256,
    ...(value.local === true ? { local: true } : {}),
    /* Работа из части «Прицел на снайперку»: своего обычного прицела у неё нет, оптика ложится на прицел, что стоит в игре. */
    ...(value.scopeOnly === true ? { scopeOnly: true } : {}),
  };
}

/**
 * Ссылка, которую требует настройка прицела, или `null`, если оптика своя (ссылки нет). Ссылка есть, но повреждена — отказ:
 * молча ставить вместо оптики автора нарисованную нельзя.
 */
export function requiredSniperLink(sniper) {
  if (!hasSniperAuthorField(sniper)) return null;
  const link = sniperAuthorLink(sniper);
  if (!link) throw outcome("RETICLE_SNIPER_MISSING");
  return link;
}

/**
 * Байты файла автора, проверенные по ссылке: те же, что были у части при открытии (sha256). Иначе — отказ с кодом.
 * @returns {Buffer}
 */
export function verifiedSniperDonor(link, bytes) {
  if (!bytes || !(bytes instanceof Uint8Array) || bytes.byteLength === 0) throw outcome("RETICLE_SNIPER_MISSING");
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (sha256Of(buffer) !== link.sha256) throw outcome("RETICLE_SNIPER_SHA");
  return buffer;
}

/**
 * Файл автора по ссылке: разрешение облака на часть → версия пакета → `hud_reticle.gfx` подписанного пакета → sha256.
 * @param {{ link: object, grant: (partId: string) => Promise<{ manifest: object, packageBaseUrl: string }>,
 *   trust: { publicKey: string, allowedHosts?: string[]|null, allowInsecureLocalhost?: boolean },
 *   stateDir: string, downloadsDir?: string, read?: Function, log?: Function }} input
 * @returns {Promise<Buffer>}
 */
export async function readSniperAuthorFile({ link, grant, trust, stateDir, downloadsDir, read = defaultRead, log }) {
  if (link.local) throw outcome("RETICLE_SNIPER_LOCAL");
  let files;
  try {
    const answer = await grant(link.partId);
    const manifest = answer?.manifest;
    if (String(manifest?.version ?? "") !== link.version) throw outcome("PART_VERSION");
    const found = await read(
      { manifest, baseUrl: answer.packageBaseUrl, kind: SNIPER_PART_KIND },
      null,
      { ...trust, stateDir, downloadsDir },
    );
    files = found?.files || [];
  } catch (error) {
    const message = String(error?.message || error);
    if (message === "PART_VERSION" || error?.code === "PART_VERSION") throw outcome("PART_VERSION");
    const signature = error?.code === "PART_PACKAGE" && /подпись/i.test(message);
    const detail = withoutPaths(message.slice(0, 2000)).slice(0, 300);
    log?.("warn", `${signature ? "PART_SIGNATURE" : "PART_READ_FAILED"}: оптика снайперки, часть ${link.partId}: ${detail}`);
    if (signature) throw outcome("PART_SIGNATURE");
    throw outcome("PART_READ_FAILED", detail);
  }
  /* В пакете может лежать несколько `hud_reticle.gfx` (папки вариантов): берётся тот, чей sha256 в ссылке. */
  const match = files.find((file) => file?.bytes && sha256Of(Buffer.from(file.bytes)) === link.sha256);
  if (!match) throw outcome(files.length ? "RETICLE_SNIPER_SHA" : "RETICLE_SNIPER_MISSING");
  return Buffer.from(match.bytes);
}

/** Сборка зависимостей из главного процесса: облачный вход (`auth.downloadGrant`), доверие каталога и папки состояния. */
export async function sniperAuthorFileFor({ link, auth, catalog, installOptions, log }) {
  const { stateDir, downloadsDir } = await installOptions();
  return readSniperAuthorFile({
    link,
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
 * Запрос прицела от окна → запрос с файлом автора от главного процесса. Что окно прислало в `sniperDonor`, выбрасывается; ссылки
 * нет — запрос как был. Ссылка есть, а читать файлы нечем (`resolve` не задан) — отказ: без файла автора оптику не поставить.
 */
export async function withSniperAuthorFile(input, resolve) {
  const { sniperDonor: _fromWindow, ...rest } = input || {};
  const link = requiredSniperLink(rest.configuration?.sniper);
  if (!link) return rest;
  if (typeof resolve !== "function") throw outcome("RETICLE_SNIPER_MISSING");
  return { ...rest, sniperDonor: verifiedSniperDonor(link, await resolve(link)) };
}

/** Файл автора, что лежит рядом с прежним патчем (пересборка), или `null`. */
export async function storedSniperDonor(directory) {
  return fs.readFile(path.join(directory, SNIPER_DONOR_FILE)).catch(() => null);
}
