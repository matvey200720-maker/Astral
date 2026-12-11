/* Общее для вкладки «HP и броня» вида V1: поля проекта, что она правит, «как в игре». */
import {
  DEFAULT_MINIMAP_EFFECTS,
  MINIMAP_VITAL_GROUP,
  createDefaultMinimapLayout,
  minimapBigScreenActive,
  normalizeMinimapBigScreen,
} from "@modovik/minimap-contract";
import { applyMinimapVitalsLayout } from "../minimap-layout.js";

const E = DEFAULT_MINIMAP_EFFECTS;

/*
 * Что видно в игре: полосы HP и брони есть, значков и цифр нет. Скрыть полосу глазом или показать значок — тоже правка: её видят
 * «Изменено: N» и «Вернуть всё» (перепись v1-core 11.12: в мини-карте скрытие кнопку не зажигало, в остальных мастерских зажигает).
 */
const STOCK_WIDGETS = createDefaultMinimapLayout().layout.widgets;
const shownInGame = (id) => STOCK_WIDGETS[id]?.visible === true;
const shownNow = (config, id) => config.layout.widgets[id]?.visible !== false;

/** Элемент HP, который в игре есть, скрыт глазом. */
export const stockWidgetHidden = (config, id) =>
  Boolean(config.layout.widgets[id]) &&
  shownInGame(id) &&
  !shownNow(config, id);

/** Сколько элементов HP видно не так, как в игре (скрытые полосы, показанные значки и цифры). */
export const shownChangedCount = (config) =>
  MINIMAP_VITAL_GROUP.filter(
    (id) =>
      Boolean(config.layout.widgets[id]) &&
      shownNow(config, id) !== shownInGame(id),
  ).length;

/** Видимость элементов HP как в игре; места не трогаются. `ids` — только эти элементы. */
export const resetShown = (config, ids = MINIMAP_VITAL_GROUP) => {
  const widgets = { ...config.layout.widgets };
  let changed = false;
  for (const id of ids) {
    if (!widgets[id] || shownNow(config, id) === shownInGame(id)) continue;
    widgets[id] = { ...widgets[id], visible: shownInGame(id) };
    changed = true;
  }
  return changed
    ? { ...config, layout: { ...config.layout, widgets } }
    : config;
};

/*
 * Места элементов HP (кадры «Где стоят» 11.12, слово ведущей: перетащенные полосы и значки — правка). В игре полосы стоят раскладкой
 * «под картой» при текущей толщине (её же ставят толщина и «HP вернулись под карту»), значки и цифры — на местах игры по умолчанию:
 * раскладка «под картой» ставит их парой иначе. Место считается от карты — сдвиг самой карты («Положение карты») правкой HP не делает.
 */
const BARS = ["healthBar", "armorBar"];
const NEAR = 1e-4;

/** Места элементов HP в игре для этого проекта: `{ [id]: widget }`. Считать один раз на отрисовку — раскладка нормализует проект. */
export const hpGamePlaces = (config) => {
  const under = applyMinimapVitalsLayout(
    { ...config, layout: { ...config.layout, vitalsDetached: false } },
    "under-map",
    { barsOnly: true, edge: "health" },
  ).widgets;
  return Object.fromEntries(
    MINIMAP_VITAL_GROUP.map((id) => [
      id,
      BARS.includes(id) ? under[id] : STOCK_WIDGETS[id],
    ]),
  );
};

const placeDiffers = (widget, game) =>
  Boolean(widget && game) &&
  ((widget.anchorTo || "map") !== (game.anchorTo || "map") ||
    ["x", "y", "rotation"].some(
      (key) =>
        Math.abs((Number(widget[key]) || 0) - (Number(game[key]) || 0)) > NEAR,
    ));

/** Элемент HP стоит не там, где в игре: его тянули мышью или его поставила раскладка «Структуры». */
export const widgetMoved = (config, id, game = hpGamePlaces(config)) =>
  placeDiffers(config.layout.widgets[id], game[id]);

/*
 * Раскладка «Структуры», которая полосы не сдвигает, а рисует иначе («по контуру» — вдоль рамки на тех же местах): правка, если полосы
 * при этом на местах игры (сдвинутые полосы уже посчитаны).
 */
const layoutOnly = (config, game) =>
  !["under-map", "independent"].includes(config.layout.vitalsLayout) &&
  BARS.every((bar) => !widgetMoved(config, bar, game));

