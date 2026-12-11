/*
 * Вкладки большой карты в виде V1 («на месте строки», только альфа, слово владельца 10.12.2026) и их связь с инструментами кадра.
 *
 * Вместо рейки из 17 значков — шесть вкладок. Инструмент кадра (`tool`) остаётся прежним: от него зависит, что делает мышь на карте
 * (кисть, выбор, подписи…), поэтому вкладку не хранят отдельно, а выводят из инструмента — каждый инструмент принадлежит ровно одной
 * вкладке. Так буквенные клавиши прежних инструментов (B, T, L, Z…), щелчок по объекту и память проекта остаются согласованными.
 * Щелчок по вкладке берёт инструмент вкладки по умолчанию (`TAB_START_TOOL`).
 */
import { createElement } from "react";
import { tr } from "../../../../locales/ui.js";
import {
  GameController,
  MapTrifold,
  PaintBrush,
  Polygon,
  Stack,
  TextAa,
} from "../../../ui/icons.jsx";

/** Вкладки по порядку рейки. */
export const LARGE_MAP_V1_TABS = Object.freeze([
  "look",
  "labels",
  "draw",
  "areas",
  "ingame",
  "layers",
]);

/** Какой вкладке принадлежит инструмент кадра. «Шаблоны» — сценарий внутри «Зон»: готовые зоны сервера. */
const TAB_OF_TOOL = Object.freeze({
  select: "look",
  labels: "labels",
  markers: "labels",
  icons: "labels",
  brush: "draw",
  line: "draw",
  arrow: "draw",
  zones: "draw",
  eraser: "draw",
  text: "draw",
  images: "draw",
  areas: "areas",
  templates: "areas",
  majestic: "areas",
  schedule: "areas",
  game: "ingame",
  layers: "layers",
});

/** Инструмент, который берёт щелчок по вкладке. */
export const TAB_START_TOOL = Object.freeze({
  look: "select",
  labels: "labels",
  draw: "brush",
  areas: "areas",
  ingame: "game",
  layers: "layers",
});

/** Инструменты вкладки «Рисунок» — их выбирает галерея «Чем рисовать». */
export const DRAW_TOOLS = Object.freeze([
  "brush",
  "line",
  "arrow",
  "zones",
  "eraser",
  "text",
  "images",
]);

/** Вкладка по инструменту; незнакомый инструмент — «Вид карты». */
export const largeMapV1Tab = (tool) => TAB_OF_TOOL[tool] || "look";

/** Какой инструмент взять, когда человек нажал вкладку `tab`: свой, если уже на ней, иначе стартовый. */
export const toolForTab = (tab, tool) =>
  largeMapV1Tab(tool) === tab ? tool : TAB_START_TOOL[tab] || "select";

const TAB_ROWS = [
  [
    "look",
    MapTrifold,
    "Вид карты",
    "Цвета, слои поверх карты, текстура и чёткость",
    "Щёлкните по строке — настройки раскроются под ней. Кадр показывает карту так, как она встанет в игру",
  ],
  [
    "labels",
    TextAa,
    "Подписи и значки",
    "Наборы подписей, значки, шрифт и цвет",
    "Щёлкните по подписи или значку на карте — откроются его настройки. Наборы — в строке «Названия мест»",
  ],
  [
    "draw",
    PaintBrush,
    "Рисунок",
    "Кисть, линия, стрелка, фигуры, надписи, картинки",
    "Выберите, чем рисовать, и ведите мышью по карте; щёлкните по нарисованному — настройки",
  ],
  [
    "areas",
    Polygon,
    "Зоны",
    "Территории, готовые зоны сервера, метки и табло",
    "Щёлкните по зоне на карте — откроются её заливка, подпись и цвет. Готовые зоны сервера — в первой строке",
  ],
  [
    "ingame",
    GameController,
    "Карта в игре",
    "Отдаление, чёткость и размытие за картой",
    "Как карта ведёт себя в самой игре: насколько отдаляется, насколько чёткая и размыта ли игра за ней",
  ],
  [
    "layers",
    Stack,
    "Слои",
    "Что показано на карте, порядок и замки",
    "Строка слоя — показать или скрыть, «Тонкая настройка» — всё дерево до объектов, порядок — перетаскиванием",
  ],
];

/**
 * Колонка вкладок для оболочки. Подписи переводятся в момент вызова, не при загрузке модуля (до смены языка там всё ещё ru):
 * шапка окна подписана на словарь (`useTr`) и пересобирает колонку при каждой отрисовке.
 */
export function largeMapV1Tools() {
  return TAB_ROWS.map(([id, Icon, label, note, hint]) => ({
    id,
    icon: createElement(Icon),
    label: tr(label),
    note: tr(note),
    hint: tr(hint),
    group: id === "layers" ? "layers" : "edit",
    ...(id === "layers" ? { pinned: "end" } : null),
  }));
}
