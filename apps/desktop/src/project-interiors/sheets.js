/*
 * «Интерьеры проектов» — листы для 3D-кадра интерьера.
 *
 * Кадр просит лист по адресу и имени: лист из файла самого интерьера
 * (`p:<путь каталога>`) или штатный лист из игры игрока (`архив:путь`). Ответ —
 * WebP по порядку запроса (`null` — листа нет), как у `workshop-textures.js`:
 * лист извлекается на машине игрока, уменьшается до размера кадра и ложится в
 * его кэш под отпечатком файла-источника. Ни листы проектов, ни листы Rockstar
 * никуда не уезжают и в поставке Astral их нет.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { keysFromDirectory } from "@modovik/rpf7/node";
import { decodeTextureRef, readDrawable, readTextureDictionary } from "@modovik/rage-drawable";
import { openResourceWith } from "@modovik/ypt/resource-core";
import { inflateResource } from "@modovik/native-rs";
import { archiveKeysDirectory, provisionArchiveSupport } from "../loader-provisioner.js";
import { createGameReader } from "../optimization-layers.js";
import { findUnit } from "./catalog.js";
import { lazyFolderReader } from "./file-source.js";
import { PROJECT_FILE } from "./scene.js";
import { readSources, unitRoot } from "./store.js";

const MAX_REQUESTS = 96;
/* 2048 — лист целиком для студии текстур (ТЗ 29.10.2026-e): холст студии по размеру листа, а не по превью в 512. */
const SIZES = Object.freeze([64, 128, 256, 512, 1024, 2048]);
const MAX_RESOURCE_BYTES = 96 * 1024 * 1024;
const TEXTURE_NAME = /^[a-z0-9_.+-]{1,160}$/;
const INTERIOR_ID = /^p[0-9a-f]{8}$/;
const GAME_ADDRESS = /^(x64[a-z]\.rpf|update|update\/x64\/dlcpacks\/[a-z0-9_]{1,40}\/dlc\.rpf):((?:[a-z0-9_+.-]{1,80}\/){0,12}[a-z0-9_+.-]{1,120}\.(?:ydr|yft|ytd|ydd))$/;
const inflateRaw = inflateResource;
const sha = (text) => createHash("sha256").update(text).digest("hex");

export const SHEET_STATUS = Object.freeze({ ok: "ok", absent: "absent", unavailable: "unavailable" });

/* Одна функция на модуль, а не новая на каждый вызов: по ней общий читатель игры узнаёт «того же» открывателя. */
const openGameReader = async (gameRoot, keys) => createGameReader(gameRoot, keys);

const defaultTools = () => ({
  archiveSupport: provisionArchiveSupport,
  openGame: openGameReader,
});

/*
 * Общий читатель игры потока (п.1 ведущей 04.12, медленная первая волна «Снаружи»). Окно просит улицу пачками по ~16 листов, по две-три
 * в пути, и прежде каждая пачка открывала свой читатель: `openRpfFile` при открытии архива открывает и все вложенные архивы с расшифровкой
 * их оглавлений, а в конце пачки всё закрывалось. Профиль потока листов (четыре захода больницы 04.12): эти повторные открытия — 32–51 % его
 * работы в первой волне и 23 % после неё.
 * Теперь читатель один на (открыватель, папка игры, папка ключей): пачки в пути делят его, следующая пачка застаёт архивы открытыми.
 *  - Архив на диске сменился (отпечаток `размер:время`: установка мода, обновление игры) — читатель уходит в отставку: новые пачки берут
 *    новый, прежний закрывается, когда его отпустит последняя пачка. Кэш листов ключуется тем же отпечатком.
 *  - Простой `readerIdleMs` (2 с, как у общего сеанса листов мастерской, `workshop-textures.js`) — архивы закрываются. На Windows открытый
 *    дескриптор чтения не мешает переносу живого архива в сторону и записи в него, но переименование поверх открытого (откат движка кладёт копию
 *    точки на место `update.rpf`) отклоняется «доступ закрыт»; движок повторяет его каждые 500 мс до 10 с (`points.rs`, `rename_with_retry`).
 *    Установка ждёт читателя не дольше «остаток пачки + простой». Пачки одного захода идут без таких промежутков (окно держит две в пути).
 */
export const SHEETS_READER_IDLE_MS = 2000;
const READER_IDLE_MS = SHEETS_READER_IDLE_MS;
const sharedReaders = new Set();
const keysByDirectory = new Map();

