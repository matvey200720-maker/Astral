/*
 * Зоны каптов в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/capt/V1*.png`). Прежняя панель (`CaptZonesInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `CaptZonesStudio`.
 *
 * Слои: «Всё сразу» (цвет всех зон с обликом, готовые зоны картинками, прозрачность всех зон, «Как в игре» — зон нет), четырнадцать
 * зон каптов строками и «Вид всех зон» (свечение, высота стенки, крыша, дальность — у всех зон одно). Открытая строка — зона в кадре:
 * выбор над кадром и щелчок по шайбе раскрывают её строку, «Всё сразу» и «Вид всех зон» — все зоны. В строке зоны — её цвет и
 * прозрачность поверх общих; «⋯» — «Вернуть как было» (как у мода) и «Скрыть» (зона не видна, в игру не едет). Зона в кадре одна —
 * выбор и так ясен, кадр её не подсвечивает. Правки — прежние (`onAll`, `onZone`, `onZoneReset`, готовые виды, «Как в игре»).
 */

import {
  CAPT_ZONES,
  CAPT_ZONES_DIRECTIONS,
  CAPT_ZONES_LIMITS,
  CAPT_ZONES_MOD,
  CAPT_ZONES_PRESETS,
  applyCaptZonesPreset,
  captZoneLook,
  createCaptZonesProject,
  matchingCaptZonesPreset,
} from "@modovik/climb-contract/recolor/capt-zones";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { CircleHalf, MapPin, Swatches } from "../../../components/ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import ChoiceRows from "../choice-rows.jsx";
import EffectSegmentField from "../effect-segment-field.jsx";
import { usePresetTiles } from "../preset-tiles.js";
import { captZoneCanvas } from "./capt-zones-art.js";
import {
  CAPT_ZONES_SWATCHES,
  DISTANCE_STOPS,
  distanceHint,
  distanceText,
  glowText,
  opacityOf,
  percentText,
  transparencyHint,
  transparencyOf,
  zoneRow,
  zonesWithOwn,
} from "./capt-zones-text.js";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import { V1HelpRow } from "../v1-world/row-parts-v1.jsx";

/* Облик мода: свои облики зон (у Муравейника клетка краснее и гуще), вид всех зон. */
const MOD = createCaptZonesProject();
const sameJson = (left, right) =>
  JSON.stringify(left) === JSON.stringify(right);

/* Готовые зоны картинками: шайба «Церкви» в облике готового вида — тот же рисователь, что у прежней полки «Шаблонов». */
const TILE_ZONE = "cercov";
const PRESET_IDS = CAPT_ZONES_PRESETS.map((preset) => preset.id);
const tileCache = new Map();

function CaptGallery({ project, onPreset }) {
  useTr();
  const images = usePresetTiles(
    PRESET_IDS,
    TILE_ZONE,
    (id) => captZoneCanvas(TILE_ZONE, applyCaptZonesPreset({}, id)),
    tileCache,
  );
  const current = matchingCaptZonesPreset(project);
  return (
    <V1Gallery
      label={tr("Готовые зоны")}
      items={CAPT_ZONES_PRESETS.map((preset) => ({
        id: preset.id,
        label: tr(preset.label),
        title: tr(preset.description),
        image: images.get(preset.id) || null,
        icon: <Swatches aria-hidden="true" />,
      }))}
      value={current}
      onChange={(id) => {
        const preset = CAPT_ZONES_PRESETS.find((item) => item.id === id);
        if (preset) onPreset(preset);
      }}
    />
  );
}

/* Прозрачность: предупреждение (зону не видно совсем, почти сплошной цвет) — на виду. */
function OpacitySlider({ label, opacity, onChange }) {
  const transparency = transparencyOf(opacity);
  const hint = transparencyHint(transparency);
  return (
    <>
      <Slider
        label={label}
        value={transparency}
        min={0}
        max={100}
        step={1}
        format={percentText}
        onChange={onChange}
      />
      {hint.warning || transparency >= 100 ? (
        <p className="fx-hint is-warning">{hint.text}</p>
      ) : null}
    </>
  );
}

