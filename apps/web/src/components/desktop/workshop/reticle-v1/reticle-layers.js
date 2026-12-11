/*
 * Слои мастерской прицела для вида V1 (мастерская «на месте строки», только альфа, 10.12.2026): какие поля проекта правит каждая строка,
 * когда часть «стоит» в прицеле, что у строки «правлено» и как «вернуть как было». Чистый модуль, без React: один и тот же список —
 * у строки, у «⋯» и у «Вернуть всё».
 *
 * Новых полей проекта нет. «Как было» — значения по умолчанию контракта (`ORDINARY_RETICLE_DEFAULTS`, `SNIPER_RETICLE_DEFAULTS`,
 * `DEFAULT_RETICLE_ANIMATION`, у счётчиков — их `*_DEFAULTS`: там они выключены, и строка уходит из списка в «Добавить»).
 *
 * Слой лежит в одном из мест проекта (`source`): `config` — настройки прицела (у обычного — выбранного варианта), `animation`,
 * `ammo`, `damage`, `reload` — поля модуля обычного прицела.
 */
import {
  AMMO_COUNTER_DEFAULTS,
  DAMAGE_COUNTER_DEFAULTS,
  DEFAULT_RETICLE_ANIMATION,
  ORDINARY_RETICLE_DEFAULTS,
  RELOAD_DEFAULTS,
  SNIPER_RETICLE_DEFAULTS,
  normalizeAmmoCounter,
  normalizeDamageCounter,
  normalizeReloadIndicator,
} from "@modovik/reticle-contract";

const layer = (section, source, keys, only = null) =>
  Object.freeze({ section, source, keys: Object.freeze(keys), only });

const ARMS = ["armTop", "armRight", "armBottom", "armLeft"];
const RING = [
  "circleSize",
  "ringThickness",
  "ringSegments",
  "ringGap",
  "ringRotation",
];

/** Слои обычного прицела. `reticle` — «Прицел», `reticle-show` — «Показ и анимация», `reticle-counters` — «Счётчики». */
export const ORDINARY_LAYERS = Object.freeze({
  lines: layer("reticle", "config", [
    "linesEnabled",
    "length",
    "thickness",
    "gap",
    ...ARMS,
  ]),
  dot: layer("reticle", "config", ["showCenterDot", "dotSize", "dotShape"]),
  ring: layer("reticle", "config", ["ring", ...RING]),
  brackets: layer("reticle", "config", [
    "bracketsEnabled",
    "bracketSize",
    "bracketLength",
    "bracketThickness",
  ]),
  chevron: layer("reticle", "config", [
    "chevronEnabled",
    "chevronWidth",
    "chevronHeight",
    "chevronThickness",
    "chevronOffset",
  ]),
  outline: layer("reticle", "config", [
    "outlineEnabled",
    "outlineWidth",
    "outlineColor",
    "outlineOpacity",
  ]),
  colour: layer("reticle", "config", [
    "color",
    "opacity",
    "targetColorEnabled",
    "targetColor",
  ]),
  size: layer("reticle", "config", ["scale", "rotation"]),
  visibility: layer("reticle-show", "config", [
    "visibilityMode",
    "fadeDelaySeconds",
  ]),
  hit: layer("reticle-show", "config", ["hitMarker"]),
  fade: layer("reticle-show", "animation", ["fadeSeconds", "appearSeconds"]),
  pulse: layer("reticle-show", "animation", [
    "hitPulse",
    "hitPulseStrength",
    "hitPulseSeconds",
  ]),
  shimmer: layer("reticle-show", "animation", [
    "shimmer",
    "shimmerSeconds",
    "shimmerColours",
  ]),
  ammo: layer("reticle-counters", "ammo", null),
  damage: layer("reticle-counters", "damage", null),
  reload: layer("reticle-counters", "reload", null),
});

