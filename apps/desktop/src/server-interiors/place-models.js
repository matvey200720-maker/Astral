/*
 * «Интерьеры серверов» — свои новые объекты интерьера (28.11.2026, int-models, шаг 1б).
 *
 * Путь единственный, проверенный в альфе на арене Majestic (`recolor-place-models.js`, `buildPlaceModels` → `compile-mlo-models`): каждый объект — своя
 * модель игры под СВОИМ именем `astral_si<номер интерьера>_m<N>.ydr` (не именем сервера) и дописанная сущность того MLO, где объект стоит; файл типов
 * сервера дописывается только архетипом и сущностью, а модели сервера не пересобираются (сторож строения остаётся: у Majestic клиент отвергает
 * пересобранные модели с именами сервера, `docs/beta/incident-2026-11-20-majestic-arena-shell-rebuilt.md`).
 *
 * Оси. Кадр интерьера строится из `.ytyp` без поворота экземпляра (`project-interiors/scene.js`), поэтому точка сцены уже в осях MLO: перевод — тождество
 * (экземпляр `{ position: [0,0,0], rotation: [0,0,0,1] }`, как `shopModelInterior` у «Интерьеров магазинов»). Модель собирается вокруг своей оси (кость
 * барабана), сущность сдвигается на неё: положение в типах = точка сцены − ось. После записи файл читается обратно: архетип, сущность, комната и
 * «положение + ось = точка сцены» сверяются (`placed` в отчёте).
 *
 * Политика Majestic = политика арены Majestic, снятая по коду: объекты в зале — дописанной сущностью по слову `ASTRAL_ARENA_HALL_ENTITIES`
 * (`hallEntitiesEnabledFrom`; в альфе канал ставит `1` сам, `arena-alpha-channel.js`), слово выключено — объекты не пишутся и называются словами.
 * У GTA 5 RP модели из игры самого игрока, сверять нечего, — путь открыт.
 *
 * Чего нет. Движения и живой картинки (клипов `.ycd` в контейнере интерьера быть не может, строгая проверка доверия принимает `ytd/ydr/ydd/yft/ytyp`):
 * движение выключено, гифка встаёт первым кадром. Снаружи объекты не ставятся: нужны карта и манифест (`compile-placements`, `_manifest.ymf`).
 */

import {
  SERVER_INTERIOR_MODELS_LIMIT,
  installableInteriorModels,
  serverInteriorSceneHash,
} from "@modovik/climb-contract/recolor/server-interiors/work-models";
import { shownPlaceModels } from "@modovik/climb-contract/recolor/place-models";
import { gifSurfaceFrame } from "@modovik/climb-contract/recolor/gif-surface";
import { guardActive } from "../arena-shell-guard.js";
import { joaat, mloEntities, readMapTypes } from "../project-interiors/meta.js";
import {
  buildPlaceModels,
  decodePlaceModelImages,
  hallEntitiesEnabledFrom,
} from "../recolor-place-models.js";

const MB = 1024 * 1024;
/* Пределы арены: файл помещения — `HALL_FILE_LIMIT` (16 МБ без байта), файл модели — 64 МБ (`PLACE_MODEL_MAX_VERTICES` держит сетку заметно меньше). */
export const INTERIOR_TYPES_FILE_LIMIT = 16 * MB - 1;
export const INTERIOR_MODEL_FILE_LIMIT = 64 * MB;
const IDENTITY = Object.freeze({
  position: Object.freeze([0, 0, 0]),
  rotation: Object.freeze([0, 0, 0, 1]),
});
const TYPES = /\.ytyp$/i;
/* Допуск сверки положения: положение пишется с четырьмя знаками, хранится числом с плавающей точкой одинарной точности. */
const NEAR = 2e-3;

const fill = (template, ...values) =>
  template.replace(/\{(\d+)\}/g, (_, slot) =>
    String(values[Number(slot)] ?? ""),
  );
const hex8 = (hash) => (hash >>> 0).toString(16).padStart(8, "0");
const megabytes = (bytes) => Math.max(1, Math.round(bytes / MB));
const isResource = (bytes) =>
  bytes.length >= 16 &&
  [..."RSC7"].every((char, at) => bytes[at] === char.charCodeAt(0));

