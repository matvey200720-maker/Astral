/*
 * Слой «только небо, смена суток петлёй» (05.12.2026, владелец: «Таймцикл — только небо, смена суток петлёй»).
 *
 * Камера смотрит в купол, земли и города в кадре нет. Цвета неба, солнца и свет облаков — из таймцикла автора по часам (`blockSkyHour`), сами облака —
 * облачные шапки игры или файлы облаков автора (их выбирает `blockSkyPart`, листы — `sky-loop-prepare.js`). Ничего нарисованного вместо них здесь нет:
 * нечего показать — отказ с причиной у вызывающего.
 *
 * Слой — самостоятельная функция рисования, годная и для общего проигрывателя петель (`createLoopPlayer` → `player.addLayer(createSkyLoopLayer(...))`, режим без
 * плиты: `f.color`, `f.depth`, `f.camera` равны `null`, слой рисует весь кадр), и для своего цикла кадров по требованию (живой показ), и для запекаемого ролика
 * каталога: во всех трёх кадр `f = { index, tMs, cycle, size }` один и тот же. Час берётся из времени кадра: `tMs` по кругу `durationMs`, ход времени — тот же,
 * что у суток мастерской (`dayHourAt`: рассвет и закат медленно, глухая ночь и полдень быстро). Шов: кадр `durationMs` — это кадр 0 (полдень), поэтому последний
 * кадр петли переходит в первый тем же шагом, что любые соседние.
 *
 * Параметры слоя (`params`, `setLayerParams`): `skyAt(hour)` — состояние неба часа и облака (`{ state, clouds }`), правка таймцикла в мастерской подменяет его,
 * и следующий кадр уже новый; `durationMs`, `startHour`, `camera`.
 */

import { dayHourAt } from "./sky-clip-plan.js";

/** Сутки ролика: 24 с, 20 к/с, 12:00 → 12:00 — как у прежнего ролика суток (`DAY_CLIP`). */
export const SKY_LOOP = Object.freeze({ durationMs: 24_000, startHour: 12, fps: 20, width: 960, height: 640 });

/**
 * Взгляды-кандидаты: на восток, на запад и на север (на юг в полдень стоит солнце и выбеливает кадр); подъём не ниже, чтобы горизонт не съедал небо.
 * Камера без земли (`showGround: false`) и со временем 0: облака ходят только вместе с часом, поэтому петля замыкается без скачка.
 */
export const SKY_LOOP_YAWS = Object.freeze([Math.PI / 2, (Math.PI * 3) / 2, 0]);
export const SKY_LOOP_FOV = 1.0;
/* Нижний взгляд — низ кадра на полградуса над горизонтом (угол обзора вертикальный), как у кадра «только небо» обложки (`block-quarter.js: skyFirstPose`):
   под горизонтом в петле ничего нет. Был 0.42 — низ кадра лежал на 4,6° ниже горизонта. */
export const SKY_LOOP_PITCHES = Object.freeze([SKY_LOOP_FOV / 2 + (0.5 * Math.PI) / 180, 0.62]);
export const skyLoopCamera = (yaw = SKY_LOOP_YAWS[0], pitch = SKY_LOOP_PITCHES[0]) =>
  Object.freeze({ yaw, pitch, fov: SKY_LOOP_FOV, time: 0, showGround: false });

/** Час суток на кадре: время кадра по кругу петли → `dayHourAt`. Кадр на `durationMs` равен кадру 0. */
export function skyLoopHour(tMs, durationMs = SKY_LOOP.durationMs, startHour = SKY_LOOP.startHour) {
  const share = (Number(tMs) || 0) / durationMs;
  return dayHourAt(share - Math.floor(share), startHour);
}

/** Кадр петли `index` из `frames`: `{ index, tMs, cycle, size }` для слоя и ролика. */
export function skyLoopFrame(index, frames, size, durationMs = SKY_LOOP.durationMs) {
  return { index, tMs: (index * durationMs) / frames, cycle: 0, size };
}

/**
 * Слой неба. `renderer` — рисовальщик неба (`createSkyRendererAsync`), холст у него свой; слой лишь приводит его к размеру кадра и рисует.
 * @returns {{ id: "sky", needsDepth: false, params: object, draw: (gl: unknown, f: object, params?: object) => { hour: number } | null }}
 */
export function createSkyLoopLayer({ renderer, params = {} }) {
  const layer = {
    id: "sky",
    needsDepth: false,
    params: { durationMs: SKY_LOOP.durationMs, startHour: SKY_LOOP.startHour, camera: skyLoopCamera(), skyAt: null, ...params },
    draw(_gl, f, given) {
      const use = { ...layer.params, ...(given || {}) };
      if (typeof use.skyAt !== "function") return null;
      const hour = skyLoopHour(f.tMs, use.durationMs, use.startHour);
      const sky = use.skyAt(hour);
      if (!sky?.state) return null;
      const size = f.size;
      if (size?.width && size?.height) renderer.resize(size.width, size.height, 1);
      renderer.render(sky.state, use.camera, null, sky.clouds);
      return { hour };
    },
  };
  return layer;
}
