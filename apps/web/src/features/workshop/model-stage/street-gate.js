/*
 * Когда улице за проёмами быть в кадре (прототип 02.12.2026, `server-interiors-street.js`): пока какой-то проём наружу виден камере (или камера стоит в нём
 * или рядом). Остальное время улицу не рисуем: её буферы и листы видеокарте не нужны, а кадр при ×4 не держит сотни тысяч треугольников. Чистый модуль:
 * порталы — ответ сцены (`{ room, corners: [[x, y, z], …] }` в осях сцены), вид — по матрицам камеры three (`updateMatrixWorld` вызывает хозяин).
 */

import { Vector3, Vector4 } from "three";

/* Камера в самом проёме или у него: проём за плечом шире, чем на экране. */
const CLOSE = 0.8;
const NEAR_W = 0.05;

export function createStreetGate(portals) {
  const gates = (portals || [])
    .map((portal) => portal?.corners || [])
    .filter((corners) => corners.length >= 3)
    .map((corners) => ({
      points: corners.map(([x, y, z]) => new Vector4(x, y, z, 1)),
      low: [0, 1, 2].map((k) => Math.min(...corners.map((corner) => corner[k])) - CLOSE),
      high: [0, 1, 2].map((k) => Math.max(...corners.map((corner) => corner[k])) + CLOSE),
    }));
  const clip = new Vector4();
  const eye = new Vector3();

  /* Проём на экране: многоугольник режется по ближней плоскости, прямоугольник его вершин пересекается с экраном. Весь позади — не виден. */
  const onScreen = (matrix, points) => {
    const corners = points.map((point) => clip.copy(point).applyMatrix4(matrix).clone());
    const out = [Infinity, Infinity, -Infinity, -Infinity];
    let kept = 0;
    const take = (v) => {
      kept += 1;
      const x = v.x / v.w;
      const y = v.y / v.w;
      out[0] = Math.min(out[0], x);
      out[1] = Math.min(out[1], y);
      out[2] = Math.max(out[2], x);
      out[3] = Math.max(out[3], y);
    };
    for (let k = 0; k < corners.length; k += 1) {
      const a = corners[k];
      const b = corners[(k + 1) % corners.length];
      if (a.w >= NEAR_W) take(a);
      if (a.w >= NEAR_W !== b.w >= NEAR_W) take(new Vector4().lerpVectors(a, b, (NEAR_W - a.w) / (b.w - a.w)));
    }
    return kept > 0 && Math.max(out[0], -1) < Math.min(out[2], 1) && Math.max(out[1], -1) < Math.min(out[3], 1);
  };

  return {
    /** Видна ли камере хоть одна дверь или окно наружу. Матрицы камеры должны быть свежими. */
    visible(camera) {
      if (!gates.length) return false;
      eye.copy(camera.position);
      const matrix = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
      return gates.some(({ points, low, high }) => {
        if ([eye.x, eye.y, eye.z].every((value, k) => value >= low[k] && value <= high[k])) return true;
        return onScreen(matrix, points);
      });
    },
  };
}

/**
 * Ворота под текущие порталы кадра: те же порталы — те же ворота, другие — новые. Первые ворота строятся всегда, и без порталов (`null`):
 * пустые ворота улицу не показывают. Прежде кадр сравнивал порталы с начальной меткой `null` и у сцены без проёмов наружу (общая сцена казино)
 * ворот не строил вовсе — каждая отрисовка с пришедшей улицей падала на `visible` (проба 9, 04.12).
 */
export function streetGateFor(previous, portals) {
  const of = portals || null;
  if (previous && previous.of === of) return previous;
  return { of, gate: createStreetGate(of) };
}
