/*
 * МСЛ-зоны в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/msl/V1*.png`). Прежняя панель (`MslZonesInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `MslZonesStudio`.
 *
 * Слои: «Всё сразу» («Свой у каждого цвета / Один на все линии» и облик на все линии, готовые виды картинками, прозрачность), девять
 * цветов мода строками (палитра раскрывается на месте, как и раньше: строка цвета — его облик, первый образец — цвет мода) и «Все
 * линии» — «Лента и дальность» (ширина, прозрачность, дальность прорисовки) и «Стенка над линиями» (высота; «⋯ → Удалить» — стенки
 * нет). Открытая строка цвета — его линии в кадре обведены тонким контуром (линий много, без контура не видно, какие правишь);
 * щелчок по линии в кадре раскрывает строку её цвета. Правки — прежние (`onPatch`, готовые виды, «Как в игре»).
 */

import { useMemo } from "react";
import {
  MSL_LIMITS,
  MSL_MOD_DISTANCE,
  MSL_MOD_WIDTH,
  MSL_PALETTE,
  MSL_ZONES_PRESETS,
  applyMslZonesPreset,
  matchingMslZonesPreset,
  mslColourLook,
  mslZonesIsMod,
} from "@modovik/climb-contract/recolor/msl-zones";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  ArrowsVertical,
  Ruler,
  Swatches,
} from "../../../components/ui/icons.jsx";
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
import EffectSegmentField from "../effect-segment-field.jsx";
import { mslZonesImage, useMslScene } from "./msl-zones-art.js";
import {
  MSL_SWATCHES,
  distanceHint,
  distanceOptions,
  distanceText,
  metresText,
  mslColourRow,
  percentText,
} from "./msl-zones-text.js";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";

/* Направления облика на линиях — те же слова, что у прежней панели. */
const DIRECTIONS = Object.freeze({
  along: "Вдоль линии",
  across: "Поперёк района",
  height: "Снизу вверх",
});

const wallText = (value) => (value > 0 ? metresText(value) : tr("нет"));
/* Первый образец — цвет мода. */
const leadWith = (colour) => [
  colour,
  ...MSL_SWATCHES.filter((hex) => hex !== colour),
];
const withoutColour = (colours, id) =>
  Object.fromEntries(Object.entries(colours).filter(([key]) => key !== id));

/* Квадрат цвета мода — миниатюра строки цвета. */
const Chip = ({ colour }) => (
  <span
    style={{
      display: "block",
      width: "100%",
      height: "100%",
      background: colour,
    }}
  />
);

/* Готовые виды картинками: линии «Центра» сверху в облике готового вида — тот же рисователь, что у прежней полки «Шаблонов». */
function MslGallery({ project, onPreset }) {
  useTr();
  const asset = useMslScene();
  const images = useMemo(
    () =>
      new Map(
        MSL_ZONES_PRESETS.map((preset) => [
          preset.id,
          asset
            ? mslZonesImage(asset, "city", applyMslZonesPreset({}, preset.id))
            : "",
        ]),
      ),
    [asset],
  );
  return (
    <V1Gallery
      label={tr("Готовые виды")}
      items={MSL_ZONES_PRESETS.map((preset) => ({
        id: preset.id,
        label: tr(preset.label),
        title: tr(preset.description),
        image: images.get(preset.id) || null,
        icon: <Swatches aria-hidden="true" />,
      }))}
      value={matchingMslZonesPreset(project)}
      onChange={(id) => {
        const preset = MSL_ZONES_PRESETS.find((item) => item.id === id);
        if (preset) onPreset(preset);
      }}
    />
  );
}

function OpacitySlider({ label, project, onPatch }) {
  return (
    <Slider
      label={label}
      value={100 - project.opacity}
      min={0}
      max={100}
      step={1}
      format={percentText}
      onChange={(value) =>
        onPatch({ opacity: 100 - value }, "Прозрачность линий")
      }
    />
  );
}

