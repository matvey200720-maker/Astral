/*
 * «Интерьеры серверов»: распаковка набора интерьера (`bundle.tar`, 27.11.2026). Набор собирает склад обычным `tar -cf … -C files .`
 * (GNU/ustar), поэтому разбираются: обычные файлы и папки, длинные имена GNU (`L`) и pax (`x`). Всё остальное (ссылки, устройства)
 * пропускается — ничего вне папки назначения не создаётся: абсолютные пути, `..`, диски и обратные слэши отвергаются.
 * Читает и пишет кусками, весь tar в памяти не держит (набор — сотни мегабайт).
 */

import fs from "node:fs/promises";
import path from "node:path";

const BLOCK = 512;
const CHUNK = 1024 * 1024;
const MAX_NAME = 4096;
const MAX_FILES = 50_000;

export class TarError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "TarError";
    this.code = code;
  }
}

const cString = (buffer) => {
  const end = buffer.indexOf(0);
  return buffer.toString("utf8", 0, end < 0 ? buffer.length : end);
};

function octal(buffer, from, to) {
  const field = buffer.subarray(from, to);
  /* Размер больше 8 ГБ у GNU tar пишется числом с высоким битом; наши файлы такими не бывают, но разобрать честно. */
  if (field[0] & 0x80) {
    let value = field[0] & 0x7f;
    for (let index = 1; index < field.length; index += 1)
      value = value * 256 + field[index];
    return value;
  }
  const text = cString(field).trim();
  if (text === "") return 0;
  if (!/^[0-7]+$/.test(text))
    throw new TarError("bad-header", "Повреждённый заголовок набора.");
  return parseInt(text, 8);
}

function paxPath(data) {
  let at = 0;
  let found = "";
  while (at < data.length) {
    const space = data.indexOf(0x20, at);
    if (space < 0) break;
    const length = Number(data.toString("ascii", at, space));
    if (!Number.isInteger(length) || length <= 0) break;
    const record = data.toString("utf8", space + 1, at + length - 1);
    if (record.startsWith("path=")) found = record.slice(5);
    at += length;
  }
  return found;
}

/** Безопасный относительный путь внутри набора или `""`, если запись пропускают (корень `./`). Небезопасный — `TarError`. */
export function safeEntryPath(raw) {
  const text = String(raw || "").replace(/^(?:\.\/)+/, "");
  if (text === "" || text === ".") return "";
  if (
    text.length > MAX_NAME ||
    text.includes("\\") ||
    text.includes("\0") ||
    /^[a-zA-Z]:/.test(text) ||
    text.startsWith("/")
  )
    throw new TarError("unsafe-path", "В наборе путь вне папки назначения.");
  const parts = text.split("/").filter((part) => part !== "" && part !== ".");
  if (parts.some((part) => part === ".."))
    throw new TarError("unsafe-path", "В наборе путь вне папки назначения.");
  return parts.join("/");
}

/**
 * Распаковывает `tarFile` в `destination` (папка создаётся). Возвращает `{ files, bytes }`.
 * `signal` — отмена между блоками.
 */
export async function unpackTar(tarFile, destination, { signal = null } = {}) {
  const root = path.resolve(destination);
  await fs.mkdir(root, { recursive: true });
  const handle = await fs.open(tarFile, "r");
  const total = (await handle.stat()).size;
  const header = Buffer.alloc(BLOCK);
  const chunk = Buffer.allocUnsafe(CHUNK);
  const made = new Set();
  let position = 0;
  let files = 0;
  let bytes = 0;
  let longName = "";
  let paxName = "";

  const readExact = async (target, length, from) => {
    const { bytesRead } = await handle.read(target, 0, length, from);
    if (bytesRead !== length)
      throw new TarError(
        "truncated",
        "Набор оборван: файл короче, чем должен быть.",
      );
  };
  const readData = async (size) => {
    if (size > 16 * 1024 * 1024)
      throw new TarError(
        "bad-header",
        "Служебная запись набора слишком велика.",
      );
    const data = Buffer.alloc(size);
    if (size > 0) await readExact(data, size, position);
    return data;
  };
  const ensureDir = async (dir) => {
    if (made.has(dir)) return;
    await fs.mkdir(dir, { recursive: true });
    made.add(dir);
  };

  try {
    for (;;) {
      if (signal?.aborted)
        throw new TarError("aborted", "Операция отменена.");
      if (position + BLOCK > total) break;
      await readExact(header, BLOCK, position);
      position += BLOCK;
      if (header.every((byte) => byte === 0)) break;

      const size = octal(header, 124, 136);
      const type = String.fromCharCode(header[156] || 0x30);
      const padded = Math.ceil(size / BLOCK) * BLOCK;
      if (position + size > total)
        throw new TarError(
          "truncated",
          "Набор оборван: файл короче, чем должен быть.",
        );

      if (type === "L") {
        longName = cString(await readData(size));
        position += padded;
        continue;
      }
      if (type === "x") {
        paxName = paxPath(await readData(size));
        position += padded;
        continue;
      }
      if (type === "g") {
        position += padded;
        continue;
      }

      let name = paxName || longName;
      if (!name) {
        const own = cString(header.subarray(0, 100));
        const ustar = header.toString("ascii", 257, 262) === "ustar";
        const prefix = ustar ? cString(header.subarray(345, 500)) : "";
        name = prefix ? `${prefix}/${own}` : own;
      }
      paxName = "";
      longName = "";

      const relative = safeEntryPath(name);
      const isFile = type === "0" || type === "\0";
      const isDir = type === "5";
      if (!relative || (!isFile && !isDir)) {
        position += padded;
        continue;
      }
      const target = path.resolve(root, ...relative.split("/"));
      if (target !== root && !target.startsWith(root + path.sep))
        throw new TarError(
          "unsafe-path",
          "В наборе путь вне папки назначения.",
        );

      if (isDir) {
        await ensureDir(target);
        continue;
      }
      if (++files > MAX_FILES)
        throw new TarError("too-many", "В наборе слишком много файлов.");
      await ensureDir(path.dirname(target));
      const out = await fs.open(target, "w");
      try {
        let left = size;
        let from = position;
        while (left > 0) {
          if (signal?.aborted)
            throw new TarError("aborted", "Операция отменена.");
          const take = Math.min(left, CHUNK);
          await readExact(chunk, take, from);
          await out.write(chunk, 0, take);
          from += take;
          left -= take;
        }
      } finally {
        await out.close();
      }
      bytes += size;
      position += padded;
    }
  } finally {
    await handle.close();
  }
  return { files, bytes };
}
