/*
 * «Интерьеры серверов»: лист с эффектом цвета в кадре — тем же расчётом, что у установки (`stripPixels`): полоса из 64 цветов эффекта вдоль
 * развёртки листа (вдоль — по u, поперёк — по v, снизу вверх — по 1 − v), каждый тексель берёт тон из таблицы своей яркости. У линии на лист
 * ложится шесть периодов, поле ширины установка не читает. Прозрачность листа не трогается. Равенство байт держит тест.
 */

import {
  colourEffectAt,
  normalizeColourEffect,
} from "@modovik/climb-contract/recolor/colour-effects";
import { tintPixel, tintTarget } from "@modovik/climb-contract/recolor/colour";

const STEPS = 64;
const LEVELS = 1024;
const LINE_PERIODS = 6;
/* Таблица тона на цвет считается долго, а цвета эффекта повторяются; протяжка сдвига радуги плодит новые — кэш чистится целиком. */
const TABLES_LIMIT = 2048;
const tables = new Map();

const hexOf = (bytes) =>
  `#${bytes.map((value) => value.toString(16).padStart(2, "0")).join("")}`;

function toneTable(colour) {
  const found = tables.get(colour);
  if (found) return found;
  const target = tintTarget(colour);
  const options = { ref: 0.5, brightness: 1, strength: 1, lift: 0 };
  const table = new Uint8ClampedArray(LEVELS * 3);
  for (let step = 0; step < LEVELS; step += 1) {
    const grey = step / (LEVELS - 1);
    const [r, g, b] = tintPixel(grey, grey, grey, target, options);
    table[step * 3] = r * 255;
    table[step * 3 + 1] = g * 255;
    table[step * 3 + 2] = b * 255;
  }
  if (tables.size >= TABLES_LIMIT) tables.clear();
  tables.set(colour, table);
  return table;
}

/** Новые пиксели листа `rgba` (ширина × высота × 4) с эффектом `look`; исходные не меняются. */
export function paintSheetEffect(rgba, width, height, look) {
  const effect = normalizeColourEffect(look);
  const strip = Array.from({ length: STEPS }, (_, index) =>
    toneTable(hexOf(colourEffectAt(effect, index / (STEPS - 1)))),
  );
  const tableAt = (t) => {
    const period = effect.mode === "line" ? (t * LINE_PERIODS) % 1 : t;
    return strip[Math.min(STEPS - 1, Math.round(period * (STEPS - 1)))];
  };
  /* Доля зависит только от столбца (вдоль) или только от строки (поперёк и снизу вверх) — таблица берётся раз на них. */
  const across = effect.direction === "across";
  const upwards = effect.direction === "height";
  const columns =
    across || upwards
      ? null
      : Array.from({ length: width }, (_, x) => tableAt((x + 0.5) / width));
  const out = new Uint8ClampedArray(rgba);
  for (let y = 0; y < height; y += 1) {
    const row = across
      ? tableAt((y + 0.5) / height)
      : upwards
        ? tableAt(1 - (y + 0.5) / height)
        : null;
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const table = row || columns[x];
      const luma =
        (0.2126 * rgba[at] + 0.7152 * rgba[at + 1] + 0.0722 * rgba[at + 2]) /
        255;
      const step =
        Math.min(LEVELS - 1, Math.round(Math.min(1, luma) * (LEVELS - 1))) * 3;
      out[at] = table[step];
      out[at + 1] = table[step + 1];
      out[at + 2] = table[step + 2];
    }
  }
  return out;
}