/* Слова отказов: шаблоны с `{n}` есть в словаре окна (`zone-server-interiors-models-2811.js`). */
export const INTERIOR_MODELS_REFUSALS = Object.freeze({
  off: "Свои объекты интерьера «{0}» сейчас не ставятся: на Majestic они идут только в Astral Alpha (или выключены аварийным выключателем) — объекты не записаны.",
  tooMany:
    "У интерьера «{0}» {1} своих объектов, а ставится не больше {2}: уберите лишние.",
  noRoom:
    "Помещения «{0}» нет в интерьере «{1}»: объект стоит в помещении другой версии пака — переставьте его в нужное помещение.",
  noTypes:
    "Типов помещения «{0}» нет среди файлов интерьера «{1}»: объект некуда дописать.",
  typesBig:
    "Файл помещения «{0}» интерьера «{1}» с объектами вышел {2} МБ — больше предела в {3} МБ: уберите часть объектов или сделайте их проще.",
  modelBig:
    "Модель объекта «{0}» интерьера «{1}» вышла {2} МБ — больше предела в {3} МБ: сделайте её проще.",
  changed:
    "Файл помещения «{0}» интерьера «{1}» после записи объектов изменился не только дописанными сущностями — такой файл сервер не примет, объекты не записаны.",
  lost: "Объект «{0}» интерьера «{1}» после записи не там, где задано, или не встал в помещение — объекты не записаны.",
  unexpected:
    "Сборка объектов интерьера «{0}» вернула лишний файл «{1}» — такой файл в интерьер сервера не кладётся.",
});

/* Что не поставлено, но не мешает остальному: `report.unexpressed` с `kind`; русские строки те же, что в словаре окна. */
export const INTERIOR_MODELS_NOTES = Object.freeze({
  modelsOff:
    "Свои объекты интерьера «{0}» сейчас не ставятся: на Majestic они идут только в Astral Alpha (или выключены аварийным выключателем) — объекты не записаны.",
  modelsOutside:
    "Снаружи свои объекты пока не ставятся: объектов снаружи у интерьера «{0}» — {1}, они остались в работе, но в игру не поехали.",
  modelsSkipped:
    "Объект «{0}» интерьера «{1}» не записан: у его помещения нет места в сцене.",
});

const refuse = (key, ...values) =>
  new Error(fill(INTERIOR_MODELS_REFUSALS[key], ...values));

/**
 * Включён ли путь для проекта. Аварийный выключатель `ASTRAL_SERVER_INTERIORS_MODELS=0` гасит объекты у всех проектов. Majestic — ещё и по слову арены
 * (`ASTRAL_ARENA_HALL_ENTITIES`, в альфе канал ставит `1` сам), остальные проекты — иначе всегда.
 */
export function interiorModelsAllowed(project, env = process.env) {
  if (String(env.ASTRAL_SERVER_INTERIORS_MODELS ?? "").trim() === "0")
    return false;
  if (!guardActive(project)) return true;
  return hallEntitiesEnabledFrom(env.ASTRAL_ARENA_HALL_ENTITIES);
}

/* Разбор файлов типов интерьера: имя файла → `{ bytes, types }`, если их ещё не читали. */
export async function readTypeFiles(list, read, readTypes) {
  const cache = new Map();
  for (const [name, at] of list) {
    if (!TYPES.test(name)) continue;
    const bytes = await read(at).catch(() => null);
    if (!bytes || !isResource(bytes)) continue;
    try {
      cache.set(name, {
        bytes: Buffer.from(bytes),
        types: readTypes(new Uint8Array(bytes)),
      });
    } catch {
      /* типы, которых мы не читаем, объекты не трогают */
    }
  }
  return cache;
}

