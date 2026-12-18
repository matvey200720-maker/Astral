/*
 * Откуда начинается выход пули. Одно правило на кадр сцены (`frame-stage.js`) и живую петлю (`loop-fx-layer.js`).
 *
 * От лица жертвы камера стоит за её спиной, поэтому точка выхода (`EXIT_DEPTH` за входом) оказывается внутри тела, и карта глубины кадра прячет весь выход.
 * Двигаем её по полёту пули к камере, пока она не выйдет из-за поверхности спины (глубина точки не больше глубины кадра в этом пикселе), — так выход брызжет
 * из спины наружу, как видит жертва. Не нашлось до `EXIT_SEARCH` метров — обычная глубина.
 *
 * Со стороны стрелка наоборот: спина не видна, и выход обязан остаться за телом (`exitBehindBody`), а вход — лечь на тело (`entryToBody`).
 */
import { cameraAxes, projectPoint } from "@modovik/fx-scenes/camera.js";
import { EXIT_DEPTH } from "./frame-shot-plan.js";

/* Шаг поиска, предел и допуск глубины, м. */
const EXIT_STEP = 0.04;
const EXIT_SEARCH = 0.9;
const EXIT_BIAS = 0.05;

/**
 * На сколько метров за точкой попадания начинать выход.
 * @param {number[]} origin — точка на теле
 * @param {number[]} direction — от тела к стрелку
 * @param {{ camera?: object, resolution?: object, depth?: { width: number, height: number, data: ArrayLike<number> } }} view — камера кадра, его размер и глубина в метрах
 */
export function exitToSurface(origin, direction, { camera, resolution, depth } = {}) {
  if (!depth || !camera) return EXIT_DEPTH;
  for (let k = EXIT_DEPTH; k <= EXIT_SEARCH; k += EXIT_STEP) {
    const point = origin.map((value, axis) => value - direction[axis] * k);
    const projected = projectPoint(camera, point, resolution);
    const [u, v] = projected?.screen || [];
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return EXIT_DEPTH;
    const surface = depth.data[Math.floor(v * depth.height) * depth.width + Math.floor(u * depth.width)];
    if (projected.depthMeters <= surface + EXIT_BIAS) return k;
  }
  return EXIT_DEPTH;
}

/* Дальше этого от точки попадания тела в пикселе уже нет: там фон, м. */
const BODY_REACH = 0.6;
/* Толщина тела по полёту пули, м: от груди до спины. Карта глубины видит только грудь, спину берём отсюда. */
export const BODY_THICKNESS = 0.3;
/* Камера смотрит вдоль пули (косинус угла): сбоку выход виден за спиной и прятать его нельзя. */
const ALONG_BULLET = 0.7;

/**
 * Вид со стороны стрелка. Точка попадания бывает и перед телом (у живых петель на 0,23–0,30 м), и внутри него (дальние неподвижные сцены), поэтому выход
 * отсчитывается не от неё, а от поверхности тела: до груди и ещё на толщину тела — то есть от спины. `behindBody` велит рисовальщику держать за этой точкой
 * ВСЕ картинки выхода (`frame-hit-fx.js`): хвост брызг тянется от старта к стрелку на полметра и сам по себе проткнул бы грудь.
 * Тела в пикселе нет, камера стоит сбоку или глубины кадра нет — обычная глубина. Параметры те же, что у `exitToSurface`.
 * @returns {{ exitDepth: number, behindBody: boolean }}
 */
export function exitBehindBody(origin, direction, view = {}) {
  const body = bodyGap(origin, direction, view);
  if (!body) return { exitDepth: EXIT_DEPTH, behindBody: false };
  return { exitDepth: Math.max(0, body.gap + BODY_THICKNESS), behindBody: true };
}

/* От точки попадания до тела по взгляду камеры, м (минус — точка внутри тела), и косинус угла взгляда к полёту пули. `null` — тела в пикселе нет или камера сбоку. */
function bodyGap(origin, direction, { camera, resolution, depth } = {}) {
  if (!depth || !camera) return null;
  const { forward } = cameraAxes(camera);
  const cosine = -(forward[0] * direction[0] + forward[1] * direction[1] + forward[2] * direction[2]);
  if (cosine < ALONG_BULLET) return null;
  const projected = projectPoint(camera, origin, resolution);
  const [u, v] = projected?.screen || [];
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
  const gap = depth.data[Math.floor(v * depth.height) * depth.width + Math.floor(u * depth.width)] - projected.depthMeters;
  return Math.abs(gap) <= BODY_REACH ? { gap, cosine } : null;
}

/**
 * На сколько метров по полёту пули сдвинуть вход, чтобы он лёг на тело: игра рождает попадание на самой поверхности, а точка записи стоит перед грудью на 0,23–0,30 м.
 * Разница видна: мягкая частица (`softness`) гаснет у поверхности, и дымка крови, которой в игре на груди нет, висела в воздухе большим пятном. Нет тела в пикселе — 0.
 */
export function entryToBody(origin, direction, view = {}) {
  const body = bodyGap(origin, direction, view);
  return body ? body.gap / body.cosine : 0;
}

/**
 * Где начинать вход и выход попадания `step` плана выстрела. Вход — на поверхности тела (от лица жертвы его не видно, он остаётся у точки); выход — от лица жертвы
 * у поверхности спины, со стороны стрелка за телом.
 */
export function exitPlace(step, view = {}) {
  if (step.surface) return { entryDepth: 0, exitDepth: exitToSurface(step.origin, step.direction, view), behindBody: false };
  return { entryDepth: entryToBody(step.origin, step.direction, view), ...exitBehindBody(step.origin, step.direction, view) };
}
