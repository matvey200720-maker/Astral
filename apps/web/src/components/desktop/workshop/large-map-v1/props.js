/*
 * Что прежние панели большой карты берут из сводки окна (`k`): те же списки, что в `world-map-customizer/right-panel.jsx`, — вид V1
 * кладёт те же панели («органы») в «Тонкую настройку» строк и кормит их теми же полями. Правишь здесь — сверяй с `right-panel.jsx`.
 * Запись: "имя" — то же поле сводки; ["имя", "поле"] — другое поле; ["имя", (k) => значение] — вычисляемое.
 */
import { pull } from "../world-map-customizer/bindings.js";

export { pull };

/** Панель объекта и инструментов рисования (`WorldMapInspector`); `panel` — какая из панелей. */
export const INSPECTOR_SPEC = [
  "memoryId",
  ["panel", (k) => k.panel],
  "config",
  "atlas",
  "selection",
  "selected",
  ["onConfig", "apply"],
  "zoneNames",
  "markerCategory",
  ["onMarkerCategory", "setMarkerCategory"],
  "markerLabel",
  ["onMarkerLabel", "setMarkerLabel"],
  "eraserSize",
  ["onEraserSize", "setEraserSize"],
  "onBrush",
  "brushMode",
  ["onArrowBoth", "setArrowBoth"],
  ["onPhoto", (k) => (file) => k.addPicture(file)],
  "onSection",
  "onObject",
  "onSelect",
  "onFocus",
  "onRemove",
  ["onDuplicate", "duplicateSelected"],
  ["onAddMarker", (k) => () => k.chooseTool("markers")],
  "onEmblemImage",
  "onScheduleImage",
  ["onScheduleHide", "hideBoard"],
  "onFitZone",
  "shapeTool",
  "onShapeTool",
  "onReshape",
  "onZoneBox",
  "textStyle",
  "onTextStyle",
  "fonts",
  ["onFontFile", "addFont"],
  ["onOpenSet", "openSet"],
];

/** Табло расписания (`MapScheduleTool`). */
export const SCHEDULE_SPEC = [
  "config",
  ["focus", "boardFocus"],
  ["onConfig", "apply"],
  ["onShow", "showBoard"],
  ["onFocus", "focusBoard"],
  ["onImage", "onScheduleImage"],
  ["onRow", "onBoardRow"],
];

/** Значки карты игры (`MapIconsInspector`, `MapIconsStage`). */
export const ICONS_SPEC = [
  ["model", (k) => k.icons.model],
  ["work", (k) => k.config.blipIcons],
  ["pick", (k) => k.icons.pick],
  ["onPick", (k) => k.icons.setPick],
  ["onWork", (k) => k.icons.onWork],
  ["onPicture", (k) => k.icons.onPicture],
  "assetUrls",
];

/** Готовые зоны сервера (`MapTemplatesPanel`). */
export const TEMPLATES_SPEC = [
  "config",
  ["scene", "gameScene"],
  "atlas",
  ["backdrop", (k) => k.config.base.backdropColor],
  ["names", "zoneNames"],
  "thumbs",
  ["onConfig", "apply"],
  ["onOpenLook", (k) => () => k.openMapPage("look")],
  ["onNotice", "notify"],
  "memoryId",
];

/** Дерево слоёв (`WorldMapLayers`). */
export const LAYERS_SPEC = [
  "memoryId",
  "config",
  ["vector", (k) => Boolean(k.baseGeometry) && k.scene.source === "game"],
  "selection",
  "picked",
  "frame",
  "onPick",
  "onPickGroup",
  "onReorder",
  "onRenameGroup",
  ["onConfig", "apply"],
  "onRename",
  "renameRequest",
  "findRequest",
  ["panel", () => true],
  ["onMenu", "onLayersMenu"],
];

/** Метки Majestic (`MapMajestic`). */
export const MAJESTIC_SPEC = [
  "config",
  ["onConfig", "apply"],
  ["pick", "majesticPick"],
  ["onPick", "setMajesticPick"],
];

/** Подпись донора (`MapMeshLabel`). */
export const MESH_SPEC = [
  "config",
  ["pick", "meshPick"],
  ["onConfig", "apply"],
  "onSelect",
  ["onClose", (k) => () => k.setMeshPick(null)],
];
