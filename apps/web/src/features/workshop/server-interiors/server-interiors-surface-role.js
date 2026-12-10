/*
 * «Пол», «Потолок», «Стена» по грани под курсором у склеенных моделей (потолок, балки и кирпич одной моделью): у такой вещи нет своего
 * человеческого имени, а то, во что щёлкнули, называется по месту. Чистая функция без React и three. Оси сцены — вверх Z.
 */

import { lineIsClear } from "../items-panel/items-focus.js";

/* Грани, считающиеся той же плоскостью: почти та же нормаль и не дальше этого от плоскости щелчка (м). */
const SAME_NORMAL = 0.95;
const SAME_PLANE = 0.15;
/* Меньше — не «пол» и не «стена», а чья-то крышка, полка или бок шкафа (м², м). */
const FLAT_AREA = 2;
const WALL_AREA = 3;
const WALL_HEIGHT = 1.8;
/* Под полом ничего нет на таком отрезке ниже: у столешницы там настоящий пол (м). */
const BELOW = [0.3, 2.5];

/* Нормаль (не единичная: длина — две площади) и центр треугольника, без новых массивов — по всей сетке идёт на щелчке. */
function measure(mesh, face, out) {
  const { indices, positions: p } = mesh;
  const a = indices[face * 3] * 3;
  const b = indices[face * 3 + 1] * 3;
  const c = indices[face * 3 + 2] * 3;
  const ux = p[b] - p[a];
  const uy = p[b + 1] - p[a + 1];
  const uz = p[b + 2] - p[a + 2];
  const vx = p[c] - p[a];
  const vy = p[c + 1] - p[a + 1];
  const vz = p[c + 2] - p[a + 2];
  out.nx = uy * vz - uz * vy;
  out.ny = uz * vx - ux * vz;
  out.nz = ux * vy - uy * vx;
  out.length = Math.sqrt(out.nx * out.nx + out.ny * out.ny + out.nz * out.nz);
  out.cx = (p[a] + p[b] + p[c]) / 3;
  out.cy = (p[a + 1] + p[b + 1] + p[c + 1]) / 3;
  out.cz = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
  out.low = Math.min(p[a + 2], p[b + 2], p[c + 2]);
  out.high = Math.max(p[a + 2], p[b + 2], p[c + 2]);
  return out;
}

/* Треугольники той же плоскости, что и грань `face`: нормаль, центр грани, площадь и высота (по Z). */
function planeOf(mesh, face) {
  const base = measure(mesh, face, {});
  if (!(base.length > 0)) return null;
  const normal = [base.nx / base.length, base.ny / base.length, base.nz / base.length];
  const one = {};
  let area = 0;
  let low = Infinity;
  let high = -Infinity;
  for (let at = 0; at * 3 + 2 < mesh.indices.length; at += 1) {
    measure(mesh, at, one);
    if (!(one.length > 0)) continue;
    if ((one.nx * normal[0] + one.ny * normal[1] + one.nz * normal[2]) / one.length < SAME_NORMAL) continue;
    if (Math.abs((one.cx - base.cx) * normal[0] + (one.cy - base.cy) * normal[1] + (one.cz - base.cz) * normal[2]) > SAME_PLANE) continue;
    area += one.length / 2;
    low = Math.min(low, one.low);
    high = Math.max(high, one.high);
  }
  return { normal, centre: [base.cx, base.cy, base.cz], area, height: high - low };
}

/**
 * `asset` — сцена кадра, `meshIndex`, `face` — сетка и треугольник под курсором, `point` — точка щелчка (по умолчанию центр грани).
 * Ответ: `"Пол"`, `"Потолок"`, `"Стена"` или `""`, если по этой поверхности так сказать нельзя.
 */
export function surfaceRole(asset, { meshIndex, face, point = null } = {}) {
  const mesh = asset?.meshes?.[meshIndex];
  if (!mesh || !Number.isInteger(face) || face * 3 + 2 >= mesh.indices.length) return "";
  const plane = planeOf(mesh, face);
  if (!plane) return "";
  /* Обход вершин у моделей бывает любым: в какую сторону смотрит грань, говорят нормали вершин. */
  const stored = mesh.normals ? [0, 1, 2].map((axis) => [0, 1, 2].reduce((sum, k) => sum + mesh.normals[mesh.indices[face * 3 + k] * 3 + axis], 0)) : null;
  const sign = stored && stored[0] * plane.normal[0] + stored[1] * plane.normal[1] + stored[2] * plane.normal[2] < 0 ? -1 : 1;
  const up = plane.normal[2] * sign;
  if (up < -0.7) return plane.area >= FLAT_AREA ? "Потолок" : "";
  if (up > 0.7) {
    if (plane.area < FLAT_AREA) return "";
    const from = point || plane.centre;
    const under = (drop) => [from[0], from[1], from[2] - drop];
    return lineIsClear(asset, under(BELOW[0]), under(BELOW[1]), null) ? "Пол" : "";
  }
  return Math.abs(up) < 0.3 && plane.area >= WALL_AREA && plane.height >= WALL_HEIGHT ? "Стена" : "";
}
