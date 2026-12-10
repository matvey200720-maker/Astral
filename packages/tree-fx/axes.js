/*
 * Оси читалки моделей и оси игры — одни на крону, ствол и кадр деревьев.
 *
 * `readDrawable` из `@modovik/rage-drawable` отдаёт вершины в осях glTF
 * (Y вверх). В осях игры (Z вверх — так лежат рамки и точки расширений в
 * `.ytyp`): x = x, y = −z, высота z = y. Кадр на three.js — те же оси, что у
 * читалки, поэтому точки из описи в него переводятся обратно (`viewAxes`).
 */

/** Вершина читалки (`positions`, смещение `at`) в осях игры: `[x, y, z]`. */
export const gameAxes = (positions, at) => [
  positions[at],
  -positions[at + 2],
  positions[at + 1],
];

/** Все вершины сетки читалки в осях игры — новым массивом. */
export function gamePositions(positions) {
  const out = new Float32Array(positions.length);
  for (let at = 0; at + 2 < positions.length; at += 3) {
    out[at] = positions[at];
    out[at + 1] = -positions[at + 2];
    out[at + 2] = positions[at + 1];
  }
  return out;
}

/** Точка игры `[x, y, z]` в оси читалки и кадра (Y вверх). */
export const viewAxes = ([x, y, z]) => [x, z, -y];
