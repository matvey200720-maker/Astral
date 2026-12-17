// Пустой лист: рисует ли текстура частицы хоть одну видимую точку. Одно правило на всех, кто судит о листах ядра эффектов.
// Берут прямым путём (`@modovik/dds/blank`, рядом `@modovik/dds/same-drawing`): `index.js` пакета грузит старт лаунчера, там суждения о листах не нужны.

import { levelBytes } from "./header.js";
import { decodeTexture } from "./index.js";

/* Точка видна, когда у неё есть и альфа, и цвет. Порог — тот же, что у кадра попадания печи (`cover-stage.js: sheetDrawsSomething`): сборщик части и
   обложка обязаны отвечать одинаково. */
const VISIBLE = 8;
/* Высота полосы за один разбор: видимый лист узнаётся по первой же полосе, целиком раскладывается только пустой. */
const STRIP = 64;

function stripDraws(rgba) {
  for (let at = 0; at < rgba.length; at += 4)
    if (rgba[at + 3] > VISIBLE && (rgba[at] > VISIBLE || rgba[at + 1] > VISIBLE || rgba[at + 2] > VISIBLE)) return true;
  return false;
}

/**
 * Автор гасит частицу двумя способами: сжимает лист до точки 4×4 или обнуляет его в прежнем размере. Оба — одно и то же: на верхнем уровне нет ни одной
 * видимой точки. `sheet` — `{ format, width, height, payload }` (`readYptTextures`). Нет точек совсем — пустой; формат, который не разобрать, считается
 * видимым: своей неудачей чужой эффект не гасим.
 */
export function drawsNothing(sheet) {
  const { format, width, height, payload } = sheet || {};
  if (!format || !payload?.length) return true;
  try {
    let offset = 0;
    for (let top = 0; top < height; top += STRIP) {
      const rows = Math.min(STRIP, height - top);
      const size = levelBytes(format, width, rows);
      if (stripDraws(decodeTexture(format, payload.subarray(offset, offset + size), width, rows))) return false;
      offset += size;
    }
    return true;
  } catch {
    return false;
  }
}