/** Слои снайперской оптики. `sniper` — «Оптика», `sniper-lens` — «Линза и отметки». */
export const SNIPER_LAYERS = Object.freeze({
  lines: layer("sniper", "config", [
    "linesEnabled",
    "horizontalLength",
    "verticalLength",
    "thickness",
    "centerGap",
    ...ARMS,
  ]),
  posts: layer(
    "sniper",
    "config",
    ["postsEnabled", "postThickness", "postStart"],
    "linesEnabled",
  ),
  divisions: layer(
    "sniper",
    "config",
    ["divisions", "tickSize", "tickStyle"],
    "linesEnabled",
  ),
  dot: layer("sniper", "config", ["dotSize"]),
  ring: layer("sniper", "config", ["showCircle", ...RING]),
  chevron: layer("sniper", "config", [
    "chevronEnabled",
    "chevronWidth",
    "chevronHeight",
    "chevronThickness",
  ]),
  holdover: layer("sniper", "config", [
    "holdoverEnabled",
    "holdoverCount",
    "holdoverSpacing",
    "holdoverWidth",
    "holdoverGrowth",
    "holdoverShape",
  ]),
  outline: layer("sniper", "config", ["glowWidth", "glowColor", "glowOpacity"]),
  colour: layer("sniper", "config", [
    "reticle",
    "opacity",
    "centerColorEnabled",
    "centerColor",
  ]),
  lens: layer("sniper-lens", "config", ["lensEnabled"]),
  rotation: layer("sniper-lens", "config", ["rotation"]),
  hit: layer("sniper-lens", "config", ["hitMarker"]),
  zoom: layer("sniper-lens", "config", ["zoomMarker"]),
  shimmer: layer("sniper-lens", "animation", [
    "shimmer",
    "shimmerSeconds",
    "shimmerColours",
  ]),
});

export const RETICLE_V1_LAYERS = Object.freeze({
  ordinary: ORDINARY_LAYERS,
  sniper: SNIPER_LAYERS,
});

/** Вкладки рейки V1 у каждого вида прицела. */
export const RETICLE_V1_SECTIONS = Object.freeze({
  ordinary: Object.freeze([
    "reticle",
    "reticle-show",
    "reticle-weapons",
    "reticle-counters",
  ]),
  sniper: Object.freeze(["sniper", "sniper-lens", "reticle-counters"]),
});

/** Куда ведёт запомненный инструмент прежнего вида (`reticle:tool` общий на оба вида и оба вида окна). */
const SECTION_OF_TOOL = Object.freeze({
  styles: "reticle",
  templates: "reticle",
  lines: "reticle",
  dot: "reticle",
  ring: "reticle",
  brackets: "reticle",
  chevron: "reticle",
  colour: "reticle",
  outline: "reticle",
  size: "reticle",
  posts: "reticle",
  divisions: "reticle",
  holdover: "reticle",
  visibility: "reticle-show",
  animation: "reticle-show",
  weapons: "reticle-weapons",
  ammo: "reticle-counters",
  damage: "reticle-counters",
  reload: "reticle-counters",
  optics: "sniper-lens",
});

/**
 * Вкладка V1 по запомненному инструменту: человек мог остановиться на старом `lines` или `ammo`, а вид у него другой.
 * У снайперки «Прицел» — это «Оптика»; вкладки, которой у вида нет («Показ», «Оружие»), — первая.
 */
export function reticleV1Section(tool, kind = "ordinary") {
  const wanted = SECTION_OF_TOOL[tool] || tool;
  const sections = RETICLE_V1_SECTIONS[kind];
  if (sections.includes(wanted)) return wanted;
  if (kind === "sniper" && wanted === "reticle") return "sniper";
  if (kind === "sniper" && wanted === "reticle-show") return "sniper-lens";
  return sections[0];
}

const DEFAULTS = Object.freeze({
  ordinary: ORDINARY_RETICLE_DEFAULTS,
  sniper: SNIPER_RETICLE_DEFAULTS,
});

const sameValue = (left, right) =>
  Array.isArray(left) || Array.isArray(right)
    ? JSON.stringify(left) === JSON.stringify(right)
    : left === right;

/** Счётчики и индикатор приводятся к договору: так сравнивается то, что лежит в проекте, с тем, что было по умолчанию. */
const COUNTER_BASE = Object.freeze({
  ammo: () => normalizeAmmoCounter(AMMO_COUNTER_DEFAULTS),
  damage: () => normalizeDamageCounter(DAMAGE_COUNTER_DEFAULTS),
  reload: () => normalizeReloadIndicator(RELOAD_DEFAULTS),
});

