import { Heartbeat, Shield } from "../../../ui/icons.jsx";
import ChoiceRadioGroup from "../../../ui/ChoiceRadioGroup.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import Slider from "../../../ui/Slider.jsx";
import Switch from "../../../ui/Switch.jsx";
import {
  MINIMAP_ICON_SIZE_LIMITS,
  MINIMAP_RADAR,
  MINIMAP_SCENE,
  MINIMAP_STRIP,
  MINIMAP_VITALS_LAYOUTS,
  applyMinimapVitalsLayout,
  minimapIconSizeUnits,
  minimapIconWidgetSize,
  minimapLayoutBars,
} from "../minimap-layout.js";
import {
  MINIMAP_WIDGET_IDS,
  MINIMAP_WIDGET_LABELS,
  minimapWidgetKind,
} from "../MinimapPreview.jsx";
import { Section, Toggle } from "./parts.jsx";
import { Fine } from "./FineSettings.jsx";
import {
  MINIMAP_CONTOUR_COVERAGE,
  MINIMAP_CONTOUR_LIMITS,
  minimapBarAnimated,
  minimapContourBandShape,
  minimapContourPlan,
  minimapMapShape,
  normalizeMinimapContour,
} from "@modovik/minimap-contract";
import { tr, useTr } from "../../../../locales/ui.js";
import { useMinimapCopy } from "../minimap-lang.js";

/*
 * «Структура» — первый инструмент мини-карты (задача 15 ТЗ 10.10.2026,
 * вечер): «первая кнопка позволяет человеку выбрать структуру — он
 * выстраивает эту штуку, включает то, что ему нужно, и всё чётко».
 *
 * Плитка структуры — рисунок мини-карты с полосами там, где их поставит
 * раскладка, теми же числами (`minimapLayoutBars`), что ставят их на карту и
 * в игру, и цветами самой работы. Полосы встают вплотную к краю карты при
 * любой толщине: толщина меняется — раскладка ставит полосы к краю заново, а
 * цифры и значки остаются, где их поставили.
 *
 * Процентов здесь нет (владелец: «убери возможность выставлять проценты»):
 * место — плиткой и мышью по карте, толщина — в точках, размер значка — в
 * точках.
 */

const edgeOptions = () => [
  { value: "health", label: "HP" },
  { value: "armor", label: tr("Броня") },
];

/* Виды полос по контуру карты (07.12.2026, договор `contour.js`). */
const contourModeOptions = () => [
  { value: "rings", label: tr("Кольца") },
  { value: "halves", label: tr("Половинки") },
  { value: "single", label: tr("Одна полоса") },
];

const contourPath = (contours) =>
  contours
    .filter((contour) => contour.length >= 3)
    .map((contour) => `M${contour.map(([x, y]) => `${x} ${y}`).join("L")}Z`)
    .join("");

/*
 * Рисунок плитки «По контуру карты»: форма карты проекта и ленты по её краю — те же многоугольники, что уходят в игру
 * (`minimapContourPlan`), полные. Своё скругление и вид полос проекта видны прямо на плитке.
 */
function ContourArt({ config }) {
  const contoured = {
    ...config,
    layout: {
      ...config.layout,
      vitalsLayout: "contour",
      vitalsDetached: false,
    },
  };
  const plan = minimapContourPlan(contoured);
  const shape = minimapMapShape(contoured);
  const colour = {
    health: config.effects.healthColor,
    armour: config.effects.armorColor,
  };
  return (
    <svg
      className="mmc-structure-art"
      viewBox={`0 0 ${MINIMAP_SCENE.width} ${MINIMAP_SCENE.height}`}
      aria-hidden="true"
    >
      <rect
        className="mmc-structure-map"
        x={shape.x}
        y={shape.y}
        width={shape.width}
        height={shape.height}
        rx={shape.radius}
        ry={shape.radius}
      />
      {plan?.bands.map((band) => (
        <g key={band.side}>
          <path
            className="mmc-structure-track"
            d={contourPath(minimapContourBandShape(band, plan.thickness, 1))}
            fillRule="evenodd"
          />
          <path
            d={contourPath(
              minimapContourBandShape(
                band,
                plan.thickness,
                band.side === "health" ? 1 : 0.6,
              ),
            )}
            fill={colour[band.side]}
            fillRule="evenodd"
          />
        </g>
      ))}
    </svg>
  );
}

