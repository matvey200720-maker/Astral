/*
 * «Интерьеры серверов» — объекты из игры (28.11.2026, int-models, этап 3б): штатная модель игры, поставленная в помещение интерьера человеком.
 *
 * Как встаёт. Файла модели нет: в файл типов помещения дописывается сущность со штатным архетипом игры — тем же путём, что слой «добавлено Astral»
 * (`additions.js`, `addEntities`: хост `compile-mlo-models` дописывает временный архетип `astral_srv_obj_<n>`, чтобы сущность встала в нужную комнату по
 * точке, потом сущность перенаправляется на штатный архетип игры и ставится в своё место и поворот). Облик и текстуры — игры, один к одному; Majestic при
 * этом не получает ни одной новой модели (клиент отвергает пересобранные модели с именами сервера), а типы сервера дописываются только сущностями.
 *
 * Политика Majestic та же, что у своих объектов (`place-models.js`: слово арены `ASTRAL_ARENA_HALL_ENTITIES` и аварийный выключатель
 * `ASTRAL_SERVER_INTERIORS_MODELS=0`). Имя модели проверяется по оглавлению игры (`game.hasModel`): модель, которой в игре нет, — отказ словами, а не
 * сущность, на которую игра ругнётся. Снаружи объекты не ставятся (карта и манифест не принимаются контейнером интерьера).
 *
 * Оси — те же, что у своих объектов: точка сцены уже в осях MLO. Поворот — `gameObjectTypesRotation` (обратный кватернион, как в типах).
 */

import path from "node:path";
import {
  SERVER_INTERIOR_GAME_OBJECTS_LIMIT,
  gameObjectTypesRotation,
  installableGameObjects,
} from "@modovik/climb-contract/recolor/server-interiors/work-game-objects";
import { serverInteriorSceneHash } from "@modovik/climb-contract/recolor/server-interiors/work-models";
import { joaat, mloEntities, readMapTypes } from "../project-interiors/meta.js";
import {
  addEntities as realAddEntities,
  normalizeAddition,
} from "./additions.js";
import {
  INTERIOR_MODELS_REFUSALS,
  INTERIOR_TYPES_FILE_LIMIT,
  addInteriorModels,
  appendOnlyProblems,
  interiorModelsAllowed,
  mloIn,
  readTypeFiles,
} from "./place-models.js";

/* Временный архетип, что хост дописывает ради комнаты (к имени добавляется хеш помещения — имя архетипа в игре одно на все файлы типов); в файле он остаётся без сущностей, игра его не рисует. */
export const GAME_OBJECT_TEMP_PREFIX = "astral_srv_obj_";
const MB = 1024 * 1024;
const NEAR = 2e-3;

const fill = (template, ...values) =>
  template.replace(/\{(\d+)\}/g, (_, slot) =>
    String(values[Number(slot)] ?? ""),
  );
const hex8 = (hash) => (hash >>> 0).toString(16).padStart(8, "0");
const megabytes = (bytes) => Math.max(1, Math.round(bytes / MB));

/* Слова отказов: шаблоны с `{n}` есть в словаре окна (`zone-server-interiors-models-2811.js`). */
export const GAME_OBJECTS_REFUSALS = Object.freeze({
  tooMany:
    "У интерьера «{0}» {1} объектов из игры, а ставится не больше {2}: уберите лишние.",
  noModel:
    "Модели «{0}» из объектов интерьера «{1}» нет в вашей игре: проверьте имя — объект не записан.",
  lost: "Объект из игры «{0}» интерьера «{1}» после записи не там, где задано, или не встал в помещение — объекты не записаны.",
});

const refuse = (key, ...values) =>
  new Error(fill(GAME_OBJECTS_REFUSALS[key], ...values));

/**
 * Дописывает объекты из игры в `out` (файл типов помещения). Аргументы — как у `addInteriorModels`, плюс `game` (оглавление игры: `hasModel(хеш)`) и
 * `addEntities` (подмена в тестах). Возвращает `{ count, placed, off }`.
 */