/* Тело строки зоны: свой цвет с обликом, своя прозрачность, «Как у всех зон». */
function ZoneBody({ project, zone, onZone, onZoneClear }) {
  const look = captZoneLook(project, zone);
  const own = look.own.look || look.own.opacity;
  return (
    <>
      <EffectSegmentField
        label={tr("Цвет зоны")}
        value={look.effect}
        swatches={CAPT_ZONES_SWATCHES}
        directionLabels={CAPT_ZONES_DIRECTIONS}
        onChange={(next, step) => onZone(zone.id, { look: next }, step)}
      />
      <V1Fine count={1} defaultOpen>
        <OpacitySlider
          label={tr("Прозрачность зоны")}
          opacity={look.opacity}
          onChange={(value) =>
            onZone(
              zone.id,
              { opacity: opacityOf(value) },
              `Прозрачность зоны «${zone.label}»`,
            )
          }
        />
      </V1Fine>
      {own ? (
        <ActionRows
          actions={[
            {
              id: "zone-reset",
              label: tr("Как у всех зон"),
              onClick: () => onZoneClear(zone.id),
            },
          ]}
        />
      ) : null}
      <p className="fx-hint">
        {trFill(
          "{0}. Свой цвет ляжет только на эту зону — поверх общего.",
          tr(zone.place),
        )}
      </p>
    </>
  );
}

/* Тело «Вида всех зон»: свечение и стенка ползунками, крыша — сегментом, дальность — строками (пять значений в сегмент не влезали). */
function LookBody({ project, onAll }) {
  const stopped = DISTANCE_STOPS.some(
    (item) => item.value === project.distance,
  );
  const distances = [
    ...DISTANCE_STOPS.map((item) => ({
      value: item.value,
      label: tr(item.label),
    })),
    ...(stopped
      ? []
      : [
          {
            value: project.distance,
            label: trFill("Своя: {0}", distanceText(project.distance)),
          },
        ]),
  ];
  return (
    <>
      <V1Fine count={3} columns={2} defaultOpen>
        <Slider
          label={tr("Свечение")}
          value={project.glow}
          min={CAPT_ZONES_LIMITS.glow[0]}
          max={CAPT_ZONES_LIMITS.glow[1]}
          step={0.1}
          format={glowText}
          onChange={(glow) => onAll({ glow }, "Свечение зон")}
        />
        <Slider
          label={tr("Высота стенки")}
          value={project.height}
          min={CAPT_ZONES_LIMITS.height[0]}
          max={CAPT_ZONES_LIMITS.height[1]}
          step={5}
          format={percentText}
          onChange={(height) => onAll({ height }, "Высота стенки")}
        />
        <V1Field wide label={tr("Крыша")}>
          <SegmentedControl
            label={tr("Крыша")}
            size="sm"
            options={[
              { value: "off", label: tr("Выкл.") },
              { value: "on", label: tr("Вкл.") },
            ]}
            value={project.roof ? "on" : "off"}
            onChange={(next) =>
              onAll(
                { roof: next === "on" },
                next === "on" ? tr("Крыша зон") : tr("Зоны без крыши"),
              )
            }
          />
        </V1Field>
      </V1Fine>
      <ChoiceRows
        title={tr("Дальность прорисовки")}
        label={tr("Дальность прорисовки")}
        options={distances}
        value={project.distance}
        onChange={(distance) => onAll({ distance }, "Дальность зон")}
      />
      <p className="fx-hint">
        {tr(
          "Крыша — потолок зоны: изнутри небо видно сквозь дымку. Без крыши остаётся кольцо стенки.",
        )}
      </p>
    </>
  );
}

const lookChanged = (project) =>
  project.glow !== MOD.glow ||
  project.height !== MOD.height ||
  project.roof !== MOD.roof ||
  project.distance !== MOD.distance;

/**
 * `project` — работа (нормализованная), `presetProject` — она же, когда рука остановилась; `open`, `onOpenChange` — открытая строка
 * («all», «look» или id зоны); `onAll`, `onZone`, `onZoneReset`, `onPreset`, `onStandard`, `onEnable` — прежние правки редактора;
 * `onZoneMod(id)` — облик зоны как у мода, `onZoneClear(id)` — зона как у всех; `onReset` — «Вернуть всё» (облик мода).
 */
