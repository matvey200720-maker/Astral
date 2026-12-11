/*
 * Свойства оболочки редактора большой карты в виде V1 («на месте строки», только альфа). Вход один: `WorldMapCustomizer.jsx` зовёт
 * `largeMapV1Shell(win, sheet, actions)` вместо прежней сборки, когда выключатель мастерской включён; выключенный вид остаётся как был.
 *
 * Что меняется: вместо рейки из 17 значков — шесть вкладок (`tabs.js`), справа от них панель V1 (`LargeMapInspectorV1`), шапка панели
 * называет вкладку, тур — по вкладкам. Остаётся: кнопки отмены и «Применить», строка управления под кадром, кадр сцены и
 * инструмент кадра (`tool`), от которого зависит, что делает мышь.
 */
import { tr } from "../../../../locales/ui.js";
import { chromeOf } from "../world-map-customizer/outputs.js";
import LargeMapInspectorV1 from "./LargeMapInspectorV1.jsx";
import { largeMapV1Tab, largeMapV1Tools, toolForTab } from "./tabs.js";

/* Тур по вкладкам: описание шага — как у `components/ui/editor-tours.js` (кадр, панель вкладки, «Применить»). */
const APPLY_TARGET = ".ui-editor-actions .ui-button.is-primary";

export function largeMapV1Tour() {
  const panel = (id, title, text) => ({
    id,
    tool: id,
    target: "inspector",
    title: tr(title),
    text: tr(text),
  });
  return [
    {
      id: "frame",
      target: "canvas",
      placement: "inside",
      title: tr("Карта"),
      text: tr(
        "Щёлкните по зоне, значку или подписи — и тяните. Вид карты, цвета и рельеф — слева, во вкладке «Вид карты».",
      ),
    },
    panel(
      "labels",
      "Подписи и значки",
      "Наборы подписей, значки и их вид. Щёлкните по подписи на карте — откроются её настройки.",
    ),
    panel(
      "areas",
      "Зоны",
      "Готовые зоны сервера, наборы зон, метки Majestic и табло расписания.",
    ),
    {
      id: "apply",
      target: APPLY_TARGET,
      title: tr("Применить"),
      text: tr("Нажмите — правка встанет в очередь и уйдёт в игру."),
    },
  ];
}

/**
 * Свойства оболочки.
 * @param {object} win сводка окна (`WorldMapCustomizer.jsx`)
 * @param {object} sheet сводка для панели (`sheetOf(win)`: проект, правка, инструмент, выбранное…)
 * @param {import("react").ReactNode} actions кнопки шапки
 */
export function largeMapV1Shell(win, sheet, actions) {
  const tool = win.core.tool;
  const tab = largeMapV1Tab(tool);
  return {
    ...chromeOf(win, null),
    tools: largeMapV1Tools(),
    tool: tab,
    onTool: (next) => {
      if (next !== tab) win.flow.chooseTool(toolForTab(next, tool));
    },
    guideKey: "world-map",
    tour: largeMapV1Tour(),
    selection: "outline",
    actions,
    inspector: <LargeMapInspectorV1 k={sheet} tab={tab} />,
  };
}
