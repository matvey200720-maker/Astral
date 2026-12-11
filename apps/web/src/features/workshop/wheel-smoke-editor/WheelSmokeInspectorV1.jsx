/*
 * «Настройка автомобиля» в новом виде мастерской (V1 «на месте строки», только альфа; слово владельца 10–11.12.2026: V1 —
 * для всех мастерских). Слева строки, справа кадр: «Всё сразу» (готовые дым, огонь, воздушный пакет и маячки плитками) и по
 * отдельности — дым из-под колёс, огонь выхлопа, дым из трубы, воздушный пакет, проблесковые маячки. Открытая строка
 * выбирает прежний инструмент студии, и кадр встаёт под неё сам: машина с дымом, огонь у трубы, струя воздуха, полицейская
 * машина (`WHEEL_ROW_TOOL`).
 *
 * Тела строк — разделы прежней панели (`WheelSmokeInspector.jsx`, `exhaust/`, `sirens/`): числа, подписи и пределы одни
 * у обоих видов. Своё у V1 — только раскладка: «Вернуть как было» в «⋯» строки, «Вернуть всё» внизу, глаз у дыма из трубы
 * (вместо выключателя «Без дыма из трубы»).
 */

import {
  normalizeVehicleSirens,
  VEHICLE_SIREN_COLOUR_MODES,
  VEHICLE_SIREN_DEFAULTS,
} from "@modovik/ptfx-studio/vehicle-sirens.js";
import {
  WHEEL_SMOKE_COLOUR_MODES,
  WHEEL_SMOKE_EXHAUST_GROUPS,
  WHEEL_SMOKE_FLAME_MODES,
  WHEEL_SMOKE_LOOKS,
  WHEEL_SMOKE_TAIL_COLOUR_MODES,
  normalizeWheelSmokeProject,
  wheelSmokeExhaustDefaults,
  wheelSmokeLook,
  wheelSmokeSirensDefaults,
  wheelSmokeSlipstreamDefaults,
  wheelSmokeSmokeDefaults,
  wheelSmokeSmokeIsStock,
  wheelSmokeTailDefaults,
  wheelSmokeTailIsStock,
} from "@modovik/ptfx-studio/wheel-smoke.js";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorField from "../../../components/ui/ColorField.jsx";
import { PresetMarks } from "../../../components/ui/PresetShelf.jsx";
import {
  Broadcast,
  Fire,
  Gauge,
  Sparkle,
  Wind,
} from "../../../components/ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Gallery,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { useTr } from "../../../locales/ui.js";
import ChoiceRows from "../choice-rows.jsx";
import { ExhaustFields } from "./exhaust/ExhaustFields.jsx";
import {
  Section,
  SliderField,
  WHEEL_SMOKE_SWATCHES,
  choices,
} from "./inspector-parts.jsx";
import {
  ColourFields,
  READY,
  ShapeFields,
  SlipstreamFields,
  WhereFields,
} from "./WheelSmokeInspector.jsx";
import VehicleSirensFields from "./sirens/VehicleSirensFields.jsx";

/* Значения одинаковы: у вложенного объекта (маячки) — по каждому полю образца, порядок ключей не важен. */
function same(value, sample) {
  if (sample && typeof sample === "object" && !Array.isArray(sample))
    return (
      Boolean(value) &&
      typeof value === "object" &&
      Object.keys(sample).every((key) => same(value[key], sample[key]))
    );
  return JSON.stringify(value) === JSON.stringify(sample);
}

const differs = (project, defaults) =>
  Object.keys(defaults).some((key) => !same(project[key], defaults[key]));

/* Части работы и их «как в игре» — те же, что сбрасывает «Вернуть как в игре» каждой части. */
const PARTS = Object.freeze([
  ["smoke", wheelSmokeSmokeDefaults],
  ["exhaust", wheelSmokeExhaustDefaults],
  ["tail", wheelSmokeTailDefaults],
  ["slip", wheelSmokeSlipstreamDefaults],
  ["sirens", wheelSmokeSirensDefaults],
]);