/* Полоса раскладки прямоугольником в точках сцены 191×136. */
function barRect(bar, thickness) {
  const along = bar.width * MINIMAP_RADAR.width;
  const across = bar.height * MINIMAP_RADAR.height * (thickness / 8);
  const vertical = Math.abs(Math.abs(bar.rotation || 0) - 90) < 1;
  const width = vertical ? across : along;
  const height = vertical ? along : across;
  return {
    x: MINIMAP_RADAR.x + bar.x * MINIMAP_RADAR.width - width / 2,
    y: MINIMAP_RADAR.y + bar.y * MINIMAP_RADAR.height - height / 2,
    width,
    height,
  };
}

/*
 * Рисунок плитки: карта и полосы. Это схема раскладки, а не кадр игры, —
 * подписывать её не нужно: на ней нет ничего, кроме прямоугольников.
 */
function StructureArt({ id, config }) {
  if (id === "contour") return <ContourArt config={config} />;
  const { effects, layout } = config;
  const thickness = effects.barThickness;
  const bars =
    id === "independent"
      ? { healthBar: layout.widgets.healthBar, armorBar: layout.widgets.armorBar }
      : minimapLayoutBars(id, thickness, layout.vitalsEdge);
  const visible = (key) => layout.widgets[key].visible;
  return (
    <svg
      className="mmc-structure-art"
      viewBox={`0 0 ${MINIMAP_SCENE.width} ${MINIMAP_SCENE.height}`}
      aria-hidden="true"
    >
      <rect
        className="mmc-structure-map"
        x={MINIMAP_RADAR.x}
        y={MINIMAP_RADAR.y}
        width={MINIMAP_RADAR.width}
        height={MINIMAP_RADAR.height}
      />
      {id === "under-map" && (
        <rect
          className="mmc-structure-strip"
          x={MINIMAP_RADAR.x}
          y={MINIMAP_STRIP.top}
          width={MINIMAP_RADAR.width}
          height={MINIMAP_STRIP.bottom - MINIMAP_STRIP.top}
        />
      )}
      {bars &&
        ["healthBar", "armorBar"].map((key) => {
          if (!visible(key) || !bars[key]) return null;
          const rect = barRect(bars[key], thickness);
          return (
            <rect
              key={key}
              x={rect.x}
              y={rect.y}
              width={rect.width}
              height={rect.height}
              fill={key === "healthBar" ? effects.healthColor : effects.armorColor}
            />
          );
        })}
    </svg>
  );
}

/*
 * Список того, что на карте. Выключатель ставит элемент на карту и снимает
 * с неё; строка выбирает его, чтобы двигать стрелками. У значка — размер в
 * точках, у любого — «Зафиксировать»; процентов места и длины нет.
 */
