/*
 * Панель «Вылет» (владелец, 27.11.2026): частицы на каждый выстрел рядом со
 * вспышкой — пузыри, сердечки, звёзды, конфетти, снежинки, фейерверк, своя
 * картинка. Зажал спуск — идёт поток. Живёт в «Огне и взрывах», в кадре
 * «Вспышки выстрелов».
 *
 * Настройки одни на все стволы, на которых вылет стоит (`burst-model.js`); у
 * каждой ручки в игре своё поле правила частиц (`muzzle-burst.js`). Честно про
 * нагрузку: скорострельный ствол даёт поток, и установка ужимает число и
 * жизнь частиц под его темп — панель считает это заранее.
 */

import {
  MUZZLE_BURST_DIRECTIONS,
  MUZZLE_BURST_LIMITS,
  MUZZLE_BURST_MODES,
  MUZZLE_BURST_SETS,
  findBurstSet,
} from "@modovik/ptfx-studio";
import Button from "../../../ui/Button.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import Slider from "../../../ui/Slider.jsx";
import Switch from "../../../ui/Switch.jsx";
import { ColourField, TRACER_SWATCHES } from "../effects-controls.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import { burstConflicts, burstNeedsUpload } from "./burst-model.js";
import LoadNote from "./LoadNote.jsx";
import WeaponSection from "./WeaponSection.jsx";

const LIMITS = MUZZLE_BURST_LIMITS;
const times = (value) => `×${String(value).replace(".", ",")}`;
const seconds = (value) =>
  tr("{0} с").replace("{0}", String(value).replace(".", ","));
const pieces = (value) => tr("{0} шт.").replace("{0}", String(value));

/* Набор: карточка с названием и описанием — как виды у следа. */
function SetCard({ set, active, onSelect }) {
  return (
    <button
      type="button"
      className={`fx-style fx-burst-set${active ? " is-active" : ""}`}
      aria-pressed={active}
      onClick={() => onSelect(set.id)}
    >
      <i
        className="fx-burst-mark"
        aria-hidden="true"
        style={
          set.defaults.colour ? { background: set.defaults.colour } : undefined
        }
      />
      <span className="fx-style-copy">
        <b>{tr(set.label)}</b>
        <small>{tr(set.description)}</small>
      </span>
    </button>
  );
}

/**
 * @param {object} props
 * @param {object} props.config — настройки вылета (`burstConfig`)
 * @param {string[]} props.weapons — стволы с вылетом
 * @param {object} props.loads — нагрузка стволов (`muzzleLoads`): вспышка и вылет вместе
 * @param {object} [props.project] — проект: выбранные формы вспышек стволов (места правила считаются по ним)
 * @param {(patch: object) => void} props.onChange — правка настроек (ляжет на все стволы)
 * @param {(weapons: string[], on: boolean) => void} props.onToggleWeapons
 * @param {boolean} props.hasPicture — картинка человека выбрана
 * @param {() => void} props.onPickPicture
 */