/** Какие части работы правлены: `{ smoke, exhaust, tail, slip, sirens }`. */
export function wheelSmokeChangedParts(input) {
  const project = normalizeWheelSmokeProject(input);
  return Object.fromEntries(
    PARTS.map(([id, defaults]) => [id, differs(project, defaults())]),
  );
}

/** Сколько частей правлено — для «Изменено: N» внизу списка. */
export const wheelSmokeEdits = (input) =>
  Object.values(wheelSmokeChangedParts(input)).filter(Boolean).length;

/* Что получится, если взять шаблон: так же, как его кладёт студия (`onPreset`, `onExhaustPreset`, …). */
const PRESET_RESULT = Object.freeze({
  smoke: (project, preset) =>
    normalizeWheelSmokeProject({
      ...project,
      ...wheelSmokeSmokeDefaults(),
      ...preset.project,
    }),
  exhaust: (project, preset) =>
    normalizeWheelSmokeProject({
      ...project,
      ...wheelSmokeExhaustDefaults(),
      ...preset.project,
    }),
  slip: (project, preset) =>
    normalizeWheelSmokeProject({
      ...project,
      ...wheelSmokeSlipstreamDefaults(),
      ...preset.project,
    }),
  sirens: (project, preset) => ({
    ...project,
    sirens: normalizeVehicleSirens({
      ...(preset.id === "game" ? VEHICLE_SIREN_DEFAULTS : project.sirens),
      ...preset.project,
    }),
  }),
});

const PART_DEFAULTS = Object.freeze({
  smoke: wheelSmokeSmokeDefaults,
  exhaust: wheelSmokeExhaustDefaults,
  slip: wheelSmokeSlipstreamDefaults,
  sirens: wheelSmokeSirensDefaults,
});

/** Шаблон группы, который сейчас стоит в работе (галочка на плитке), или `null`. */
export function matchingWheelPreset(input, groupId) {
  const project = normalizeWheelSmokeProject(input);
  const group = READY.find((item) => item.id === groupId);
  const keys = Object.keys(PART_DEFAULTS[groupId]());
  const found = group?.presets.find((preset) => {
    const result = PRESET_RESULT[groupId](project, preset);
    return keys.every((key) => same(project[key], result[key]));
  });
  return found?.id ?? null;
}

const GROUP_ICON = Object.freeze({
  smoke: <Sparkle aria-hidden="true" />,
  exhaust: <Fire aria-hidden="true" />,
  slip: <Gauge aria-hidden="true" />,
  sirens: <Broadcast aria-hidden="true" />,
});

const labelOf = (items, id) =>
  items.find((item) => item.id === id)?.label || "";
const joined = (parts) => parts.filter(Boolean).join(" · ");

/* «Что вылетает» — прежний раздел без своей строки «Вернуть» (она у V1 внизу тела строки, после всех разделов). */
function LookSection({ project, onChange }) {
  const tr = useTr();
  return (
    <Section
      title={tr("Что вылетает")}
      label={tr("Что вылетает из-под колёс")}
      /* Подсказки прежней панели ведут во вкладки «Цвет дыма» и «Форма дыма» — в V1 это разделы ниже в той же строке. */
      help={
        project.look === "none"
          ? "Колёса не дымят ни на пробуксовке, ни в дрифте — как у оптимизации «без дыма»."
          : null
      }
    >
      <ChoiceRows
        label={tr("Что вылетает из-под колёс")}
        value={project.look}
        onChange={(look) => {
          /* Как в прежней панели: у значков цвета игры нет — берётся цвет значков договора. */
          const fromGame =
            wheelSmokeLook(look).glyph && project.colourMode === "game";
          const colours = fromGame
            ? {
                colourMode: "one",
                colour: normalizeWheelSmokeProject({ look }).colour,
              }
            : {};
          onChange(
            { look, ...colours },
            `Дым: ${wheelSmokeLook(look).label.toLowerCase()}`,
          );
        }}
        options={choices(WHEEL_SMOKE_LOOKS)}
      />
    </Section>
  );
}

