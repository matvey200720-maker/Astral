/*
 * Огни вдали у столбов «Фонарей вдоль трасс» (ТЗ 14.12.2026): куда в наборе огней вдали встанет каждый огонь, какого он
 * цвета и силы по правилу работы. Дописывает в пары `lod-lights-append.js`; вызывает `lamp-studio.js` — и для набора
 * mp2025_02 в `update.rpf`, и для набора пака Vinewood (его берёт игра без mp2025_02, Majestic).
 *
 * Выбор пары для огня (замер 14.12.2026 на наборах `m25_2_` и `vw_`; пара — `lodlights_*` + `distlodlights_*`):
 *
 *   1. малая пара (категория 0, видна с 250 м), у которой точка внутри рамки сущностей ОБЕИХ карт, — у меньшей по
 *      площади; рамка не растёт;
 *   2. иначе средняя (категория 1, 750 м), внутри которой точка, — тоже меньшая по площади;
 *   3. иначе ближайшая малая или средняя пара: рамки её карт растут ровно до этой точки (с запасом метр), больше
 *      ничего. Таких мест у 2 541 столба при плотности 100 % «по очереди» — 17 в `m25_2_` и 53 в `vw_`.
 *
 * Большие пары (категория 2, 2 500 м) огней не получают: их огни — вершины и дальние массивы. Пары без огней (в наборе
 * основы они пустые) пропускаются: блоку пустого столбца нечем назвать структуру.
 *
 * Цвет огня берётся у шаблона модели столба (`HIGHWAY_LOD_LIGHTS`), а правило работы — то же, что красит остальные
 * уличные огни, — применяется к нему той же арифметикой (`applyLodRule`). Правила нет — огонь штатного вида.
 */

import { applyLodRule } from "@modovik/street-light-contract/lamps";
import { appendLodLights, readLodPairInfo } from "./lod-lights-append.js";

const CATEGORY_SMALL = 0;
const CATEGORY_MEDIUM = 1;

/** Огонь по правилу работы: шаблон модели столба, прогнанный через `applyLodRule`; правила нет — как есть. */
export function tuneHighwayLight(light, rule) {
  if (!rule) return light;
  const next = applyLodRule(
    {
      color: light.colour,
      intensity: light.intensity,
      falloff: light.falloff,
      falloffExponent: light.falloffExponent,
      coronaIntensity: light.coronaIntensity,
    },
    rule,
  );
  return {
    ...light,
    colour: { ...next.color },
    intensity: next.intensity,
    falloff: next.falloff,
    falloffExponent: next.falloffExponent,
    coronaIntensity: next.coronaIntensity,
  };
}

const contains = (box, point) =>
  point.every(
    (value, axis) => value >= box.min[axis] && value <= box.max[axis],
  );
const area = (box) => (box.max[0] - box.min[0]) * (box.max[1] - box.min[1]);
const distance = (box, point) =>
  Math.hypot(
    ...point.map((value, axis) =>
      Math.max(box.min[axis] - value, 0, value - box.max[axis]),
    ),
  );

/* Рамка, в которой должны лежать обе карты пары: у точки — наибольшее из расстояний. */
const reach = (info, point) =>
  Math.max(distance(info.lodBox, point), distance(info.distantBox, point));
const holds = (info, point) =>
  contains(info.lodBox, point) && contains(info.distantBox, point);
const size = (info) => Math.max(area(info.lodBox), area(info.distantBox));

/**
 * Какой паре какие огни. `pairs` — `[{ lod, distant }]` (байты карт пар из чистой основы). Возвращает
 * `{ byPair: Map<номер пары, огни>, unplaced: огни, unreadable: [{ index, reason }], widened }`: `widened` — сколько огней
 * легло в пару, у которой рамка вырастет (этим огням подходящей пары нет).
 */
export function assignHighwayLights(pairs, lights) {
  const infos = [];
  const unreadable = [];
  pairs.forEach((pair, index) => {
    try {
      const info = readLodPairInfo(pair.lod, pair.distant);
      if (info.category === CATEGORY_SMALL || info.category === CATEGORY_MEDIUM)
        infos.push({ index, info });
    } catch (error) {
      /* Пара без огней — основа-заглушка, это не поломка; остальное называется. */
      if (!/пусты или разной длины/.test(String(error?.message)))
        unreadable.push({ index, reason: String(error?.message || error) });
    }
  });
  const byPair = new Map();
  const unplaced = [];
  let widened = 0;
  for (const light of lights) {
    const inside = infos.filter(({ info }) => holds(info, light.position));
    let pick = null;
    for (const category of [CATEGORY_SMALL, CATEGORY_MEDIUM]) {
      const here = inside.filter(({ info }) => info.category === category);
      if (here.length) {
        pick = here.reduce((best, item) =>
          size(item.info) < size(best.info) ? item : best,
        );
        break;
      }
    }
    if (!pick && infos.length) {
      pick = infos.reduce((best, item) => {
        const [near, far] = [
          reach(item.info, light.position),
          reach(best.info, light.position),
        ];
        return near < far || (near === far && size(item.info) < size(best.info))
          ? item
          : best;
      });
      widened += 1;
    }
    if (!pick) {
      unplaced.push(light);
      continue;
    }
    if (!byPair.has(pick.index)) byPair.set(pick.index, []);
    byPair.get(pick.index).push(light);
  }
  return { byPair, unplaced, unreadable, widened };
}

/** Пара с дописанными огнями: `{ lod, distant, count, grown }` или `null`, если дописывать нечего. */
export function appendHighwayLights(lodBytes, distantBytes, lights) {
  return appendLodLights(lodBytes, distantBytes, lights);
}
