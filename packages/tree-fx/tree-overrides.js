/*
 * Настройки деревьев по лесенке «все деревья → группа → это дерево».
 *
 * Значение раздела (листопада и гирлянд одинаково):
 *   { ...общие поля, groups: { <группа>: { часть полей } }, models: { <модель>: { часть полей } } }
 * Действующее для дерева — общие ← группа ← модель: поле, которого нет у
 * ступени, берётся с ступени выше. Модуль не знает полей разделов: список
 * допустимых полей (`fields`) и проверка значений (`normalize`) приходят от
 * раздела, поэтому один и тот же разбор служит и листопаду, и гирляндам.
 *
 * Чистые функции, ничего не меняют на месте: каждая отдаёт новое значение
 * раздела. Пустые и лишние переопределения (неизвестная группа, пустая
 * модель, поле, равное тому, что дала бы ступень выше) разбор выбрасывает.
 */

/** Группы описи деревьев (`tree-set.js`, поле `group`) в порядке списка окна. */
export const TREE_GROUPS = Object.freeze([
  Object.freeze({ id: "palm", label: "Пальмы" }),
  Object.freeze({ id: "broadleaf", label: "Лиственные" }),
  Object.freeze({ id: "conifer", label: "Хвойные" }),
  Object.freeze({ id: "bush", label: "Кусты" }),
]);

/** Ступени лесенки: у какой правка, и на кого она действует. */
export const TREE_LEVELS = Object.freeze(["all", "group", "model"]);

export const treeGroupLabel = (id) =>
  TREE_GROUPS.find((item) => item.id === id)?.label || "";

/* Ключи значения раздела, что не являются полями настроек. */
const RESERVED = Object.freeze(["groups", "models", "schema"]);
const MODEL_NAME = /^[a-z0-9_]{1,64}$/;
const GROUP_IDS = new Set(TREE_GROUPS.map((item) => item.id));

const plain = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Общие поля раздела: всё, кроме `groups`, `models` и номера схемы. */
export function treeBaseFields(section) {
  const base = {};
  if (!plain(section)) return base;
  for (const [key, value] of Object.entries(section))
    if (!RESERVED.includes(key)) base[key] = value;
  return base;
}

const partOf = (table, key) =>
  plain(table) && own(table, key) && plain(table[key]) ? table[key] : {};

/** Имя модели в ключах значения: строчными. */
export const treeModelKey = (tree) =>
  String(typeof tree === "string" ? tree : tree?.model || "").toLowerCase();

/**
 * Действующие настройки дерева: общие ← группа ← модель. `tree` — запись
 * описи (`model`, `group`) или только `{ model, group }`. Ответ — плоский
 * объект без `groups` и `models`.
 */
export function resolveTreeSettings(section, tree) {
  const source = plain(section) ? section : {};
  return {
    ...treeBaseFields(source),
    ...partOf(source.groups, String(tree?.group || "")),
    ...partOf(source.models, treeModelKey(tree)),
  };
}

/** Что действует у дерева без собственной ступени: общие ← группа. */
export function resolveTreeParent(section, tree, level = "model") {
  const source = plain(section) ? section : {};
  const base = treeBaseFields(source);
  if (level === "all") return base;
  if (level === "group") return base;
  return { ...base, ...partOf(source.groups, String(tree?.group || "")) };
}

/** Какие поля переопределены именно на этой ступени (для пометок в окне). */
export function treeOverrideFields(section, level, target) {
  const source = plain(section) ? section : {};
  if (level === "group") return Object.keys(partOf(source.groups, target));
  if (level === "model")
    return Object.keys(partOf(source.models, String(target).toLowerCase()));
  return [];
}

/** Есть ли у дерева собственные настройки (ступень «Только это дерево»). */
export const treeHasOwnSettings = (section, tree) =>
  treeOverrideFields(section, "model", treeModelKey(tree)).length > 0;

/** Есть ли свои настройки у группы дерева. */
export const treeGroupHasOwnSettings = (section, groupId) =>
  treeOverrideFields(section, "group", groupId).length > 0;

/**
 * Самая узкая ступень, что что-то меняет у дерева: `"model"`, `"group"` или
 * `"all"` (никаких переопределений).
 */
export function treeOverrideLevel(section, tree) {
  if (treeHasOwnSettings(section, tree)) return "model";
  if (treeGroupHasOwnSettings(section, String(tree?.group || "")))
    return "group";
  return "all";
}

function filtered(part, fields, normalize) {
  if (!plain(part)) return {};
  const allowed = fields ? new Set(fields) : null;
  const picked = {};
  for (const [key, value] of Object.entries(part)) {
    if (RESERVED.includes(key) || value === undefined) continue;
    if (allowed && !allowed.has(key)) continue;
    picked[key] = value;
  }
  if (!normalize) return picked;
  /* Проверка значений — разделом: она отдаёт только годные поля. */
  const clean = normalize(picked);
  const result = {};
  for (const key of Object.keys(picked))
    if (plain(clean) && own(clean, key)) result[key] = clean[key];
  return result;
}

