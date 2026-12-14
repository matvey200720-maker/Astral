/*
 * Какой слой «Большой карты» редукса несёт работу автора (STRUGGLE REDUX v1, 14.12.2026).
 *
 * Карта паузы в игре — два слоя: растр `minimap_sea_<ряд>_<колонка>.ytd` и вектор `minimap.rpf` (`minimap_X_Y.ydd`), вектор сверху.
 * Печь для части редукса с непустыми плитками растра рисовала только растр (GODMODE, 12.11: подписи автора были в растре, «она прям
 * чёрная»). У STRUGGLE растр — тёмный остров с дорогами, а все подписи ролика (ПАЛЕТО, ВАЙНВУД, КОНТЫ, СТРОЙКА БИЗВАР, ВЗП МЕКСЫ) —
 * белые треугольники вектора: 331 014 из 489 482, плюс красные обводки зон. Обложка выходила без подписей — не «один к одному».
 *
 * Подписи на векторе — светлые треугольники (буквы карты радара в игре не рисуются, вектор игры — заливки земли и дорог тёмных
 * тонов). Слоем автора считается вектор, где светлых треугольников не меньше `LABEL_TRIANGLES`.
 */

import * as drawableLib from "@modovik/rage-drawable";
import { inflateRawNode } from "@modovik/rpf7/node";
import * as vectorMap from "@modovik/vector-map";

/* Буквы — десятки треугольников; одна подпись района — сотни. 20 000 — много подписей, а не случайная светлая заливка. */
export const LABEL_TRIANGLES = 20_000;
/* Светлый: яркость от 0,85 (белый #ffffff и близкие). */
const LIGHT = 0.85;

const lightness = (color) => {
  const hex = String(color || "").replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return 0;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Светлые треугольники геометрии (`parsePackGeometry`): `groups[].color`, `positions` по 6 чисел на треугольник. */
export function lightTriangles(geometry) {
  let count = 0;
  for (const group of geometry?.groups || []) if (lightness(group.color) >= LIGHT && (group.alpha ?? 1) >= 0.5) count += group.positions.length / 6;
  return count;
}

/** Светлые треугольники плиток вектора `[{ name, bytes }]` (`minimap_X_Y.ydd`). */
export function tileLightTriangles(tiles) {
  if (!tiles?.length) return 0;
  return lightTriangles(vectorMap.parsePackGeometry(tiles, { readDrawable: drawableLib.readDrawable, inflateRaw: inflateRawNode }));
}

/** Несёт ли вектор подписи автора. */
export const vectorCarriesLabels = (count) => count >= LABEL_TRIANGLES;
