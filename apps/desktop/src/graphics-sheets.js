/*
 * Какие листы `graphics.ytd` автор изменил против штатного (16.12.2026): по именам листов разбор решает, чья это часть
 * (`rpf-inspector/graphics-owner.js`). Сравнение по точкам: пересжатый без правки лист изменённым не считается.
 */

import { keysFromDirectory, inflateRawNode } from "@modovik/rpf7/node";
import { decodeTextureRef, readTextureDictionary } from "@modovik/rage-drawable";
import { GRAPHICS_FILE } from "@modovik/rpf-inspector/graphics-owner";
import { gamePartsReader } from "./part-sheets.js";
import { RADAR_MASKS, radarMaskBody } from "./radar-mask.js";

/* Средняя разница канала, ниже которой лист тот же: пересжатие одной картинки даёт доли единицы. */
const SAME_PICTURE = 0.5;

const STOCK_ADDRESS = `update/update.rpf:${GRAPHICS_FILE}`;

const sheetsOf = (bytes) => new Map(readTextureDictionary(new Uint8Array(bytes), { inflateRaw: inflateRawNode }).map((ref) => [ref.name.toLowerCase(), ref]));
const rawOf = (ref) => Buffer.from(ref.resource.data.subarray(ref.dataAt, ref.dataAt + ref.bytes));

function sameSheet(mine, stock) {
  if (mine.width !== stock.width || mine.height !== stock.height) return false;
  if (mine.format === stock.format && mine.levels === stock.levels && rawOf(mine).equals(rawOf(stock))) return true;
  const [left, right] = [decodeTextureRef(mine).rgba, decodeTextureRef(stock).rgba];
  if (left.length !== right.length) return false;
  let sum = 0;
  for (let at = 0; at < left.length; at += 1) sum += Math.abs(left[at] - right[at]);
  return sum / left.length < SAME_PICTURE;
}

/** Яркость тела малой маски радара в `graphics.ytd` автора (1…255): ею игра умножает карту. Маски нет или файл не читается — `null`. */
export function authorRadarMask(bytes) {
  try {
    const ref = sheetsOf(bytes).get(RADAR_MASKS[0]);
    return (ref && radarMaskBody(decodeTextureRef(ref).rgba)) || null;
  } catch {
    return null;
  }
}

/** Имена листов, что у автора не такие, как в игре: другие, новые и убранные. Словарь не читается — исключение. */
export function changedSheets(author, stock) {
  const [mine, base] = [sheetsOf(author), sheetsOf(stock)];
  const changed = [...mine].filter(([name, ref]) => !base.has(name) || !sameSheet(ref, base.get(name))).map(([name]) => name);
  const gone = [...base.keys()].filter((name) => !mine.has(name));
  return [...changed, ...gone].sort();
}

/**
 * Поставщик разбору: `(байты автора) → имена изменённых листов`. Не прочиталось (игры нет, файл битый) — `null`: файл остаётся прежней части.
 * Штатный файл читается один раз и только когда понадобился; `readStock` — подмена для тестов.
 */
export function graphicsSheetsFinder({ gameRoot, keysDirectory, readStock = null }) {
  if (!readStock && !(gameRoot && keysDirectory)) return null;
  const load =
    readStock ??
    (async () => {
      const game = gamePartsReader(gameRoot, await keysFromDirectory(keysDirectory));
      try {
        return Buffer.from(await game.read(STOCK_ADDRESS));
      } finally {
        await game.close();
      }
    });
  let stock = null;
  return async (bytes) => {
    if (!bytes?.length) return null;
    try {
      stock ??= load();
      return changedSheets(bytes, await stock);
    } catch {
      return null;
    }
  };
}
