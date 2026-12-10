/*
 * Панель «Вспышка» (владелец, 27.11.2026: «и вспышка от этих выстрелов тоже в
 * огне настраивалась»): форма, цвет, число и скорость частиц, размер и свет
 * вспышки у дула. Живёт в «Огне и взрывах» рядом с «Вылетом»: вспышка и вылет —
 * два слоя одного клона, поэтому вместе они дают «только вспышка»,
 * «вспышка и вылет» и (режим вылета) «вылет вместо вспышки».
 *
 * Настройки одни на все стволы, на которых вспышка стоит (`flash-model.js`).
 * У каждой ручки в игре своё поле: цвет, число и скорость — правка частиц
 * клона вспышки; размер и свет — поля `<FlashFx…>` файла оружия.
 */

import { MUZZLE_RANGE, MUZZLE_SHAPES } from "@modovik/ptfx-studio";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import Slider from "../../../ui/Slider.jsx";
import Switch from "../../../ui/Switch.jsx";
import { ColourField, TRACER_SWATCHES } from "../effects-controls.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import { FLASH_SHAPES_OUTSIDE_PREVIEW } from "./flash-model.js";
import LoadNote from "./LoadNote.jsx";
import WeaponSection from "./WeaponSection.jsx";

const times = (value) => `×${String(value).replace(".", ",")}`;

/* Форма: карточка с названием — как виды у следа. */
function ShapeCard({ shape, active, onSelect }) {
  return (
    <button
      type="button"
      className={`fx-style fx-shape${active ? " is-active" : ""}`}
      aria-pressed={active}
      onClick={() => onSelect(shape.id)}
    >
      <span className="fx-style-copy">
        <b>{tr(shape.label)}</b>
      </span>
    </button>
  );
}

/**
 * @param {object} props
 * @param {object} props.config — настройки вспышки (`flashConfig`)
 * @param {string[]} props.weapons — стволы со своей вспышкой
 * @param {object} props.loads — нагрузка стволов (`muzzleLoads`): вспышка и вылет вместе
 * @param {(patch: object) => void} props.onChange — правка настроек (ляжет на все стволы)
 * @param {(weapons: string[], on: boolean) => void} props.onToggleWeapons
 */
export default function FlashInspector({
  config,
  weapons,
  loads,
  onChange,
  onToggleWeapons,
}) {
  useTr();
  const held = new Set(weapons);
  const ownLight = Boolean(config.lightColour);
  return (
    <>
      <section className="ui-panel fx-section" aria-label={tr("Форма вспышки")}>
        <h3>{tr("Форма вспышки")}</h3>
        <div
          className="fx-style-grid is-shapes"
          role="group"
          aria-label={tr("Формы вспышки")}
        >
          {MUZZLE_SHAPES.map((item) => (
            <ShapeCard
              key={item.id || "own"}
              shape={item}
              active={item.id === config.shape}
              onSelect={(shape) => onChange({ shape })}
            />
          ))}
        </div>
        {FLASH_SHAPES_OUTSIDE_PREVIEW.includes(config.shape) && (
          <p className="fx-hint" role="note" data-testid="flash-shape-note">
            {tr(
              "Эту форму кадр не показывает — в игре встанет выбранная, а в кадре сейчас автоматная.",
            )}
          </p>
        )}
        <p className="fx-hint">
          {tr(
            "«Своя ствола» оставляет вспышку, какая у каждого ствола в игре.",
          )}
        </p>
      </section>

      <section
        className="ui-panel fx-section"
        aria-label={tr("Как горит вспышка")}
      >
        <h3>{tr("Как горит вспышка")}</h3>
        <ColourField
          label={tr("Цвет")}
          value={config.colour}
          swatches={TRACER_SWATCHES}
          onChange={(colour) => onChange({ colour })}
        />
        <Slider
          label={tr("Сколько частиц")}
          min={MUZZLE_RANGE.min}
          max={MUZZLE_RANGE.max}
          step={0.05}
          format={times}
          editable
          value={config.count}
          onChange={(count) => onChange({ count })}
        />
        <Slider
          label={tr("Скорость частиц")}
          min={MUZZLE_RANGE.min}
          max={MUZZLE_RANGE.max}
          step={0.05}
          format={times}
          editable
          value={config.speed}
          onChange={(speed) => onChange({ speed })}
        />
        <Slider
          label={tr("Размер вспышки")}
          hint={tr("Множит весь выстрел, и вылет тоже")}
          min={MUZZLE_RANGE.min}
          max={MUZZLE_RANGE.max}
          step={0.05}
          format={times}
          editable
          value={config.size}
          onChange={(size) => onChange({ size })}
        />
        <LoadNote loads={loads} />
      </section>

      <section className="ui-panel fx-section" aria-label={tr("Свет вспышки")}>
        <h3>{tr("Свет вспышки")}</h3>
        <div className="fx-switch-row">
          <Switch
            checked={config.light}
            label={tr("Свет вспышки")}
            onChange={(light) => onChange({ light })}
          />
          <span>{tr("Вспышка освещает всё вокруг")}</span>
        </div>
        {config.light && (
          <>
            <SegmentedControl
              label={tr("Цвет света")}
              size="sm"
              value={ownLight ? "own" : "flash"}
              onChange={(value) =>
                onChange({ lightColour: value === "own" ? config.colour : "" })
              }
              options={[
                { value: "flash", label: tr("Как у вспышки") },
                { value: "own", label: tr("Свой") },
              ]}
            />
            {ownLight && (
              <ColourField
                label={tr("Цвет света")}
                value={config.lightColour}
                swatches={TRACER_SWATCHES}
                onChange={(lightColour) => onChange({ lightColour })}
              />
            )}
            <Slider
              label={tr("Сила света")}
              min={MUZZLE_RANGE.min}
              max={MUZZLE_RANGE.max}
              step={0.05}
              format={times}
              editable
              value={config.lightPower}
              onChange={(lightPower) => onChange({ lightPower })}
            />
            <Slider
              label={tr("Дальность света")}
              min={MUZZLE_RANGE.min}
              max={MUZZLE_RANGE.max}
              step={0.05}
              format={times}
              editable
              value={config.lightRange}
              onChange={(lightRange) => onChange({ lightRange })}
            />
          </>
        )}
        <p className="fx-hint">
          {tr(
            "Размер и свет — поля файла оружия: числа множатся на штатные значения каждого ствола. В кадре виден размер, свет — нет.",
          )}
        </p>
      </section>

      <WeaponSection
        held={held}
        onToggle={onToggleWeapons}
        backLabel="Вспышка"
        heldNote="Стволов со своей вспышкой: {count}. У остальных — штатная."
        emptyNote="Ни у одного ствола своей вспышки нет — отметьте, на каких она будет."
      />

      <p className="fx-hint" role="note" data-testid="flash-honest">
        {tr(
          "Эффект видите только вы: он ставится в ваши файлы игры, а у других игроков на сервере остаются обычные вспышки.",
        )}
      </p>
    </>
  );
}