/** Сколько мест HP не как в игре: видимые сдвинутые элементы, раскладка, HP отдельно от карты, свои места на развёрнутом радаре. */
export const placesChangedCount = (config, game = hpGamePlaces(config)) =>
  MINIMAP_VITAL_GROUP.filter(
    (id) =>
      Boolean(config.layout.widgets[id]) &&
      shownNow(config, id) &&
      widgetMoved(config, id, game),
  ).length +
  (layoutOnly(config, game) ? 1 : 0) +
  (config.layout.vitalsDetached ? 1 : 0) +
  (config.layout.bigPlaces ? 1 : 0) +
  (minimapBigScreenActive(config.layout.bigScreen) ? 1 : 0);

/* Полоса встаёт местом игры целиком (с длиной: раскладка «Структуры» могла её поменять), значок и цифра — только местом, размер их. */
const withGamePlace = (widget, id, game) => {
  const place = game[id];
  const anchorTo = place.anchorTo || "map";
  if (BARS.includes(id)) {
    const { x, y, width, height, rotation = 0 } = place;
    return { ...widget, x, y, width, height, rotation, anchorTo };
  }
  return {
    ...widget,
    x: place.x,
    y: place.y,
    rotation: place.rotation ?? 0,
    anchorTo,
  };
};

/**
 * «⋯ → Вернуть как было» у одного элемента HP: его место в игре. Обе полосы снова на местах игры — раскладка снова «под картой»;
 * полоса на месте, другая нет — «Свободно».
 */
export const resetPlace = (config, id) => {
  const game = hpGamePlaces(config);
  const widgets = config.layout.widgets;
  if (!widgets[id] || !game[id]) return config;
  const next = { ...widgets, [id]: withGamePlace(widgets[id], id, game) };
  const settled = BARS.every((bar) => !placeDiffers(next[bar], game[bar]));
  return {
    ...config,
    layout: {
      ...config.layout,
      widgets: next,
      ...(settled
        ? { vitalsLayout: "under-map", vitalsEdge: "health" }
        : BARS.includes(id)
          ? { vitalsLayout: "independent" }
          : {}),
    },
  };
};

/**
 * «Вернуть всё» вкладки «HP и броня» и «⋯» строки «Где стоят»: элементы HP на местах игры, раскладка «под картой», HP у карты, своих
 * мест на развёрнутом радаре нет. Сама карта стоит, где стояла; запомненное место HP отдельно от карты (`vitalsAway`) остаётся.
 */
export const resetPlaces = (config) => {
  const game = hpGamePlaces(config);
  const widgets = { ...config.layout.widgets };
  for (const id of MINIMAP_VITAL_GROUP)
    if (widgets[id] && game[id])
      widgets[id] = withGamePlace(widgets[id], id, game);
  const layout = {
    ...config.layout,
    widgets,
    vitalsLayout: "under-map",
    vitalsEdge: "health",
    vitalsDetached: false,
    bigScreen: normalizeMinimapBigScreen(),
  };
  delete layout.bigPlaces;
  return { ...config, layout };
};

/* Поля проекта, что правит эта вкладка: «Вернуть как в игре» и счётчик «Изменено». */
export const HP_FIELDS = Object.freeze({
  bars: [
    "healthColor",
    "armorColor",
    "lowHealthColor",
    "barThickness",
    "barOpacity",
    "healthFill",
    "armorFill",
  ],
  icons: [
    "healthIconColor",
    "armorIconColor",
    "barIcons",
    "barIconColor",
    "healthIconPreset",
    "armorIconPreset",
    "healthIconStyle",
    "armorIconStyle",
  ],
  numbers: [
    "healthNumberColor",
    "armorNumberColor",
    "numberSize",
    "numberFont",
  ],
  backdrop: [
    "trackMode",
    "trackColor",
    "trackOpacity",
    "barOutline",
    "barOutlineColor",
    "barOutlineWidth",
  ],
  /* Строка «Урон»: вспышка или своя картинка, как отнимается HP, вылетающие цифры. */
  damage: [
    "damageFlash",
    "damageAssetId",
    "damageFlashStrength",
    "damageFlashDurationMs",
    "damageColorMode",
    "damageColor",
    "damageScale",
    "damageImageFit",
    "damageImageZoom",
    "damageImageX",
    "damageImageY",
    "lossMode",
    "lossDisplay",
    "lossSpeed",
    "damageNumbers",
    "floatingHealthDamage",
    "floatingArmorDamage",
    "floatingHeal",
    "damageNumberColor",
    "armorDamageNumberColor",
    "healNumberColor",
    "damageNumberSize",
    "damageNumberDurationMs",
    "floatStyle",
  ],
});
export const differs = (effects, fields) =>
  fields.some(
    (name) => JSON.stringify(effects[name]) !== JSON.stringify(E[name]),
  );
export const resetFields = (config, fields) => ({
  ...config,
  effects: {
    ...config.effects,
    ...Object.fromEntries(fields.map((name) => [name, E[name]])),
  },
});
export const ALL_FIELDS = Object.values(HP_FIELDS).flat();
