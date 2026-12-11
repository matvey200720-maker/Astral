/*
 * «Выбрано на карте» в виде V1: выбранный в кадре объект открывается строкой наверху вкладки, а его панель (та же, что у прежней
 * мастерской: `WorldMapInspector panel="select"`) лежит внутри строки. Инструмент не меняется — объект можно тянуть дальше.
 * Строка раскрывается сама, когда выбор сменился; «⋯» — «Снять выбор».
 */
import { useEffect, useRef } from "react";
import { tr, useTr } from "../../../../locales/ui.js";
import { V1Group, V1Row, useOpenV1Row } from "../../../ui/v1/index.js";
import { layerRowTitle } from "../world-map-customizer/map-helpers.js";
import ObjectPanelV1 from "./ObjectPanelV1.jsx";

export const SELECTED_ROW = "selected";

export default function SelectedRowV1({ k, panel = "select" }) {
  useTr();
  const openRow = useOpenV1Row();
  const latest = useRef(openRow);
  latest.current = openRow;
  const pickedId = k.selection ? `${k.selection.kind}:${k.selection.id}` : null;
  useEffect(() => {
    if (pickedId) latest.current(SELECTED_ROW);
  }, [pickedId]);
  if (!k.selected) return null;
  return (
    <V1Group title={tr("Выбрано на карте")}>
      <V1Row
        id={SELECTED_ROW}
        title={layerRowTitle(k.selected)}
        meta={tr("Правка выбранного — Esc или щелчок мимо снимают выбор")}
        menu={{
          extra: [
            {
              value: "clear",
              label: tr("Снять выбор"),
              onSelect: k.clearPicked,
            },
          ],
        }}
      >
        <ObjectPanelV1 k={k} panel={panel} />
      </V1Row>
    </V1Group>
  );
}
