/*
 * «Интерьеры серверов», объекты из игры (28.11.2026, int-models, этап 3б): объект из игры живёт в одном списке «Модели» со своими объектами. Общий инструмент мест
 * (`models/usePlaceModels.jsx`) ведёт список моделей одной формы, а источник для установки — поле работы `gameObjects` (`work-game-objects.js`): место начала модели,
 * поворот, имя штатной модели и предпросмотр. Здесь — перевод туда и обратно:
 *   • запись `gameObjects[gN]` ↔ элемент списка `m(49+N)`: сетка и лист предпросмотра, середина модели вместо начала (кадр рисует сетку вокруг середины), настоящий размер;
 *   • признак «из игры» — имя элемента `game:<имя модели>` (общий нормализатор лишних полей не держит, а имя оставляет), поэтому копия такого элемента тоже остаётся объектом из игры;
 *   • размер объекта из игры настоящий: кадр его не меняет (установка ставит модель игры как есть), ручка размера возвращает его на место.
 * Чистые функции без окна: их читают хук и тесты.
 */

import {
  PLACE_MODEL_LIMITS,
  normalizePlaceModel,
  placeModelMatrix,
} from "@modovik/climb-contract/recolor/place-models";
import {
  SERVER_INTERIOR_GAME_OBJECTS_LIMIT,
  normalizeInteriorGameObjects,
} from "@modovik/climb-contract/recolor/server-interiors/work-game-objects";

export const GAME_ITEM_PREFIX = "game:";
const FIRST_ID = 50;
/* m50…m99 — пятьдесят номеров, объектов из игры не больше `SERVER_INTERIOR_GAME_OBJECTS_LIMIT`. */
const MAX_NUMBER = 50;

const round = (value, digits = 3) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor + 0;
};

export const isGameItem = (item) =>
  String(item?.name || "").startsWith(GAME_ITEM_PREFIX);
export const gameItemName = (archetype) => `${GAME_ITEM_PREFIX}${archetype}`;
export const gameItemId = (number) => `m${FIRST_ID - 1 + number}`;
const gameNumberOf = (id) => {
  const match = /^g([1-9][0-9]?)$/.exec(String(id));
  return match ? Number(match[1]) : 0;
};

/** Середина модели в мире: начало + поворот · середина модели (середина — в осях модели, поворот — Z·Y·X, как у кадра). */
export function centreOffset(rotation, centre) {
  const m = placeModelMatrix(rotation);
  return [0, 1, 2].map(
    (row) =>
      m[row][0] * centre[0] + m[row][1] * centre[1] + m[row][2] * centre[2],
  );
}

/** Размер объекта из игры в кадре — длинная сторона модели; мельче 10 см и крупнее 40 м кадр показать не может. */
export const gameModelSizeFits = (size) =>
  size >= PLACE_MODEL_LIMITS.size[0] && size <= PLACE_MODEL_LIMITS.size[1];

/** Запись `gameObjects` → элемент списка «Модели»; без предпросмотра элемента нет (в списке такой объект не показать, в игру он едет). */
export function gameObjectToItem(object) {
  const preview = object?.preview;
  const number = gameNumberOf(object?.id);
  if (!preview || !number || number > MAX_NUMBER) return null;
  const offset = centreOffset(object.rotation, preview.center);
  /* Общий нормализатор: панель и кадр общего инструмента ждут полный элемент (`motion`, `opacity`, `glow` … — без них строка списка падает на `motion.toLowerCase()`). */
  return normalizePlaceModel({
    id: gameItemId(number),
    label: object.label || object.archetype,
    hidden: object.hidden === true,
    asset: preview.asset,
    texture: preview.texture || "",
    name: gameItemName(object.archetype),
    shape: "mesh",
    scene: object.scene,
    position: object.position.map((value, axis) => round(value + offset[axis])),
    rotation: object.rotation,
    normal: object.normal,
    size: preview.size,
    vertices: preview.vertices,
  });
}

/** Список «Модели» окна: свои объекты работы и объекты из игры (после своих). */
export function mergedItems(work) {
  const own = work?.models || [];
  const game = (work?.gameObjects || []).map(gameObjectToItem).filter(Boolean);
  return [...own, ...game];
}

/**
 * Элемент списка → запись `gameObjects`: начало модели вместо середины, размер настоящий. `previous` — записи работы (там предпросмотр и имя).
 * Смена размера объект не двигает: общий инструмент вместе с размером сдвигает середину от опоры, а размер у модели игры остаётся прежним.
 */
function itemToGameObject(item, number, previous) {
  const archetype = String(item.name).slice(GAME_ITEM_PREFIX.length);
  const known = previous.find(
    (object) =>
      object.preview?.asset === item.asset && object.archetype === archetype,
  );
  if (!known) return null;
  const offset = centreOffset(item.rotation, known.preview.center);
  const stored = previous.find(
    (object) =>
      object.id === `g${number}` &&
      object.archetype === archetype &&
      object.preview?.asset === item.asset,
  );
  const shown = stored ? gameObjectToItem(stored) : null;
  return {
    id: `g${number}`,
    label: item.label === archetype ? "" : item.label || "",
    hidden: item.hidden === true,
    archetype,
    scene: item.scene,
    position:
      shown && shown.size !== item.size
        ? stored.position
        : item.position.map((value, axis) => value - offset[axis]),
    rotation: item.rotation,
    normal: item.normal,
    preview: known.preview,
  };
}

/**
 * Список «Модели» после правки → `{ models, gameObjects }`. Элементы с именем `game:…` — объекты из игры (id `g1`… первым свободным: копия получает свой номер), остальные — свои.
 * Что не набралось в предел объектов из игры, отбрасывает нормализатор.
 */
export function splitItems(list, work, known = []) {
  /* `known` — только что добавленные предпросмотры (`{ archetype, preview }`): в работе их ещё нет. */
  const previous = [...(work?.gameObjects || []), ...known];
  const models = [];
  const gameObjects = [];
  const taken = new Set();
  const pending = [];
  for (const item of list) {
    if (!isGameItem(item)) {
      models.push(item);
      continue;
    }
    const wanted = Number(String(item.id).slice(1)) - (FIRST_ID - 1);
    if (
      wanted >= 1 &&
      wanted <= SERVER_INTERIOR_GAME_OBJECTS_LIMIT &&
      !taken.has(wanted)
    ) {
      taken.add(wanted);
      pending.push([wanted, item]);
    } else pending.push([0, item]);
  }
  for (const entry of pending) {
    if (!entry[0]) {
      let number = 1;
      while (taken.has(number)) number += 1;
      taken.add(number);
      entry[0] = number;
    }
    const object = itemToGameObject(entry[1], entry[0], previous);
    if (object) gameObjects.push(object);
  }
  return {
    models,
    gameObjects: normalizeInteriorGameObjects(gameObjects),
  };
}

/** Новый элемент «объект из игры» по предпросмотру: `placed` — `{ position, rotation }` середины модели. */
export function newGameItem({
  archetype,
  preview,
  scene,
  placed,
  label = "",
  work,
}) {
  const taken = new Set(
    (work?.gameObjects || []).map((object) => gameNumberOf(object.id)),
  );
  let number = 1;
  while (taken.has(number)) number += 1;
  return normalizePlaceModel({
    id: gameItemId(number),
    label: label || archetype,
    hidden: false,
    asset: preview.asset,
    texture: preview.texture || "",
    name: gameItemName(archetype),
    shape: "mesh",
    scene,
    position: placed.position,
    rotation: placed.rotation,
    normal: placed.normal,
    size: preview.size,
    vertices: preview.vertices,
  });
}
