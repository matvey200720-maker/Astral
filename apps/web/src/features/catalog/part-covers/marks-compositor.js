/*
 * Кадр меток редукса в мире через компоновщик квартала (02.12.2026, слово владельца «начинай» через лида 1).
 *
 * Прежде кадр меток снимало окно-съёмщик: сцена места в студийном свете с тональной кривой Neutral, а под снимком — небо игры отдельным холстом (`marks-sky.js`). Лид 1 подмену света
 * отклонил: без кривой игры кадр бледнее. Теперь тот же глаз (`view.inside` плана: `{ eye, yaw, pitch, fov }`, ось игры, Z вверх) снимает компоновщик квартала (`block-compositor.js`):
 * небо, свет таймцикла, тень, туман, экспозиция и кривая игры — одним проходом, как у обложки квартала под небом. Час — `BLOCK_COVER_HOUR`, погода — `PREVIEW_WEATHER`, регион неба — по
 * месту метки (`view.sky.place`), шапка облаков — по правилу обложки (`chooseCoverCloudHat`).
 *
 * Сетки места строит и красит кадр снимков (`orbit-stage.js`: листы игры, облик материалов): их группа берётся на время кадра (`borrowContent`) и кладётся в сцену компоновщика без квартала
 * (`bare`). Оси: у сцены места Z вверх, у сцены компоновщика Y вверх; точка игры (x, y, z) → (x, z, −y) (`toSceneAxes` в `block-light.js`). Мир сдвинут к глазу (горизонтально) и к низу места
 * (по высоте): числа в кадре малы, а высота глаза над землёй для тумана и неба — не высота над уровнем моря. Картинка от сдвига не меняется.
 *
 * Нет игры, места метки, глаза, неба или света — причина (`{ reason }`), а не нарисованная подмена: печь оставляет прежнюю обложку.
 */
import * as THREE from "three";
import { BLOCK_COVER_HOUR, BLOCK_COVER_FRAME, eyeLine, eyeReading } from "../../workshop/timecycle-block/block-capture.js";
import { createBlockScene } from "../../workshop/timecycle-block/block-scene.js";
import { createSkyRendererAsync } from "../../../components/desktop/workshop/sky-renderer.js";
import { PREVIEW_WEATHER } from "@modovik/timecycle";
import { marksSkyState, placeOf } from "./marks-sky.js";

/** Час и погода кадра меток — те же, что у обложки квартала. */
export const MARKS_HOUR = BLOCK_COVER_HOUR;
export const MARKS_WEATHER = PREVIEW_WEATHER;

/** Сколько ждать сборку программ компоновщика (проходы кадра), мс. */
const READY_WAIT_MS = 20_000;
const SETTLE_FRAMES = 3;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const finite = (list, length) => Array.isArray(list) && list.length === length && list.every(Number.isFinite);

/** Глаз плана годится: `eye` из трёх чисел, `yaw`, `pitch`, `fov` — числа, угол зрения в пределах кадра. */
export const insideFits = (inside) => Boolean(inside) && finite(inside.eye, 3) && [inside.yaw, inside.pitch, inside.fov].every(Number.isFinite) && inside.fov > 1 && inside.fov < 170;

/**
 * Отказ до съёмки: чего не хватает кадру (текст в журнал печи) или `null`, когда всё есть. Ничего не рисуется вместо недостающего.
 * @param {{ gameRoot?: string, inside?: object, place?: number[], width?: number, height?: number, bounds?: { min?: number[], max?: number[] } }} input
 */
export function marksInputReason({ gameRoot, inside, place, width, height, bounds }) {
  if (!gameRoot) return "кадр меток в мире не снят: печь запущена без игры";
  if (!placeOf(place)) return "кадр меток в мире не снят: нет места метки в мире";
  if (!insideFits(inside)) return "кадр меток в мире не снят: у плана нет глаза (eye, yaw, pitch, fov)";
  if (!(width > 0) || !(height > 0)) return "кадр меток в мире не снят: нет размера кадра";
  if (!finite(bounds?.min, 3) || !finite(bounds?.max, 3)) return "кадр меток в мире не снят: у сцены места нет границ";
  return null;
}

/** Начало сдвига мира, оси игры: горизонталь — под глазом, низ — нижняя точка места (`bounds.min`). */
export const markOrigin = (inside, bounds) => [inside.eye[0], inside.eye[1], bounds.min[2]];

/**
 * Матрица группы сетки места, столбцами (`Matrix4.fromArray`): точка игры p → сцена компоновщика, (x − ox, z − oz, −(y − oy)). Поворот на −90° вокруг X после сдвига на −`origin`.
 * @param {number[]} origin
 */
export const gameToSceneMatrix = (origin) => [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, -origin[0], -origin[2], origin[1], 1];

/** Точка игры в сцене компоновщика (то же, что матрица выше — для проверки и глаза). */
export const pointToScene = (point, origin) => [point[0] - origin[0], point[2] - origin[2], origin[1] - point[1]];

/** Глаз для камеры кадра квартала: позиция — в осях сцены, взгляд (рыскание — 0 на север, тангаж) — как у игры, угол зрения — градусы. */
export const eyeToScene = (inside, origin) => ({ eye: pointToScene(inside.eye, origin), yaw: inside.yaw, pitch: inside.pitch, fov: inside.fov });

