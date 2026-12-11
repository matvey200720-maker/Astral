/*
 * Вид V1 мастерской мини-карты («на месте строки», слово владельца 10.12.2026, только альфа): семь вкладок вместо девяти инструментов
 * и правило «какой кадр у какого раскрытого слоя». Чистый модуль, без React.
 *
 * Вкладки (их id совпадают с прежними инструментами, чтобы рейка, экскурсия и память работали как раньше): «HP и броня» (`bars`, склейка
 * `hp` + `bars` + `icons`), «Рамка» (`frame`), «Метки» (`gps`), «Обзор» (`view`), «Тексты и логотипы» (`text`), «Стрелка» (`arrow`),
 * «Положение карты» (`screen`). Память `minimap:tool` хранит прежние имена; здесь они сводятся к вкладкам V1, а прежний вид читает их своим
 * правилом (`toolOf`), так что вид выключается без потерь.
 */

export const MINIMAP_V1_TABS = Object.freeze([
  "bars",
  "frame",
  "gps",
  "view",
  "text",
  "arrow",
  "screen",
]);

/* Прежний инструмент (память, плитка слота) → вкладка V1. Всё, что прежде служило «Положению HP», «Линиям HP» и «Значкам», — «HP и броня». */
const TAB_OF_TOOL = Object.freeze({
  hp: "bars",
  bars: "bars",
  icons: "bars",
  select: "bars",
  vitals: "bars",
  numbers: "bars",
  damage: "bars",
  loss: "bars",
  frame: "frame",
  outline: "frame",
  blur: "frame",
  gps: "gps",
  "gps-marker": "gps",
  "gps-route": "gps",
  view: "view",
  zoom: "view",
  others: "view",
  text: "text",
  overlays: "text",
  distance: "text",
  arrow: "arrow",
  marker: "arrow",
  screen: "screen",
  position: "screen",
  templates: "screen",
});

/** Вкладка V1 по запомненному инструменту; незнакомое имя — «HP и броня» (как прежний запасной «Линии HP»). */
export const minimapV1Tab = (remembered) => TAB_OF_TOOL[remembered] || "bars";

/* Строки «HP и брони», у которых кадр — радар с крупными значками и цифрами (прежние «Значки»); у остальных — полосы (прежние «Линии HP»). */
const ICON_STAGE_ROWS = new Set([
  "healthIcon",
  "armorIcon",
  "healthNumber",
  "armorNumber",
  "damage",
]);

/**
 * Кадр у вкладки и раскрытой строки — прежним именем инструмента, чтобы всё, что окно решает по инструменту (экран или радар, «1:1 в игре»,
 * цифры щелчком, вспышка, подсказки клавиш), работало как раньше без второго набора правил.
 *
 * - «Где стоят» (HP отдельно от карты, места на экране) — экран целиком с ручками, как прежнее «Положение HP» (`hp`);
 * - значки, цифры и урон — радар крупно, как прежние «Значки» (`icons`);
 * - остальные строки «HP и брони» и закрытый список — радар с полосами, как прежние «Линии HP» (`bars`);
 * - у прочих вкладок кадр тот же, что у одноимённого прежнего инструмента.
 */
export function minimapV1StageTool(tab, row) {
  if (tab !== "bars") return tab;
  if (row === "where") return "hp";
  return ICON_STAGE_ROWS.has(row) ? "icons" : "bars";
}
