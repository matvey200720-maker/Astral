/*
 * Построитель указателя штатных текстур `astral-live-index.json` (15.12.2026, Astral ReShade, только альфа).
 *
 * По списку целей (`LIVE_SOURCES`, `LIVE_GROUPS` из `@modovik/optimizer/astral-live-index.js`)
 * читает из архивов игры человека верхний мип каждой нужной текстуры и считает отпечаток, как
 * дополнение (`texture-fingerprint.js`). Только чтение: архивы открываются на чтение, ничего не
 * пишется в папку игры; целиком не читается ни один архив — оглавление верхнего архива, оглавления
 * нужных вложенных и тела нужных словарей.
 *
 * Архивы читает `createGameArchives`; сам сборщик (`buildLiveIndex`) от файлов не зависит:
 * ему дают `archives.read(place)` и функции разбора словаря — так он проверяется без игры.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { decodeTexture, levelBytes } from "@modovik/dds";
import {
  LIVE_GROUPS,
  LIVE_INDEX_SCHEMA,
  LIVE_SOURCES,
  validateLiveIndex,
} from "@modovik/optimizer/astral-live-index.js";
import { textureFingerprint } from "@modovik/optimizer/texture-fingerprint.js";
import { texturePalette } from "@modovik/optimizer/texture-palette.js";
import { readDrawable, readTextureDictionary } from "@modovik/rage-drawable";
import { keysFromDirectory, openRpfFile } from "@modovik/rpf7/node";
import { openResource, readYptTextures } from "@modovik/ypt";
import { LIVE_BUILDER, liveIndexInfo } from "./astral-live-index-state.js";

const BUILDER = LIVE_BUILDER;
// Сколько верхних мипов игра может не создавать: отпечатки текстуры без одного и без двух.
const DROPPED_LEVELS = [1, 2];
const PALETTE_COLORS = 8;
// Вложенный архив в пути — сегмент, оканчивающийся на `.rpf`, за которым идёт ещё путь.
const NESTED = /\.rpf\//i;

const splitPlace = (place) => {
  const cut = place.indexOf(":");
  return { label: place.slice(0, cut), inner: place.slice(cut + 1) };
};

/* ---------------------------------------------------------------- архивы игры (только чтение) */

/**
 * Архивы папки игры. `read(place)` — тело записи как на диске (для ресурса: RSC7, сжатое),
 * `null`, если записи нет. Верхний архив открывается без вложенных (`nested: false`), нужные
 * вложенные — по требованию: читаются их оглавления, а не всех архивов подряд.
 */
export function createGameArchives({ gameRoot, keys, open = openRpfFile }) {
  const tops = new Map();
  const children = new Map();
  const indexes = new WeakMap();

  const topArchive = (label) => {
    if (!tops.has(label)) {
      const file = path.join(gameRoot, ...label.split("/"));
      tops.set(
        label,
        open(file, { keys, nested: false }).catch(() => null),
      );
    }
    return tops.get(label);
  };

  async function openChild(label, parent, container) {
    const key = `${label}|${container.toLowerCase()}`;
    if (!children.has(key))
      children.set(
        key,
        parent.open(container).catch(() => null),
      );
    return children.get(key);
  }

  const entryOf = (archive, inner) => {
    if (!indexes.has(archive)) {
      indexes.set(
        archive,
        new Map(
          archive.entries.map((entry) => [entry.path.toLowerCase(), entry]),
        ),
      );
    }
    return indexes.get(archive).get(inner.toLowerCase()) ?? null;
  };

  /** Архив-хозяин записи и сама запись или `null`. */
  async function locate(place) {
    const { label, inner } = splitPlace(place);
    let archive = await topArchive(label);
    let from = 0;
    for (
      let found = NESTED.exec(inner.slice(from));
      archive && found;
      found = NESTED.exec(inner.slice(from))
    ) {
      const end = from + found.index + 4;
      archive = await openChild(label, archive, inner.slice(0, end));
      from = end + 1;
    }
    const entry = archive ? entryOf(archive, inner) : null;
    return entry ? { archive, entry } : null;
  }

  return {
    locate,
    async has(place) {
      return (await locate(place)) !== null;
    },
    async read(place) {
      const hit = await locate(place);
      return hit ? hit.archive.read(hit.entry.path) : null;
    },
    /** Размер и время правки файла архива верхнего уровня — «штамп» для проверки устаревания. */
    async stamp(label) {
      try {
        const { size, mtimeMs } = await fs.stat(
          path.join(gameRoot, ...label.split("/")),
        );
        return { size, mtimeMs: Math.round(mtimeMs) };
      } catch {
        return null;
      }
    },
    async close() {
      const pending = [...tops.values(), ...children.values()];
      for (const archive of pending) {
        try {
          await (await archive)?.close?.();
        } catch {
          // закрытие одного архива не мешает остальным
        }
      }
      tops.clear();
      children.clear();
    },
  };
}

