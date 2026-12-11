/*
 * Вкладка «Подписи и значки» в виде V1 («на месте строки», только альфа): «Названия мест», «Наборы подписей»,
 * значки игры, свои значки, подписи зон и «Шрифт и вид подписей». Каждая строка — прежняя панель прежнего инструмента, поэтому ни
 * один орган не потерян: наборы — `MapSetsTool` целиком, значки игры — список и колонка выбранного значка (`MapIconsStage`,
 * выбранный — `GameIconsV1`: своя картинка по эталону «Лого» зон, скрыть — глаз), свои значки — панель `markers`, вид всех подписей — `LabelsLook`.
 *
 * Строка и инструмент кадра идут вместе (`useRowTool`): «Значки игры» берёт инструмент «Иконки», «Мои значки» — «Значки»; список
 * значков игры лежит в панели, а не поверх кадра, — кадр карты виден всегда.
 *
 * Чего нет в проекте: подписи и значки лежат в одном слое карты (`markers.enabled`), поэтому «убрать только подписи» выключателя нет —
 * им управляет строка «Подписи и значки» во вкладке «Слои»; «Скрыть все значки» игры — по одному в списке значков.
 */
import { mapGroups } from "@modovik/vector-map";
import { tr, useTr } from "../../../../locales/ui.js";
import Slider from "../../../ui/Slider.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1Part,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import MapMeshLabel from "../world-map/MapMeshLabel.jsx";
import { LabelsLook } from "../world-map/MapSetsLook.jsx";
import { MapIconsStage } from "../world-map/icons/MapIconsTool.jsx";
import { ownsSelection } from "../world-map-customizer/right-panel.jsx";
import GameIconsV1 from "./GameIconsV1.jsx";
import { ColourV1, Hint, Pair, useRowTool } from "./kit.jsx";
import ObjectPanelV1 from "./ObjectPanelV1.jsx";
import { ICONS_SPEC, MESH_SPEC, pull } from "./props.js";
import SelectedRowV1 from "./SelectedRowV1.jsx";
import SetsToolV1 from "./SetsToolV1.jsx";

/* Какой инструмент кадра обслуживает строку и какую строку раскрывает инструмент. */
const ROW_TOOL = {
  names: "labels",
  sets: "labels",
  font: "labels",
  zlab: "labels",
  gameIcons: "icons",
  myIcons: "markers",
};
const TOOL_ROW = { labels: "names", icons: "gameIcons", markers: "myIcons" };

function NamesBody({ k }) {
  const { config } = k;
  const { markers } = config;
  const write = (field, value, label) =>
    k.onSection(
      { markers: { ...markers, [field]: value } },
      label,
      `markers.${field}`,
    );
  return (
    <>
      <Slider
        label={tr("Размер")}
        value={markers.labelSize}
        min={6}
        max={64}
        step={0.5}
        onChange={(size) => write("labelSize", size, tr("Размер подписей"))}
      />
      <ColourV1
        label={tr("Цвет подписей")}
        value={markers.labelColor}
        onChange={(color) => write("labelColor", color, tr("Цвет подписей"))}
      />
      <Hint>
        {tr(
          "Шрифт, регистр и обводка всех подписей — в строке «Шрифт и вид подписей».",
        )}
      </Hint>
    </>
  );
}

function ZoneLabelsBody({ k }) {
  const { zones } = k.config;
  const write = (field, value, label) =>
    k.onSection(
      { zones: { ...zones, [field]: value } },
      label,
      `zones.${field}`,
    );
  /* Показать / скрыть подписи — глаз в строке «Подписи зон», тело — только у показанных (слово владельца 10.12, альфа 154, п. 3). */
  return (
    <>
      <Pair
        label={tr("Цвет подписей")}
        value={zones.labelAuto}
        options={[
          [true, tr("По фону")],
          [false, tr("Свой цвет")],
        ]}
        onChange={(on) =>
          write(
            "labelAuto",
            on,
            on ? tr("Подписи зон по фону") : tr("Подписи зон вручную"),
          )
        }
      />
      <Pair
        label={tr("Подпись")}
        value={zones.labelTint}
        onChange={(on) => write("labelTint", on, tr("Цвет подписей зон"))}
        options={[
          [true, tr("Цветом зоны")],
          [false, tr("Свой цвет")],
        ]}
      />
      <Hint>
        {tr(
          "Заливка и граница зон — во вкладке «Зоны», строка «Как выглядят зоны».",
        )}
      </Hint>
    </>
  );
}

