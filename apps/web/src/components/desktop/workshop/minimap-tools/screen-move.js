import {
  MINIMAP_FRONTEND_STOCK,
  MINIMAP_VITAL_GROUP,
  minimapOffsetForRect,
  minimapScreenBounds,
  minimapScreenRect,
  minimapVitalsBox,
} from "../minimap-layout.js";
import {
  clampWidgetToScreen,
  radarPointOf,
  screenHandleIds,
  screenPointOf,
} from "./screen-indicator.js";

/*
 * «Где стоят» в виде V1 (владелец, 11.12.2026 ~00:55): выключатель «Двигать по экрану» — и каждый элемент (полосы HP и брони, значки,
 * цифры и сама мини-карта) тянется мышью куда угодно; Ctrl + щелчок добавляет элемент к выбору или убирает из него, выбранные
 * двигаются вместе. Здесь — расчёт без разметки: что выбрано, где оно на экране и куда встанет после сдвига.
 *
 * Места элементов HP хранятся в долях радара (от кадра карты), поэтому карта, сдвинутая одна, тянет их за собой: невыбранные элементы
 * получают обратную поправку и остаются на своём месте экрана. Выбранные сдвигаются на одно и то же число — сколько разрешает самый
 * упёршийся в край экрана, — и их взаимное место не ломается. В игру уходят те же числа: сдвиг карты — смещением frontend.xml
 * (`minimapOffsetForRect`), места элементов — долями радара, сцена фильма растёт вокруг центра (`minimapSceneExtent`).
 */

/** Имя мини-карты в выборе — рядом с именами элементов HP (`healthBar`, `armorIcon`…). */
export const SCREEN_MAP_ID = "map";

/** Что можно взять на экране: карта (если видна) и видимые элементы HP. */
export function screenPickIds(config) {
  return [
    ...(config.layout.map.hidden === true ? [] : [SCREEN_MAP_ID]),
    ...screenHandleIds(config),
  ];
}

/** Выбор после щелчка: Ctrl (⌘) — добавить или убрать, без него — только этот элемент. */
export function nextScreenGroup(group, id, toggle) {
  if (!toggle) return [id];
  return group.includes(id)
    ? group.filter((item) => item !== id)
    : [...group, id];
}

/** Кадр мини-карты на экране, доли экрана: `{ left, top, width, height }`. */
export const screenFrameOf = (config, screen) =>
  minimapScreenRect(config.layout.map, MINIMAP_FRONTEND_STOCK, screen);

/**
 * Коробка элемента на экране (доли экрана): `{ left, top, right, bottom }`. Габарит — тот же, что держит элемент на экране
 * (`minimapVitalsBox` группы из одного элемента): полоса со своей толщиной, значок, цифры.
 */
export function screenBoxOf(config, frame, id) {
  if (id === SCREEN_MAP_ID)
    return {
      left: frame.left,
      top: frame.top,
      right: frame.left + frame.width,
      bottom: frame.top + frame.height,
    };
  const widget = config.layout.widgets[id];
  if (!widget) return null;
  const box = minimapVitalsBox({
    layout: { widgets: { [id]: { ...widget, visible: true } } },
    effects: config.effects,
  });
  if (!box) return null;
  const a = screenPointOf(frame, box.left, box.top);
  const b = screenPointOf(frame, box.right, box.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

/**
 * Сдвиг выбора, разрешённый краями экрана: каждый выбранный остаётся на экране. Коробка, уже вышедшая за край (старая работа), к
 * этому краю дальше не идёт, но и не тянется силой обратно.
 */
export function clampScreenDelta(boxes, dx, dy) {
  let lowX = -Infinity;
  let highX = Infinity;
  let lowY = -Infinity;
  let highY = Infinity;
  for (const box of boxes) {
    lowX = Math.max(lowX, Math.min(0, -box.left));
    highX = Math.min(highX, Math.max(0, 1 - box.right));
    lowY = Math.max(lowY, Math.min(0, -box.top));
    highY = Math.min(highY, Math.max(0, 1 - box.bottom));
  }
  const axis = (delta, low, high) =>
    low > high ? 0 : Math.min(high, Math.max(low, delta));
  return { dx: axis(dx, lowX, highX), dy: axis(dy, lowY, highY) };
}

const rounded = (value) => Math.round(value * 1e6) / 1e6;

/**
 * Выбранные (`ids`) сдвинуты на (dx, dy) долей экрана. Возвращает `{ map, widgets, dx, dy }`: новое место карты (`null` — карта не
 * двигалась), новые места элементов HP (`null` — ни один не сдвинулся) и сдвиг, который на деле случился.
 * @param {object} config проект мини-карты
 * @param {{ ids: string[], dx: number, dy: number, screen: object }} move `screen` — экран игры, под которым показан кадр
 */
export function moveScreenGroup(config, { ids, dx, dy, screen }) {
  const frame = screenFrameOf(config, screen);
  const picked = ids.filter(
    (id) => id === SCREEN_MAP_ID || config.layout.widgets[id],
  );
  const boxes = picked
    .map((id) => screenBoxOf(config, frame, id))
    .filter(Boolean);
  let delta = clampScreenDelta(boxes, dx, dy);
  let map = null;
  let next = frame;
  if (picked.includes(SCREEN_MAP_ID) && (delta.dx || delta.dy)) {
    map = minimapOffsetForRect(
      config.layout.map,
      { left: frame.left + delta.dx, top: frame.top + delta.dy },
      MINIMAP_FRONTEND_STOCK,
      screen,
    );
    next = minimapScreenRect(map, MINIMAP_FRONTEND_STOCK, screen);
    /* Пределы смещения могли не пустить карту до конца: выбранные элементы идут за ней на столько же, сколько прошла она. */
    delta = { dx: next.left - frame.left, dy: next.top - frame.top };
  }
  const mapMoved = Boolean(map) && (delta.dx !== 0 || delta.dy !== 0);
  if (!mapMoved) map = null;
  const bounds = minimapScreenBounds(next);
  const widgets = { ...config.layout.widgets };
  let changed = false;
  for (const id of MINIMAP_VITAL_GROUP) {
    const widget = widgets[id];
    if (!widget) continue;
    const mine = picked.includes(id);
    if (!mine && !mapMoved) continue;
    if (mine && !delta.dx && !delta.dy && !mapMoved) continue;
    const point = screenPointOf(frame, widget.x, widget.y);
    const target = radarPointOf(
      next,
      point.x + (mine ? delta.dx : 0),
      point.y + (mine ? delta.dy : 0),
    );
    /* Видимый держится краями экрана целиком; скрытый просто переезжает, чтобы, показанный потом, встал на своё место экрана. */
    const place = widget.visible
      ? clampWidgetToScreen(config, id, target, bounds)
      : target;
    const x = rounded(place.x);
    const y = rounded(place.y);
    if (x === widget.x && y === widget.y) continue;
    widgets[id] = { ...widget, x, y };
    changed = true;
  }
  return {
    map,
    widgets: changed ? widgets : null,
    dx: delta.dx,
    dy: delta.dy,
  };
}

/** Проект с черновиком сдвига (`{ map, widgets }` из `moveScreenGroup`); без черновика — тот же проект. */
export function withScreenMove(config, move) {
  if (!move || (!move.map && !move.widgets)) return config;
  return {
    ...config,
    layout: {
      ...config.layout,
      ...(move.map ? { map: move.map } : {}),
      ...(move.widgets ? { widgets: move.widgets } : {}),
    },
  };
}
