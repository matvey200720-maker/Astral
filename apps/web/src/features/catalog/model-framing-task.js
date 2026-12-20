/*
 * Задачи кадра модели простыми числами: их считает поток (`model-framing-worker.js`), а без потока — окно тем же кодом. Ответ без
 * `THREE.Box3` и `Vector3`, чтобы пройти `postMessage`.
 */

import { fitRotating, robustBounds } from "./model-framing.js";

const triple = (vector) => [vector.x, vector.y, vector.z];

/** Робастные границы точек: `{ min, max, center }` (массивы из трёх чисел) или `null` у пустой модели. */
export function framingBounds(points) {
  const bounds = robustBounds(points);
  if (!bounds) return null;
  return {
    min: triple(bounds.box.min),
    max: triple(bounds.box.max),
    center: triple(bounds.center),
  };
}

/** Камера вращающейся витрины по точкам вокруг начала координат (`fitRotating`): `{ distance, targetY }`. */
export function framingFit(points, options = {}) {
  const { distance, targetY } = fitRotating(points, options);
  return { distance, targetY };
}
