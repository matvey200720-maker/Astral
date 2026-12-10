/*
 * Выход из стены после полёта «сквозь стены» (выключатель в кадре изнутри; решение ведущей 04.12.2026 по просьбе владельца: в VIP казино
 * из холла двери нет, туда влетают сквозь стену). Пока выключатель включён, полёт стены не держат (`orbit-stage.js`, `collideWalls`).
 * Выключили — глаз не должен остаться в толще стены или в пустоте между оболочками двух помещений.
 *
 * Где глаз: лучи из точки во все стороны (шесть осей и восемь углов куба). В помещении первое, во что бьёт луч, — лицевая сторона
 * стены, пола, потолка или вещи. В стене и между оболочками — изнанка: оболочки помещений GTA односторонние и смотрят внутрь.
 * Изнанок больше четверти попаданий (или почти ничего вокруг) — глаз «в стене». Тогда он идёт шагами вдоль взгляда — сначала вперёд
 * (куда летели), потом назад — до первой точки, где вокруг лицевые стороны и до ближней поверхности не меньше зазора полёта.
 * Не нашлось — запасная точка (где выключатель включали). Глаз в помещении вплотную к стене перед ним — отходит назад на зазор.
 *
 * `probe(origin, direction, far)` — первое попадание луча `{ distance, back }` или `null`: `back` — луч пришёл к поверхности с изнанки
 * (`createWallProbe` — по сеткам кадра). Точки и направления — `THREE.Vector3` в осях сцены.
 */

import * as THREE from "three";

/* Шаг поиска вдоль взгляда и самый дальний шаг в каждую сторону, м. */
export const ESCAPE_STEP = 0.25;
export const ESCAPE_REACH = 6;
/* Дальность луча-пробы, м: пол и потолок любого помещения ближе. */
export const PROBE_FAR = 25;
/*
 * Бюджет поиска свободной точки, мс: до 48 точек по 14 лучей идут в одном кадре по всем сеткам помещения. Дольше — запасная точка, чтобы
 * выключатель не морозил окно на тяжёлом интерьере (обзор 04.12, находка 4).
 */
export const ESCAPE_BUDGET_MS = 150;
const clockNow = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());
/* Меньше попаданий — глаз вне помещений (вокруг пусто). */
const MIN_HITS = 3;

const SQRT3 = Math.sqrt(3);
const DIRECTIONS = Object.freeze([
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
  ...[-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x / SQRT3, y / SQRT3, z / SQRT3]))),
].map((item) => Object.freeze(new THREE.Vector3(...item))));

/**
 * Проба по сеткам кадра: первое попадание луча с любой стороны поверхности. `meshes()` — сетки сейчас (видимые, с одним видимым
 * материалом), `boxOf(mesh)` — её коробка в мире, `skip(hit)` — что луч проходит (створки и стёкла в проёмах). Стороны материалов
 * на время луча — двусторонние, потом прежние (кадр между ними не рисуется). Двусторонний материал изнанки не имеет.
 */
export function createWallProbe({ meshes, boxOf, skip = () => false, ray = new THREE.Raycaster() }) {
  return function probe(origin, direction, far) {
    const reach = new THREE.Box3().setFromPoints([origin, origin.clone().addScaledVector(direction, far)]).expandByScalar(0.05);
    const near = meshes().filter((mesh) => {
      const material = mesh.material;
      return mesh.visible && material && !Array.isArray(material) && material.visible && boxOf(mesh).intersectsBox(reach);
    });
    if (!near.length) return null;
    const sides = new Map();
    for (const mesh of near) {
      if (sides.has(mesh.material)) continue;
      sides.set(mesh.material, mesh.material.side);
      mesh.material.side = THREE.DoubleSide;
    }
    try {
      ray.set(origin, direction);
      ray.near = 0;
      ray.far = far;
      const hit = ray.intersectObjects(near, false).find((found) => !skip(found));
      if (!hit) return null;
      const side = sides.get(hit.object.material);
      if (!hit.face || side === THREE.DoubleSide) return { distance: hit.distance, back: false };
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (hit.object.matrixWorld.determinant() < 0) normal.negate();
      const facing = normal.dot(direction);
      return { distance: hit.distance, back: side === THREE.BackSide ? facing < 0 : facing > 0 };
    } finally {
      for (const [material, side] of sides) material.side = side;
    }
  };
}

/** Что вокруг точки: попадания, изнанки, ближняя поверхность; `stuck` — глаз в стене или вне помещений. */
export function wallState(point, probe, far = PROBE_FAR) {
  let hits = 0;
  let back = 0;
  let nearest = Infinity;
  for (const direction of DIRECTIONS) {
    const hit = probe(point, direction, far);
    if (!hit) continue;
    hits += 1;
    if (hit.back) back += 1;
    nearest = Math.min(nearest, hit.distance);
  }
  return { hits, back, nearest, stuck: hits < MIN_HITS || back * 4 > hits };
}

/**
 * Куда поставить глаз после выключения «сквозь стены»: `null` — он и так в помещении, иначе точка (или `fallback`, если рядом
 * свободного места нет или поиск дольше `budget` мс). `look` — направление взгляда (длина любая), `gap` — зазор полёта до стены,
 * `now` — часы в мс (тесты подставляют свои).
 */
export function escapeWall({
  at,
  look,
  probe,
  gap = 0,
  fallback = null,
  step = ESCAPE_STEP,
  reach = ESCAPE_REACH,
  budget = ESCAPE_BUDGET_MS,
  now = clockNow,
}) {
  const started = now();
  const ahead = look && look.lengthSq() > 1e-8 ? look.clone().normalize() : null;
  if (!wallState(at, probe).stuck) {
    /* Глаз в помещении, но стена перед ним ближе зазора полёта (стенд 11d: 2 см) — камера срезает её ближней плоскостью (0,05 м) и смотрит
       сквозь, как из стены. Отходит назад от неё на зазор, если там не стена; стена сбоку или позади кадр не режет — глаз стоит. */
    if (!ahead || !(gap > 0)) return null;
    const front = probe(at, ahead, gap);
    if (!front || front.distance >= gap) return null;
    const back = at.clone().addScaledVector(ahead, front.distance - gap);
    return wallState(back, probe).stuck ? null : back;
  }
  if (ahead) {
    for (const sign of [1, -1]) {
      for (let distance = step; distance <= reach + 1e-6; distance += step) {
        if (now() - started > budget) return fallback ? fallback.clone() : null;
        const candidate = at.clone().addScaledVector(ahead, sign * distance);
        const state = wallState(candidate, probe);
        if (!state.stuck && state.nearest >= gap) return candidate;
      }
    }
  }
  return fallback ? fallback.clone() : null;
}
