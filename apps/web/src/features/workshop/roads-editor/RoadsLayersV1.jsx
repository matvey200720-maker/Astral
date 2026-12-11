/*
 * «Дороги» в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/roads/V1*.png`). Прежняя панель (`RoadsInspector` с инструментами и вкладкой «Шаблоны») не
 * тронута: этот вид включает `workshopV1Enabled()` у входа в `RoadsStudio`.
 *
 * Слои: «Всё сразу» (вся разметка одним готовым видом — плитками настоящих листов, одним цветом, износ краски), «Покрытие» —
 * асфальт, тротуары, грунтовки (готовые виды плитками, первой — «+ своя текстура», цвет, отделка и тонкая настройка — общее
 * тело `FinishLayerV1`), «Разметка» — шесть групп линий строками (цвет; «⋯ → Скрыть / Показать» — это штатные линии игры).
 * Открытая строка — участок в кадре: «Грунтовки» показывают грунтовку, остальные — город; щелчок по краске в кадре раскрывает
 * её строку. Дорога в кадре — вид целиком, выбор ясен по строке: кадр её не подсвечивает (`selection="none"`). Состояние и
 * правки — прежние (`onSurface`, `onMarkings`, `onGroup`, шаблоны, «Как в игре»).
 */

import { useMemo } from "react";
import {
  ROAD_BRIGHTNESS,
  ROAD_MARKING_BRIGHTNESS,
  ROAD_MARKING_GROUPS,
  ROAD_MARKING_PRESETS,
  ROAD_MARKING_WEAR,
  ROAD_PARTS,
  ROAD_PART_PRESETS,
  applyRoadMarkingPreset,
  applyRoadPartPreset,
  createRoadsProject,
  matchingRoadMarkingPreset,
  matchingRoadPartPreset,
  normalizeRoadsProject,
  roadSurfaceIsStock,
  roadsProjectIsStock,
} from "@modovik/climb-contract/recolor/roads";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  Gauge,
  Mountains,
  SquaresFour,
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
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import FinishLayerV1 from "../factory-editor/FinishLayerV1.jsx";
import { RoadSheetArt } from "./RoadsPresets.jsx";
import { roadPartSheetBitmap } from "./roads-sheets.js";
import {
  MARKING_SWATCHES,
  ROAD_SWATCHES,
  SURFACE_MODE_OPTIONS,
  groupLabel,
  groupNote,
  partLabel,
  percentText,
} from "./roads-text.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Квадрат цвета в миниатюре строки. */
const CHIP = Object.freeze({ display: "block", width: "100%", height: "100%" });

const PART_ICONS = Object.freeze({
  asphalt: Gauge,
  sidewalk: SquaresFour,
  dirt: Mountains,
});
/* Порядок строк покрытия — как в эталоне: асфальт, тротуары, грунтовки. */
const PART_ORDER = Object.freeze(["asphalt", "sidewalk", "dirt"]);

/* Эффекты по развёртке листа — как у прежней панели: полосе «линия» в метрах на листе нечего мерить. */
const SHEET_EFFECTS = Object.freeze([
  "solid",
  "gradient",
  "rainbow",
  "shimmer",
]);

/* Отделка без «Как в игре» и «Своего цвета»: «Как в игре» — плитка готовых видов, свой цвет — строка образцов над отделкой. */
const FINISH_MODES = Object.freeze(
  SURFACE_MODE_OPTIONS.filter(
    ([mode]) => mode !== "standard" && mode !== "colour",
  ),
);

const PART_HINTS = Object.freeze({
  asphalt:
    "Асфальт как в игре: улицы, трассы, развязки и переходы — с их линиями разметки.",
  dirt: "Грунтовки как в игре: колеи по грязи, песку и гравию.",
  sidewalk:
    "Тротуары как в игре: плитка и бордюры (краска бордюров остаётся своей).",
});

/* Группа разметки «как в игре» сама по себе (без общих правок). */
const groupChanged = (value) =>
  value.mode !== "standard" ||
  value.brightness !== ROAD_MARKING_BRIGHTNESS.standard;
/* Общие правки разметки не касаются парковки — как у прежней панели. */
const isGlobalGroup = (id) => id !== "parking";
const GLOBAL_GROUPS = Object.freeze(
  ROAD_MARKING_GROUPS.filter((group) => isGlobalGroup(group.id)),
);

/** Строка, которую раскрывает щелчок по краске в кадре (`roadAimTarget`): часть покрытия или группа линий. */
export function roadsRowOfAim(aim) {
  if (!aim) return null;
  if (aim.tool === "markings")
    return ROAD_MARKING_GROUPS.some((group) => group.id === aim.group)
      ? `markings-${aim.group}`
      : "all";
  return PART_ORDER.includes(aim.tool) ? aim.tool : null;
}