function GameIconsBody({ k }) {
  const props = pull(k, ICONS_SPEC);
  return (
    <>
      <MapIconsStage
        model={props.model}
        work={props.work}
        pick={props.pick}
        onPick={props.onPick}
        onWork={props.onWork}
        assetUrls={props.assetUrls}
        query={k.icons.query}
        onQuery={k.icons.setQuery}
      />
      <GameIconsV1 {...props} />
      <Hint>
        {tr("Те же значки видны и на мини-карте: у игры это один файл.")}
      </Hint>
    </>
  );
}

export default function LabelsTabV1({ k }) {
  useTr();
  const { config, tool } = k;
  const [open, onOpenChange] = useRowTool({
    tool,
    chooseTool: k.chooseTool,
    rowTool: ROW_TOOL,
    toolRow: TOOL_ROW,
    firstRow: "names",
  });
  const sets = mapGroups(config, "markers").length;
  const shown = config.markers.enabled !== false;
  const mesh = k.meshPick && !ownsSelection(k);
  const flipMarkers = (on) =>
    k.onSection(
      { markers: { ...config.markers, enabled: on } },
      on ? tr("Подписи показаны") : tr("Подписи скрыты"),
      "markers.enabled",
    );
  return (
    <V1Layers
      open={open}
      onOpenChange={onOpenChange}
      label={tr("Подписи и значки")}
      footer={
        <V1ResetBar
          changed={shown ? 0 : 1}
          idleText={tr("Подписи и значки показаны")}
          onResetAll={() => flipMarkers(true)}
        />
      }
    >
      {ownsSelection(k) ? <SelectedRowV1 k={k} /> : null}
      {mesh ? (
        <V1Group title={tr("Подпись автора")}>
          <V1Row
            id="mesh"
            title={tr("Подпись автора")}
            meta={tr("Правка выбранной — Esc или щелчок мимо снимают выбор")}
            menu={{
              extra: [
                {
                  value: "clear",
                  label: tr("Снять выбор"),
                  onSelect: () => k.setMeshPick(null),
                },
              ],
            }}
          >
            <MapMeshLabel {...pull(k, MESH_SPEC)} />
          </V1Row>
        </V1Group>
      ) : null}
      <V1AllAtOnce summary={tr("Подписи и значки на карте")} applied={!shown}>
        <V1Part
          title={tr("Подписи и значки")}
          visible={shown}
          onVisibleChange={flipMarkers}
          hint={tr(
            "Подписи и значки лежат в одном слое карты: глаз прячет оба.",
          )}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Подписи")}>
        <V1Row
          id="names"
          title={tr("Названия мест")}
          meta={`${config.markers.labelSize} · ${config.markers.labelColor}`}
          swatch={config.markers.labelColor}
        >
          <NamesBody k={k} />
        </V1Row>
        <V1Row
          id="sets"
          title={tr("Наборы подписей")}
          meta={tr("Наборов на карте: {0}").replace("{0}", String(sets))}
          count={sets}
        >
          <SetsToolV1 k={k} kind="labels" />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Значки")}>
        <V1Row
          id="gameIcons"
          title={tr("Значки игры")}
          meta={tr("Заменить, скрыть или поставить свою картинку")}
        >
          <>{tool === "icons" ? <GameIconsBody k={k} /> : null}</>
        </V1Row>
        <V1Row
          id="myIcons"
          title={tr("Мои значки")}
          meta={tr("АЗС, больницы, свои точки — щёлкайте по карте")}
        >
          <>
            {tool === "markers" ? (
              <ObjectPanelV1 k={k} panel="markers" />
            ) : null}
          </>
        </V1Row>
      </V1Group>
      <V1Group title={tr("Зоны и общее")}>
        <V1Row
          id="zlab"
          title={tr("Подписи зон")}
          meta={
            config.zones.labels
              ? config.zones.labelAuto
                ? tr("По фону")
                : tr("Свой цвет")
              : null
          }
          visible={config.zones.labels}
          onVisibleChange={(on) =>
            k.onSection(
              { zones: { ...config.zones, labels: on } },
              tr("Подписи зон"),
              "zones.labels",
            )
          }
        >
          {config.zones.labels ? <ZoneLabelsBody k={k} /> : null}
        </V1Row>
        <V1Row
          id="font"
          title={tr("Шрифт и вид подписей")}
          meta={tr("Шрифт, размер, цвет, регистр")}
        >
          <LabelsLook config={config} onSection={k.onSection} />
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