/** Набор ключей ArchiveFix из папки (как у остальных читателей архивов приложения). */
export const gameKeys = (directory) => keysFromDirectory(directory);

/* ---------------------------------------------------------------- разбор словарей */

/*
 * Описание текстуры словаря: имя, размер, число мипов, формат файла игры (DXT1…) и байты ВСЕХ
 * уровней одним куском (`payload`) — верхний и следующий берутся от его начала.
 */
function textureOfDictionary(ref) {
  const payload =
    ref.complete && ref.format
      ? ref.resource.data.subarray(ref.dataAt, ref.dataAt + ref.bytes)
      : null;
  return {
    name: ref.name,
    width: ref.width,
    height: ref.height,
    levels: ref.levels,
    format: ref.format,
    formatCode: ref.formatCode,
    payload,
  };
}

function textureOfParticles(texture) {
  return {
    name: texture.name,
    width: texture.width,
    height: texture.height,
    levels: texture.levels,
    format: texture.format,
    formatCode: null,
    payload: texture.payload,
  };
}

/* Листы, встроенные в модель (`.yft`): общие у нескольких частей модели листы берутся один раз. */
function embeddedTextures(bytes) {
  const seen = new Set();
  const { drawables } = readDrawable(openResource(bytes), { kind: "yft" });
  return drawables
    .flatMap((drawable) => drawable.embeddedTextures ?? [])
    .filter((ref) => (seen.has(ref.dataAt) ? false : seen.add(ref.dataAt)))
    .map(textureOfDictionary);
}

/** Разбор файла игры (тело записи как на диске) в описания текстур. */
export function readDictionary(bytes, kind) {
  if (kind === "ypt") return readYptTextures(bytes).map(textureOfParticles);
  if (kind === "yft") return embeddedTextures(bytes);
  return readTextureDictionary(openResource(bytes)).map(textureOfDictionary);
}

/* ---------------------------------------------------------------- отпечатки */

const pointOf = (texture, drop) => {
  const width = Math.max(1, texture.width >> drop);
  const height = Math.max(1, texture.height >> drop);
  let offset = 0;
  for (let level = 0; level < drop; level += 1) {
    offset += levelBytes(
      texture.format,
      Math.max(1, texture.width >> level),
      Math.max(1, texture.height >> level),
    );
  }
  const size = levelBytes(texture.format, width, height);
  return {
    width,
    height,
    data: texture.payload.subarray(offset, offset + size),
    mips: texture.levels - drop,
  };
};

function fingerprintOf(texture, drop = 0) {
  const level = pointOf(texture, drop);
  const print = textureFingerprint({
    data: level.data,
    width: level.width,
    height: level.height,
    format: texture.format,
  });
  return { level, print };
}

/**
 * Отпечаток верхнего уровня текстуры словаря — тот же, что хранит указатель (`hash`, размер, формат, число мипов):
 * по нему наборы работ (`astral-live-works.js`) узнают, чем текстура работы отличается от стоящей в игре.
 */
export function topFingerprint(texture) {
  const { level, print } = fingerprintOf(texture);
  return {
    hash: print.hash,
    w: level.width,
    h: level.height,
    format: print.format,
    mips: texture.levels,
  };
}

const rows = (print) => ({
  hash: print.hash,
  head: print.head,
  bytes: print.bytes,
});