/** Участок кадра, который показывает открытая строка: «Грунтовки» — грунтовку, остальные — город; «Всё сразу» — как был. */
export const roadsSceneOfRow = (row) =>
  row === "dirt" ? "dirt" : row && row !== "all" ? "city" : null;

/* Тело строки покрытия: готовые виды, цвет, отделка, тонкая настройка, студия. */
function PartBody({
  part,
  project,
  onSurface,
  onPartStandard,
  onPartPreset,
  onNotice,
}) {
  useTr();
  const surface = project.parts[part];
  const title = tr(partLabel(part));
  const base = useMemo(() => createRoadsProject(), []);
  const presets = ROAD_PART_PRESETS[part] || [];
  const current =
    surface.mode === "standard"
      ? "standard"
      : matchingRoadPartPreset(project, part);
  const tinted = surface.mode === "colour" || surface.mode === "flat";
  return (
    <>
      <V1Gallery
        label={tr("Готовые виды")}
        fit="cover"
        own={{
          label: tr("своя текстура"),
          title: tr(
            "Любая картинка — с Pinterest, своя фотография, логотип. PNG, JPEG или WebP до 8 МБ.",
          ),
          onClick: () =>
            onSurface(
              part,
              { mode: "image" },
              `${title}: ${tr("Своя текстура")}`,
            ),
        }}
        items={[
          {
            id: "standard",
            label: tr("Как в игре"),
            title: tr(PART_HINTS[part]),
            image: <RoadSheetArt project={base} part={part} />,
          },
          ...presets.map((preset) => ({
            id: preset.id,
            label: tr(preset.label),
            title: preset.kind === "texture" ? tr("Текстура") : tr("Цвет"),
            image: (
              <RoadSheetArt
                project={applyRoadPartPreset(base, part, preset.id)}
                part={part}
              />
            ),
          })),
        ]}
        value={current}
        onChange={(id) => {
          if (id === "standard") {
            onPartStandard(part);
            return;
          }
          const preset = presets.find((item) => item.id === id);
          if (preset) onPartPreset(part, preset);
        }}
      />
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={`${title}: ${tr("цвет")}`}
          colours={ROAD_SWATCHES}
          value={tinted ? surface.look.colour : null}
          onChange={(colour) =>
            colour &&
            onSurface(
              part,
              {
                mode: surface.mode === "flat" ? "flat" : "colour",
                look: normalizeColourEffect({ ...surface.look, colour }),
              },
              `${title}: ${tr("цвет")}`,
            )
          }
        />
      </V1Field>
      <FinishLayerV1
        label={title}
        settings={surface}
        modes={FINISH_MODES}
        swatches={ROAD_SWATCHES}
        shadeLabel="Светотень листа"
        hints={{
          flat: "Рисунок листа убран: покрытие ровного цвета по всей карте. Рельеф и блик остаются — их несут другие листы.",
        }}
        studio={{
          id: `roads:${part}:sheet`,
          title: `${tr("Дороги")} · ${title}`,
          base: () => roadPartSheetBitmap(part),
          path: ["parts", part],
          reloads: true,
        }}
        onNotice={onNotice}
        onChange={(patch, label) => onSurface(part, patch, label)}
        fine={
          tinted ? (
            <V1Field key="look" wide>
              <ColourEffectField
                label={tr("Облик цвета")}
                subject={title}
                value={surface.look}
                swatches={ROAD_SWATCHES}
                modes={surface.mode === "flat" ? ["solid"] : SHEET_EFFECTS}
                directionLabels={{
                  along: tr("Вдоль листа"),
                  across: tr("Поперёк листа"),
                  height: tr("Снизу вверх"),
                }}
                hints={{
                  shimmer: tr(
                    "Оттенки гуляют вокруг цвета, как у перламутра. В игре перелив неподвижный.",
                  ),
                }}
                onChange={(look, label) => onSurface(part, { look }, label)}
              />
            </V1Field>
          ) : null
        }
      >
        <ActionRows
          actions={[
            surface.brightness !== ROAD_BRIGHTNESS.standard && {
              id: "brightness",
              label: tr("Вернуть яркость как в игре"),
              onClick: () =>
                onSurface(
                  part,
                  { brightness: ROAD_BRIGHTNESS.standard },
                  `${title}: яркость`,
                ),
            },
          ]}
        />
      </FinishLayerV1>
    </>
  );
}