/** Что лежит в проекте у слоя: `{ config, animation, ammo, damage, reload }`. */
export function reticleV1Layer(kind, id) {
  return RETICLE_V1_LAYERS[kind]?.[id] || null;
}

/** Видит ли вид этот слой: края и деления снайперки живут на линиях перекрестия, без него их нет. */
export function reticleV1Visible(kind, id, state) {
  const found = reticleV1Layer(kind, id);
  if (!found?.only) return true;
  return Boolean(state.config?.[found.only]);
}

/** Стоит ли слой в прицеле: у частей — «есть в списке», иначе строка уходит в «Добавить». */
export function reticlePartOn(kind, id, config) {
  if (kind === "sniper") {
    if (id === "divisions") return config.divisions > 0;
    if (id === "dot") return config.dotSize > 0;
    if (id === "ring") return config.showCircle;
    if (id === "lines") return config.linesEnabled;
    if (id === "posts") return config.postsEnabled;
    if (id === "chevron") return config.chevronEnabled;
    if (id === "holdover") return config.holdoverEnabled;
    return true;
  }
  if (id === "lines")
    return config.linesEnabled && config.length > 0 && config.thickness > 0;
  if (id === "dot") return config.showCenterDot && config.dotSize > 0;
  if (id === "ring") return config.ring;
  if (id === "brackets") return config.bracketsEnabled;
  if (id === "chevron") return config.chevronEnabled;
  return true;
}

/** Части, из которых собирается прицел, в порядке списка: остальные слои («Общее») не добавляются и не убираются. */
export const RETICLE_PARTS = Object.freeze({
  ordinary: Object.freeze(["lines", "dot", "ring", "brackets", "chevron"]),
  sniper: Object.freeze([
    "lines",
    "posts",
    "divisions",
    "dot",
    "ring",
    "chevron",
    "holdover",
  ]),
});

/** Части, которых сейчас нет в прицеле (и которые вид вообще может принять). */
export function reticleAddableParts(kind, config) {
  return RETICLE_PARTS[kind].filter(
    (id) =>
      reticleV1Visible(kind, id, { config }) &&
      !reticlePartOn(kind, id, config),
  );
}

/** Патч «добавить часть»: включить и, если число стояло на нуле, дать ему рабочее значение (как у прежних выключателей). */
export function reticlePartAddPatch(kind, id, config) {
  if (kind === "sniper") {
    if (id === "divisions") return { divisions: 8 };
    if (id === "dot") return { dotSize: 2 };
    const flag = {
      lines: "linesEnabled",
      posts: "postsEnabled",
      ring: "showCircle",
      chevron: "chevronEnabled",
      holdover: "holdoverEnabled",
    }[id];
    return flag ? { [flag]: true } : {};
  }
  if (id === "lines")
    return {
      linesEnabled: true,
      ...(config.length > 0 && config.thickness > 0
        ? {}
        : { length: 8, thickness: 2 }),
    };
  if (id === "dot")
    return {
      showCenterDot: true,
      ...(config.dotSize > 0 ? {} : { dotSize: 3 }),
    };
  const flag = {
    ring: "ring",
    brackets: "bracketsEnabled",
    chevron: "chevronEnabled",
  }[id];
  return flag ? { [flag]: true } : {};
}

/** Патч «убрать часть». */
export function reticlePartRemovePatch(kind, id) {
  if (kind === "sniper") {
    if (id === "divisions") return { divisions: 0 };
    if (id === "dot") return { dotSize: 0 };
    const flag = {
      lines: "linesEnabled",
      posts: "postsEnabled",
      ring: "showCircle",
      chevron: "chevronEnabled",
      holdover: "holdoverEnabled",
    }[id];
    return flag ? { [flag]: false } : {};
  }
  const flag = {
    lines: "linesEnabled",
    dot: "showCenterDot",
    ring: "ring",
    brackets: "bracketsEnabled",
    chevron: "chevronEnabled",
  }[id];
  return flag ? { [flag]: false } : {};
}

/**
 * Правлен ли слой: хоть одно его поле не как по умолчанию. Слой, которого вид не видит (края без перекрестия), не считается.
 * `state` — `{ config, animation, ammo, damage, reload }` (уже приведённые к договору).
 */
