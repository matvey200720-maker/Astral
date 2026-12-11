/*
 * Слои малых вкладок V1 мини-карты («Стрелка», «Обзор», «Рамка»): какие поля проекта правит каждая строка, что у неё «правлено», как «вернуть
 * как было» и как «скрыть» штатную вещь игры. Чистый модуль, без React: тот же список у строки, у «⋯», у «Всё сразу» и у «Вернуть всё».
 *
 * «Как было» — вид игры (`DEFAULT_MINIMAP_*` контракта): отдельного «состояния на входе» у мини-карты нет. Правка — всегда новым проектом
 * (`reset(config)` возвращает проект целиком): окно кладёт его одним `commit`, одна строка истории. Картинки («своя стрелка», «своя метка»)
 * при возврате остаются в проекте: «Своя» снова выберется без повторной загрузки, и «правлено» их не считает.
 */
import {
  DEFAULT_MINIMAP_EFFECTS,
  DEFAULT_MINIMAP_FRAME,
  DEFAULT_MINIMAP_ZOOM,
  normalizeMinimapDistance,
} from "@modovik/minimap-contract";
import {
  DEFAULT_MINIMAP_GPS,
  normalizeMinimapGps,
} from "@modovik/minimap-contract/gps-marker";

const E = DEFAULT_MINIMAP_EFFECTS;
const O = DEFAULT_MINIMAP_FRAME.outline;
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;
const withEffects = (config, patch) => ({
  ...config,
  effects: { ...config.effects, ...patch },
});
const withFrame = (config, patch) => ({
  ...config,
  frame: { ...config.frame, ...patch },
});

const G = DEFAULT_MINIMAP_GPS;
/* Метка и маршрут правятся теми же приведением к схеме, что и в окне (`patchGps`): значения вне ползунков не проходят. */
const withGps = (config, marker = {}, route = {}) => ({
  ...config,
  gps: normalizeMinimapGps({
    marker: { ...config.gps.marker, ...marker },
    route: { ...config.gps.route, ...route },
  }),
});
const sameLine = (a, b) =>
  a.style === b.style &&
  near(a.width, b.width) &&
  near(a.dash, b.dash) &&
  near(a.gap, b.gap) &&
  near(a.opacity, b.opacity) &&
  a.colorMode === b.colorMode &&
  (a.colorMode !== "custom" || a.color === b.color);

/* Скругление в проекте есть, только когда оно не нулевое. */
const roundingOf = (config) => Number(config.frame?.rounding) || 0;

/**
 * Слои. `property` — что окно пишет в историю (`commit(..., property)`); `label` — имя строки; `stock` — штатная вещь игры (у неё «⋯ →
 * Скрыть», а не «Удалить»); `hidden`/`hide`/`show` — как её прячут.
 */
