/*
 * «Интерьеры серверов»: объекты из игры (28.11.2026, int-models, этап 3б). Человек берёт штатную модель игры по имени (`prop_…`) и ставит её в помещение
 * интерьера: в игру она встаёт сущностью MLO со штатным архетипом (файла модели нет, облик и текстуры — игры, один к одному). В работе интерьера это
 * поле `gameObjects` рядом с `models` (свои сетки и картинки) — отдельное, потому что общий нормализатор моделей мест принимает только сетки и картинки окна.
 *
 *   { id: "g1"…"g99", label, hidden, archetype: "prop_beer_bottle", scene: "mlo-<хеш>" | "outside",
 *     position: [x, y, z] (м, оси помещения), rotation: [rx, ry, rz] (градусы, Z·Y·X, как у моделей мест), normal?: [nx, ny, nz] }
 *
 * `normal` — поверхность, к которой объект прилип (стена, потолок, склон): вокруг неё крутят «±90°» и кольцо кадра. У стоящего на полу поля нет; установка его
 * не читает — в игру идут место и поворот.
 *
 * Поворот в типах MLO записан обратным: для угла θ вокруг Z — `(0, 0, −sin θ/2, cos θ/2)` (`server-interiors/additions.js`). Здесь он считается из трёх
 * углов; кадр окна и установка берут одну функцию. Предел — 16 объектов из игры на интерьер (отдельно от `models`: файла модели нет). Снаружи объекты
 * не ставятся (как у `models`). Модуль без зависимостей, кроме нормализатора сцены `work-models.js`.
 */

import {
  SERVER_INTERIOR_OUTSIDE_SCENE,
  serverInteriorSceneHash,
} from "./work-models.js";
import { placeModelNormal } from "../place-models.js";

const MESH_ASSET = /^place-model:[a-f0-9]{64}$/;
const SHEET_ASSET = /^hangar-emblem:[a-f0-9]{64}$/;

export const SERVER_INTERIOR_GAME_OBJECTS_LIMIT = 16;
export const GAME_OBJECT_ARCHETYPE = /^[a-z0-9_]{1,64}$/;
const ID = /^g([1-9][0-9]?)$/;
const SCENE = /^mlo-[0-9a-f]{8}$/;
const LABEL_LIMIT = 40;
const POSITION_LIMIT = 1500;

const round = (value, digits) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor + 0;
};
const finite = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
const wrap = (value) => {
  const wrapped = ((((finite(value) + 180) % 360) + 360) % 360) - 180;
  return round(wrapped, 2);
};
const cleanLabel = (value) =>
  Array.from(String(value ?? ""))
    .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
    .join("")
    .trim()
    .slice(0, LABEL_LIMIT);

/**
 * Предпросмотр объекта в кадре окна (28.11.2026, 3б): сетка и лист штатной модели в хранилище окна, её длинная сторона и середина в осях модели (положение
 * в работе — место начала модели, а кадр рисует сетку вокруг середины). Установка предпросмотр не читает. Негодный — `null`.
 */
export function normalizeGameObjectPreview(raw) {
  const asset = String(raw?.asset ?? "");
  if (!MESH_ASSET.test(asset)) return null;
  const size = Number(raw?.size);
  const centre = [0, 1, 2].map((axis) => Number(raw?.center?.[axis]));
  if (!Number.isFinite(size) || size <= 0 || !centre.every(Number.isFinite))
    return null;
  const sheet = String(raw?.texture ?? "");
  return {
    asset,
    texture: SHEET_ASSET.test(sheet) ? sheet : "",
    size: round(size, 4),
    center: centre.map((value) => round(value, 4)),
    vertices: Math.max(0, Math.min(60000, Math.round(finite(raw?.vertices)))),
  };
}