/** Точка на линии взгляда в `distance` метрах впереди, в осях сцены: середина орбиты камеры кадра (в виде изнутри она на картинку не влияет). */
export function lookTarget(pose, distance = 100) {
  const cos = Math.cos(pose.pitch);
  const forward = [Math.sin(pose.yaw) * cos, Math.sin(pose.pitch), -Math.cos(pose.yaw) * cos];
  return pose.eye.map((value, axis) => value + forward[axis] * distance);
}

const round = (value, digits = 2) => Number(value).toFixed(digits);

/**
 * Строка журнала печи по кадру: глаз игры (x y z, рыскание, наклон, угол зрения, час) и решение экспозиции. Глаз плана — в осях сцены места (от точки `place`, `world-marks-cover.js`);
 * в мире он стоит в `eye + place`, оба числа — в строке (`мир`).
 */
export function marksNote(out, inside, place, hour = MARKS_HOUR) {
  const world = inside.eye.map((value, axis) => value + place[axis]);
  const list = (values) => values.map((value) => round(value, 1)).join(" ");
  const look = `глаз ${list(inside.eye)} от места ${list(place)} (мир ${list(world)}) yaw ${round(inside.yaw)} pitch ${round(inside.pitch)} fov ${round(inside.fov, 1)} час ${hour}`;
  return `${look}; ${eyeLine(out?.eye)}`;
}

/**
 * Кадр меток: `{ canvas, fromGame, weather, cloudHat?, cloudHatSky? }` (2D-холст `width × height`) или `{ reason }`.
 * `stage` — кадр снимков, на котором лежит сцена места с листами (`holdScene`), `asset` — сама сцена (границы), `live` — проверка «задание ещё нужно» (бросает, если нет).
 * @param {{ gameRoot: string, inside: object, place: number[], width: number, height: number, stage: { borrowContent: () => { content: object, give: () => void } }, asset: { bounds: { min: number[], max: number[] } }, live?: () => void, hour?: number }} input
 */
export async function marksCompositorFrame({ gameRoot, inside, place, width, height, stage, asset, live = () => {}, hour = MARKS_HOUR }) {
  const refused = marksInputReason({ gameRoot, inside, place, width, height, bounds: asset?.bounds });
  if (refused) return { reason: refused };
  const origin = markOrigin(inside, asset.bounds);
  const pose = eyeToScene(inside, origin);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  let renderer = null;
  let scene = null;
  let lent = null;
  let holder = null;
  try {
    renderer = await createSkyRendererAsync(canvas);
    live();
    const made = await marksSkyState({ renderer, gameRoot, place, hour });
    if (!made.sky) return { reason: made.reason };
    live();
    /* Без квартала (`bare`), тень как в игре (каскады): кадр неподвижный, как у обложки квартала. */
    scene = createBlockScene({ canvas, sky: renderer, quality: "medium", fineShadows: true, bare: true });
    scene.resize(width, height, 1);
    scene.camera.setFrame({ target: lookTarget(pose), radius: BLOCK_COVER_FRAME.radius, inside: pose, fly: false, floor: BLOCK_COVER_FRAME.floor });
    scene.set({ state: made.sky.state, weather: null, clouds: made.sky.clouds });
    /* Сетки места — в сцену компоновщика под поворотом осей; программы с ними собираются сразу, до первого кадра. */
    lent = stage.borrowContent();
    holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.fromArray(gameToSceneMatrix(origin));
    holder.add(lent.content);
    scene.compositor.view.scene.add(holder);
    await scene.compositor.view.warm();
    live();
    if (!scene.compositor.view.compiled) return { reason: "кадр меток в мире не снят: программы сцены не собрались" };
    const started = performance.now();
    while (!scene.compositor.ready()) {
      if (performance.now() - started > READY_WAIT_MS) return { reason: `кадр меток в мире не снят: проходы компоновщика не собрались${scene.compositor.failure ? ` (${scene.compositor.failure})` : ""}` };
      await pause(50);
    }
    for (let pass = 0; pass < SETTLE_FRAMES; pass += 1) {
      scene.renderOnce();
      await pause(60);
      live();
    }
    /* Снимок — в той же задаче, что и последний кадр: буфер холста ещё не сброшен. */
    scene.renderOnce();
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    out.getContext("2d").drawImage(canvas, 0, 0, width, height);
    /* Решение глаза игры на кадре (после копии: чтение точки останавливает конвейер) — в журнал печи. */
    const eye = eyeReading(scene.compositor, made.sky.state);
    return { canvas: out, fromGame: made.sky.fromGame, weather: made.weather, eye, ...(made.cloudHat ? { cloudHat: made.cloudHat, cloudHatSky: made.cloudHatSky } : {}) };
  } catch (error) {
    return { reason: `кадр меток в мире не снят: ${String(error?.message || error).slice(0, 300)}` };
  } finally {
    /* Сетки — обратно в кадр снимков (он ими владеет), потом освобождается всё своё. */
    if (holder) {
      scene?.compositor.view.scene.remove(holder);
      holder.remove(lent.content);
    }
    lent?.give();
    scene?.dispose();
    renderer?.dispose();
  }
}
