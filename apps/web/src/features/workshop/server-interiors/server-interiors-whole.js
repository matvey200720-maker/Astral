/*
 * «Интерьеры серверов»: все помещения набора одной сценой (`project-interiors/whole.js` главного процесса, залы казино). Номер вещи в кадре —
 * начало помещения плюс её номер там; работа хранит прежние ключи (`<номер>` и `<помещение>:<номер>`), и перевод — только здесь. Панели
 * («Предметы», «Листы») видят текущее помещение — выборку из общей сцены. Чистый модуль без React.
 */

import { partsSceneOf } from "../items-panel/scene-parts.js";
import { roomHex } from "../majestic-interiors-editor/majestic-interiors-entries.js";
import { entityKeyOf } from "./server-interiors-keys.js";
import { numberOfKey } from "./server-interiors-own-look.js";

/** Таблица помещений общей сцены или `null` — сцена одного помещения. */
export const wholeTableOf = (scene) =>
  scene?.state === "ready" && scene.whole?.length ? scene.whole : null;

export const entryOfRoom = (table, room) =>
  table?.find((item) => item.room === room) || null;

export const entryOfNumber = (table, number) =>
  table?.find(
    (item) => number >= item.base && number < item.base + item.count,
  ) || null;

/**
 * Номера кадра ↔ ключи работы: `keyOf(номер)`, `numberOf(ключ)` (чужой — `null`), `localOf(номер)` (номер в своём помещении), `roomOf(номер)`.
 * Без таблицы сцена — одно помещение `room`, номера кадра и есть номера помещения.
 */
export function frameNumbers({ unit, table, room }) {
  if (!table)
    return {
      keyOf: (number) => entityKeyOf(unit, room, number),
      numberOf: (key) => numberOfKey(unit, room, key),
      localOf: (number) => number,
      roomOf: () => room,
    };
  const first = unit?.mlo?.[0] ? roomHex(unit.mlo[0]) : "";
  const localOf = (number) => {
    const entry = entryOfNumber(table, number);
    return entry ? number - entry.base : number;
  };
  const roomOf = (number) => entryOfNumber(table, number)?.room || room;
  return {
    keyOf: (number) => entityKeyOf(unit, roomOf(number), localOf(number)),
    numberOf: (key) => {
      const at = key.indexOf(":");
      const entry = entryOfRoom(table, at < 0 ? first : key.slice(0, at));
      const local = Number(key.slice(at + 1));
      return entry &&
        Number.isInteger(local) &&
        local >= 0 &&
        local < entry.count
        ? entry.base + local
        : null;
    },
    localOf,
    roomOf,
  };
}

const AXES = [0, 1, 2];

/* Точка из осей помещения в оси общей сцены: поворот экземпляра прямой (как у `turned` главного процесса), потом сдвиг. */
const rotate = ([x, y, z, w], [a, b, c]) => {
  const t = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)];
  return [
    a + w * t[0] + (y * t[2] - z * t[1]),
    b + w * t[1] + (z * t[0] - x * t[2]),
    c + w * t[2] + (x * t[1] - y * t[0]),
  ];
};
const turnDegrees = (value) => ((((value + 180) % 360) + 360) % 360) - 180;

/**
 * Свои объекты помещения (в его осях: `position`, углы `rotation` в градусах — `Euler(…, "ZYX")`, `normal`) в осях общей сцены. Залы стоят
 * только поворотом вокруг вертикали, поэтому поворот объекта — тот же плюс курс зала.
 */
export function placeInFrame(models, entry) {
  if (!models?.length || !entry?.position) return models || [];
  const q = entry.rotation || [0, 0, 0, 1];
  const yaw = (2 * Math.atan2(q[2], q[3]) * 180) / Math.PI;
  return models.map((item) => ({
    ...item,
    position: rotate(q, item.position || [0, 0, 0]).map(
      (value, axis) => value + entry.position[axis],
    ),
    ...(item.rotation
      ? {
          rotation: [
            item.rotation[0],
            item.rotation[1],
            turnDegrees(item.rotation[2] + yaw),
          ],
        }
      : {}),
    ...(item.normal ? { normal: rotate(q, item.normal) } : {}),
  }));
}

/**
 * Помещение из общей сцены: его части и сетки (номера вещей прежние, номера частей — по новому списку), рамка по частям. Номера материалов
 * прежние; у материалов других помещений имя стёрто, чтобы список листов называл только свои. Листы и вершины не копируются.
 */