export async function addInteriorGameObjects({
  job,
  unit,
  list,
  read,
  out,
  report,
  compile,
  work,
  game = null,
  typeEntries = null,
  readTypes = readMapTypes,
  env = process.env,
  addEntities = realAddEntities,
}) {
  const label = job.label;
  const all = (job.work.gameObjects || []).filter((item) => !item.hidden);
  const outside = all.length - installableGameObjects(all).length;
  if (outside > 0)
    report.unexpressed.push({
      kind: "modelsOutside",
      interior: label,
      count: outside,
    });
  const items = installableGameObjects(all);
  if (!items.length) return { count: 0, placed: [], off: false };
  if (items.length > SERVER_INTERIOR_GAME_OBJECTS_LIMIT)
    throw refuse(
      "tooMany",
      label,
      items.length,
      SERVER_INTERIOR_GAME_OBJECTS_LIMIT,
    );
  if (!interiorModelsAllowed(job.entry.project, env)) {
    report.unexpressed.push({
      kind: "modelsOff",
      interior: label,
      count: items.length,
    });
    if (!out.size) throw new Error(fill(INTERIOR_MODELS_REFUSALS.off, label));
    return { count: 0, placed: [], off: true };
  }
  /* Имя модели — по оглавлению игры; нет оглавления (проба без игры) — проверять нечем, имя берётся как есть. */
  if (game)
    for (const item of items)
      if (!game.hasModel(joaat(item.archetype) >>> 0))
        throw refuse("noModel", item.archetype, label);

  const cache =
    typeEntries?.size > 0
      ? typeEntries
      : await readTypeFiles(list, read, readTypes);
  const groups = new Map();
  for (const item of items) {
    const hash = serverInteriorSceneHash(item.scene);
    if (!unit.mlo.some((mlo) => mlo.hash >>> 0 === hash))
      throw new Error(
        fill(
          "Помещения «{0}» нет в интерьере «{1}»: объект стоит в помещении другой версии пака — переставьте его в нужное помещение.",
          hex8(hash),
          label,
        ),
      );
    const place = mloIn(cache, hash);
    if (!place)
      throw new Error(
        fill(
          "Типов помещения «{0}» нет среди файлов интерьера «{1}»: объект некуда дописать.",
          hex8(hash),
          label,
        ),
      );
    groups.set(hash, {
      place,
      items: [...(groups.get(hash)?.items || []), item],
    });
  }

  const placed = [];
  for (const [hash, { place, items: here }] of groups) {
    const baseBytes = out.get(place.name)?.bytes ?? place.bytes;
    const raws = here.map((item) => {
      const [x, y, z, w] = gameObjectTypesRotation(item.rotation);
      return normalizeAddition({
        archetype: item.archetype,
        mloHash: `0x${hex8(hash)}`,
        position: {
          x: item.position[0],
          y: item.position[1],
          z: item.position[2],
        },
        rotation: { x, y, z, w },
        why: item.label || item.id,
      });
    });
    const grown = await addEntities(baseBytes, {
      mloHash: hash,
      items: raws,
      compile,
      work: path.join(
        work,
        place.name.replace(/[^a-z0-9_.-]/gi, "_"),
        hex8(hash),
      ),
      prefix: `${GAME_OBJECT_TEMP_PREFIX}${hex8(hash)}_`,
    });
    const bytes = Buffer.from(grown.bytes);
    if (bytes.length > INTERIOR_TYPES_FILE_LIMIT)
      throw new Error(
        fill(
          "Файл помещения «{0}» интерьера «{1}» с объектами вышел {2} МБ — больше предела в {3} МБ: уберите часть объектов или сделайте их проще.",
          place.name,
          label,
          megabytes(bytes.length),
          megabytes(INTERIOR_TYPES_FILE_LIMIT + 1),
        ),
      );
    const baseTypes = readTypes(new Uint8Array(baseBytes));
    const patched = readTypes(new Uint8Array(bytes));
    const problems = appendOnlyProblems(baseTypes, patched, hash);
    if (problems.length)
      throw Object.assign(
        new Error(
          fill(
            "Файл помещения «{0}» интерьера «{1}» после записи объектов изменился не только дописанными сущностями — такой файл сервер не примет, объекты не записаны.",
            place.name,
            label,
          ),
        ),
        { problems },
      );
    const archetype = patched.archetypes.find(
      (entry) => entry.mlo && entry.name >>> 0 === hash,
    );
    const entities = mloEntities(archetype);
    here.forEach((item, index) => {
      const added = grown.added[index];
      const entity = entities[added.index];
      const [qx, qy, qz, qw] = gameObjectTypesRotation(item.rotation);
      const near =
        entity &&
        entity.archetype >>> 0 === joaat(item.archetype) >>> 0 &&
        entity.position.every(
          (value, axis) => Math.abs(value - item.position[axis]) < NEAR,
        ) &&
        entity.rotation.every(
          (value, axis) => Math.abs(value - [qx, qy, qz, qw][axis]) < NEAR,
        );
      if (!near) throw refuse("lost", item.archetype, label);
      placed.push({
        id: item.id,
        archetype: item.archetype,
        mlo: hex8(hash),
        file: place.name,
        entity: added.index,
        scene: item.position,
        stored: entity.position,
        rotation: entity.rotation,
        room: archetype.rooms?.[entity.room]?.name || "",
      });
    });
    out.set(place.name, { bytes, painted: 0, shined: 0, objects: true });
  }
  report.gameObjects = {
    count: placed.length,
    placed,
  };
  return { count: placed.length, placed, off: false };
}

/**
 * Один вызов установки (`install.js`): свои объекты (`models`) и объекты из игры (`gameObjects`). Свои — первыми: файл типов, дописанный ими, —
 * основа для сущностей объектов из игры.
 */
export async function addInteriorObjects(args) {
  const models = await addInteriorModels(args);
  const gameObjects = await addInteriorGameObjects(args);
  return { models, gameObjects };
}