export const mloIn = (cache, hash) => {
  for (const [name, item] of cache) {
    const archetype = item.types.archetypes.find(
      (entry) => entry.mlo && entry.name >>> 0 === hash >>> 0,
    );
    if (archetype) return { name, archetype, bytes: item.bytes };
  }
  return null;
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const startsWith = (longer, shorter) =>
  Array.isArray(longer) &&
  Array.isArray(shorter) &&
  longer.length >= shorter.length &&
  shorter.every((item, index) => same(item, longer[index]));
const contains = (outer, inner) =>
  outer.min.every((value, axis) => value <= inner.min[axis] + 1e-4) &&
  outer.max.every((value, axis) => value >= inner.max[axis] - 1e-4);

/**
 * Файл типов после записи объектов отличается от исходного только дописанным: архетипов и сущностей MLO больше, а прежние — те же; у комнат — прежние
 * привязки вещей плюс новые; порталы, наборы сущностей и чужие помещения целы. Возвращает перечень расхождений (пусто — сверка пройдена).
 */
export function appendOnlyProblems(baseTypes, patchedTypes, mloHash) {
  const problems = [];
  const before = baseTypes.archetypes;
  const after = patchedTypes.archetypes;
  if (after.length < before.length) problems.push("архетипов стало меньше");
  before.forEach((item, index) => {
    const next = after[index];
    if (!next || next.name >>> 0 !== item.name >>> 0) {
      problems.push(`архетип ${index} не на месте`);
      return;
    }
    if (item.mlo !== next.mlo) problems.push(`архетип ${index} сменил вид`);
    const target = item.mlo && item.name >>> 0 === mloHash >>> 0;
    if (!target) {
      if (!same(item, next)) problems.push(`архетип ${index} изменён`);
      return;
    }
    if (!same(item.portals, next.portals)) problems.push("порталы изменены");
    if (!same(item.entitySets, next.entitySets))
      problems.push("наборы сущностей изменены");
    if (!startsWith(next.entities, item.entities))
      problems.push("прежние сущности помещения изменены");
    if (
      !contains(
        { min: next.bbMin, max: next.bbMax },
        { min: item.bbMin, max: item.bbMax },
      )
    )
      problems.push("рамка помещения сузилась");
    if (next.rooms.length !== item.rooms.length)
      problems.push("число комнат изменилось");
    item.rooms.forEach((room, at) => {
      const grown = next.rooms[at];
      if (!grown) return;
      const { attached: roomAttached, ...roomRest } = room;
      const { attached: grownAttached, ...grownRest } = grown;
      if (!same(roomRest, grownRest)) problems.push(`комната ${at} изменена`);
      if (!startsWith(grownAttached, roomAttached))
        problems.push(`привязки комнаты ${at} изменены`);
    });
  });
  return problems;
}

/**
 * Дописывает свои объекты интерьера в `out` (имя файла → `{ bytes, … }`), общую карту файлов задания: модели `astral_si…` и файл типов с дописанными
 * сущностями. `job` — `{ entry, work, label }`, `unit` — интерьер каталога (`mlo` с хешами), `list`/`read` — файлы пака, `compile` — нативный хост,
 * `work` — пустая рабочая папка, `images` — картинки и сетки из окна (`modelImages`, `modelMeshes`), `typeEntries` — уже разобранные типы (если есть).
 * Возвращает `{ count, placed, off }`; не поставленное называет в `report.unexpressed`, невозможное — отказом словами.
 */
export async function addInteriorModels({
  job,
  unit,
  list,
  read,
  out,
  report,
  compile,
  work,
  images = null,
  typeEntries = null,
  readTypes = readMapTypes,
  env = process.env,
}) {
  const label = job.label;
  const all = shownPlaceModels(job.work.models || []);
  const outside = all.length - installableInteriorModels(all).length;
  if (outside > 0)
    report.unexpressed.push({
      kind: "modelsOutside",
      interior: label,
      count: outside,
    });
  const models = installableInteriorModels(all);
  if (!models.length) return { count: 0, placed: [], off: false };
  if (models.length > SERVER_INTERIOR_MODELS_LIMIT)
    throw refuse("tooMany", label, models.length, SERVER_INTERIOR_MODELS_LIMIT);
  if (!interiorModelsAllowed(job.entry.project, env)) {
    report.unexpressed.push({
      kind: "modelsOff",
      interior: label,
      count: models.length,
    });
    if (!out.size) throw refuse("off", label);
    return { count: 0, placed: [], off: true };
  }

  const cache =
    typeEntries?.size > 0
      ? typeEntries
      : await readTypeFiles(list, read, readTypes);
  const places = new Map();
  for (const item of models) {
    const hash = serverInteriorSceneHash(item.scene);
    if (places.has(hash)) continue;
    if (!unit.mlo.some((mlo) => mlo.hash >>> 0 === hash))
      throw refuse("noRoom", hex8(hash), label);
    const place = mloIn(cache, hash);
    if (!place) throw refuse("noTypes", hex8(hash), label);
    places.set(hash, place);
  }

  /* Движения и живой картинки в контейнере интерьера быть не может: движение — «Стоит», гифка — первым кадром. */
  const prepared = models.map((item) => ({
    ...item,
    motion: "none",
    animation: undefined,
  }));
  const sources = await decodePlaceModelImages(models, images || {});
  for (const item of models)
    if (item.animation && sources.pictures.has(item.asset))
      sources.pictures.set(
        item.asset,
        gifSurfaceFrame(sources.pictures.get(item.asset), item.animation, 0),
      );

  const setId = `si${unit.id}`;
  const built = await buildPlaceModels(setId, prepared, {
    ...sources,
    origin: (scene) =>
      serverInteriorSceneHash(scene) === null ? null : [0, 0, 0],
    interior: (scene) => {
      const hash = serverInteriorSceneHash(scene);
      const place = hash === null ? null : places.get(hash);
      if (!place) return null;
      return {
        file: place.name,
        mlo: hash,
        instance: IDENTITY,
        /* Основа — файл типов, каким он уже стал в этой сборке (спрятанные вещи, слой добавок), а не исходный. */
        read: async () => out.get(place.name)?.bytes ?? place.bytes,
      };
    },
    compile,
    stateDir: work,
  });

  const typeFiles = new Set([...places.values()].map((place) => place.name));
  for (const file of built.files) {
    const name = file.name.toLowerCase();
    if (TYPES.test(name) && typeFiles.has(name)) {
      if (file.bytes.length > INTERIOR_TYPES_FILE_LIMIT)
        throw refuse(
          "typesBig",
          name,
          label,
          megabytes(file.bytes.length),
          megabytes(INTERIOR_TYPES_FILE_LIMIT + 1),
        );
    } else if (/^astral_si[a-z0-9]+_m\d+\.ydr$/.test(name)) {
      if (file.bytes.length > INTERIOR_MODEL_FILE_LIMIT)
        throw refuse(
          "modelBig",
          name,
          label,
          megabytes(file.bytes.length),
          megabytes(INTERIOR_MODEL_FILE_LIMIT),
        );
    } else throw refuse("unexpected", label, name);
  }

  /* Сверка записанного: прежний файл типов — только с дописанным, каждая сущность — на своём месте. */
  const placedRows = built.report.placed || [];
  const finals = new Map();
  for (const file of built.files) {
    const name = file.name.toLowerCase();
    if (!typeFiles.has(name)) continue;
    const base = [...places.values()].find((place) => place.name === name);
    const baseBytes = out.get(name)?.bytes ?? base.bytes;
    const baseTypes = readTypes(new Uint8Array(baseBytes));
    const patchedTypes = readTypes(new Uint8Array(file.bytes));
    const hashes = [...places].filter(([, place]) => place.name === name);
    for (const [hash] of hashes) {
      const problems = appendOnlyProblems(baseTypes, patchedTypes, hash);
      if (problems.length)
        throw Object.assign(refuse("changed", name, label), { problems });
    }
    finals.set(name, patchedTypes);
  }
  const placed = [];
  const taken = new Map();
  for (const row of placedRows) {
    const patchedTypes = finals.get(String(row.file).toLowerCase());
    const archetype = patchedTypes?.archetypes.find(
      (entry) => entry.mlo && entry.name >>> 0 === row.mlo >>> 0,
    );
    const modelHash = joaat(row.name) >>> 0;
    const entities = archetype ? mloEntities(archetype) : [];
    const item = prepared.find((candidate) => candidate.id === row.id);
    const used = taken.get(row.mlo) || new Set();
    const at = entities.findIndex(
      (entity, index) =>
        entity.archetype >>> 0 === modelHash && !used.has(index),
    );
    const entity = at >= 0 ? entities[at] : null;
    const declared = patchedTypes?.archetypes.some(
      (entry) => !entry.mlo && entry.name >>> 0 === modelHash,
    );
    const here = entity
      ? entity.position.map((value, axis) => value + (row.pivot?.[axis] || 0))
      : null;
    if (
      !entity ||
      !declared ||
      !item ||
      !here.every((value, axis) => Math.abs(value - item.position[axis]) < NEAR)
    )
      throw refuse("lost", row.name, label);
    used.add(at);
    taken.set(row.mlo, used);
    placed.push({
      id: row.id,
      model: row.name,
      mlo: hex8(row.mlo),
      file: row.file,
      entity: at,
      scene: item.position,
      stored: entity.position,
      pivot: row.pivot,
      room: archetype.rooms?.[entity.room]?.name || "",
    });
  }
  for (const id of built.report.skipped || [])
    report.unexpressed.push({
      kind: "modelsSkipped",
      interior: label,
      name: id,
    });

  for (const file of built.files)
    out.set(file.name.toLowerCase(), {
      bytes: Buffer.from(file.bytes),
      painted: 0,
      shined: 0,
      objects: true,
    });
  report.objects = {
    count: placed.length,
    files: built.files.map((file) => file.name.toLowerCase()).sort(),
    placed,
  };
  return { count: placed.length, placed, off: false };
}