export default function CaptZonesLayersV1({
  project,
  presetProject = project,
  open,
  onOpenChange,
  onAll,
  onZone,
  onZoneReset,
  onZoneMod,
  onZoneClear,
  onPreset,
  onStandard,
  onEnable,
  onReset,
}) {
  useTr();
  const zoneChanged = (zone) =>
    !sameJson(project.zones[zone.id] || null, MOD.zones[zone.id] || null);
  const allChanged =
    !sameJson(project.look, MOD.look) ||
    project.opacity !== MOD.opacity ||
    !project.enabled;
  const changed =
    CAPT_ZONES.filter(zoneChanged).length +
    (lookChanged(project) ? 1 : 0) +
    (allChanged ? 1 : 0);
  /* Скрытую зону «Показать» возвращает: прозрачность мода у зоны со своей у мода, иначе общая (если общая не невидимая). */
  const show = (zone) => {
    const mod = MOD.zones[zone.id]?.opacity;
    const label = `${tr(zone.label)}: ${tr("Показать")}`;
    if (mod !== undefined) onZone(zone.id, { opacity: mod }, label);
    else if (project.opacity > 0) onZoneReset(zone.id, "opacity");
    else onZone(zone.id, { opacity: CAPT_ZONES_MOD.opacity }, label);
  };

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed > 0 ? onReset : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={[
          tr("Цвет всех зон"),
          tr("Готовые зоны"),
          tr("Прозрачность всех зон"),
        ].join(" · ")}
        applied={
          project.enabled &&
          !sameJson(project.look, MOD.look) &&
          zonesWithOwn(project, "look").length === 0
        }
      >
        <EffectSegmentField
          label={tr("Цвет зон")}
          value={project.look}
          swatches={CAPT_ZONES_SWATCHES}
          directionLabels={CAPT_ZONES_DIRECTIONS}
          onChange={(look, step) => onAll({ look }, step)}
        />
        <CaptGallery project={presetProject} onPreset={onPreset} />
        <OpacitySlider
          label={tr("Прозрачность всех зон")}
          opacity={project.opacity}
          onChange={(value) =>
            onAll({ opacity: opacityOf(value) }, "Прозрачность всех зон")
          }
        />
        <ActionRows
          actions={[
            project.enabled
              ? {
                  id: "no-zones",
                  label: tr("Как в игре"),
                  title: tr(
                    "Зон каптов Astral в игре не будет: «Применить» снимет их",
                  ),
                  onClick: onStandard,
                }
              : {
                  id: "restore-zones",
                  label: tr("Вернуть зоны"),
                  title: tr("Зоны вернутся в облике работы"),
                  onClick: onEnable,
                },
          ]}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Зоны каптов")}>
        {CAPT_ZONES.map((zone) => {
          const look = captZoneLook(project, zone);
          const row = zoneRow(project, zone);
          const name =
            zone.kind === "arena" ? tr("Арена (ангар)") : tr(zone.label);
          const changedZone = zoneChanged(zone);
          return (
            <V1Row
              key={zone.id}
              id={zone.id}
              title={name}
              meta={row.state || tr("как у всех зон")}
              thumb={<MapPin aria-hidden="true" />}
              swatch={look.hidden ? null : row.swatch}
              state={look.hidden ? "hidden" : null}
              changed={changedZone}
              menu={{
                onColor: () => onOpenChange(zone.id),
                onReset: changedZone ? () => onZoneMod(zone.id) : undefined,
                /* Зон нет вовсе («Как в игре») — вернуть их можно только все сразу, в «Всё сразу». */
                stock: project.enabled,
                hidden: look.hidden,
                onHide: () =>
                  onZone(
                    zone.id,
                    { opacity: 0 },
                    `${tr(zone.label)}: ${tr("Скрыть")}`,
                  ),
                onShow: () => show(zone),
              }}
            >
              {open === zone.id ? (
                <ZoneBody
                  project={project}
                  zone={zone}
                  onZone={onZone}
                  onZoneClear={onZoneClear}
                />
              ) : (
                <span hidden />
              )}
            </V1Row>
          );
        })}
      </V1Group>
      <V1Group title={tr("Все зоны")}>
        <V1HelpRow
          id="look"
          title={tr("Вид всех зон")}
          help={distanceHint(project, null)}
          meta={[
            tr("Свечение"),
            tr("Высота стенки"),
            tr("Крыша"),
            tr("Дальность прорисовки"),
          ].join(" · ")}
          thumb={<CircleHalf aria-hidden="true" />}
          changed={lookChanged(project)}
          menu={{
            onReset: lookChanged(project)
              ? () =>
                  onAll(
                    {
                      glow: MOD.glow,
                      height: MOD.height,
                      roof: MOD.roof,
                      distance: MOD.distance,
                    },
                    tr("Вернуть как было"),
                  )
              : undefined,
          }}
        >
          <LookBody project={project} onAll={onAll} />
        </V1HelpRow>
      </V1Group>
    </V1Layers>
  );
}
