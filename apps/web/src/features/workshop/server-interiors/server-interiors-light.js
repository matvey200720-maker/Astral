/*
 * «Интерьеры серверов», вкладка «Свет» простого режима (01.12.2026): цвет и сила света ламп моделей помещения. В работе — `light: { colour?, intensity? }` на интерьер
 * (`work.js`); установка правит записи света в `.ydr` вещей (`apps/desktop/src/server-interiors/light-patch.js`). Здесь — показ в кадре.
 *
 * Кадр на вкладке «Свет» — тот же вид «как в игре», что на соседних вкладках: свет вершин и фон уже в нём, лампы игры поверх него не ставятся (они пересвечивали бы зал
 * и заливали его одним цветом). Правка света показана РАЗНИЦЕЙ с прежним светом: у каждой лампы в слот кадра идёт добавка в линейном свете — смена оттенка при той же яркости
 * плюс уровень силы (выше 100 % — тот же оттенок ярче, ниже — серое затемнение), мягко ограниченная и затухающая от лампы. Добавка бывает отрицательной: при слабом свете возле
 * ламп темнее, но не чёрное, а текстуры читаются. Нет правки — нет ламп, кадр ровно тот же, что на «Стенах». Смена цвета и силы — только значения огней, сцена не пересобирается.
 * Чистые функции, React здесь нет.
 */

import { normalizeInteriorLight } from "@modovik/climb-contract/recolor/server-interiors/work";

/** Вкладка простого режима со светом: id и подпись (русский ключ словаря). */
export const LIGHT_TAB = Object.freeze({ id: "light", label: "Свет" });

/*
 * Мерки показа. `tint` — сила добавки у лампы (в канделах three); `soft` — мягкий предел добавки (чем больше, тем раньше
 * она перестаёт расти: сила 400 % не заливает зал сплошным цветом); `reference` — сила игры, с которой лампа даёт полный вес (слабые плафоны слабее прожекторов, но не гаснут);
 * `floor` — доля веса самой слабой лампы; `reach` — дальность добавки в долях дальности лампы игры; `decay` — затухание (небольшое: добавка гуще у лампы и тает к краю, а вплотную к лампе не растёт до выжженного пятна); `minimum` — ниже этой яркости (линейной) лампа и её добавка не берутся;
 * `dim` — во сколько раз затемнение при слабом свете сильнее прибавки при сильном: кадр «как в игре» уже тёмный, и без запаса 0 % почти не виден.
 */
export const LIGHT_SHOW = Object.freeze({ tint: 1.1, soft: 0.25, reference: 6, floor: 0.3, reach: 1.3, decay: 0.4, minimum: 0.02, dim: 1.5 });

/* Сигнальный огонёк (зелёный «выход», красная аварийка) остаётся своего цвета и в кадре, и при установке (`light-patch.js`): маленький, слабый, насыщенный. */
const rgbOf = (hex) => [1, 3, 5].map((at) => parseInt(String(hex).slice(at, at + 2), 16) || 0);
export function isIndicatorLamp(lamp) {
  const values = Array.isArray(lamp?.c) ? lamp.c.map((value) => Number(value) || 0) : [0, 0, 0];
  const max = Math.max(...values);
  const min = Math.min(...values);
  const saturation = max > 0 ? (max - min) / max : 0;
  return Number(lamp?.f) < 2 && Number(lamp?.i) <= 1 && saturation > 0.8;
}

/* Байт цвета (0…255) → линейный свет: той же кривой, что у кадра, но без отрицательных значений на входе. */
const linear = (byte) => (Math.max(0, Math.min(255, Number(byte) || 0)) / 255) ** 2.2;
const soften = (value, soft) => value / (1 + soft * Math.abs(value));
const brightness = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];

/**
 * Лампы кадра по сцене и свету работы: `[]`, если правки света нет (кадр ровно как на других вкладках), у сцены нет ламп или правка ничего не меняет. Каждая лампа — только добавка
 * к виду «как в игре»; сигнальные огоньки и лампы, у которых добавка мала, не берутся. Добавка у лампы из двух частей (линейный свет, яркость прежней лампы `old`):
 *   — смена оттенка: (оттенок нового цвета − оттенок прежнего) × old × min(сила, 1) — без изменения яркости, лампа гаснет вместе с силой;
 *   — уровень: сила выше 100 % — новый оттенок × old × (сила − 1), ниже — серое затемнение old × (1 − сила), чтобы 0 % темнило, а не красило.
 */
export function lightLamps(asset, light, show = LIGHT_SHOW) {
  const list = Array.isArray(asset?.lamps) ? asset.lamps : [];
  const own = normalizeInteriorLight(light);
  if (!own || !list.length) return [];
  const strength = own.intensity ?? 1;
  const target = own.colour ? rgbOf(own.colour).map(linear) : null;
  const lamps = [];
  for (const lamp of list) {
    if (!lamp?.p || !(lamp.i > 0) || !(lamp.f > 0) || isIndicatorLamp(lamp)) continue;
    const before = [0, 1, 2].map((at) => linear(lamp.c?.[at]));
    const old = brightness(before);
    /* Лампа без света в игре и так не светит. */
    if (old < show.minimum) continue;
    const was = before.map((value) => value / old);
    let hue = was;
    let level = strength;
    if (target) {
      const lit = brightness(target);
      /* Чёрный цвет — лампа погашена. */
      if (lit < show.minimum) level = 0;
      else hue = target.map((value) => value / lit);
    }
    const kept = Math.min(level, 1);
    const change = hue.map((value, at) => {
      const swap = (value - was[at]) * old * kept;
      const bonus = level >= 1 ? value * old * (level - 1) : -old * (1 - level) * show.dim;
      return soften(swap + bonus, show.soft);
    });
    if (Math.max(...change.map(Math.abs)) < show.minimum) continue;
    const weight = Math.min(1, Math.max(show.floor, lamp.i / show.reference));
    lamps.push({
      position: lamp.p,
      colour: change,
      linear: true,
      decay: show.decay,
      intensity: show.tint * weight,
      distance: lamp.f * show.reach * 1.35,
      direction: lamp.d,
      cone: lamp.o,
      type: lamp.t === "s" ? "spot" : "point",
    });
  }
  return lamps;
}

/** Работа с правкой света: `patch` — `{ colour?, intensity? }` поверх прежней; `null` в поле — снять его. Нет правки — поля `light` в работе нет. */
export function applyLight(work, patch) {
  const light = normalizeInteriorLight({ ...(work?.light || {}), ...patch });
  const { light: _was, ...rest } = work || {};
  return light ? { ...rest, light } : rest;
}

/** Что показать в панели: цвет (или `null` — как в игре) и сила в процентах. */
export const lightState = (work) => ({ colour: work?.light?.colour || null, percent: Math.round((work?.light?.intensity ?? 1) * 100) });