/**
 * Значение раздела в чистом виде: лишние группы и модели отброшены, поля
 * ограничены списком `fields`, значения прошли `normalize` (часть полей →
 * часть полей), пустые переопределения и поля, равные ступени выше,
 * выброшены. Общие поля остаются как были — их разбирает раздел сам.
 * `groupOf(модель) → id группы` — чтобы сверять поле модели с её группой, а
 * не только с общими; без неё у модели сверка с общими полями идёт, лишь пока
 * ни одна группа это поле не задаёт.
 */
export function cleanTreeOverrides(
  section,
  { fields = null, normalize = null, groupOf = null } = {},
) {
  const source = plain(section) ? section : {};
  const base = treeBaseFields(source);
  const groups = {};
  for (const id of Object.keys(plain(source.groups) ? source.groups : {})) {
    if (!GROUP_IDS.has(id)) continue;
    const part = filtered(source.groups[id], fields, normalize);
    dropEqual(part, base);
    if (Object.keys(part).length) groups[id] = part;
  }
  const models = {};
  for (const name of Object.keys(plain(source.models) ? source.models : {})) {
    const key = name.toLowerCase();
    if (!MODEL_NAME.test(key)) continue;
    const part = filtered(source.models[name], fields, normalize);
    const group = groupOf ? groups[groupOf(key)] || {} : null;
    const parent = group
      ? { ...base, ...group }
      : Object.fromEntries(
          Object.entries(base).filter(
            ([field]) => !Object.values(groups).some((row) => own(row, field)),
          ),
        );
    dropEqual(part, parent);
    if (Object.keys(part).length)
      models[key] = { ...(models[key] || {}), ...part };
  }
  /* Номер схемы раздела чистка не трогает: он остаётся там, где был. */
  const result = {
    ...(own(source, "schema") ? { schema: source.schema } : {}),
    ...base,
  };
  if (Object.keys(groups).length) result.groups = groups;
  if (Object.keys(models).length) result.models = models;
  return result;
}

/* Поля части, равные тому, что даёт ступень выше, лишние. */
function dropEqual(part, parent) {
  for (const key of Object.keys(part))
    if (own(parent, key) && same(parent[key], part[key])) delete part[key];
}

/**
 * Правка на ступени: `level` — `"all"`, `"group"` или `"model"`, `target` —
 * id группы или имя модели (у `"all"` не нужен), `patch` — поля. Значение
 * `undefined` у поля снимает его переопределение. Ответ — новое значение раздела.
 */
export function setTreeOverride(section, level, target, patch) {
  const source = plain(section) ? section : {};
  const next = { ...source };
  const apply = (part) => {
    const merged = { ...part };
    for (const [key, value] of Object.entries(patch || {})) {
      if (RESERVED.includes(key)) continue;
      if (value === undefined) delete merged[key];
      else merged[key] = value;
    }
    return merged;
  };
  if (level === "all") {
    for (const [key, value] of Object.entries(patch || {})) {
      if (RESERVED.includes(key)) continue;
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    return next;
  }
  const table = level === "group" ? "groups" : "models";
  const key = level === "group" ? String(target) : String(target).toLowerCase();
  const rows = { ...(plain(source[table]) ? source[table] : {}) };
  rows[key] = apply(partOf(source[table], key));
  next[table] = rows;
  return next;
}

/** «Сбросить к общим»: снимает все переопределения ступени (у `"all"` — ничего). */
export function resetTreeOverride(section, level, target) {
  const source = plain(section) ? section : {};
  if (level !== "group" && level !== "model") return { ...source };
  const table = level === "group" ? "groups" : "models";
  const key = level === "group" ? String(target) : String(target).toLowerCase();
  if (!plain(source[table]) || !own(source[table], key)) return { ...source };
  const rows = { ...source[table] };
  delete rows[key];
  const next = { ...source };
  if (Object.keys(rows).length) next[table] = rows;
  else delete next[table];
  return next;
}

/**
 * Деревья по различным наборам настроек: `trees` — записи описи, `keyOf` —
 * ключ по действующим настройкам дерева (по умолчанию — весь набор).
 * Одинаковые наборы — одна запись. Ответ — `[{ key, settings, trees }]` в
 * порядке первого дерева набора; по нему установщик строит клоны.
 */
export function groupTreesBySettings(section, trees, keyOf = null) {
  const found = new Map();
  for (const tree of trees || []) {
    const settings = resolveTreeSettings(section, tree);
    const key = keyOf
      ? keyOf(settings, tree)
      : JSON.stringify(sorted(settings));
    if (!found.has(key)) found.set(key, { key, settings, trees: [] });
    found.get(key).trees.push(tree);
  }
  return [...found.values()];
}

function sorted(object) {
  return Object.fromEntries(
    Object.keys(object)
      .sort()
      .map((key) => [key, object[key]]),
  );
}