function ElementList({ widgets, selected, onSelect, onToggle, onPatch }) {
  useTr();
  const copy = useMinimapCopy();
  return (
    <div className="mmc-widget-list">
      {MINIMAP_WIDGET_IDS.map((id) => {
        const widget = widgets[id];
        const { visible } = widget;
        const Icon = id.startsWith("health") ? Heartbeat : Shield;
        const active = visible && selected === id;
        const label = MINIMAP_WIDGET_LABELS[id];
        return (
          <div
            key={id}
            className={`mmc-widget-row${active ? " is-active" : ""}${visible ? "" : " is-hidden"}`}
            data-kind={minimapWidgetKind(id)}
          >
            <div className="mmc-widget-head">
              {/* Строка списка, а не кнопка продукта: подпись со значком
                  лежит внутри, как у остальных строк лаунчера. */}
              <button
                type="button"
                className="mmc-widget-pick"
                disabled={!visible}
                aria-pressed={active}
                onClick={() => onSelect(id)}
              >
                <span>
                  <Icon />
                  {label}
                </span>
              </button>
              <Switch
                checked={visible}
                label={label}
                onChange={(next) => onToggle(id, next)}
              />
            </div>
            {active && (
              <div className="mmc-widget-fields">
                {minimapWidgetKind(id) === "icon" && (
                  <Slider
                    editable
                    label={tr("Размер")}
                    value={Math.round(minimapIconSizeUnits(widget))}
                    min={MINIMAP_ICON_SIZE_LIMITS[0]}
                    max={MINIMAP_ICON_SIZE_LIMITS[1]}
                    unit=" px"
                    onChange={(size) =>
                      onPatch(
                        id,
                        minimapIconWidgetSize(size),
                        copy.iconSize(label),
                        { clamp: true },
                      )
                    }
                  />
                )}
                <Toggle
                  label={tr("Зафиксировать")}
                  checked={widget.locked}
                  onChange={(locked) =>
                    onPatch(
                      id,
                      { locked },
                      copy.widgetLocked(label, locked),
                    )
                  }
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/*
 * Раскладка и «Что на карте» — два раздела: с ТЗ 22.10.2026 они стоят в инструменте «Полоски» (раскладка — первым,
 * список элементов — последним, `ToolPanels.jsx`).
 */
export function StructureSection({ config, commit }) {
  useTr();
  const { layout, effects } = config;
  const current = MINIMAP_VITALS_LAYOUTS.find((item) => item.id === layout.vitalsLayout);
  /* Полосы по контуру карты: вид, охват и зазоры (`layout.contour`). */
  const contour = normalizeMinimapContour(layout.contour);
  const patchContour = (patch, label) =>
    commit(
      { ...config, layout: { ...layout, contour: { ...contour, ...patch } } },
      label,
      "layout",
    );
  const animatedFill =
    minimapBarAnimated(effects, "health") ||
    minimapBarAnimated(effects, "armor");
  /* Структура ставит полосы к краю карты — HP снова при карте (задача 1 ТЗ
     17.10.2026: выключатель «HP отдельно от карты» выключается). */
  const place = (id, label, options = {}) =>
    commit(
      {
        ...config,
        layout: {
          ...applyMinimapVitalsLayout(config, id, options),
          ...(id === "independent" ? {} : { vitalsDetached: false }),
        },
      },
      label,
      "layout.vitalsLayout",
    );
  /* Толщина — в точках. Раскладка, если она не «Свободно», ставит полосы к
     краю заново: тоньше или толще, полоса у края не отходит от него. */
  const setThickness = (barThickness) => {
    const next = { ...config, effects: { ...effects, barThickness } };
    commit(
      layout.vitalsLayout === "independent"
        ? next
        : {
            ...next,
            layout: applyMinimapVitalsLayout(next, layout.vitalsLayout, {
              barsOnly: true,
            }),
          },
      tr("Изменена толщина полосок"),
      "effects",
    );
  };

  return (
    <>
      <Section title={tr("Структура")}>
        <ChoiceRadioGroup
          label={tr("Структура мини-карты")}
          className="mmc-structures"
          value={layout.vitalsLayout}
          onChange={(id) => {
            const item = MINIMAP_VITALS_LAYOUTS.find((entry) => entry.id === id);
            place(id, `${tr("Структура")}: ${item?.label || id}`);
          }}
          options={MINIMAP_VITALS_LAYOUTS.map((item) => ({
            value: item.id,
            title: item.label,
            description: item.description,
            media: <StructureArt id={item.id} config={config} />,
          }))}
        />
        {current?.edge && (
          <div className="mmc-choice-row">
            <span>{tr("У края карты")}</span>
            <SegmentedControl
              label={tr("У края карты")}
              size="sm"
              value={layout.vitalsEdge}
              onChange={(edge) =>
                place(layout.vitalsLayout, `${tr("У края карты")} — ${edge === "armor" ? tr("броня") : "HP"}`, { edge })
              }
              options={edgeOptions()}
            />
          </div>
        )}
        {current?.contour && (
          <>
            <div className="mmc-choice-row">
              <span>{tr("Вид полос")}</span>
              <SegmentedControl
                label={tr("Вид полос")}
                size="sm"
                value={contour.mode}
                onChange={(mode) =>
                  patchContour(
                    { mode, coverage: MINIMAP_CONTOUR_COVERAGE[mode] },
                    `${tr("Вид полос")}: ${contourModeOptions().find((item) => item.value === mode)?.label || mode}`,
                  )
                }
                options={contourModeOptions()}
              />
            </div>
            <Slider
              label={tr("Охват")}
              value={contour.coverage}
              min={MINIMAP_CONTOUR_LIMITS.coverage[0]}
              max={MINIMAP_CONTOUR_LIMITS.coverage[1]}
              unit="%"
              onChange={(coverage) =>
                patchContour({ coverage }, tr("Изменён охват полос по контуру"))
              }
            />
          </>
        )}
        <Slider
          label={tr("Толщина полосок")}
          value={effects.barThickness}
          min={2}
          max={24}
          unit=" px"
          onChange={setThickness}
        />
        <p className="mmc-section-hint">
          {current?.contour
            ? contourHint(contour.mode)
            : tr(
                "Полосы встают вплотную к краю самой карты, во всю её сторону. Тяните любой элемент по карте — структура станет «Свободно».",
              )}
        </p>
        {current?.contour && animatedFill && (
          <p className="mmc-section-hint">
            {tr(
              "Анимированная заливка идёт вдоль прямой полосы: на ленте по контуру она ровного цвета — так же и в игре.",
            )}
          </p>
        )}
      </Section>
      {current?.contour && (
        <Fine>
          <Section title={tr("Полосы по контуру")}>
            <Slider
              label={tr("Зазор от карты")}
              value={contour.gap}
              min={MINIMAP_CONTOUR_LIMITS.gap[0]}
              max={MINIMAP_CONTOUR_LIMITS.gap[1]}
              step={0.5}
              unit=" px"
              onChange={(gap) =>
                patchContour({ gap }, tr("Изменён зазор полос от карты"))
              }
            />
            {contour.mode !== "single" && (
              <Slider
                label={tr("Зазор между полосами")}
                value={contour.spacing}
                min={MINIMAP_CONTOUR_LIMITS.spacing[0]}
                max={MINIMAP_CONTOUR_LIMITS.spacing[1]}
                step={0.5}
                unit=" px"
                onChange={(spacing) =>
                  patchContour({ spacing }, tr("Изменён зазор между полосами"))
                }
              />
            )}
            <Toggle
              label={tr("Мигать при малом HP")}
              checked={effects.vitalBlinkLow === true}
              onChange={(vitalBlinkLow) =>
                commit(
                  { ...config, effects: { ...effects, vitalBlinkLow } },
                  vitalBlinkLow
                    ? tr("Включено мигание шкалы при малом запасе")
                    : tr("Выключено мигание шкалы при малом запасе"),
                  "effects",
                )
              }
            />
          </Section>
        </Fine>
      )}
    </>
  );
}

/* Подсказка к виду полос по контуру. */
function contourHint(mode) {
  if (mode === "rings")
    return tr(
      "HP — у карты, броня — снаружи. Обе ленты идут по всему охвату, заливка — слева направо через низ.",
    );
  if (mode === "halves")
    return tr(
      "HP — левая половина, броня — правая. Ленты растут от середины низа вверх; охват — от одного низа до почти полного круга.",
    );
  return tr(
    "Одна сплошная лента: сначала HP, за ним броня. Если выключить полосу брони, вся лента — HP.",
  );
}

export function ElementsSection({ config, selected, onSelect, onToggleWidget, onPatchWidget, mapToggle }) {
  useTr();
  const { layout } = config;
  return (
    <>
      <Section title={tr("Что на карте")}>
        {mapToggle}
        <ElementList
          widgets={layout.widgets}
          selected={selected}
          onSelect={onSelect}
          onToggle={onToggleWidget}
          onPatch={onPatchWidget}
        />
        {/* Задача 8 ТЗ 10.10.2026, проверено в игре: всё, что за кадром
            мини-карты (frontend.xml), игра не рисует. */}
        <p className="mmc-section-hint">
          {tr("HP, броня и цифры тянутся по карте и по краю её кадра: дальше кадра игра мини-карту не рисует. В любое место экрана HP ставится так: выключите «Карту» и двигайте его «Положением».")}
        </p>
      </Section>
    </>
  );
}

