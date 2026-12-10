/*
 * Ствол и крона дерева по самой модели — одним местом для установщика и кадра.
 *
 * Модель — разбор окна (`readDrawable`: сетки в осях читалки, Y вверх, и их
 * материалы). Кора, твёрдое и листва выбираются правилами `bark.js` и
 * `leaf-materials.js`, дальше `findTrunks` строит оси стволов (по коре), а
 * препятствиями для провода служит всё твёрдое: кора, ветки-карточки без
 * выреза, «юбки» пальм. `findCrown` строит оболочку кроны. Без node: тот же код
 * работает в потоке окна. Треугольники между главным потоком и потоком расчёта
 * ходят плоскими массивами (`packTriangles`).
 */

import { barkMeshes, gameTriangles, hardMeshes, materialOf } from "./bark.js";
import { findCrown } from "./crown-wrap.js";
import { isLeafMaterial } from "./leaf-materials.js";
import { findTrunks } from "./trunk-axis.js";

/** Треугольники модели в осях игры: `{ bark, leaves, hard }` — `[[a, b, c], …]`; `hard` — всё твёрдое, кора тоже. */
export function treeTriangles(drawable) {
  const bark = gameTriangles(barkMeshes(drawable));
  const leaves = gameTriangles(
    (drawable?.meshes || []).filter((mesh) =>
      isLeafMaterial(materialOf(drawable, mesh)),
    ),
  );
  const hard = gameTriangles(hardMeshes(drawable));
  return { bark, leaves, hard };
}

/** Стволы и крона по треугольникам: `{ trunks, crown }` (`crown` — `null`, если листвы мало). */
export function treeAxes({ bark = [], leaves = [], hard = [] } = {}) {
  return {
    trunks: bark.length ? findTrunks(bark, { obstacles: hard }) : [],
    crown: leaves.length ? findCrown(leaves) : null,
  };
}

/** Ствол и крона по модели: `{ trunks, crown, bark, leaves, hard }` (числа — сколько треугольников). */
export function treeGeometry(drawable) {
  const triangles = treeTriangles(drawable);
  return {
    ...treeAxes(triangles),
    bark: triangles.bark.length,
    leaves: triangles.leaves.length,
    hard: triangles.hard.length,
  };
}

/** Треугольники → плоский `Float32Array` (по девять чисел на треугольник): так их отдают потоку. */
export function packTriangles(triangles) {
  const flat = new Float32Array(triangles.length * 9);
  triangles.forEach((triangle, index) =>
    triangle.forEach((point, corner) => {
      flat[index * 9 + corner * 3] = point[0];
      flat[index * 9 + corner * 3 + 1] = point[1];
      flat[index * 9 + corner * 3 + 2] = point[2];
    }),
  );
  return flat;
}

/** Обратно: плоский массив → `[[a, b, c], …]`. */
export function unpackTriangles(flat) {
  const triangles = [];
  for (let at = 0; at + 8 < flat.length; at += 9)
    triangles.push([
      [flat[at], flat[at + 1], flat[at + 2]],
      [flat[at + 3], flat[at + 4], flat[at + 5]],
      [flat[at + 6], flat[at + 7], flat[at + 8]],
    ]);
  return triangles;
}
