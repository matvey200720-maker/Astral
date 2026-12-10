/*
 * Часть работы про гирлянды: что хранит работа и что получает дерево.
 *
 * Лесенка «все деревья → группа → это дерево». Значение раздела:
 *
 *   { on, <поля вида>, groups: { <группа>: { часть полей } },
 *     models: { <модель>: { часть полей } } }
 *
 * Общие поля — вид гирлянды для всех (`TREE_LOOK`), `on` — висит ли она. Группа
 * (`palm`, `broadleaf`, `conifer`, `bush` — из описи) и модель переопределяют
 * только то, что названо; действующее для дерева — общие ← группа ← модель, а
 * `on` идёт той же лесенкой («на всех включено, на пальмах выключено, на этой
 * пальме включено»). Переопределения хранятся так, как их задали, — смена
 * общего вида не меняет уже заданное дереву.
 *
 * Прежняя работа `{ on, look, scope, own }` читается без потерь: `look` — общий
 * вид, `own` переезжает в `models`, а «куда вешать» (`scope`) — в `on` групп и
 * моделей. Лесенку считает `resolveTreeSettings` из `tree-overrides.js`, когда
 * он есть; пока здесь своя та же по смыслу.
 */

import {
  TREE_AUTO,
  TREE_AUTO_FIELDS,
  TREE_GARLAND_KIND_IDS,
  TREE_LIMITS,
  TREE_LOOK,
  TREE_PLACES,
  normalizeTreeLook,
} from "./garlands.js";
import { treeDlcPlace } from "./tree-reach.js";

/** Группы деревьев описи (`tree-set.js`). */
export const TREE_GROUP_IDS = Object.freeze([
  "palm",
  "broadleaf",
  "conifer",
  "bush",
]);

/** Поля, что можно переопределить на любом уровне: весь вид и «висит ли». */
export const GARLAND_FIELDS = Object.freeze(["on", ...Object.keys(TREE_LOOK)]);

const MODEL_NAME = /^[a-z0-9_]{1,64}$/;
const MAX_MODELS = 400;

const isObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/* Одно поле: на уровне переопределения — «как задали» в границах; нечитаемое — пропадает. */
function fieldOf(field, value) {
  if (field === "on" || field === "rainbow")
    return typeof value === "boolean" ? { [field]: value } : null;
  if (field === "kind")
    return TREE_GARLAND_KIND_IDS.includes(value) ? { kind: value } : null;
  if (field === "place")
    return TREE_PLACES.includes(value) ? { place: value } : null;
  if (field === "colour" || field === "accent")
    return /^#[0-9a-f]{6}$/i.test(String(value || ""))
      ? { [field]: String(value).toUpperCase() }
      : null;
  /* «По размеру дерева» — 0 или «auto» в шаге витка, шаге и числе огоньков. */
  if (
    TREE_AUTO_FIELDS.includes(field) &&
    (value === TREE_AUTO || value === "auto")
  )
    return { [field]: TREE_AUTO };
  const number = Number(value);
  if (value === "" || value === null || !Number.isFinite(number)) return null;
  const [low, high] = TREE_LIMITS[field];
  return { [field]: Math.min(high, Math.max(low, Math.round(number))) };
}

/** Переопределение одного уровня: только известные поля, в границах; пустое — `null`. */
export function cleanOverride(source) {
  if (!isObject(source)) return null;
  const part = {};
  for (const field of GARLAND_FIELDS)
    if (Object.hasOwn(source, field))
      Object.assign(part, fieldOf(field, source[field]));
  return Object.keys(part).length ? part : null;
}

function cleanLevel(source, allowed, limit) {
  const result = {};
  if (!isObject(source)) return result;
  const entries = Object.entries(source)
    .map(([key, value]) => [String(key).toLowerCase(), value])
    .filter(([key]) => allowed(key))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, limit);
  for (const [key, value] of entries) {
    const part = cleanOverride(value);
    if (part) result[key] = part;
  }
  return result;
}

const names = (list) =>
  [
    ...new Set(
      (Array.isArray(list) ? list : []).map((item) =>
        String(item).toLowerCase(),
      ),
    ),
  ]
    .filter((item) => MODEL_NAME.test(item))
    .slice(0, MAX_MODELS);

/* Прежняя работа `{ on, look, scope, own }` → новая форма. */
function migrated(given) {
  const scope = isObject(given.scope) ? given.scope : {};
  const all = scope.all !== false;
  const selected = given.on === true;
  const groups = {};
  const models = {};
  for (const id of names(scope.groups)) groups[id] = { on: selected };
  for (const id of names(scope.models)) models[id] = { on: selected };
  for (const [model, own] of Object.entries(
    isObject(given.own) ? given.own : {},
  ))
    models[String(model).toLowerCase()] = {
      ...(models[String(model).toLowerCase()] || {}),
      ...(isObject(own) ? own : {}),
    };
  return {
    ...(isObject(given.look) ? given.look : {}),
    on: selected && all,
    groups,
    models,
  };
}

/** Раздел «Гирлянды» работы в границах договора: чужое отбрасывается, старая форма читается. */
export function normalizeTreeGarlands(source) {
  const given = isObject(source) ? source : {};
  const current =
    given.look || given.scope || given.own ? migrated(given) : given;
  const look = normalizeTreeLook(current);
  return {
    on: current.on === true,
    ...look,
    groups: cleanLevel(current.groups, (id) => TREE_GROUP_IDS.includes(id), 4),
    models: cleanLevel(current.models, (id) => MODEL_NAME.test(id), MAX_MODELS),
  };
}

