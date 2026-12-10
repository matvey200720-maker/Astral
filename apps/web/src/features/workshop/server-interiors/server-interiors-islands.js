/*
 * «Интерьеры серверов»: места картинки на листе — «острова развёртки» (`sheets[лист].islands` договора). Считаются из сеток сцены, что рисуют лист
 * (`uvIslands` договора, тот же разбор, что у арены), выбираются щелчком в кадре по точке развёртки. Чистые функции: счёт — в потоке.
 */

import { uvIslands } from "@modovik/climb-contract/recolor/arena-slots";

const LIMIT = 64;
/* Запас развёртки за краем листа, что ещё не повтор (тот же, что у разбора). */
const EDGE = 0.02;
const SAME = 0.001;

const isWhole = (rect) =>
  rect[0] <= EDGE &&
  rect[1] <= EDGE &&
  rect[2] >= 1 - EDGE &&
  rect[3] >= 1 - EDGE;

/* Развёртка какой-то из сеток шире листа: лист на ней повторяется плиткой. */
const repeats = (mesh) => {
  for (let axis = 0; axis < 2; axis += 1) {
    let low = Infinity;
    let high = -Infinity;
    for (let at = axis; at < (mesh.uvs?.length || 0); at += 2) {
      low = Math.min(low, mesh.uvs[at]);
      high = Math.max(high, mesh.uvs[at]);
    }
    if (high - low > 1 + EDGE) return true;
  }
  return false;
};

/** `{ islands, tiled }` по сеткам листа: места крупными первыми, не больше 64; `tiled` — лист повторяется плиткой, и место одно: весь лист. */
export function islandsOfMeshes(meshes) {
  const islands = uvIslands(meshes).slice(0, LIMIT);
  const tiled =
    islands.length === 1 && isWhole(islands[0].rect) && meshes.some(repeats);
  return { islands, tiled };
}

/* Точка за краем листа берётся из повтора, как её берёт игра. */
const wrapped = (value) =>
  value < -EDGE || value > 1 + EDGE ? value - Math.floor(value) : value;

/** Номер места под точкой развёртки `uv` (самое маленькое из накрывающих) или `-1`. */
export function islandAt(islands, uv) {
  const u = wrapped(uv[0]);
  const v = wrapped(uv[1]);
  let best = -1;
  let area = Infinity;
  islands.forEach(({ rect }, index) => {
    if (u < rect[0] || u > rect[2] || v < rect[1] || v > rect[3]) return;
    const size = (rect[2] - rect[0]) * (rect[3] - rect[1]);
    if (size < area) {
      best = index;
      area = size;
    }
  });
  return best;
}

export const sameIsland = (a, b) =>
  a.rect.every((value, at) => Math.abs(value - b.rect[at]) <= SAME);

/** Выбранные места после щелчка по `island`: отмеченное снимается, новое добавляется, пока их меньше 64. */
export function toggleIsland(chosen = [], island) {
  const rest = chosen.filter((one) => !sameIsland(one, island));
  if (rest.length < chosen.length) return rest;
  return chosen.length < LIMIT ? [...chosen, island] : chosen;
}
