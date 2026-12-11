/*
 * Вкладка «Зоны» в виде V1 («на месте строки», только альфа): «Готовые зоны сервера» (бывшие «Шаблоны» — отдельной вкладки «Готовые
 * наборы» нет, это сценарий внутри «Зон»), «Что на карте» (наборы зон), «Метки Majestic», «Табло расписания», «Как выглядят зоны».
 * Каждая строка — прежняя панель прежнего инструмента целиком: `MapTemplatesPanel`, `MapSetsTool` (наборы зон), `MapMajestic`,
 * `MapScheduleTool`, `ZonesLook`. Строка и инструмент кадра идут вместе (`useRowTool`): метки Majestic и табло работают с кадром.
 */
import { mapGroups } from "@modovik/vector-map";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1Part,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import MapMajestic from "../world-map/MapMajestic.jsx";
import MapScheduleTool from "../world-map/MapScheduleTool.jsx";
import MapTemplatesPanel from "../world-map/MapTemplatesPanel.jsx";
import { ZonesLook } from "../world-map/MapSetsLook.jsx";
import { ownsSelection } from "../world-map-customizer/right-panel.jsx";
import { useRowTool } from "./kit.jsx";
import { MAJESTIC_SPEC, SCHEDULE_SPEC, TEMPLATES_SPEC, pull } from "./props.js";
import SelectedRowV1 from "./SelectedRowV1.jsx";
import SetsToolV1 from "./SetsToolV1.jsx";

const ROW_TOOL = {
  templates: "templates",
  sets: "areas",
  look: "areas",
  majestic: "majestic",
  schedule: "schedule",
};
const TOOL_ROW = {
  templates: "templates",
  areas: "sets",
  majestic: "majestic",
  schedule: "schedule",
};

const hasBoard = (config) =>
  (config.emblems?.items ?? []).some((item) => item.schedule);

export default function AreasTabV1({ k }) {
  useTr();
  const { config, tool } = k;
  const [open, onOpenChange] = useRowTool({
    tool,
    chooseTool: k.chooseTool,
    rowTool: ROW_TOOL,
    toolRow: TOOL_ROW,
    firstRow: "sets",
  });
  const sets = mapGroups(config, "zones").length;
  const shown = config.zones.enabled !== false;
  const flipZones = (on) =>
    k.onSection(
      { zones: { ...config.zones, enabled: on } },
      on ? tr("Зоны показаны") : tr("Зоны скрыты"),
      "zones.enabled",
    );
  return (
    <V1Layers
      open={open}
      onOpenChange={onOpenChange}
      label={tr("Зоны")}
      footer={
        <V1ResetBar
          changed={shown ? 0 : 1}
          idleText={tr("Зоны показаны")}
          onResetAll={() => flipZones(true)}
        />
      }
    >
      {ownsSelection(k) ? <SelectedRowV1 k={k} /> : null}
      <V1AllAtOnce summary={tr("Зоны на карте")} applied={!shown}>
        <V1Part
          title={tr("Зоны на карте")}
          visible={shown}
          onVisibleChange={flipZones}
          hint={tr("Глаз прячет все зоны, значки и подписи остаются.")}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Разметка")}>
        <V1Row
          id="templates"
          title={tr("Готовые зоны сервера")}
          meta={tr("Разметка под сервер поверх вашей карты")}
        >
          <>
            {tool === "templates" ? (
              <MapTemplatesPanel {...pull(k, TEMPLATES_SPEC)} />
            ) : null}
          </>
        </V1Row>
        <V1Row
          id="sets"
          title={tr("Что на карте")}
          meta={tr("Наборов зон: {0}").replace("{0}", String(sets))}
          count={config.zones.items.length}
        >
          <SetsToolV1 k={k} kind="zones" />
        </V1Row>
        <V1Row
          id="majestic"
          title={tr("Метки Majestic")}
          meta={tr("Тайники, ВЗА, зоны, рыбалка и другое с вики сервера")}
        >
          <>
            {tool === "majestic" ? (
              <MapMajestic {...pull(k, MAJESTIC_SPEC)} />
            ) : null}
          </>
        </V1Row>
        <V1Row
          id="schedule"
          title={tr("Табло расписания")}
          meta={
            hasBoard(config)
              ? tr("Табло стоит на карте")
              : tr("Табло событий сервера на карте")
          }
        >
          <>
            {tool === "schedule" ? (
              <MapScheduleTool {...pull(k, SCHEDULE_SPEC)} />
            ) : null}
          </>
        </V1Row>
      </V1Group>
      <V1Group title={tr("Общее")}>
        <V1Row
          id="look"
          title={tr("Как выглядят зоны")}
          meta={tr("Заливка, граница, свечение, раскраска")}
        >
          <ZonesLook
            config={config}
            onConfig={k.apply}
            onSection={k.onSection}
          />
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
