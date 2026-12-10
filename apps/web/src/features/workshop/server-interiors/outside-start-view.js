/*
 * «Снаружи» интерьеров серверов: где встаёт камера на входе (слово владельца 06.12.2026 через ведущую: «камера часто стоит внутри горы… должна стоять
 * сверху и смотреть на здание общим планом»). Правило, а не правка по месту:
 *   — смотрим на здание целиком: рамка — свои модели места (части `e…` сцены `world-place-scene.js`) в круге участка, середина — их середина;
 *   — курс — на главный фасад (`facade` части `world-place`), подъём — общий план сверху (`OUTSIDE_PITCH`), расстояние — здание на весь кадр, но глаз
 *     не за пределами полёта (`outsideFlightBounds`): у большого участка он подходит ближе по тому же лучу;
 *   — глаз не в земле и не под кроной (над ним открытое небо), и линия от глаза к зданию не идёт сквозь склон. Лучи — по сцене в обе стороны граней
 *     (`lineIsClear`): изнутри горы её склон виден изнанкой, и обычный луч кадра его не заметил бы;
 *   — закрыто — выше, потом другой курс (вбок от фасада, затем с обратной стороны); нигде не открыто — самый высокий вид на фасад.
 * Чистые функции без React и three: оси сцены, Z вверх, как у `stage-camera.js`.
 */

import { lineIsClear } from "../items-panel/items-focus.js";
import {
  boundsRadius,
  eyeDirection,
  orbitUnit,
} from "../model-stage/focus-frame.js";

/* Подъём общего плана (рад, ~36°): здание видно с крыши и с фасада, как на снимке владельца. */
export const OUTSIDE_PITCH = 0.62;
/* Приближение орбиты к рамке здания: здание почти на весь кадр, вокруг — участок (у штаба армянской мафии — ~140 м, как обзор на снимке владельца). */
const OUTSIDE_ZOOM = 0.75;
/* Шаги подъёма и курса, если вид закрыт. */
const LIFTS = Object.freeze([0, 0.22, 0.42]);
const TURNS = Object.freeze([0, 0.7, -0.7, Math.PI]);
/* Небо над глазом проверяется на столько метров вверх. */
const SKY = 300;
/* Линия к зданию проверяется до этой доли пути: само здание её не закрывает. */
const SIGHT_SHARE = 0.7;
/* Свои модели дальше этого от середины участка в рамку здания не идут (м), если круга участка нет. */
const OWN_REACH = 150;
/* Сколько миллисекунд правило может искать вид: дальше — лучший из найденных. */
const BUDGET_MS = 160;
/* Угол объектива орбиты (`orbit-stage.js`, `FOV`) и пропорция кадра редактора. */
const FOV = 34;
const ASPECT = 1.6;
/* Запас полёта над верхом сцены (м): не меньше этого и не меньше половины ширины участка — с высоты виден весь участок. */
const FLIGHT_HEADROOM = 60;
/* Ближе этой доли орбиты к рамке глаз не подходит, даже если пределы полёта тесные (колесо орбиты — от 0,25). */
const MIN_ZOOM = 0.3;

const finite = (value) => typeof value === "number" && Number.isFinite(value);
const validBox = (box) =>
  Array.isArray(box?.min) &&
  Array.isArray(box?.max) &&
  box.min.length >= 3 &&
  box.max.length >= 3 &&
  [...box.min.slice(0, 3), ...box.max.slice(0, 3)].every(finite);

/*
 * Своя модель под землёй или под другой моделью (над её верхом не небо): в рамку здания она не идёт. Так у штаба армянской мафии: ночные окна
 * сервера (`ch1_09b_vnyrdblg_emi`) стоят на 55 м ниже здания, и фасад с ними уводил камеру под землю (06.12.2026).
 */
function buried(asset, part, top) {
  const middle = [0, 1].map(
    (axis) => (part.bounds.min[axis] + part.bounds.max[axis]) / 2,
  );
  const from = [middle[0], middle[1], part.bounds.max[2] + 0.3];
  return !lineIsClear(
    asset,
    from,
    [middle[0], middle[1], Math.max(from[2] + 1, Math.min(top, from[2] + SKY))],
    part.entity,
  );
}

/** Рамка своих моделей места: части с моделью и номером вещи (`e…`) в круге участка, над которыми небо. Нет таких — `null`. */
export function ownBounds(asset) {
  const place =
    asset?.parts?.find((part) => part?.id === "world-place") || null;
  const reach = Number(place?.reach) > 0 ? Number(place.reach) : OWN_REACH;
  const top = (validBox(asset?.bounds) ? asset.bounds.max[2] : 0) + 5;
  let box = null;
  for (const part of asset?.parts || []) {
    if (
      !part ||
      part.id === "world-place" ||
      !Number.isInteger(part.entity) ||
      !part.model ||
      !validBox(part.bounds)
    )
      continue;
    const middle = [0, 1].map(
      (axis) => (part.bounds.min[axis] + part.bounds.max[axis]) / 2,
    );
    if (Math.hypot(middle[0], middle[1]) > reach) continue;
    if (
      asset.meshes?.length &&
      buried(asset, part, Math.max(top, part.bounds.max[2] + 5))
    )
      continue;
    if (!box)
      box = {
        min: part.bounds.min.slice(0, 3),
        max: part.bounds.max.slice(0, 3),
      };
    else
      for (let axis = 0; axis < 3; axis += 1) {
        box.min[axis] = Math.min(box.min[axis], part.bounds.min[axis]);
        box.max[axis] = Math.max(box.max[axis], part.bounds.max[axis]);
      }
  }
  return box;
}