/* Дым из трубы: «есть / нет» — глаз строки, здесь только цвет и форма. */
function TailBody({ project, onChange, onTailStock }) {
  const tr = useTr();
  const stock = wheelSmokeTailIsStock(project);
  return (
    <>
      <Section
        title={tr("Как красить")}
        label={tr("Цвет дыма из трубы")}
        help={[
          "Дым двигателя у легковых машин, мотоциклов и грузовиков. Лодки, самолёты и вертолёты остаются как в игре.",
        ]}
      >
        <ChoiceRows
          label={tr("Цвет дыма из трубы")}
          value={project.tailColourMode}
          onChange={(tailColourMode) =>
            onChange({ tailColourMode }, "Дым из трубы: режим цвета")
          }
          options={choices(WHEEL_SMOKE_TAIL_COLOUR_MODES)}
        />
      </Section>
      {project.tailColourMode === "one" && (
        <Section title="" label={tr("Свой цвет")}>
          <ColorField
            label={tr("Цвет")}
            value={project.tailColour}
            swatches={WHEEL_SMOKE_SWATCHES}
            editable
            onChange={(tailColour) =>
              onChange({ tailColour }, "Дым из трубы: цвет")
            }
          />
        </Section>
      )}
      <Section
        title={tr("Форма")}
        label={tr("Заметность, густота, размер")}
        help={["У всех ползунков 100 % — как в игре."]}
      >
        <SliderField
          field="tailOpacity"
          project={project}
          onChange={onChange}
          prefix="Дым из трубы"
        />
        <SliderField
          field="tailDensity"
          project={project}
          onChange={onChange}
          prefix="Дым из трубы"
        />
        <SliderField
          field="tailSize"
          project={project}
          onChange={onChange}
          prefix="Дым из трубы"
        />
      </Section>
      <ActionRows
        label={tr("Дым из трубы")}
        actions={[
          !stock && {
            id: "stock",
            label: tr("Вернуть как в игре"),
            title: tr("Дым игры из трубы: сизый, все ползунки 100 %"),
            onClick: onTailStock,
          },
        ]}
      />
    </>
  );
}