export function roomAsset(asset, entry) {
  if (!asset || !entry) return asset;
  const inside = (entity) =>
    entity >= entry.base && entity < entry.base + entry.count;
  const parts = [];
  const places = new Map();
  (asset.parts || []).forEach((part, at) => {
    if (!inside(part?.entity)) return;
    places.set(at, parts.length);
    parts.push(part);
  });
  /* Номер сетки сцены целиком у каждой сетки выборки (`wholeMesh`): кадр и щелчок живут в номерах сцены, панели — в номерах выборки. */
  const meshes = [];
  const wholeMesh = [];
  asset.meshes.forEach((mesh, at) => {
    if (!places.has(mesh.part)) return;
    wholeMesh.push(at);
    meshes.push({ ...mesh, part: places.get(mesh.part) });
  });
  const used = new Set(meshes.map((mesh) => mesh.material));
  const materials = (asset.materials || []).map((material, at) =>
    used.has(at) ? material : { ...material, name: "", surface: "" },
  );
  const boxed = parts.filter((part) => part.bounds?.min && part.bounds.max);
  const bounds = boxed.length
    ? {
        min: AXES.map((axis) =>
          Math.min(...boxed.map((part) => part.bounds.min[axis])),
        ),
        max: AXES.map((axis) =>
          Math.max(...boxed.map((part) => part.bounds.max[axis])),
        ),
      }
    : asset.bounds;
  /* Лампы помещения: у каждой номер вещи сцены (`n`), как у частей. */
  const lamps = Array.isArray(asset.lamps) ? asset.lamps.filter((lamp) => inside(lamp?.n)) : null;
  return {
    ...asset,
    parts,
    meshes,
    materials,
    bounds,
    wholeMesh: Int32Array.from(wholeMesh),
    ...(lamps ? { lamps } : {}),
  };
}

/* Номер сетки выборки по номеру сетки сцены целиком — одна таблица на выборку. */
const roomMeshOf = new WeakMap();

/**
 * Попадание кадра общей сцены (номер сетки — сцены целиком) в номерах выборки помещения `asset` (`roomAsset`): сетки не из помещения — `-1`.
 * Не выборка (своя сцена помещения) — попадание как есть.
 */
export function hitInRoom(asset, hit) {
  const whole = asset?.wholeMesh;
  if (!whole || !hit || !Number.isInteger(hit.meshIndex)) return hit;
  let index = roomMeshOf.get(asset);
  if (!index) roomMeshOf.set(asset, (index = new Map(Array.from(whole, (at, own) => [at, own]))));
  return { ...hit, meshIndex: index.get(hit.meshIndex) ?? -1 };
}

const wholeViews = new WeakMap();
const spansInWhole = (whole, spans) => {
  if (!spans) return spans;
  const out = Int32Array.from(spans);
  for (let at = 0; at + 2 < out.length; at += 3) out[at] = whole[out[at]] ?? -1;
  return out;
};

/**
 * Части вещи, посчитанные по выборке помещения (`scenePartsOf` по `roomAsset`), — в номерах сеток сцены целиком: кадру общей сцены (щелчок по
 * части модели-набора, подсветка части). Номер части и порядок те же. Части не выборки — как есть. Одна копия на список частей.
 */
export function partsInWhole(parts) {
  const whole = partsSceneOf(parts)?.wholeMesh;
  if (!whole || !Array.isArray(parts) || !parts.length) return parts;
  let found = wholeViews.get(parts);
  if (!found)
    wholeViews.set(
      parts,
      (found = parts.map((part) => {
        const copy = Object.defineProperties({}, Object.getOwnPropertyDescriptors(part));
        copy.runs = spansInWhole(whole, part.runs);
        if (part.own) copy.own = spansInWhole(whole, part.own);
        return copy;
      })),
    );
  return found;
}

const roomAssets = new WeakMap();

/**
 * Та же выборка, но одна на пару «сцена, помещение»: панели, камера и расчёт точки глаза получают один объект, и посчитанное за ним
 * (грани лучей, глаз, коробки вещей) не пересчитывается на каждый выбор зала.
 */
export function roomAssetOf(asset, entry) {
  if (!asset || !entry) return asset;
  let own = roomAssets.get(asset);
  if (!own) roomAssets.set(asset, (own = new WeakMap()));
  let found = own.get(entry);
  if (!found) own.set(entry, (found = roomAsset(asset, entry)));
  return found;
}
