/*
 * «Засаженность вживую» (задача 14.12.2026): участки настоящей карты, на которых ползунок «Сколько сажать» сразу
 * показывает, что встанет в игре.
 *
 * Участок — кусок мира из игры игрока вокруг точки: земля, дороги и дома (сцена `<район>.bin`, как у рощ «В разнобой»)
 * и расстановка (`<район>.json`): деревья Rockstar, места плана посадки (`planting.json`, рядом с участком) и новые рощи
 * «Леса гуще» — тем же `plantTrees`, что у установщика, по каждой ступени ползунка. Модели деревьев и кустов — один общий
 * `models.bin` с тремя уровнями детализации (`scripts/prepare-vegetation-patches.mjs`); листы игры окно читает у игрока.
 *
 * Здесь — места участков и чистая арифметика «что видно при этой работе»: без React и three, чтобы её проверял тест и
 * чтобы кадр и установщик решали одинаково (`plantingFilter`, `densityForestsIn`, `plantingEntity`, `treeChooser`).
 */

import PATCHES_INVENTORY from "./inventory/vegetation-patches.js";
import {
  PLANTING_ROLES,
  plantingEntity,
  plantingFilter,
} from "./vegetation-planting.js";
import {
  densityForestsIn,
  joaatName,
  mixedPlantArchetype,
  treeChooser,
  treeKindOf,
} from "./vegetation-world.js";

export { PATCHES_INVENTORY };

/*
 * По участку на район (`VEGETATION_AREAS`): там, где мест плана посадки больше всего вместе с деревьями Rockstar
 * (`scripts/prepare-vegetation-patches.mjs --list`). `centre` — мировые метры (x, y), `reach` — радиус куска, `view` — вид
 * по умолчанию: орбита над землёй, поближе и сбоку (деревья в кадре крупные, не точки) (`yaw`/`pitch` — углы, `zoom` — множитель расстояния,
 * `height` — на сколько метров середина орбиты над землёй, `span` — поле, где гуляет камера).
 */
export const VEGETATION_PATCHES = Object.freeze(
  [
    { id: "city", area: "city", centre: [822, 141] },
    { id: "vinewood", area: "vinewood", centre: [391, 981] },
    { id: "chumash", area: "chumash", centre: [-3101, 1205] },
    { id: "tataviam", area: "tataviam", centre: [1297, -2379] },
    { id: "harmony", area: "harmony", centre: [1875, 2515] },
    { id: "zancudo", area: "zancudo", centre: [-2476, 3650] },
    { id: "desert", area: "desert", centre: [1727, 3630] },
    { id: "grapeseed", area: "grapeseed", centre: [2701, 4988] },
    { id: "paleto", area: "paleto", centre: [1335, 6463] },
  ].map((place) =>
    Object.freeze({
      ...place,
      reach: 135,
      centre: Object.freeze(place.centre),
      view: Object.freeze({
        yaw: -0.6,
        pitch: 0.5,
        zoom: 0.62,
        height: 4,
        span: 100,
      }),
    }),
  ),
);

/** Участок района или `null`: у каждого района он свой. */
export const vegetationPatch = (area) =>
  VEGETATION_PATCHES.find(
    (place) => place.id === area || place.area === area,
  ) || null;

const prepared = new Map(
  (PATCHES_INVENTORY.patches || []).map((patch) => [patch.id, patch]),
);

/**
 * Готовый участок района: `{ ...место, scene, data, vertices, triangles, ground }` или `null`, если файлы ещё не собраны
 * (опись пуста). `scene` — земля, `data` — расстановка (`parsePatchData`).
 */
export const vegetationPatchReady = (area) => {
  const place = vegetationPatch(area);
  const entry = place ? prepared.get(place.id) : null;
  return place && entry?.scene && entry?.data ? { ...place, ...entry } : null;
};

/** Общий файл моделей деревьев и кустов участков или `null`. */
export const vegetationPatchModels = () => PATCHES_INVENTORY.models || null;

/* Край участка — круг: за ним черная пустота, полоса `PATCH_FADE` м внутри круга гаснет; растения стоят не ближе неё к краю. */
export const PATCH_FADE = 24;
export const patchUseRadius = (place) => place.reach - PATCH_FADE;

/** Ступеней ползунка: 10…100 % шагом 10 — по биту на ступень. */
export const PATCH_STEPS = 10;
/** Часть «ряды вдоль дорог» — первый бит номера набора частей, «полосы и клумбы» — второй. */
export const patchCombo = (density) =>
  (density?.roads === false ? 0 : 1) | (density?.medians === false ? 0 : 2);