export default function BurstInspector({
  config,
  weapons,
  loads,
  project = null,
  onChange,
  onToggleWeapons,
  hasPicture = false,
  onPickPicture = () => {},
}) {
  useTr();
  const set = findBurstSet(config.set);
  const held = new Set(weapons);
  const own = Boolean(config.colour);
  const upload = burstNeedsUpload(config);
  return (
    <>
      <section className="ui-panel fx-section" aria-label={tr("Что вылетает")}>
        <h3>{tr("Что вылетает")}</h3>
        <div
          className="fx-style-grid"
          role="group"
          aria-label={tr("Наборы вылета")}
        >
          {MUZZLE_BURST_SETS.map((item) => (
            <SetCard
              key={item.id}
              set={item}
              active={item.id === config.set}
              onSelect={(id) => onChange({ set: id })}
            />
          ))}
        </div>
        {upload && (
          <>
            <Button variant="secondary" size="sm" onClick={onPickPicture}>
              {hasPicture ? tr("Заменить картинку") : tr("Выбрать картинку")}
            </Button>
            {!hasPicture && (
              <p className="fx-hint is-warning" role="note">
                {tr(
                  "Без картинки вылет не встанет: выберите PNG, JPG или WEBP — она станет частицей.",
                )}
              </p>
            )}
          </>
        )}
      </section>

      <section className="ui-panel fx-section" aria-label={tr("Как вылетает")}>
        <h3>{tr("Как вылетает")}</h3>
        <SegmentedControl
          label={tr("Со вспышкой")}
          size="sm"
          value={config.mode}
          onChange={(mode) => onChange({ mode })}
          options={MUZZLE_BURST_MODES.map((item) => ({
            value: item.id,
            label: tr(item.label),
            title: tr(item.description),
          }))}
        />
        <SegmentedControl
          label={tr("Куда")}
          size="sm"
          value={config.direction}
          onChange={(direction) => onChange({ direction })}
          options={MUZZLE_BURST_DIRECTIONS.map((item) => ({
            value: item.id,
            label: tr(item.label),
          }))}
        />
        <p className="fx-hint">
          {tr(
            "«Вверх» уносит частицы к небу при любом наклоне ствола, «Вперёд» — вдоль ствола. Чем больше «Скорость», тем выше они поднимаются.",
          )}
        </p>
        <Slider
          label={tr("Сколько за выстрел")}
          min={LIMITS.count.min}
          max={LIMITS.count.max}
          step={1}
          format={pieces}
          editable
          value={config.count}
          onChange={(count) => onChange({ count })}
        />
        <Slider
          label={tr("Размер")}
          min={LIMITS.size.min}
          max={LIMITS.size.max}
          step={0.05}
          format={times}
          editable
          value={config.size}
          onChange={(size) => onChange({ size })}
        />
        <Slider
          label={tr("Скорость")}
          min={LIMITS.speed.min}
          max={LIMITS.speed.max}
          step={0.05}
          format={times}
          editable
          value={config.speed}
          onChange={(speed) => onChange({ speed })}
        />
        <Slider
          label={tr("Сколько живёт")}
          min={LIMITS.life.min}
          max={LIMITS.life.max}
          step={0.1}
          format={seconds}
          editable
          value={config.life}
          onChange={(life) => onChange({ life })}
        />
        <Slider
          label={tr("Разлёт")}
          hint={tr("Узкая струя или широкий веер")}
          min={LIMITS.spread.min}
          max={LIMITS.spread.max}
          step={0.05}
          format={times}
          editable
          value={config.spread}
          onChange={(spread) => onChange({ spread })}
        />
        <LoadNote loads={loads} />
        {config.mode === "with" &&
          burstConflicts(config, weapons, project).length > 0 && (
            <p
              className="fx-hint is-warning"
              role="note"
              data-testid="burst-conflict"
            >
              {tr(
                "У части выбранных стволов вспышка занимает все места правила игры — вылет «вместе» там не встанет, вспышка останется без него: выберите «Вместо вспышки».",
              )}
            </p>
          )}
      </section>

      <section className="ui-panel fx-section" aria-label={tr("Цвет вылета")}>
        <h3>{tr("Цвет")}</h3>
        <div className="fx-switch-row">
          <Switch
            checked={own}
            label={tr("Свой цвет")}
            onChange={(on) =>
              onChange({
                colour: on
                  ? config.colour || set?.defaults.colour || "#ff5d73"
                  : "",
              })
            }
          />
          <span>{tr("Свой цвет")}</span>
        </div>
        {own ? (
          <>
            <SegmentedControl
              label={tr("Режим цвета")}
              size="sm"
              value={config.colourMode}
              onChange={(colourMode) => onChange({ colourMode })}
              options={[
                { value: "one", label: tr("Один") },
                { value: "duo", label: tr("Два") },
                { value: "rainbow", label: tr("Радуга") },
              ]}
            />
            <ColourField
              label={tr("Цвет")}
              value={config.colour}
              swatches={TRACER_SWATCHES}
              onChange={(colour) => onChange({ colour })}
            />
            {config.colourMode === "duo" && (
              <ColourField
                label={tr("Второй цвет")}
                value={config.colour2}
                swatches={TRACER_SWATCHES}
                onChange={(colour2) => onChange({ colour2 })}
              />
            )}
          </>
        ) : (
          <p className="fx-hint">{tr("Цвет набора — как задуман в игре.")}</p>
        )}
      </section>

      <WeaponSection
        held={held}
        onToggle={onToggleWeapons}
        backLabel="Вылет"
        heldNote="Стволов с вылетом: {count}. У остальных — штатная вспышка."
        emptyNote="Ни у одного ствола вылета нет — отметьте, на каких он будет."
      />

      <p className="fx-hint" role="note" data-testid="burst-honest">
        {tr(
          "Эффект видите только вы: он ставится в ваши файлы игры, а у других игроков на сервере остаются обычные вспышки.",
        )}
      </p>
    </>
  );
}
