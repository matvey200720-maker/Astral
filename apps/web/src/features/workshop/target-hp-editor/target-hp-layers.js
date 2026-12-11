/*
 * Слои «Полоски HP» для вида V1 (мастерская «на месте строки», только альфа): какие поля проекта правит каждая строка, что у неё
 * «правлено» и как «вернуть как было». Чистый модуль, без React: тот же список — у строки, у «⋯» и у «Вернуть всё».
 *
 * «Как было» — штатная полоска игры (`TARGET_HP_DEFAULTS`): отдельного «состояния на входе» у редактора нет, есть только она.
 * Писать — одним патчем в `onChange(values, label)`: одна строка истории и одна пересборка кадра.
 */
import {
  TARGET_HP_DEFAULTS,
  targetHealthHasBar,
  targetHealthHasDigits,
  targetHealthHasLayout,
} from "@modovik/reticle-contract";

/** Поля проекта по слоям. `view` — вкладка «Вид», `colours` — «HP и броня», `size` — «Размер и цифры». */
export const TARGET_HP_V1_LAYERS = Object.freeze({
  view: Object.freeze({ section: "view", keys: Object.freeze(["view"]) }),
  layout: Object.freeze({ section: "view", keys: Object.freeze(["layout"]) }),
  unit: Object.freeze({ section: "view", keys: Object.freeze(["unit"]) }),
  visibility: Object.freeze({
    section: "view",
    keys: Object.freeze(["visibility"]),
  }),
  health: Object.freeze({
    section: "colours",
    keys: Object.freeze(["healthColor"]),
  }),
  armour: Object.freeze({
    section: "colours",
    keys: Object.freeze(["armourColor", "armour"]),
  }),
  size: Object.freeze({
    section: "size",
    keys: Object.freeze(["size", "thickness", "raise"]),
  }),
  back: Object.freeze({
    section: "size",
    keys: Object.freeze(["backColor", "backOpacity"]),
  }),
  digits: Object.freeze({
    section: "size",
    keys: Object.freeze(["font", "textColor", "shadow"]),
  }),
});

/** Вкладки V1 (разделы рейки). Старые инструменты `health`, `armour`, `digits` ушли в «HP и броня» и «Размер и цифры». */
export const TARGET_HP_V1_SECTIONS = Object.freeze(["view", "colours", "size"]);

const SECTION_OF_TOOL = Object.freeze({
  view: "view",
  health: "colours",
  armour: "colours",
  colours: "colours",
  size: "size",
  digits: "size",
});

/** Раздел V1 по запомненному инструменту: человек мог остановиться на старом `armour` или `digits`. */
export const targetHpV1Section = (tool) => SECTION_OF_TOOL[tool] || "view";

/** Слой, который видит вид: у вида без раскладки нет «Одной полосы или двух», у вида без полосы — «Фона» и «Толщины». */
export function targetHpV1Visible(config) {
  return {
    layout: targetHealthHasLayout(config.view),
    unit: !targetHealthHasLayout(config.view),
    back: targetHealthHasBar(config.view),
    digits: true,
    digitsLive: targetHealthHasDigits(config.view),
  };
}

const same = (config, key) => config[key] === TARGET_HP_DEFAULTS[key];

/** Правлен ли слой (хоть одно его поле не как в игре). Невидимые у вида слои не считаются: правка их полей без вида не видна. */
export function targetHpV1Changed(config, id) {
  const layer = TARGET_HP_V1_LAYERS[id];
  if (!layer) return false;
  const visible = targetHpV1Visible(config);
  if (id in visible && !visible[id]) return false;
  return layer.keys.some((key) => !same(config, key));
}

/** Сколько слоёв раздела правлено — «Изменено: N» внизу списка. */
export function targetHpV1ChangedCount(config, section) {
  return Object.keys(TARGET_HP_V1_LAYERS).filter(
    (id) =>
      TARGET_HP_V1_LAYERS[id].section === section &&
      targetHpV1Changed(config, id),
  ).length;
}

/** Патч «вернуть как было» для слоя: значения штатной полоски по его полям. */
export function targetHpV1ResetPatch(id) {
  const layer = TARGET_HP_V1_LAYERS[id];
  return Object.fromEntries(
    (layer?.keys || []).map((key) => [key, TARGET_HP_DEFAULTS[key]]),
  );
}

/** «Скрыть» у «Фона»: плотность 0 (отдельного флага у метки нет), у «Брони» — `armour: false`. Показать — как было. */
export const targetHpV1BackHidden = (config) => config.backOpacity === 0;
export const TARGET_HP_V1_BACK_HIDE = Object.freeze({ backOpacity: 0 });
export const TARGET_HP_V1_BACK_SHOW = Object.freeze({
  backOpacity: TARGET_HP_DEFAULTS.backOpacity,
});

/** «Всё сразу» у «HP и брони»: один цвет на обе части. Пишется обоими полями разом. */
export const targetHpV1OneColour = (colour) => ({
  healthColor: colour,
  armourColor: colour,
});