/** Общие поля раздела — как вид гирлянды для всех. */
export const garlandBase = (section) => {
  const work = normalizeTreeGarlands(section);
  return {
    on: work.on,
    look: normalizeTreeLook(
      Object.fromEntries(
        Object.entries(work).filter(
          ([key]) => key !== "on" && key !== "groups" && key !== "models",
        ),
      ),
    ),
  };
};

/**
 * Действующие настройки дерева: `{ on, look, source }`. `tree` — запись описи
 * (`model`, `group`); `source` — на каком уровне лежит каждое переопределённое
 * поле: `{ поле: "group" | "model" }` (для пометки «своё» в окне).
 */
export function treeGarlandSettings(section, tree) {
  const work = normalizeTreeGarlands(section);
  const model = String(tree?.model || "").toLowerCase();
  const group = String(tree?.group || "");
  const { groups, models, ...common } = work;
  const merged = { ...common };
  const source = {};
  for (const [level, part] of [
    ["group", groups[group]],
    ["model", models[model]],
  ])
    for (const [field, value] of Object.entries(part || {})) {
      merged[field] = value;
      source[field] = level;
    }
  const { on, ...rest } = merged;
  return { on, look: normalizeTreeLook(rest), source };
}

/** Уровни лесенки: все деревья, группа дерева, это дерево. */
export const GARLAND_LEVELS = Object.freeze(["all", "group", "model"]);

/* Куда писать переопределение на уровне: `null` — в общие поля. */
function slot(level, tree) {
  if (level === "group" && TREE_GROUP_IDS.includes(String(tree?.group)))
    return { bag: "groups", key: String(tree.group) };
  const model = String(tree?.model || "").toLowerCase();
  if (level === "model" && MODEL_NAME.test(model))
    return { bag: "models", key: model };
  return null;
}

/**
 * Значения на уровне для окна: `{ on, look, own }`. На «все» — общие поля; на
 * «группу» и «дерево» — то, что действует там (общие ← группа ← модель), а
 * `own` — какие поля заданы именно на этом уровне (для пометки «своё»).
 */
export function garlandLevelValues(
  section,
  { level = "all", tree = null } = {},
) {
  const work = normalizeTreeGarlands(section);
  const where = slot(level, tree);
  if (!where) {
    const { on, look } = garlandBase(work);
    return { on, look, own: [] };
  }
  /* На уровне группы дерево-переопределения не считаются: окно показывает, что получит вся группа. */
  const settings = treeGarlandSettings(
    level === "group" ? { ...work, models: {} } : work,
    tree,
  );
  return {
    on: settings.on,
    look: settings.look,
    own: Object.keys(work[where.bag][where.key] || {}),
  };
}

/**
 * Записать правку на уровень: `patch` — часть полей (и `on`). На «все» —
 * общие поля, на «группу» и «дерево» — переопределение этого уровня. Возвращает
 * новый раздел.
 */
export function setGarlandLevel(
  section,
  { level = "all", tree = null } = {},
  patch = {},
) {
  const work = normalizeTreeGarlands(section);
  const where = slot(level, tree);
  if (!where) return normalizeTreeGarlands({ ...work, ...patch });
  return normalizeTreeGarlands({
    ...work,
    [where.bag]: {
      ...work[where.bag],
      [where.key]: { ...(work[where.bag][where.key] || {}), ...patch },
    },
  });
}

/**
 * «Сбросить к общим»: убрать переопределение уровня целиком (или только
 * названные поля). На «все» — вернуть общий вид к умолчаниям, оставив `on`,
 * группы и деревья.
 */
export function resetGarlandLevel(
  section,
  { level = "all", tree = null } = {},
  fields = null,
) {
  const work = normalizeTreeGarlands(section);
  const where = slot(level, tree);
  if (!where) {
    const { groups, models, on } = work;
    return normalizeTreeGarlands({ ...TREE_LOOK, on, groups, models });
  }
  const bag = { ...work[where.bag] };
  if (fields) {
    const kept = { ...(bag[where.key] || {}) };
    for (const field of fields) delete kept[field];
    if (Object.keys(kept).length) bag[where.key] = kept;
    else delete bag[where.key];
  } else delete bag[where.key];
  return normalizeTreeGarlands({ ...work, [where.bag]: bag });
}

/**
 * Что собрать: `{ jobs }` — заказы компилятора (`model`, `kind`, `group`, `look`,
 * `place`) для деревьев, на которых гирлянда включена. `place` — адрес модели в
 * паке игры (`update/x64/dlcpacks/<пак>/dlc.rpf:<запись>`), если игра берёт её
 * из пака, а не из основных архивов (`tree-reach.js`): модель читается из
 * этой копии, а правленая ложится в контейнер слоя Astral, как все модели.
 */
export function treeGarlandPlan(section, trees) {
  const jobs = [];
  for (const tree of trees || []) {
    const { on, look } = treeGarlandSettings(section, tree);
    if (!on) continue;
    jobs.push({
      model: tree.model,
      kind: tree.kind === "yft" ? "yft" : "ydr",
      group: tree.group,
      look,
      place: treeDlcPlace(tree),
    });
  }
  return { jobs };
}

/** Есть ли в разделе хоть что-то включённое: общее `on` или `on` группы или модели. */
export function garlandsAreOn(section) {
  const work = normalizeTreeGarlands(section);
  return (
    work.on ||
    Object.values(work.groups).some((part) => part.on) ||
    Object.values(work.models).some((part) => part.on)
  );
}