/** Ступень 10…100 % → номер бита 0…9. */
export const patchStepBit = (value) =>
  Math.max(0, Math.min(PATCH_STEPS - 1, Math.round(Number(value) / 10) - 1));

/* ------------------------------------------------------------------ *
 * Файл расстановки участка
 * ------------------------------------------------------------------ */

/**
 * Разбор `<район>.json` (версия 2): `areas` — районы по номеру; `models` — модели `models.bin`; `rock` — растения Rockstar
 * `[модель, x, y, z (от точки участка), qx, qy, qz, qw, масштаб XY, масштаб Z, район]`; `slots` — места плана
 * `[x10, y10, z10, роль, ступень, класс, участок ряда, район]`; `forest` — места «Лесов гуще»
 * `[x, y (мировые), z (от точки), масштаб, qz, qw, модель, район, набор0…набор3]`, где набор — биты ступеней 10…100 % при частях
 * «ряды»/«полосы» (`patchCombo`). Бросает на чужом файле.
 */
export function parsePatchData(data) {
  if (
    !data ||
    data.v !== 2 ||
    !Array.isArray(data.models) ||
    !Array.isArray(data.areas) ||
    data.origin?.length !== 3
  )
    throw new Error("Файл участка — не расстановка.");
  for (const key of ["rock", "slots", "forest"])
    if (!Array.isArray(data[key])) throw new Error("Файл участка обрезан.");
  return {
    id: String(data.id || ""),
    area: String(data.area || ""),
    origin: data.origin.map(Number),
    areas: data.areas.map(String),
    models: data.models.map(String),
    rock: data.rock,
    slots: data.slots,
    forest: data.forest,
  };
}

const PLANT_NAMES = new Map();
/** Имя модели по хешу архетипа (деревья Rockstar и посадки) — по именам файла участка. */
function nameByHash(models) {
  const out = new Map();
  for (const name of models) {
    if (!PLANT_NAMES.has(name)) PLANT_NAMES.set(name, joaatName(name));
    out.set(PLANT_NAMES.get(name), name);
  }
  return out;
}

/**
 * Всё, что может встать на участке, одним списком — экземпляры в порядке «Rockstar, места плана, рощи». `mix` — работа
 * (`project.forest`): виды перемешки меняют породу мест и деревьев Rockstar (`treeChooser`, `plantingEntity`,
 * `mixedPlantArchetype` — те же, что у установщика). Экземпляр, чьей модели нет в `models.bin` (игра её не знает), не попадает.
 *
 * Возвращает `{ count, model: Uint16Array, position: Float32Array (метры от точки участка), rotation, scale, kind, part, area,
 * tier, role, mask, world }`; `kind`: 0 — Rockstar, 1 — место плана, 2 — роща. `part`: 0 — ряды (`roads`), 1 — полосы
 * (`medians`), 2 — роща.
 */