export function reticleV1Changed(kind, id, state) {
  const found = reticleV1Layer(kind, id);
  if (!found || !reticleV1Visible(kind, id, state)) return false;
  if (found.source === "config") {
    const config = state.config || {};
    return found.keys.some(
      (key) => !sameValue(config[key], DEFAULTS[kind][key]),
    );
  }
  if (found.source === "animation") {
    const animation = state.animation || {};
    return found.keys.some(
      (key) => !sameValue(animation[key], DEFAULT_RETICLE_ANIMATION[key]),
    );
  }
  const base = COUNTER_BASE[found.source]();
  const value = state[found.source] || {};
  return Object.keys(base).some((key) => !sameValue(value[key], base[key]));
}

/** Сколько слоёв вкладки правлено — «Изменено: N» внизу списка. */
export function reticleV1ChangedCount(kind, section, state) {
  return Object.keys(RETICLE_V1_LAYERS[kind]).filter(
    (id) =>
      RETICLE_V1_LAYERS[kind][id].section === section &&
      reticleV1Changed(kind, id, state),
  ).length;
}

/** Значения «как было» для слоя: `{ source, values }`. У счётчиков — всё, что в договоре, включая выключатель. */
export function reticleV1ResetValues(kind, id) {
  const found = reticleV1Layer(kind, id);
  if (!found) return { source: "config", values: {} };
  if (found.source === "config")
    return {
      source: "config",
      values: Object.fromEntries(
        found.keys.map((key) => [key, DEFAULTS[kind][key]]),
      ),
    };
  if (found.source === "animation")
    return {
      source: "animation",
      values: Object.fromEntries(
        found.keys.map((key) => [
          key,
          Array.isArray(DEFAULT_RETICLE_ANIMATION[key])
            ? [...DEFAULT_RETICLE_ANIMATION[key]]
            : DEFAULT_RETICLE_ANIMATION[key],
        ]),
      ),
    };
  return { source: found.source, values: { ...COUNTER_BASE[found.source]() } };
}

/**
 * «Вернуть всё» вкладки: значения «как было» по всем её слоям, сложенные по местам проекта. Из-за этого — одна правка проекта,
 * а не по правке на строку.
 */
export function reticleV1ResetSection(kind, section) {
  const grouped = {
    config: {},
    animation: {},
    ammo: null,
    damage: null,
    reload: null,
  };
  for (const id of Object.keys(RETICLE_V1_LAYERS[kind])) {
    if (RETICLE_V1_LAYERS[kind][id].section !== section) continue;
    const { source, values } = reticleV1ResetValues(kind, id);
    if (source === "config" || source === "animation")
      Object.assign(grouped[source], values);
    else grouped[source] = values;
  }
  return grouped;
}

/** Есть ли в сложенных значениях хоть что-то (так «Вернуть всё» не пишет пустую правку). */
export const reticleV1HasWrites = (grouped) =>
  Object.keys(grouped.config).length > 0 ||
  Object.keys(grouped.animation).length > 0 ||
  Boolean(grouped.ammo || grouped.damage || grouped.reload);

/** Все стволы-варианты, кроме первого: «Применить прицел 1 ко всему оружию» убирает их разом (то же, что убрать каждый). */
export function reticleV1VariantsToRemove(list) {
  return list.filter((item) => !item.everything).map((item) => item.id);
}

/**
 * Правлен ли счётчик, не считая самого выключателя: строка уже в списке, значит он включён, и точка «правлено» говорит только о настройках.
 * (В «Изменено: N» внизу списка включённый счётчик учитывается: по умолчанию их нет.)
 */
export function reticleV1CounterTweaked(id, state) {
  const base = COUNTER_BASE[id]();
  const value = state[id] || {};
  return Object.keys(base).some(
    (key) => key !== "enabled" && !sameValue(value[key], base[key]),
  );
}

/** «Вернуть как было» одной строки счётчика: настройки по умолчанию, но счётчик остаётся включённым (иначе строка исчезла бы из списка). */
export const reticleV1CounterReset = (id) => ({
  ...COUNTER_BASE[id](),
  enabled: true,
});