function entryOf(texture, source, id) {
  const place = source.place;
  const cut = place.lastIndexOf("/");
  const { level, print } = fingerprintOf(texture);
  const entry = {
    id,
    hash: print.hash,
    head: print.head,
    w: level.width,
    h: level.height,
    format: print.format,
    mips: texture.levels,
    fmtId: print.fmtId,
    bytes: print.bytes,
    src: {
      archive: place.slice(0, cut),
      dict: place.slice(cut + 1),
      name: texture.name,
    },
  };
  // Игра при текущем качестве текстур создаёт их без верхних мипов (проверено заходом 15.12: 30 из 32 найденных — по drop1): отпечатки мипов 1 и 2.
  for (const drop of DROPPED_LEVELS) {
    if (texture.levels <= drop) break;
    const next = fingerprintOf(texture, drop);
    entry[`drop${drop}`] = {
      w: next.level.width,
      h: next.level.height,
      mips: next.level.mips,
      ...rows(next.print),
    };
  }
  return entry;
}

const sameShape = (a, b) =>
  a.hash === b.hash &&
  a.w === b.w &&
  a.h === b.h &&
  a.format === b.format &&
  a.mips === b.mips;

function wanted(group, texture) {
  const name = texture.name.toLowerCase();
  if (group.names === null) return true;
  if (group.names?.includes(name)) return true;
  return Boolean(group.pattern) && new RegExp(group.pattern, "i").test(name);
}

// Палитре хватает уровня до 1024 по большой стороне: цвета те же, декодировать в 16 раз меньше.
const PALETTE_SIDE = 1024;

function paletteOf(texture) {
  try {
    let drop = 0;
    while (
      Math.max(texture.width, texture.height) >> drop > PALETTE_SIDE &&
      drop < texture.levels - 1
    )
      drop += 1;
    const { width, height, data } = pointOf(texture, drop);
    const rgba = decodeTexture(texture.format, data, width, height);
    return {
      rgba,
      width,
      height,
      ...texturePalette(rgba, width, height, { count: PALETTE_COLORS }),
    };
  } catch {
    return null;
  }
}

const round = (value, digits) => Number(value.toFixed(digits));
const publicPalette = (palette) => ({
  opaque: round(palette.opaque, 4),
  colors: palette.colors.map((colour) => ({
    hex: colour.hex,
    share: round(colour.share, 4),
  })),
});

// Общая палитра группы: ровная выборка пикселей каждой плитки, склеенная в одну полосу.
function groupPalette(parts) {
  const picked = [];
  for (const { rgba, width, height } of parts) {
    const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 4096)));
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step)
        picked.push(
          ...rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
        );
    }
  }
  const strip = Uint8Array.from(picked);
  return publicPalette(
    texturePalette(strip, strip.length / 4, 1, { count: PALETTE_COLORS }),
  );
}

/* ---------------------------------------------------------------- сборка указателя */

/**
 * @param {object} options
 * @param {{read(place: string): Promise<Uint8Array|null>, stamp?(label: string): Promise<object|null>}} options.archives
 * @param {(bytes: Uint8Array, kind: string) => object[]} [options.readDictionary]
 * @param {(line: string) => void} [options.log]
 * @returns {Promise<object>} документ схемы 1 (`validateLiveIndex` уже пройден)
 */