/** Один объект из игры; негодный (нет имени модели или сцены) — `null`. */
export function normalizeGameObject(raw) {
  const archetype = String(raw?.archetype ?? "")
    .trim()
    .toLowerCase();
  const scene = String(raw?.scene ?? "");
  if (!GAME_OBJECT_ARCHETYPE.test(archetype)) return null;
  if (!SCENE.test(scene) && scene !== SERVER_INTERIOR_OUTSIDE_SCENE)
    return null;
  const position = [0, 1, 2].map((axis) =>
    round(
      Math.min(
        POSITION_LIMIT,
        Math.max(-POSITION_LIMIT, finite(raw?.position?.[axis])),
      ),
      2,
    ),
  );
  const rotation = [0, 1, 2].map((axis) => wrap(raw?.rotation?.[axis]));
  const preview = normalizeGameObjectPreview(raw?.preview);
  const normal = placeModelNormal(raw?.normal);
  const upright = normal[0] === 0 && normal[1] === 0 && normal[2] > 0;
  return {
    id: ID.test(String(raw?.id)) ? String(raw.id) : "",
    label: cleanLabel(raw?.label),
    hidden: raw?.hidden === true,
    archetype,
    scene,
    position,
    rotation,
    ...(upright ? {} : { normal }),
    ...(preview ? { preview } : {}),
  };
}

/** Список объектов из игры: без негодных, не больше предела, `id` без повторов (повтор и пустой — первым свободным). */
export function normalizeInteriorGameObjects(raw) {
  const list = (Array.isArray(raw) ? raw : [])
    .slice(0, SERVER_INTERIOR_GAME_OBJECTS_LIMIT * 2)
    .map(normalizeGameObject)
    .filter(Boolean)
    .slice(0, SERVER_INTERIOR_GAME_OBJECTS_LIMIT);
  const used = new Set();
  for (const item of list) {
    if (item.id && !used.has(item.id)) used.add(item.id);
    else item.id = "";
  }
  for (const item of list)
    if (!item.id) {
      let at = 1;
      while (used.has(`g${at}`) && at < 99) at += 1;
      item.id = `g${at}`;
      used.add(item.id);
    }
  return list;
}

/** Свободный `id` для нового объекта: `g1`…`g99`. */
export function nextGameObjectId(items) {
  const taken = new Set((items || []).map((item) => item?.id));
  for (let at = 1; at < 100; at += 1) if (!taken.has(`g${at}`)) return `g${at}`;
  return "g99";
}

/** Объекты, что уйдут в игру: не скрытые, внутри помещений (`outside` пока не ставится). */
export const installableGameObjects = (list) =>
  (list || []).filter(
    (item) =>
      item &&
      !item.hidden &&
      serverInteriorSceneHash(item.scene) !== null &&
      GAME_OBJECT_ARCHETYPE.test(item.archetype),
  );

/** Есть ли у работы объекты из игры (любые, и скрытые, и снаружи): пустая работа с ними пустой не считается. */
export const interiorHasGameObjects = (work) =>
  Array.isArray(work?.gameObjects) && work.gameObjects.length > 0;

/**
 * Поворот сущности помещения, как он записан в типах: обратный кватернион поворота `Rz · Ry · Rx` (углы в градусах, Z·Y·X — как у кадра, `Euler(x, y, z,
 * "ZYX")`). Для угла θ вокруг Z — `(0, 0, −sin θ/2, cos θ/2)`.
 */
export function gameObjectTypesRotation([rx, ry, rz]) {
  const half = (degrees) => (degrees * Math.PI) / 180 / 2;
  const [cx, sx] = [Math.cos(half(rx)), Math.sin(half(rx))];
  const [cy, sy] = [Math.cos(half(ry)), Math.sin(half(ry))];
  const [cz, sz] = [Math.cos(half(rz)), Math.sin(half(rz))];
  /* q = qz · qy · qx */
  const x = sx * cy * cz - cx * sy * sz;
  const y = cx * sy * cz + sx * cy * sz;
  const z = cx * cy * sz - sx * sy * cz;
  const w = cx * cy * cz + sx * sy * sz;
  return [-x, -y, -z, w].map((value) => round(value, 6));
}
