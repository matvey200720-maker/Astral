/*
 * Откуда сыплется листва: точки кроны по самой модели дерева.
 *
 * Листья — это треугольники материалов листвы (`leaf-materials.js`): древесные
 * шейдеры и вырез по прозрачности; кора и теневая сетка в счёт не идут.
 * По ним считаются середина кроны, её ширина и высота низа; точек — от одной
 * (пальма, молодое дерево) до четырёх (раскидистая крона). Вес — площадь
 * треугольника: густота вершин у одной ветки середину не тянет.
 *
 * Вход — сетки `readDrawable` из `@modovik/rage-drawable`: `{ positions,
 * indices, material }`. Читалка отдаёт вершины в осях glTF (Y вверх):
 * x игры = x, y игры = −z, высота = y (`axes.js`). Выход — в осях игры
 * (Z вверх): так же, как точки расширений в `.ytyp`. Файлов функция не читает.
 */

import { gameAxes } from "./axes.js";
import { isLeafMaterial } from "./leaf-materials.js";

/* Меньше этого (м² листвы) крона не считается: голое или сухое дерево. */
export const MIN_LEAF_AREA = 0.4;
export const MAX_CROWN_POINTS = 4;
/* Высота точки внутри кроны: доля от низа листвы к верху. */
const SPAWN_HEIGHT = 0.3;
/* Доля листвы, которую обязан захватить сектор, чтобы получить свою точку. */
const SECTOR_SHARE = 0.1;
/* Ширина кроны (м), с которой точек две и с которой четыре. */
const TWO_POINTS_FROM = 1.8;
const FOUR_POINTS_FROM = 3.2;

const round = (value) => Math.round(value * 1000) / 1000;

/** Листовая ли сетка. */
export const isLeafMesh = (mesh) => isLeafMaterial(mesh?.material);

/* Треугольники листвы в осях игры: площадь и середина. */
export function leafTriangles(meshes, isLeaf = isLeafMesh) {
  const triangles = [];
  for (const mesh of meshes || []) {
    if (!isLeaf(mesh)) continue;
    const { positions, indices } = mesh;
    for (let at = 0; at + 2 < indices.length; at += 3) {
      const [a, b, c] = [0, 1, 2].map((corner) =>
        gameAxes(positions, indices[at + corner] * 3),
      );
      const [ux, uy, uz] = [0, 1, 2].map((axis) => b[axis] - a[axis]);
      const [vx, vy, vz] = [0, 1, 2].map((axis) => c[axis] - a[axis]);
      const area =
        Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      if (!(area > 0)) continue;
      const [x, y, z] = [0, 1, 2].map(
        (axis) => (a[axis] + b[axis] + c[axis]) / 3,
      );
      triangles.push({ area, x, y, z });
    }
  }
  return triangles;
}

const areaOf = (triangles) =>
  triangles.reduce((sum, item) => sum + item.area, 0);

const mean = (triangles, key, total = areaOf(triangles)) =>
  triangles.reduce((sum, item) => sum + item[key] * item.area, 0) / total;

/* Значение, ниже которого лежит `share` площади листвы. */
function percentile(triangles, value, share) {
  const sorted = triangles
    .map((item) => [value(item), item.area])
    .sort((a, b) => a[0] - b[0]);
  const goal = areaOf(triangles) * share;
  let seen = 0;
  for (const [at, area] of sorted) {
    seen += area;
    if (seen >= goal) return at;
  }
  return sorted.at(-1)[0];
}

/* Угол длинной оси кроны в плане: у вытянутой кроны точки встают вдоль неё. */
function mainAxis(triangles, cx, cy) {
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const { x, y, area } of triangles) {
    xx += (x - cx) ** 2 * area;
    yy += (y - cy) ** 2 * area;
    xy += (x - cx) * (y - cy) * area;
  }
  return Math.atan2(2 * xy, xx - yy) / 2;
}

const spawnPoint = (triangles, total = areaOf(triangles)) => {
  const low = percentile(triangles, (item) => item.z, 0.1);
  const high = percentile(triangles, (item) => item.z, 0.9);
  return [
    round(mean(triangles, "x", total)),
    round(mean(triangles, "y", total)),
    round(low + (high - low) * SPAWN_HEIGHT),
  ];
};

/**
 * Крона модели: `{ points, radius, spread, bottom, top }` или `null`, если
 * листвы нет. `radius` — полуширина всей кроны, `spread` — полуширина области
 * у одной точки (по ней выбирается класс клона), метры.
 */
export function crownOf(meshes, { isLeaf = isLeafMesh } = {}) {
  return crownOfTriangles(leafTriangles(meshes, isLeaf));
}

/**
 * То же по готовым кускам листвы `{ x, y, z, area }` в осях игры — так опись
 * пересчитывает кроны по ячейкам листвы, не читая модели заново.
 */
export function crownOfTriangles(triangles) {
  const total = areaOf(triangles);
  if (!(total >= MIN_LEAF_AREA)) return null;
  const cx = mean(triangles, "x", total);
  const cy = mean(triangles, "y", total);
  const radius = percentile(
    triangles,
    (item) => Math.hypot(item.x - cx, item.y - cy),
    0.85,
  );
  const wanted =
    radius >= FOUR_POINTS_FROM
      ? MAX_CROWN_POINTS
      : radius >= TWO_POINTS_FROM
        ? 2
        : 1;

  let points = [];
  if (wanted > 1) {
    const turn = (Math.PI * 2) / wanted;
    const start = mainAxis(triangles, cx, cy) - turn / 2;
    const sectors = Array.from({ length: wanted }, () => []);
    for (const item of triangles) {
      const angle =
        (((Math.atan2(item.y - cy, item.x - cx) - start) % (Math.PI * 2)) +
          Math.PI * 2) %
        (Math.PI * 2);
      sectors[Math.min(wanted - 1, Math.floor(angle / turn))].push(item);
    }
    points = sectors
      .filter((list) => list.length && areaOf(list) >= total * SECTOR_SHARE)
      .map((list) => spawnPoint(list));
  }
  if (points.length < 2) points = [spawnPoint(triangles, total)];
  const spread =
    points.length === 1 ? radius : radius * (points.length === 2 ? 0.65 : 0.55);
  return {
    points,
    radius: round(radius),
    spread: round(spread),
    bottom: round(percentile(triangles, (item) => item.z, 0.05)),
    top: round(percentile(triangles, (item) => item.z, 0.95)),
  };
}