/* Ключи папки — одно обещание на папку: пачки в пути получают тот же набор. Неполный набор (нет таблиц NG) не запоминаем — перечитаем. */
function keysOf(directory) {
  if (!keysByDirectory.has(directory)) {
    const pending = keysFromDirectory(directory).catch(() => null);
    keysByDirectory.set(directory, pending);
    pending.then((keys) => {
      if (!keys?.ngTables && keysByDirectory.get(directory) === pending) keysByDirectory.delete(directory);
    });
  }
  return keysByDirectory.get(directory);
}

function closeSlot(slot) {
  sharedReaders.delete(slot);
  clearTimeout(slot.timer);
  slot.closing ||= slot.reader.then((reader) => reader?.close?.()).catch(() => {});
  return slot.closing;
}

/* Читатель для пачки: тот же, если отпечатки её архивов совпали с теми, что он видел. Без `await` между поиском и записью — пачки в пути не откроют второй. */
function leaseGameReader({ openGame, gameRoot, keysDirectory, keys, stamps, idleMs }) {
  const root = path.resolve(gameRoot).toLowerCase();
  const keysMark = keys?.ngTables ? "ready" : "missing";
  let slot = [...sharedReaders].find((one) => one.openGame === openGame && one.root === root && one.keysDirectory === keysDirectory);
  if (slot && (slot.keysMark !== keysMark || [...stamps].some(([archive, stamp]) => slot.stamps.has(archive) && slot.stamps.get(archive) !== stamp))) {
    sharedReaders.delete(slot);
    if (!slot.users) closeSlot(slot);
    slot = null;
  }
  if (!slot) {
    slot = { openGame, root, keysDirectory, keysMark, stamps: new Map(), users: 0, timer: null, closing: null };
    slot.reader = Promise.resolve().then(() => openGame(gameRoot, keys));
    slot.reader.catch(() => closeSlot(slot));
    sharedReaders.add(slot);
  }
  for (const [archive, stamp] of stamps) slot.stamps.set(archive, stamp);
  clearTimeout(slot.timer);
  slot.users += 1;
  let released = false;
  return {
    reader: slot.reader,
    release() {
      if (released) return;
      released = true;
      slot.users -= 1;
      if (slot.users) return;
      if (!sharedReaders.has(slot)) closeSlot(slot);
      else {
        slot.timer = setTimeout(() => closeSlot(slot), idleMs);
        slot.timer.unref?.();
      }
    },
  };
}

/** Закрыть общие читатели игры этого потока (проверки, выход). */
export async function closeSharedGameReaders() {
  await Promise.all([...sharedReaders].map(closeSlot));
  keysByDirectory.clear();
}

async function encode(rgba, width, height) {
  let opaque = true;
  for (let at = 3; at < rgba.length; at += 4)
    if (rgba[at] < 250) {
      opaque = false;
      break;
    }
  const image = sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), { raw: { width, height, channels: 4 } });
  return (opaque ? image.removeAlpha() : image).webp({ quality: 84, alphaQuality: 90, effort: 3 }).toBuffer();
}

const asArrayBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/* Просьба о листе: свой файл интерьера или штатный адрес игры. */
function normalizeRequest(item) {
  if (!item || typeof item !== "object") return null;
  const name = String(item.name || "").toLowerCase();
  if (!TEXTURE_NAME.test(name)) return null;
  const size = SIZES.includes(Number(item.size)) ? Number(item.size) : 512;
  const address = String(item.game || "").replace(/\\/g, "/");
  if (address.startsWith(PROJECT_FILE)) {
    const file = address.slice(PROJECT_FILE.length);
    if (!file || file.split("/").some((part) => part === ".." || part === ".") || !/\.(ydr|yft|ytd|ydd)$/i.test(file) || file.length > 1024) return null;
    return { kind: "own", file, name, size };
  }
  const lower = address.toLowerCase();
  const match = GAME_ADDRESS.exec(lower);
  if (!match || match[2].split("/").some((part) => part === ".." || part === ".")) return null;
  return { kind: "game", location: lower, archive: match[1], name, size };
}

function texturesOf(bytes, fileName) {
  const resource = openResourceWith(bytes, inflateRaw);
  if (/\.ytd$/i.test(fileName)) return readTextureDictionary(resource);
  return readDrawable(resource, { inflateRaw, kind: fileName.split(".").pop().toLowerCase() }).drawables.flatMap((drawable) => drawable.embeddedTextures || []);
}

/**
 * Листы для кадра интерьера: `input = { project, id, gameRoot?, keys?,
 * textures: [{ game: "p:путь" | "архив:путь", name, size? }] }`. Ответ —
 * `{ textures: [ArrayBuffer | null], status: ["ok" | "absent" | "unavailable"] }`.
 */
