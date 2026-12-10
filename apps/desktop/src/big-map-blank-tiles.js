/*
 * «Большая карта» редукса с пустыми плитками паузы (NICK REDUX V4, 04.12.2026). Все `minimap_*.ytd` этой части — пустые словари около 190 Б:
 * растр карты автор убрал. Тогда на карте паузы игрок видит вектор — плитки `minimap_X_Y.ydd` в `scaleform_generic.rpf`.
 * У NICK эти плитки едут не в самой части, а в соседней части «Основа» того же редукса. Печь отвечала «нечего рисовать».
 * Теперь этап обложек берёт плитки вектора у самой части или у соседа того же редукса (`blankMapVectorFiles`),
 * а печь рисует их векторным кадром (`part-covers.js`, маршрут `blankTilesRoute`).
 */

import path from "node:path";
import * as fsp from "node:fs/promises";

/* Плитка растра не тяжелее этого — пустой словарь-заглушка (у варианта GTA 5 RP «СЖАТЫЙ» и у NICK REDUX V4 — около 200 Б). */
export const PAUSE_TILE_EMPTY_BYTES = 1024;

const RASTER_TILE = /(?:^|\/)minimap(?:_sea)?_\d+_\d+\.ytd$/i;
const VECTOR_TILE_ENTRY = /(?:^|\/)scaleform_generic\.rpf\/minimap_\d+_\d+\.ydd$/i;
const VECTOR_TILE_NAME = /^minimap_\d+_\d+\.ydd$/i;

const entryOf = (record) => String(record?.entry || record?.target || "").replaceAll("\\", "/");

async function readJson(file) {
  try {
    return JSON.parse(await fsp.readFile(file, "utf8"));
  } catch {
    return null;
  }
}

/** У части есть плитки растра карты паузы, и все они пустые. Хоть одна с картинкой или нечитаемая — `false`. */
export async function pauseTilesBlank(spec, directory) {
  let seen = 0;
  for (const record of spec?.files || []) {
    if (!record?.source || !RASTER_TILE.test(entryOf(record))) continue;
    const size = await fsp.stat(path.resolve(directory, String(record.source))).then((stat) => stat.size, () => null);
    if (size === null || size > PAUSE_TILE_EMPTY_BYTES) return false;
    seen += 1;
  }
  return seen > 0;
}

// Плитки вектора записями части: `{ name: "minimap_X_Y.ydd", bytes }`, только файлы внутри её папки.
async function vectorTilesOf(home) {
  const spec = await readJson(path.join(home, "mod.json"));
  const base = path.resolve(home);
  const found = [];
  for (const record of spec?.files || []) {
    const entry = entryOf(record);
    if (!record?.source || !VECTOR_TILE_ENTRY.test(entry)) continue;
    const resolved = path.resolve(home, String(record.source));
    if (!resolved.startsWith(base + path.sep)) continue;
    const bytes = await fsp.readFile(resolved).catch(() => null);
    if (bytes?.length) found.push({ name: entry.split("/").at(-1), bytes: new Uint8Array(bytes) });
  }
  return found;
}

/**
 * Плитки вектора для большой карты с пустым растром. Берутся у самой части, а нет у неё — у первого соседа того же редукса
 * (`part.json: redux`), у которого они есть. Растр не пустой или редукса нет — пустой список, и печь рисует как прежде.
 */
export async function blankMapVectorFiles({ spec, directory, everySibling }) {
  if (!(await pauseTilesBlank(spec, directory))) return [];
  const own = await vectorTilesOf(directory);
  if (own.length) return own;
  if (typeof everySibling !== "function") return [];
  const part = await readJson(path.join(directory, "part.json"));
  if (!part?.redux) return [];
  for (const [, home] of await everySibling()) {
    if (!home || path.resolve(home) === path.resolve(directory)) continue;
    const sibling = await readJson(path.join(home, "part.json"));
    if (sibling?.redux !== part.redux) continue;
    const tiles = await vectorTilesOf(home);
    if (tiles.length) return tiles;
  }
  return [];
}

/** Свои плитки растра (`job.own` вида large-map) есть, и все пустые. */
export const blankRasterTiles = (own) => own.length > 0 && own.every((file) => (file?.bytes?.length || 0) <= PAUSE_TILE_EMPTY_BYTES);

/** Плитки вектора среди файлов части (их кладёт `blankMapVectorFiles`). */
export const vectorTileFiles = (files) => files.filter((file) => VECTOR_TILE_NAME.test(String(file?.name || "")));
