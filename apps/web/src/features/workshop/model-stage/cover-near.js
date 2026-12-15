/**
 * Ближняя плоскость камеры кадра обложки (14.12.2026, «Кино»: белая полоса штатных облаков поверх полотна автора).
 * Шаг 24-битной глубины растёт с квадратом расстояния: на ~100 м при near 0,05 он 1,2 см, и сдвиг наклейки (`polygonOffset`)
 * перекрывает зазор 1,4–6,3 см между штатной наклейкой и стоящей перед ней моделью автора. Плоскость идёт от сцены, но не дальше
 * половины расстояния до ближайшей видимой сетки (и пола): земля под низкой камерой и ближний край постройки не срезаются.
 * Включается только кадром обложки сцены из мода (`coverDepth` снимка); живая мастерская, стрелок, арена и HUD остаются на 0,05.
 */
export const COVER_NEAR_SHARE = 0.02;
export const COVER_NEAR_MIN = 0.05;
export const COVER_NEAR_MAX = 2;
/** Какая доля расстояния до ближайшей сетки отдана плоскости: сетку она не касается и на половине пути. */
export const COVER_NEAR_CLEARANCE = 0.5;

/**
 * Сдвиг наклеек в кадре обложки. Штатный `polygonOffset` наклейки (-1 на наклон, -2 шага) добавляет к глубине наклон поверхности × 1: на камере в 70 м пиксель — 5 см,
 * и сдвиг на косой стене выходит за 5 см — больше зазора 1,4–6,3 см между штатной наклейкой и полотном автора перед ней (проба «Кино» 14.12.2026: ближняя плоскость
 * 0,89 м кадр не изменила, значит, дело не в шаге глубины, а в наклонной части). Наклон в обложке — доля 0,1, шаг один: наклейка, что лежит на своей стене, по-прежнему выигрывает.
 */
export const COVER_DECAL_OFFSET = Object.freeze({ factor: -0.1, units: -1 });

/** Расстояние от точки до коробки `{ min, max }` (0 — точка внутри). */
export function distanceToBox(point, box) {
  let sum = 0;
  for (let axis = 0; axis < 3; axis += 1) {
    const over = Math.max(box.min[axis] - point[axis], 0, point[axis] - box.max[axis]);
    sum += over * over;
  }
  return Math.sqrt(sum);
}

const clampNear = (value) => Math.min(COVER_NEAR_MAX, Math.max(COVER_NEAR_MIN, value));

/** Ближняя плоскость по расстоянию до ближней точки рамки сцены: 2 % расстояния, в пределах [0,05; 2]. */
export function coverNear(distance) {
  const value = Number(distance);
  if (!Number.isFinite(value) || value <= 0) return COVER_NEAR_MIN;
  return clampNear(value * COVER_NEAR_SHARE);
}

/**
 * Полная ближняя плоскость: `min(2 % расстояния до рамки, 0,5 × расстояние до ближайшей коробки видимой сетки)` в [0,05; 2].
 * `eye` — [x, y, z], `frameBox` — рамка кадра, `boxes` — мировые коробки видимых сеток (по каждой, не объединённые),
 * `floorZ` — высота пола, если он нарисован (иначе `null`).
 */
export function coverNearFor(eye, frameBox, boxes = [], floorZ = null) {
  return coverNearDetails(eye, frameBox, boxes, floorZ).near;
}

/** То же с расчётом: `{ near, frame, mesh, height }` — расстояние до рамки, до ближайшей сетки (`null`, если сеток нет) и высота над полом (`null`, если пола нет). */
export function coverNearDetails(eye, frameBox, boxes = [], floorZ = null) {
  const frame = distanceToBox(eye, frameBox);
  const height = Number.isFinite(floorZ) && eye[2] > floorZ ? eye[2] - floorZ : null;
  let nearest = Infinity;
  for (const box of boxes) {
    const distance = distanceToBox(eye, box);
    if (distance < nearest) nearest = distance;
    if (nearest <= 0) break;
  }
  const mesh = Number.isFinite(nearest) ? nearest : null;
  if (mesh === 0) return { near: COVER_NEAR_MIN, frame, mesh, height };
  if (height !== null) nearest = Math.min(nearest, height);
  const byFrame = coverNear(frame);
  return { near: Number.isFinite(nearest) ? clampNear(Math.min(byFrame, nearest * COVER_NEAR_CLEARANCE)) : byFrame, frame, mesh, height };
}

const metres = (value) => (value === null ? "нет" : `${Number(value).toFixed(1)} м`);

/** Строка кадра для журнала печи: ближняя плоскость и из чего она вышла. */
export function coverNearNote(details) {
  if (!details) return "ближняя плоскость 0.05 (coverDepth выкл)";
  return `ближняя плоскость ${details.near.toFixed(2)} (coverDepth вкл): до рамки ${metres(details.frame)}, до ближайшей сетки ${metres(details.mesh)}, высота над полом ${metres(details.height)}`;
}