export const MINIMAP_V1_LAYERS = Object.freeze({
  arrow: {
    tab: "arrow",
    property: "effects",
    label: "Стрелка игрока",
    stock: true,
    changed: (c) =>
      c.effects.playerMarkerMode !== E.playerMarkerMode ||
      c.effects.playerMarkerColor !== E.playerMarkerColor ||
      !near(c.effects.playerMarkerScale, E.playerMarkerScale),
    reset: (c) =>
      withEffects(c, {
        playerMarkerMode: E.playerMarkerMode,
        playerMarkerColor: E.playerMarkerColor,
        playerMarkerScale: E.playerMarkerScale,
      }),
    hidden: (c) => c.effects.playerMarkerMode === "hidden",
    hide: (c) => withEffects(c, { playerMarkerMode: "hidden" }),
    show: (c) => withEffects(c, { playerMarkerMode: "stock" }),
  },
  north: {
    tab: "arrow",
    property: "effects",
    label: "Буква N",
    stock: true,
    changed: (c) => c.effects.showNorth !== E.showNorth,
    reset: (c) => withEffects(c, { showNorth: E.showNorth }),
    hidden: (c) => c.effects.showNorth === false,
    hide: (c) => withEffects(c, { showNorth: false }),
    show: (c) => withEffects(c, { showNorth: true }),
  },
  range: {
    tab: "view",
    property: "zoom",
    label: "Дальность обзора",
    changed: (c) =>
      !near(c.zoom.onFoot, DEFAULT_MINIMAP_ZOOM.onFoot) ||
      !near(c.zoom.inVehicle, DEFAULT_MINIMAP_ZOOM.inVehicle),
    reset: (c) => ({ ...c, zoom: { ...DEFAULT_MINIMAP_ZOOM } }),
  },
  others: {
    tab: "view",
    property: "effects",
    label: "Кружки других игроков",
    stock: true,
    changed: (c) =>
      c.effects.othersMode !== E.othersMode ||
      !near(c.effects.othersScale, E.othersScale),
    reset: (c) =>
      withEffects(c, { othersMode: E.othersMode, othersScale: E.othersScale }),
    hidden: (c) => c.effects.othersMode === "hidden",
    hide: (c) => withEffects(c, { othersMode: "hidden" }),
    show: (c) => withEffects(c, { othersMode: "stock" }),
  },
  marker: {
    tab: "gps",
    property: "gps",
    label: "Метка",
    stock: true,
    changed: (c) =>
      c.gps.marker.color !== G.marker.color ||
      c.gps.marker.icon !== G.marker.icon ||
      !near(c.gps.marker.size, G.marker.size) ||
      !near(c.gps.marker.opacity, G.marker.opacity),
    reset: (c) =>
      withGps(c, {
        color: G.marker.color,
        icon: G.marker.icon,
        size: G.marker.size,
        opacity: G.marker.opacity,
      }),
    /* Прозрачность 100 % — метки не видно, линия к ней остаётся: «выключатель метки равен прозрачности» (минимап.gfx). */
    hidden: (c) => near(c.gps.marker.opacity, 0),
    hide: (c) => withGps(c, { opacity: 0 }),
    show: (c) => withGps(c, { opacity: G.marker.opacity }),
  },
  line: {
    tab: "gps",
    property: "gps",
    label: "Линия к метке",
    changed: (c) => !sameLine(c.gps.route.line, G.route.line),
    reset: (c) => withGps(c, {}, { line: { ...G.route.line } }),
  },
  accuracy: {
    tab: "gps",
    property: "gps",
    label: "Точность маршрута",
    changed: (c) => c.gps.route.accuracy !== G.route.accuracy,
    reset: (c) => withGps(c, {}, { accuracy: G.route.accuracy }),
  },
  /* «Слова вместо км и м»: необязательный слой, не на карте — слово встаёт в текст игры. */
  distance: {
    tab: "text",
    property: "distance",
    label: "Слова вместо км и м",
    optional: true,
    present: (c) => normalizeMinimapDistance(c.distance).enabled === true,
    changed: (c) => normalizeMinimapDistance(c.distance).enabled === true,
    reset: (c) => ({
      ...c,
      distance: { ...normalizeMinimapDistance(), enabled: true },
    }),
    stockReset: (c) => ({ ...c, distance: normalizeMinimapDistance() }),
    remove: (c) => ({
      ...c,
      distance: { ...normalizeMinimapDistance(c.distance), enabled: false },
    }),
    add: (c) => ({
      ...c,
      distance: { ...normalizeMinimapDistance(c.distance), enabled: true },
    }),
  },
  shape: {
    tab: "frame",
    property: "frame",
    label: "Форма карты",
    changed: (c) => roundingOf(c) > 0,
    reset: (c) => withFrame(c, { rounding: 0 }),
  },
  outline: {
    tab: "frame",
    property: "frame",
    label: "Линия по краю",
    /* Необязательный слой: по умолчанию линии нет; «Удалить» её выключает, «+ Добавить» включает с видом по умолчанию. */
    optional: true,
    present: (c) => c.frame.outline.enabled === true,
    changed: (c) => c.frame.outline.enabled === true,
    reset: (c) => withFrame(c, { outline: { ...O, enabled: true } }),
    stockReset: (c) => withFrame(c, { outline: { ...O } }),
    remove: (c) =>
      withFrame(c, { outline: { ...c.frame.outline, enabled: false } }),
    add: (c) =>
      withFrame(c, { outline: { ...c.frame.outline, enabled: true } }),
  },
  blur: {
    tab: "frame",
    property: "frame",
    label: "Тёмный ореол вокруг карты",
    optional: true,
    present: (c) => c.frame.blur === "game",
    changed: (c) => c.frame.blur === "game",
    reset: (c) => withFrame(c, { blur: "game" }),
    stockReset: (c) => withFrame(c, { blur: DEFAULT_MINIMAP_FRAME.blur }),
    remove: (c) => withFrame(c, { blur: "none" }),
    add: (c) => withFrame(c, { blur: "game" }),
  },
});