/* «Всё сразу»: вся разметка одним готовым видом, одним цветом, износ краски. */
function AllMarkings({ project, markings, onMarkings, onMarkingPreset }) {
  useTr();
  const base = useMemo(() => createRoadsProject(), []);
  const preset = matchingRoadMarkingPreset(project);
  const shared = GLOBAL_GROUPS.every(
    (group) =>
      markings[group.id].mode === "colour" &&
      markings[group.id].colour === markings[GLOBAL_GROUPS[0].id].colour,
  )
    ? markings[GLOBAL_GROUPS[0].id].colour
    : null;
  const paintAll = (colour) =>
    onMarkings(
      Object.fromEntries(
        GLOBAL_GROUPS.map((group) => [
          group.id,
          colour
            ? { ...markings[group.id], mode: "colour", colour }
            : { ...markings[group.id], mode: "standard" },
        ]),
      ),
      tr("Вся разметка одним цветом"),
    );
  return (
    <>
      <V1Gallery
        label={tr("Вся разметка одним видом")}
        fit="cover"
        items={ROAD_MARKING_PRESETS.map((item) => ({
          id: item.id,
          label: tr(item.label),
          image: (
            <RoadSheetArt
              project={applyRoadMarkingPreset(base, item.id)}
              part="markings"
            />
          ),
        }))}
        value={preset}
        onChange={(id) => {
          const item = ROAD_MARKING_PRESETS.find((entry) => entry.id === id);
          if (item) onMarkingPreset(item);
        }}
      />
      {!markings.hidden && (
        <V1Field label={tr("Вся разметка одним цветом")}>
          <ColorSwatches
            label={tr("Цвет всей разметки")}
            colours={MARKING_SWATCHES}
            auto="Как в игре"
            value={shared}
            onChange={paintAll}
          />
        </V1Field>
      )}
      {!markings.hidden && (
        <V1Fine count={1} columns={1} defaultOpen>
          <Slider
            label={tr("Износ краски")}
            value={markings.wear}
            min={ROAD_MARKING_WEAR.min}
            max={ROAD_MARKING_WEAR.max}
            step={1}
            format={percentText}
            editable
            onChange={(wear) => onMarkings({ wear }, tr("Износ краски"))}
          />
        </V1Fine>
      )}
      <ActionRows
        actions={[
          markings.hidden && {
            id: "show",
            label: tr("Показать разметку"),
            onClick: () => onMarkings({ hidden: false }, tr("Разметка видна")),
          },
          !markings.hidden &&
            markings.brightness !== ROAD_MARKING_BRIGHTNESS.standard && {
              id: "brightness",
              label: tr("Вернуть яркость как в игре"),
              onClick: () =>
                onMarkings(
                  { brightness: ROAD_MARKING_BRIGHTNESS.standard },
                  tr("Яркость разметки"),
                ),
            },
        ]}
      />
    </>
  );
}

/* Тело строки группы линий: цвет, что это за линии, вернуть яркость. */
function GroupBody({ group, markings, onGroup, onMarkings }) {
  useTr();
  const value = markings[group.id];
  const title = groupLabel(group.id);
  const muted = markings.hidden && isGlobalGroup(group.id);
  if (muted)
    return (
      <>
        <p className="fx-hint">{tr("Скрыта общей кнопкой")}</p>
        <ActionRows
          actions={[
            {
              id: "show",
              label: tr("Показать разметку"),
              onClick: () =>
                onMarkings({ hidden: false }, tr("Разметка видна")),
            },
          ]}
        />
      </>
    );
  return (
    <>
      {value.mode === "hidden" ? (
        <p className="fx-hint">{tr("Скрыта")}</p>
      ) : (
        <V1Field label={tr("Цвет")}>
          <ColorSwatches
            label={`${title}: ${tr("цвет")}`}
            colours={MARKING_SWATCHES}
            auto="Как в игре"
            value={value.mode === "colour" ? value.colour : null}
            onChange={(colour) =>
              colour
                ? onGroup(
                    group.id,
                    { mode: "colour", colour },
                    `${title}: ${tr("цвет")}`,
                  )
                : onGroup(
                    group.id,
                    { mode: "standard" },
                    `${title}: ${tr("как в игре")}`,
                  )
            }
          />
        </V1Field>
      )}
      <p className="fx-hint">{groupNote(group.id)}</p>
      <ActionRows
        actions={[
          value.mode !== "hidden" &&
            value.brightness !== ROAD_MARKING_BRIGHTNESS.standard && {
              id: "brightness",
              label: tr("Вернуть яркость как в игре"),
              onClick: () =>
                onGroup(
                  group.id,
                  { brightness: ROAD_MARKING_BRIGHTNESS.standard },
                  `${title}: ${tr("яркость")}`,
                ),
            },
        ]}
      />
    </>
  );
}