/**
 * Пределы полёта «Снаружи»: вся загруженная сцена по плану и снизу, а вверх — с запасом на общий план сверху (слово владельца 06.12.2026: «полёт по всей
 * загруженной области»). Глаз входа стоит внутри них (`outsideStartView`, `room`). Коробки нет — `null`.
 */
export function outsideFlightBounds(bounds) {
  if (!validBox(bounds)) return null;
  const span = Math.max(
    bounds.max[0] - bounds.min[0],
    bounds.max[1] - bounds.min[1],
  );
  return {
    min: bounds.min.slice(0, 3),
    max: [
      bounds.max[0],
      bounds.max[1],
      bounds.max[2] + Math.max(FLIGHT_HEADROOM, span / 2),
    ],
  };
}

/**
 * Вид входа «Снаружи»: `{ bounds, centre, view: { yaw, pitch, zoom }, clear }` — рамка кадра (здание), точка вращения и вид орбиты. `facade` — фасад части
 * `world-place` (`{ yaw, pitch, centre, bounds }`) или `null`; `fallback` — рамка, когда своих моделей и фасада нет (круг записи); `room` — пределы полёта
 * (`outsideFlightBounds`): глаз не выходит за них, а подходит ближе по тому же лучу. `clear` — нашёлся ли открытый вид. Нечего показывать — `null`.
 */
export function outsideStartView(
  asset,
  facade = null,
  {
    fallback = null,
    room = null,
    fov = FOV,
    aspect = ASPECT,
    now = () => Date.now(),
  } = {},
) {
  const bounds =
    ownBounds(asset) ||
    (validBox(facade?.bounds)
      ? facade.bounds
      : validBox(fallback)
        ? fallback
        : null);
  if (!bounds) return null;
  const centre = [0, 1, 2].map(
    (axis) => (bounds.min[axis] + bounds.max[axis]) / 2,
  );
  /* Смотрим чуть ниже середины по высоте: здание стоит на земле, над крышей неба меньше. */
  centre[2] = bounds.min[2] + (bounds.max[2] - bounds.min[2]) * 0.4;
  const unit = orbitUnit(boundsRadius(bounds), { fov, aspect });
  /*
   * Расстояние по лучу: общий план, но глаз в пределах полёта. Иначе у большого участка вход стоит за загруженной областью (у Форта Занкудо — в 690 м:
   * участок островком посреди чёрного, полёт начинался снаружи).
   */
  const distanceOf = (yaw, pitch) => {
    let distance = unit * OUTSIDE_ZOOM;
    if (!validBox(room)) return distance;
    const direction = eyeDirection(yaw, pitch);
    for (let axis = 0; axis < 3; axis += 1) {
      if (Math.abs(direction[axis]) < 1e-6) continue;
      const edge = direction[axis] > 0 ? room.max[axis] : room.min[axis];
      const reach = (edge - centre[axis]) / direction[axis];
      if (reach >= 0) distance = Math.min(distance, reach);
    }
    return Math.max(unit * MIN_ZOOM, distance);
  };
  const baseYaw = finite(facade?.yaw) ? facade.yaw : -0.62;
  const basePitch = Math.max(
    OUTSIDE_PITCH,
    finite(facade?.pitch) ? facade.pitch : 0,
  );
  const view = (yaw, pitch) => ({
    yaw,
    pitch,
    zoom: unit > 0 ? distanceOf(yaw, pitch) / unit : OUTSIDE_ZOOM,
  });
  if (!asset?.meshes?.length)
    return { bounds, centre, view: view(baseYaw, basePitch), clear: false };
  const started = now();
  const top =
    Math.max(
      validBox(asset.bounds) ? asset.bounds.max[2] : -Infinity,
      bounds.max[2],
    ) + 5;
  /* Сперва фасад — выше, потом другой курс: главный вид здания — фасад. */
  for (const turn of TURNS)
    for (const lift of LIFTS) {
      const yaw = baseYaw + turn;
      const pitch = Math.min(1.25, basePitch + lift);
      if (eyeIsOpen(asset, centre, yaw, pitch, distanceOf(yaw, pitch), top))
        return { bounds, centre, view: view(yaw, pitch), clear: true };
      if (now() - started > BUDGET_MS)
        return {
          bounds,
          centre,
          view: view(baseYaw, Math.min(1.25, basePitch + LIFTS.at(-1))),
          clear: false,
        };
    }
  return {
    bounds,
    centre,
    view: view(baseYaw, Math.min(1.25, basePitch + LIFTS.at(-1))),
    clear: false,
  };
}

/** Открыт ли вид из глаза на `distance` м от `centre` по курсу и подъёму: небо над глазом и линия к зданию без заслонов. */
export function eyeIsOpen(asset, centre, yaw, pitch, distance, top = Infinity) {
  const direction = eyeDirection(yaw, pitch);
  const eye = centre.map((value, axis) => value + direction[axis] * distance);
  const sky = [
    eye[0],
    eye[1],
    Math.max(eye[2] + 1, Math.min(top, eye[2] + SKY)),
  ];
  if (!lineIsClear(asset, eye, sky, null)) return false;
  const near = eye.map(
    (value, axis) => value + (centre[axis] - value) * SIGHT_SHARE,
  );
  return lineIsClear(asset, eye, near, null);
}