export async function buildLiveIndex({
  archives,
  sources = LIVE_SOURCES,
  groups = LIVE_GROUPS,
  readDictionary: parse = readDictionary,
  log = () => {},
  now = () => new Date(),
  onDictionary = () => {},
}) {
  const wantedSources = new Set(groups.flatMap((group) => group.sources));
  const dictionaries = new Map();
  const report = [];
  for (const source of sources) {
    if (!wantedSources.has(source.id)) continue;
    const started = Date.now();
    let bytes = null;
    try {
      bytes = await archives.read(source.place);
    } catch (error) {
      log(`${source.id}: чтение не удалось — ${error.message}`);
    }
    if (!bytes) {
      report.push({ id: source.id, place: source.place, found: false });
      log(`${source.id}: нет записи ${source.place}`);
      continue;
    }
    try {
      const textures = parse(bytes, source.kind);
      dictionaries.set(source.id, { source, textures });
      onDictionary(source, textures);
      report.push({
        id: source.id,
        place: source.place,
        found: true,
        textures: textures.length,
      });
      log(
        `${source.id}: ${textures.length} текстур, ${bytes.length} байт, ${Date.now() - started} мс`,
      );
    } catch (error) {
      report.push({
        id: source.id,
        place: source.place,
        found: true,
        error: error.message,
      });
      log(`${source.id}: разбор не удался — ${error.message}`);
    }
  }

  const resultGroups = [];
  for (const group of groups) {
    const textures = [];
    const missing = new Set(group.names ?? []);
    const parts = [];
    const skipped = [];
    for (const sourceId of group.sources) {
      const dictionary = dictionaries.get(sourceId);
      if (!dictionary) continue;
      for (const texture of dictionary.textures) {
        if (!wanted(group, texture)) continue;
        missing.delete(texture.name.toLowerCase());
        if (!texture.payload || !texture.format) {
          skipped.push({
            name: texture.name,
            source: sourceId,
            reason: texture.format
              ? "байты обрезаны"
              : `формат ${texture.formatCode ?? "?"} не поддержан`,
          });
          continue;
        }
        const name = texture.name.toLowerCase();
        const taken = textures.filter(
          (item) => item.src.name.toLowerCase() === name,
        );
        const entry = entryOf(
          texture,
          dictionary.source,
          taken.length === 0
            ? name
            : `${name}@${dictionary.source.variant ?? sourceId}`,
        );
        const twin = taken.find((item) => sameShape(item, entry));
        if (twin) {
          twin.also = [
            ...(twin.also ?? []),
            `${entry.src.archive}/${entry.src.dict}`,
          ];
          continue;
        }
        if (group.palette) {
          const palette = paletteOf(texture);
          if (palette) {
            entry.palette = publicPalette(palette);
            parts.push(palette);
          }
        }
        textures.push(entry);
      }
    }
    const item = { id: group.id, textures };
    if (parts.length > 0) item.palette = groupPalette(parts);
    if (missing.size > 0) item.missing = [...missing].sort();
    if (skipped.length > 0) item.skipped = skipped;
    resultGroups.push(item);
  }

  const stamps = {};
  for (const label of new Set(
    sources
      .filter((source) => wantedSources.has(source.id))
      .map((source) => splitPlace(source.place).label),
  )) {
    const stamp = await archives.stamp?.(label);
    if (stamp) stamps[label] = stamp;
  }
  return validateLiveIndex({
    schema: LIVE_INDEX_SCHEMA,
    builder: BUILDER,
    builtAt: now().toISOString(),
    game: stamps,
    sources: report,
    groups: resultGroups,
  });
}

/* ---------------------------------------------------------------- для установщика */

/**
 * Указатель по игре человека — готовым текстом файла и сведениями для записи установки. Не бросает: нет
 * корня игры, нет ключей архивов, не нашлось ни одного из нужных файлов — `null` (установка идёт без
 * указателя, панель напишет «Включается в приложении Astral»).
 *
 * @param {object} options
 * @param {string} options.gameRoot корень GTA V (Steam, Epic, RAGE MP); читается, не пишется
 * @param {string} options.keysDirectory папка ключей архивов (`ArchiveFix`)
 * @returns {Promise<{ text: string, info: object, found: number, total: number }|null>}
 */
export async function buildLiveIndexText({
  gameRoot,
  keysDirectory,
  log = () => {},
  open = openRpfFile,
  keys = null,
}) {
  if (!gameRoot) return null;
  let archives = null;
  try {
    const keySet = keys ?? (await gameKeys(keysDirectory));
    archives = createGameArchives({ gameRoot, keys: keySet, open });
    const document = await buildLiveIndex({ archives, log });
    const found = document.sources.filter(
      (source) => source.found && !source.error,
    ).length;
    if (found === 0) return null;
    return {
      text: `${JSON.stringify(document, null, 1)}\n`,
      info: liveIndexInfo(document, gameRoot),
      found,
      total: document.sources.length,
    };
  } catch (error) {
    log(`указатель не построен: ${error?.message ?? error}`);
    return null;
  } finally {
    await archives?.close();
  }
}
