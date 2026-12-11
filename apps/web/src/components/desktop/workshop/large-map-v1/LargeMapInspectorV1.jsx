/*
 * Панель большой карты в виде V1 («на месте строки», только альфа): по вкладке — своя вкладка со строками. Вкладка выводится из
 * инструмента кадра (`tabs.js`), поэтому кадр, клавиши инструментов и прежние переходы («Изменить выбранное», «Открыть вид») работают как
 * раньше. Правки идут теми же путями проекта, что у прежней панели, — новых полей проекта нет.
 */
import { useTr } from "../../../../locales/ui.js";
import AreasTabV1 from "./AreasTabV1.jsx";
import DrawTabV1 from "./DrawTabV1.jsx";
import IngameTabV1 from "./IngameTabV1.jsx";
import LabelsTabV1 from "./LabelsTabV1.jsx";
import LayersTabV1 from "./LayersTabV1.jsx";
import LookTabV1 from "./LookTabV1.jsx";
import "./large-map-v1.css";

const TAB_VIEW = {
  look: LookTabV1,
  labels: LabelsTabV1,
  draw: DrawTabV1,
  areas: AreasTabV1,
  ingame: IngameTabV1,
  layers: LayersTabV1,
};

export default function LargeMapInspectorV1({ k, tab }) {
  useTr();
  const View = Object.hasOwn(TAB_VIEW, tab) ? TAB_VIEW[tab] : LookTabV1;
  return (
    <div className="lmv1" data-large-map-v1={tab}>
      <View k={k} />
    </div>
  );
}