/* Надписи и картинки на карте — свои слои без строки в `MINIMAP_V1_LAYERS` (их число решает человек); «как было» — то, с чем элемент добавили. */
export const MINIMAP_V1_TEXT_DEFAULTS = Object.freeze({
  size: 16,
  color: "#ffffff",
  font: "regular",
  opacity: 100,
});

/** Правлен ли элемент на карте: надпись — размер, цвет, шрифт, плотность; картинка — плотность. */
export const minimapV1OverlayChanged = (overlay) =>
  overlay.kind === "text"
    ? overlay.size !== MINIMAP_V1_TEXT_DEFAULTS.size ||
      overlay.color !== MINIMAP_V1_TEXT_DEFAULTS.color ||
      overlay.font !== MINIMAP_V1_TEXT_DEFAULTS.font ||
      overlay.opacity !== MINIMAP_V1_TEXT_DEFAULTS.opacity
    : overlay.opacity !== MINIMAP_V1_TEXT_DEFAULTS.opacity;

/** «Вернуть как было» для элемента: поля, с которыми его добавили; текст и место остаются. */
export const minimapV1OverlayReset = (overlay) =>
  overlay.kind === "text"
    ? { ...MINIMAP_V1_TEXT_DEFAULTS }
    : { opacity: MINIMAP_V1_TEXT_DEFAULTS.opacity };

/* Что окно пишет в историю при «Вернуть всё» вкладки. */
export const MINIMAP_V1_TAB_PROPERTY = Object.freeze({
  arrow: "effects",
  gps: "gps",
  text: "distance",
  view: "effects",
  frame: "frame",
});

/** Слои вкладки в порядке показа. */
export const minimapV1LayerIds = (tab) =>
  Object.keys(MINIMAP_V1_LAYERS).filter(
    (id) => MINIMAP_V1_LAYERS[id].tab === tab,
  );

/** Правлен ли слой. */
export const minimapV1Changed = (config, id) =>
  MINIMAP_V1_LAYERS[id]?.changed(config) === true;

/** Скрыт ли штатный слой. */
export const minimapV1Hidden = (config, id) =>
  MINIMAP_V1_LAYERS[id]?.hidden?.(config) === true;

/** Сколько слоёв вкладки правлено: «Изменено: N» внизу списка. Скрытый глазом штатный слой — тоже правка (перепись v1-core 11.12). */
export const minimapV1ChangedCount = (config, tab) =>
  minimapV1LayerIds(tab).filter(
    (id) => minimapV1Changed(config, id) || minimapV1Hidden(config, id),
  ).length;

/** Проект после «вернуть как было» для слоя. */
export const minimapV1Reset = (config, id) =>
  MINIMAP_V1_LAYERS[id].reset(config);

/** Присутствует ли необязательный слой (линия по краю, ореол); у обычных — всегда. */
export const minimapV1Present = (config, id) =>
  MINIMAP_V1_LAYERS[id]?.present ? MINIMAP_V1_LAYERS[id].present(config) : true;

/** Проект после «вернуть всё» вкладки: правленые слои один за другим, необязательные — убранными (как в игре их нет), скрытые штатные — снова видны. */
export const minimapV1ResetTab = (config, tab) =>
  minimapV1LayerIds(tab).reduce((next, id) => {
    const layer = MINIMAP_V1_LAYERS[id];
    const reset = layer.changed(next)
      ? (layer.stockReset || layer.reset)(next)
      : next;
    return layer.hidden?.(reset) && layer.show ? layer.show(reset) : reset;
  }, config);