export async function readProjectSheets(input, stateDir, tools = {}) {
  const t = { ...defaultTools(), ...tools };
  const requests = (Array.isArray(input?.textures) ? input.textures.slice(0, MAX_REQUESTS) : []).map(normalizeRequest);
  const id = String(input?.id || "");
  const unit = INTERIOR_ID.test(id) ? await findUnit(String(input?.project || ""), id, stateDir) : null;
  const source = unit ? (await readSources(stateDir)).find((item) => item.id === unit.internal.sourceId) : null;
  const allowed = new Set([...(unit?.internal.files || []), ...(unit?.internal.shared || [])]);
  const gameRoot = String(input?.gameRoot || "").trim();
  const withGame = Boolean(gameRoot && path.isAbsolute(gameRoot));
  const cacheDir = path.join(stateDir, "project-interiors", "sheets");
  await fs.mkdir(cacheDir, { recursive: true });

  const keysDirectory = requests.some(Boolean) ? await archiveKeysDirectory({ keys: input?.keys, stateDir, provision: t.archiveSupport }) : null;
  const keys = keysDirectory ? await keysOf(keysDirectory) : null;
  const own = source ? lazyFolderReader(unitRoot(unit, source), { keys }) : null;
  /* Читатель игры — общий потока; берётся при первом промахе кэша (пачка из кэша архивов не открывает), с отпечатками всех архивов пачки. */
  let lease = null;
  const gameReader = async () => {
    if (!lease) {
      const archives = new Map();
      for (const request of requests) {
        if (request?.kind !== "game") continue;
        const stamp = await stampOf(request);
        if (stamp) archives.set(request.archive, stamp);
      }
      lease ||= leaseGameReader({ openGame: t.openGame, gameRoot, keysDirectory, keys, stamps: archives, idleMs: t.readerIdleMs ?? READER_IDLE_MS });
    }
    return lease.reader;
  };
  const stamps = new Map();
  const stampOf = async (request) => {
    const key = request.kind === "own" ? `own:${unit?.internal.sourceId}:${unit?.internal.pack || ""}` : `game:${request.archive}`;
    if (!stamps.has(key)) {
      const file = request.kind === "own" ? (source ? unitRoot(unit, source) : null) : path.join(gameRoot, request.archive === "update" ? "update/update.rpf" : request.archive);
      const stat = file ? await fs.stat(file).catch(() => null) : null;
      stamps.set(key, stat ? `${stat.size}:${Math.round(stat.mtimeMs)}` : null);
    }
    return stamps.get(key);
  };
  const resources = new Map();
  const listOf = (request) => {
    const key = request.kind === "own" ? `own:${request.file}` : `game:${request.location}`;
    if (!resources.has(key)) {
      resources.set(
        key,
        (async () => {
          const bytes = request.kind === "own" ? await own.read(request.file) : await (await gameReader()).read(request.location);
          if (!bytes || bytes.length > MAX_RESOURCE_BYTES) return [];
          try {
            return texturesOf(new Uint8Array(bytes), request.kind === "own" ? request.file : request.location);
          } catch {
            return [];
          }
        })(),
      );
    }
    return resources.get(key);
  };

  const result = [];
  const status = [];
  const answer = (value, state) => {
    result.push(value);
    status.push(state);
  };
  try {
    for (const request of requests) {
      if (!request) {
        answer(null, SHEET_STATUS.absent);
        continue;
      }
      if (request.kind === "own" ? !own || !allowed.has(request.file) : !withGame) {
        answer(null, request.kind === "own" ? SHEET_STATUS.absent : SHEET_STATUS.unavailable);
        continue;
      }
      const stamp = await stampOf(request);
      if (!stamp) {
        answer(null, SHEET_STATUS.unavailable);
        continue;
      }
      const where = request.kind === "own" ? `own:${unit.internal.sourceId}:${unit.internal.pack || ""}|${request.file}|${unit.files.bytes}` : `${gameRoot.toLowerCase()}|${request.location}`;
      const file = path.join(cacheDir, `${sha(`${where}|${request.name}|${request.size}|${stamp}`).slice(0, 32)}.webp`);
      const cached = await fs.readFile(file).catch(() => null);
      if (cached) {
        answer(asArrayBuffer(cached), SHEET_STATUS.ok);
        continue;
      }
      const ref = (await listOf(request)).find((item) => item.name.toLowerCase() === request.name);
      if (!ref) {
        answer(null, SHEET_STATUS.absent);
        continue;
      }
      try {
        const level = decodeTextureRef(ref, { maxSize: request.size });
        const bytes = await encode(level.rgba, level.width, level.height);
        await fs.writeFile(file, bytes).catch(() => {});
        answer(asArrayBuffer(bytes), SHEET_STATUS.ok);
      } catch {
        answer(null, SHEET_STATUS.unavailable);
      }
    }
  } finally {
    lease?.release();
    await own?.close();
  }
  return { textures: result, status };
}