/* Тело «Всё сразу»: один облик на все линии или свой у каждого цвета, готовые виды, прозрачность. */
function AllBody({ project, presetProject, onPatch, onPreset }) {
  const own = project.ownColour;
  return (
    <>
      <V1Field label={tr("Цвет линий")}>
        <SegmentedControl
          label={tr("Облик")}
          size="sm"
          options={[
            { value: "each", label: tr("Свой у каждого цвета") },
            { value: "all", label: tr("Один на все линии") },
          ]}
          value={own ? "all" : "each"}
          onChange={(value) => {
            const next = value === "all";
            if (next === own) return;
            onPatch(
              { ownColour: next },
              next
                ? tr("Один цвет на все линии")
                : tr("Свой цвет у каждого цвета мода"),
            );
          }}
        />
      </V1Field>
      {own ? (
        <EffectSegmentField
          label={tr("Цвет")}
          subject={tr("Цвет линий")}
          value={project.look}
          swatches={MSL_SWATCHES}
          hints={{ height: "" }}
          directionLabels={DIRECTIONS}
          note={tr(
            "«Снизу вверх» видно на стенке: у ленты на земле — нижний цвет. Выберите «Свой у каждого цвета» — и каждый цвет мода получит свой облик.",
          )}
          onChange={(look, step) => onPatch({ look }, step)}
        />
      ) : null}
      <MslGallery project={presetProject} onPreset={onPreset} />
      <OpacitySlider
        label={tr("Прозрачность линий")}
        project={project}
        onPatch={onPatch}
      />
    </>
  );
}

/* Тело строки цвета мода: его облик (первый образец — цвет мода), «Вернуть цвет мода» и «Вернуть все цвета». */
function ColourBody({ project, item, label, onPatch }) {
  const colours = project.colours;
  const own = Boolean(colours[item.id]);
  const count = Object.keys(colours).length;
  return (
    <>
      <EffectSegmentField
        label={tr("Цвет")}
        subject={label}
        value={mslColourLook(project, item.id)}
        swatches={leadWith(item.colour)}
        hints={{ height: "" }}
        directionLabels={DIRECTIONS}
        note={tr("Первый цвет — цвет мода. «Снизу вверх» видно на стенке.")}
        onChange={(look, step) =>
          onPatch({ colours: { ...colours, [item.id]: look } }, step)
        }
      />
      <ActionRows
        actions={[
          own && {
            id: "reset-colour",
            label: tr("Вернуть цвет мода"),
            onClick: () =>
              onPatch(
                { colours: withoutColour(colours, item.id) },
                `${item.many} линии: как в моде`,
              ),
          },
          count > 1 && {
            id: "reset-all",
            label: tr("Вернуть все цвета"),
            onClick: () => onPatch({ colours: {} }, "Все цвета как в моде"),
          },
        ]}
      />
    </>
  );
}

/* Тело «Ленты и дальности»: ширина и прозрачность ползунками, дальность — быстрыми значениями. */
function RibbonBody({ project, tilePlan, onPatch }) {
  const { drawDistance, width } = project;
  return (
    <V1Fine count={3} columns={2} defaultOpen>
      <Slider
        label={tr("Ширина линии")}
        value={width}
        min={MSL_LIMITS.width[0]}
        max={MSL_LIMITS.width[1]}
        step={0.05}
        format={metresText}
        onChange={(value) => onPatch({ width: value }, "Ширина линий")}
      />
      <OpacitySlider
        label={tr("Прозрачность линий")}
        project={project}
        onPatch={onPatch}
      />
      <V1Field wide label={tr("Дальность прорисовки")}>
        <SegmentedControl
          label={tr("Быстрая дальность")}
          size="sm"
          options={distanceOptions(drawDistance).map((option) => ({
            ...option,
            label: tr(option.label),
          }))}
          value={drawDistance}
          onChange={(value) =>
            onPatch({ drawDistance: value }, "Дальность линий")
          }
        />
      </V1Field>
      <V1Field wide>
        <p className="fx-hint">
          {[
            trFill("Ширина у мода — {0}.", metresText(MSL_MOD_WIDTH)),
            trFill("Дальность у мода — {0}.", distanceText(MSL_MOD_DISTANCE)),
            distanceHint(drawDistance, width, tilePlan?.plan, tilePlan?.look),
          ].join(" ")}
        </p>
      </V1Field>
    </V1Fine>
  );
}

const ribbonChanged = (project) =>
  Math.abs(project.width - MSL_MOD_WIDTH) >= 0.001 ||
  project.opacity !== 100 ||
  project.drawDistance !== MSL_MOD_DISTANCE;

