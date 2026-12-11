/*
 * Панель инструмента или выбранного объекта прежней мастерской (`WorldMapInspector`) внутри строки V1. Тот же компонент и те же поля, что у
 * прежней панели справа (`world-map-customizer/right-panel.jsx`), — «Тонкая настройка» строки не теряет ни одного органа.
 * `panel`: `select` (выбранный объект любого вида), `brush`, `eraser`, `zones`, `markers`, `text`, `images`.
 */
import WorldMapInspector from "../WorldMapInspector.jsx";
import { INSPECTOR_SPEC, pull } from "./props.js";

export default function ObjectPanelV1({ k, panel }) {
  return <WorldMapInspector {...pull({ ...k, panel }, INSPECTOR_SPEC)} />;
}
