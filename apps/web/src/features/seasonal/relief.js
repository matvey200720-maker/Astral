// Фактура снега на шапках по контуру (27.11, слово владельца: «у него была текстурка поинтереснее, покрасивее»): форма шапки —
// векторная (`snow-cap-shape.js`), заливка — настоящие пиксели растра v4. Плитки собраны из `mid-0..5.webp` (716770dc8) скриптом
// `scripts/seasonal/gen-snow-v4-tiles.mjs`: `snow-body-N` — плотное белое тело с мелким зерном и серо-голубыми гранями (240 × 48
// css px), `snow-under-N` — голубая изнанка (240 × 16 css px). Масштаб 1:1 к v4, плитку не тянем; по длине она идёт плиткой, у
// каждой шапки свой номер плиток и сдвиг от зерна блока, поэтому двух одинаковых шапок нет.
import body0 from "./sprites/snow-body-0.webp";
import body1 from "./sprites/snow-body-1.webp";
import body2 from "./sprites/snow-body-2.webp";
import body3 from "./sprites/snow-body-3.webp";
import body4 from "./sprites/snow-body-4.webp";
import body5 from "./sprites/snow-body-5.webp";
import under0 from "./sprites/snow-under-0.webp";
import under1 from "./sprites/snow-under-1.webp";
import under2 from "./sprites/snow-under-2.webp";
import under3 from "./sprites/snow-under-3.webp";
import under4 from "./sprites/snow-under-4.webp";
import under5 from "./sprites/snow-under-5.webp";

export const BODIES = [body0, body1, body2, body3, body4, body5];
export const UNDERS = [under0, under1, under2, under3, under4, under5];
export const TILE_W = 240;
export const BODY_H = 48;
export const UNDER_H = 16;

/**
 * Какие плитки и как лежат у шапки: `seed` — число от зерна блока. Тело и изнанка берутся из разных плиток и сдвинуты по-своему,
 * чтобы зерно изнанки не повторяло зерно тела.
 */
export function reliefOf(seed) {
  return {
    body: BODIES[seed % BODIES.length],
    under: UNDERS[(seed >>> 3) % UNDERS.length],
    bodyShift: -(((seed >>> 4) % 1000) / 1000) * TILE_W,
    underShift: -(((seed >>> 9) % 1000) / 1000) * TILE_W,
    width: TILE_W,
    bodyHeight: BODY_H,
    underHeight: UNDER_H,
  };
}