/**
 * `project` — работа (нормализованная), `presetProject` — она же, когда рука остановилась; `open`, `onOpenChange` — открытая строка
 * («all», id цвета мода, «ribbon», «wall»); `tilePlan` — куски ленты для подсказки к дальности; `onPatch`, `onPreset`, `onStandard` —
 * прежние правки редактора («Как в игре» — «Вернуть всё»).
 */
export default function MslZonesLayersV1({
  project,
  presetProject = project,
  open,
  onOpenChange,
  tilePlan = null,
  onPatch,
  onPreset,
  onStandard,
}) {
  useTr();
  const own = project.ownColour;
  const rows = MSL_PALETTE.map((item) => ({
    item,
    ...mslColourRow(project, item.id),
  }));
  const wall = project.height > 0;
  const changed =
    (own ? 1 : rows.filter((row) => row.own).length) +
    (ribbonChanged(project) ? 1 : 0) +
    (wall ? 1 : 0);

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={
            onStandard && !mslZonesIsMod(project) ? onStandard : undefined
          }
        />
      }
    >
      <V1AllAtOnce
        summary={[
          tr("Один цвет на все линии"),
          tr("Готовые виды"),
          tr("Прозрачность линий"),
        ].join(" · ")}
        applied={own}
      >
        <AllBody
          project={project}
          presetProject={presetProject}
          onPatch={onPatch}
          onPreset={onPreset}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Цвета линий мода")}>
        {own ? (
          <p className="fx-hint">
            {tr(
              "«Один на все линии» — один облик на все линии. «Свой у каждого цвета» — каждый из девяти цветов мода красится отдельно.",
            )}
          </p>
        ) : (
          rows.map(({ item, label, state, swatch, own: changedColour }) => (
            <V1Row
              key={item.id}
              id={item.id}
              title={tr(label)}
              meta={state || null}
              thumb={<Chip colour={item.colour} />}
              swatch={swatch}
              changed={changedColour}
              menu={{
                onColor: () => onOpenChange(item.id),
                onReset: changedColour
                  ? () =>
                      onPatch(
                        { colours: withoutColour(project.colours, item.id) },
                        `${item.many} линии: как в моде`,
                      )
                  : undefined,
              }}
            >
              {open === item.id ? (
                <ColourBody
                  project={project}
                  item={item}
                  label={tr(label)}
                  onPatch={onPatch}
                />
              ) : (
                <span hidden />
              )}
            </V1Row>
          ))
        )}
      </V1Group>
      <V1Group title={tr("Все линии")}>
        <V1Row
          id="ribbon"
          title={tr("Лента и дальность")}
          meta={[
            tr("Ширина линии"),
            tr("Прозрачность линий"),
            tr("Дальность прорисовки"),
          ].join(" · ")}
          thumb={<Ruler aria-hidden="true" />}
          changed={ribbonChanged(project)}
          menu={{
            onReset: ribbonChanged(project)
              ? () =>
                  onPatch(
                    {
                      width: MSL_MOD_WIDTH,
                      opacity: 100,
                      drawDistance: MSL_MOD_DISTANCE,
                    },
                    tr("Вернуть как было"),
                  )
              : undefined,
          }}
        >
          <RibbonBody project={project} tilePlan={tilePlan} onPatch={onPatch} />
        </V1Row>
        <V1Row
          id="wall"
          title={tr("Стенка над линиями")}
          meta={`${tr("Высота стенки")} · ${wallText(project.height)}`}
          thumb={<ArrowsVertical aria-hidden="true" />}
          changed={wall}
          menu={{
            onRemove: wall
              ? () => onPatch({ height: 0 }, "Высота стенки")
              : undefined,
          }}
        >
          <Slider
            label={tr("Высота стенки")}
            value={project.height}
            min={MSL_LIMITS.height[0]}
            max={MSL_LIMITS.height[1]}
            step={0.1}
            format={wallText}
            onChange={(value) => onPatch({ height: value }, "Высота стенки")}
          />
          <p className="fx-hint">
            {tr(
              "Стенка сплошная, видна с обеих сторон; цвет и прозрачность — как у ленты.",
            )}
          </p>
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