/* Скрытую группу показывает перечёркнутый глаз строки, подписи у неё нет. */
const groupMeta = (value, muted) => {
  if (muted || value.mode === "hidden") return null;
  if (value.mode === "colour") return tr("Свой цвет");
  return tr("Как в игре");
};

export default function RoadsLayersV1({
  project: input,
  open,
  onOpen,
  onSurface,
  onMarkings,
  onGroup,
  onPartStandard,
  onStandard,
  onPartPreset,
  onMarkingPreset,
  onNotice,
}) {
  useTr();
  const project = normalizeRoadsProject(input);
  const markings = project.markings;
  const markingPreset = matchingRoadMarkingPreset(project);
  const partsChanged = PART_ORDER.filter(
    (part) => !roadSurfaceIsStock(project.parts[part]),
  );
  const groupsChanged = ROAD_MARKING_GROUPS.filter((group) =>
    groupChanged(markings[group.id]),
  );
  const allChanged =
    markings.hidden ||
    markings.wear !== ROAD_MARKING_WEAR.standard ||
    markings.brightness !== ROAD_MARKING_BRIGHTNESS.standard;
  const changed =
    partsChanged.length + groupsChanged.length + (allChanged ? 1 : 0);

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={roadsProjectIsStock(project) ? undefined : onStandard}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Вся разметка одним видом · одним цветом · износ краски")}
        applied={Boolean(markingPreset && markingPreset !== "game")}
      >
        <AllMarkings
          project={project}
          markings={markings}
          onMarkings={onMarkings}
          onMarkingPreset={onMarkingPreset}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Покрытие")}>
        {PART_ORDER.map((part) => {
          const surface = project.parts[part];
          const Icon = PART_ICONS[part];
          const info = ROAD_PARTS.find((item) => item.id === part);
          const tinted = surface.mode === "colour" || surface.mode === "flat";
          const edited = !roadSurfaceIsStock(surface);
          return (
            <V1Row
              key={part}
              id={part}
              title={tr(partLabel(part))}
              meta={tr(info?.note || "")}
              thumb={<Icon aria-hidden="true" />}
              swatch={tinted ? surface.look.colour : null}
              changed={edited}
              menu={{
                onColor: () => onOpen(part),
                onReset: edited ? () => onPartStandard(part) : undefined,
              }}
            >
              <PartBody
                part={part}
                project={project}
                onSurface={onSurface}
                onPartStandard={onPartStandard}
                onPartPreset={onPartPreset}
                onNotice={onNotice}
              />
            </V1Row>
          );
        })}
      </V1Group>
      <V1Group title={tr("Разметка")}>
        {ROAD_MARKING_GROUPS.map((group) => {
          const value = markings[group.id];
          const muted = markings.hidden && isGlobalGroup(group.id);
          const hidden = muted || value.mode === "hidden";
          const edited = groupChanged(value);
          const id = `markings-${group.id}`;
          return (
            <V1Row
              key={group.id}
              id={id}
              title={groupLabel(group.id)}
              meta={groupMeta(value, muted)}
              thumb={
                <span
                  style={{
                    ...CHIP,
                    background:
                      value.mode === "colour" ? value.colour : group.colour,
                  }}
                />
              }
              swatch={!hidden && value.mode === "colour" ? value.colour : null}
              changed={edited}
              state={hidden ? "hidden" : null}
              menu={{
                stock: true,
                hidden,
                onColor: hidden
                  ? undefined
                  : () => {
                      if (value.mode !== "colour")
                        onGroup(
                          group.id,
                          { mode: "colour" },
                          `${groupLabel(group.id)}: ${tr("свой цвет")}`,
                        );
                      onOpen(id);
                    },
                onReset: edited
                  ? () =>
                      onGroup(
                        group.id,
                        {
                          mode: "standard",
                          brightness: ROAD_MARKING_BRIGHTNESS.standard,
                        },
                        `${groupLabel(group.id)}: ${tr("как в игре")}`,
                      )
                  : undefined,
                onHide: () =>
                  onGroup(
                    group.id,
                    { mode: "hidden" },
                    `${groupLabel(group.id)}: ${tr("скрыта")}`,
                  ),
                onShow: muted
                  ? () => onMarkings({ hidden: false }, tr("Разметка видна"))
                  : () =>
                      onGroup(
                        group.id,
                        { mode: "standard" },
                        `${groupLabel(group.id)}: ${tr("как в игре")}`,
                      ),
              }}
            >
              <GroupBody
                group={group}
                markings={markings}
                onGroup={onGroup}
                onMarkings={onMarkings}
              />
            </V1Row>
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