export default function WheelSmokeInspectorV1({
  project,
  onChange,
  onStock,
  onPreset,
  onExhaustStock,
  onExhaustPreset,
  onTailStock,
  onSlipstreamStock,
  onSlipstreamPreset,
  onSirens,
  onSirensStock,
  onSirensPreset,
  onResetAll,
  open,
  onOpenChange,
}) {
  const tr = useTr();
  const changed = wheelSmokeChangedParts(project);
  const handlers = {
    onPreset,
    onExhaustPreset,
    onSlipstreamPreset,
    onSirensPreset,
  };
  const sirens = normalizeVehicleSirens(project.sirens);
  const smokeMeta = joined([
    tr(wheelSmokeLook(project.look).label),
    project.look === "none"
      ? null
      : tr(labelOf(WHEEL_SMOKE_COLOUR_MODES, project.colourMode)),
  ]);
  const exhaustMeta = joined([
    project.exhaustFlame
      ? tr(labelOf(WHEEL_SMOKE_FLAME_MODES, project.exhaustColourMode))
      : null,
    ...WHEEL_SMOKE_EXHAUST_GROUPS.filter((group) => project[group.field]).map(
      (group) => tr(group.label),
    ),
  ]);
  return (
    <div className="fx-inspector recolor-inspector wheel-smoke-inspector">
      <V1Layers
        open={open}
        onOpenChange={onOpenChange}
        footer={
          <V1ResetBar
            changed={wheelSmokeEdits(project)}
            onResetAll={onResetAll}
          />
        }
      >
        <V1AllAtOnce
          summary={tr(
            "Готовые дым, огонь выхлопа, воздушный пакет и маячки; кадр показывает то, что взято",
          )}
        >
          {READY.map((group) => (
            <V1Gallery
              key={group.id}
              label={tr(group.title)}
              note={String(group.presets.length)}
              items={group.presets.map((preset) => {
                const marks = group.marks(preset.project, preset);
                return {
                  id: preset.id,
                  label: tr(preset.name),
                  image: marks.length ? <PresetMarks marks={marks} /> : null,
                  icon: GROUP_ICON[group.id],
                };
              })}
              value={matchingWheelPreset(project, group.id)}
              onChange={(id) =>
                handlers[group.pick](
                  group.presets.find((preset) => preset.id === id),
                )
              }
            />
          ))}
        </V1AllAtOnce>
        <V1Divider />
        <V1Row
          id="smoke"
          title={tr("Дым из-под колёс")}
          meta={smokeMeta}
          thumb={<Sparkle aria-hidden="true" />}
          changed={changed.smoke}
          menu={{ onReset: changed.smoke ? onStock : null }}
        >
          <LookSection project={project} onChange={onChange} />
          <ColourFields project={project} onChange={onChange} />
          <ShapeFields project={project} onChange={onChange} />
          <WhereFields project={project} onChange={onChange} />
          <ActionRows
            label={tr("Дым из-под колёс")}
            actions={[
              !wheelSmokeSmokeIsStock(project) && {
                id: "stock",
                label: tr("Вернуть как в игре"),
                title: tr("Дым игры: серый, как есть, во всех ползунках 100 %"),
                onClick: onStock,
              },
            ]}
          />
        </V1Row>
        <V1Row
          id="exhaust"
          title={tr("Огонь выхлопа")}
          meta={exhaustMeta}
          thumb={<Fire aria-hidden="true" />}
          changed={changed.exhaust}
          menu={{ onReset: changed.exhaust ? onExhaustStock : null }}
        >
          <ExhaustFields
            project={project}
            onChange={onChange}
            onExhaustStock={onExhaustStock}
          />
        </V1Row>
        <V1Row
          id="tail"
          title={tr("Дым из трубы")}
          meta={
            project.tailOff
              ? null
              : tr(
                  labelOf(
                    WHEEL_SMOKE_TAIL_COLOUR_MODES,
                    project.tailColourMode,
                  ),
                )
          }
          thumb={<Wind aria-hidden="true" />}
          changed={changed.tail}
          visible={!project.tailOff}
          onVisibleChange={(shown) =>
            onChange(
              { tailOff: !shown },
              shown ? "Дым из трубы: с дымом" : "Дым из трубы: без дыма",
            )
          }
          menu={{ onReset: changed.tail ? onTailStock : null }}
        >
          {project.tailOff ? null : (
            <TailBody
              project={project}
              onChange={onChange}
              onTailStock={onTailStock}
            />
          )}
        </V1Row>
        <V1Row
          id="slip"
          title={tr("Воздушный пакет")}
          meta={tr(labelOf(WHEEL_SMOKE_COLOUR_MODES, project.slipColourMode))}
          thumb={<Gauge aria-hidden="true" />}
          changed={changed.slip}
          menu={{ onReset: changed.slip ? onSlipstreamStock : null }}
        >
          <SlipstreamFields
            project={project}
            onChange={onChange}
            onSlipstreamStock={onSlipstreamStock}
          />
        </V1Row>
        <V1Row
          id="sirens"
          title={tr("Проблесковые маячки")}
          meta={tr(labelOf(VEHICLE_SIREN_COLOUR_MODES, sirens.colourMode))}
          thumb={<Broadcast aria-hidden="true" />}
          changed={changed.sirens}
          menu={{ onReset: changed.sirens ? onSirensStock : null }}
        >
          <VehicleSirensFields
            project={project}
            onChange={onSirens}
            onStock={onSirensStock}
          />
        </V1Row>
      </V1Layers>
    </div>
  );
}