export function patchInstances(data, forest) {
  const indexOf = new Map(data.models.map((name, index) => [name, index]));
  const byHash = nameByHash(data.models);
  const chooser = new Map();
  const chooserOf = (area) => {
    if (!chooser.has(area)) chooser.set(area, treeChooser(forest, area));
    return chooser.get(area);
  };
  const mixOf = (area) =>
    forest?.enabled && forest.areas?.includes(area) ? forest.kinds : null;
  const mixKinds = new Map();
  const kindsOf = (area) => {
    const ids = mixOf(area);
    if (!ids) return null;
    const key = ids.join("|");
    if (!mixKinds.has(key))
      mixKinds.set(key, ids.map((id) => treeKindOf(id)).filter(Boolean));
    return mixKinds.get(key);
  };
  const out = [];
  const [ox, oy, oz] = data.origin;
  const push = (item) => {
    const model = indexOf.get(byHash.get(item.hash >>> 0));
    if (model == null) return;
    out.push({ ...item, model });
  };
  /* Rockstar: перемешка заменяет часть деревьев, как `patchForestMap` (хеш места — мировые x, y). */
  for (const row of data.rock) {
    const [model, x, y, z, qx, qy, qz, qw, sxy, sz, areaIndex] = row;
    const area = data.areas[areaIndex];
    const own = data.models[model];
    let hash = joaatName(own);
    const to = chooserOf(area)(hash, x, y);
    if (to) hash = to >>> 0;
    push({
      hash,
      x,
      y,
      z: z + oz,
      rotation: [qx, qy, qz, qw],
      sxy,
      sz,
      kind: 0,
      part: 0,
      area,
      tier: 0,
      role: "",
      mask: 0,
    });
  }
  for (const [
    x10,
    y10,
    z10,
    roleCode,
    tier,
    cls,
    stretch,
    areaIndex,
  ] of data.slots) {
    const role = PLANTING_ROLES[roleCode];
    const area = data.areas[areaIndex];
    const entity = plantingEntity(
      { role, x: x10 / 10, y: y10 / 10, z: z10 / 10, cls, stretch, area },
      mixOf(area),
    );
    const [qx, qy, qz, qw] = entity.rotation;
    push({
      hash: entity.archetype,
      x: entity.position[0],
      y: entity.position[1],
      z: entity.position[2],
      /* Поворот в карте игры хранится обратным: кадр ставит модель так же, как рощи Rockstar. */
      rotation: [-qx, -qy, -qz, qw],
      sxy: entity.scale[0],
      sz: entity.scale[1],
      kind: 1,
      part: role === "row" || role === "minor" || role === "back" ? 0 : 1,
      area,
      tier,
      role,
      mask: 0,
    });
  }
  for (const [
    x,
    y,
    z,
    scale,
    qz,
    qw,
    defaultModel,
    areaIndex,
    ...masks
  ] of data.forest) {
    const area = data.areas[areaIndex];
    const kinds = kindsOf(area);
    let hash = joaatName(data.models[defaultModel]);
    if (kinds?.length) hash = mixedPlantArchetype(x, y, kinds);
    push({
      hash,
      x,
      y,
      z: z + oz,
      rotation: [0, 0, -qz, qw],
      sxy: scale,
      sz: scale,
      kind: 2,
      part: 2,
      area,
      tier: 0,
      role: "forest",
      mask: masks,
    });
  }
  const count = out.length;
  const plan = {
    count,
    model: new Uint16Array(count),
    position: new Float32Array(count * 3),
    rotation: new Float32Array(count * 4),
    scale: new Float32Array(count * 2),
    world: new Float64Array(count * 2),
    kind: new Uint8Array(count),
    part: new Uint8Array(count),
    area: new Array(count),
    tier: new Uint8Array(count),
    role: new Array(count),
    mask: new Array(count),
  };
  out.forEach((item, index) => {
    plan.model[index] = item.model;
    plan.world[index * 2] = item.x;
    plan.world[index * 2 + 1] = item.y;
    plan.position[index * 3] = item.x - ox;
    plan.position[index * 3 + 1] = item.y - oy;
    plan.position[index * 3 + 2] = item.z - oz;
    for (let k = 0; k < 4; k += 1)
      plan.rotation[index * 4 + k] = item.rotation[k];
    plan.scale[index * 2] = item.sxy;
    plan.scale[index * 2 + 1] = item.sz;
    plan.kind[index] = item.kind;
    plan.part[index] = item.part;
    plan.area[index] = item.area;
    plan.tier[index] = item.tier;
    plan.role[index] = item.role;
    plan.mask[index] = item.mask;
  });
  return plan;
}

/**
 * Что видно при засаженности `density`: `Uint8Array` по экземплярам (`patchInstances`). Rockstar — всегда; места плана —
 * `plantingFilter` (роль, ступень, район, части); рощи — `densityForestsIn` и бит ступени набора частей. Считается за долю
 * миллисекунды на сотни экземпляров: ползунок не пересобирает кадр.
 */
export function patchVisible(plan, density) {
  const visible = new Uint8Array(plan.count);
  const value = Number(density?.value) || 0;
  const keep = plantingFilter(density);
  const combo = patchCombo(density);
  const bit = patchStepBit(value);
  for (let index = 0; index < plan.count; index += 1) {
    const kind = plan.kind[index];
    if (kind === 0) visible[index] = 1;
    else if (kind === 1)
      visible[index] = keep(
        plan.role[index],
        plan.tier[index] / 100,
        plan.area[index],
      )
        ? 1
        : 0;
    else
      visible[index] =
        value > 0 &&
        densityForestsIn(density, plan.area[index]) &&
        (plan.mask[index][combo] >> bit) & 1
          ? 1
          : 0;
  }
  return visible;
}

/** Сколько новых деревьев при этой работе (без Rockstar): окно подписывает ползунок и кадр. */
export function patchAdded(plan, visible) {
  let added = 0;
  for (let index = 0; index < plan.count; index += 1)
    if (visible[index] && plan.kind[index] !== 0) added += 1;
  return added;
}
