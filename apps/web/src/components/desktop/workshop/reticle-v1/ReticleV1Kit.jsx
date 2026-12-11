/*
 * Общие органы вида V1 для мастерской прицела (10.12.2026, только альфа): подпись со значением и ползунок по полю контракта, выбор из
 * нескольких, «Да / Нет», цвет, стороны креста, мини-рисунки. Поля, пределы и подписи — те же, что у прежней панели
 * (`reticle/ReticleInspector.jsx`); здесь только раскладка «на месте строки».
 */
import { memo } from "react";
import { reticleField } from "@modovik/reticle-contract";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
} from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import Slider from "../../../ui/Slider.jsx";
import { V1Field, V1Fine } from "../../../ui/v1/index.js";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import { armPatchLabel, lowerFor } from "../reticle-lang.js";
import { ReticleThumb } from "../reticle/ReticleArt.jsx";

/* Быстрые цвета прицела (те же, что у прежней панели: то, чем красят прицелы на RP-серверах) и цвета обводки. */
export const SWATCHES = Object.freeze([
  "#ffffff",
  "#3dff5a",
  "#ffe600",
  "#38bdf8",
  "#ff4fd8",
  "#ff3b3b",
  "#b56cff",
  "#000000",
]);
export const OUTLINE_SWATCHES = Object.freeze([
  "#000000",
  "#101419",
  "#1f2937",
  "#3b0a0a",
  "#ffffff",
]);

/* Подложки мини-рисунков: у снайперки — весь экран с линзой, серый; обычный прицел — на тёмном, как в кадре (как у прежних плиток). */
export const PLATES = Object.freeze({
  ordinary: "#0f1012",
  sniper: "#6f747c",
  style: "#141517",
});

/* Шаг в полточки — но «14 px», а не «14.0 px»: дробь только когда она есть. */
export const compact = (value) => {
  const number = Number(value) || 0;
  return Number.isInteger(number) ? String(number) : number.toFixed(1);
};

export function Hint({ children }) {
  return <p className="ui-v1-field-note">{children}</p>;
}

/** «Тонкая настройка» с числом пунктов: пустая — не рисуется. */
export function Fine({ count, children }) {
  return count > 0 ? <V1Fine count={count}>{children}</V1Fine> : null;
}

/** Правка одного поля настроек прицела с подписью для журнала (как у прежней панели). */
export function useFieldPatch(kind, patch) {
  const language = useUiLanguage();
  return (name, value) => {
    const field = reticleField(kind, name);
    return patch(
      { [name]: value },
      `${tr("Изменено")}: ${field ? lowerFor(language, tr(field.label)) : name}`,
      name,
    );
  };
}

/** Ползунок поля контракта: подпись и значение сверху, дорожка и число — как у прежней панели. `min` сужает дорожку там, где ноль значит «части нет». */
export function Num({ kind, name, value, onSet, label, min, note }) {
  useTr();
  const item = reticleField(kind, name);
  const unit = tr(item.unit);
  const text = tr(label || item.label);
  const low = min ?? item.min;
  return (
    <V1Field label={text} value={`${compact(value)}${unit}`} note={note}>
      <Slider
        editable
        label={text}
        value={value}
        min={low}
        max={item.max}
        step={item.step}
        unit={unit}
        format={item.step < 1 ? compact : undefined}
        onChange={(next) => onSet(name, next)}
      />
    </V1Field>
  );
}

/** Ползунок по пределам счётчика (патроны, урон, перезарядка): подпись и значение сверху, дорожка и число. `shown` — значение для подписи, когда оно не то, что на дорожке. */
export function Lim({ label, value, limit, onChange, shown = value, note }) {
  useTr();
  const unit = limit.unit ? tr(limit.unit) : "";
  const text = tr(label || limit.label);
  return (
    <V1Field
      label={text}
      value={`${compact(shown)}${unit ? ` ${unit}` : ""}`}
      note={note}
    >
      <Slider
        editable
        label={text}
        value={value}
        min={limit.min}
        max={limit.max}
        step={limit.step}
        unit={unit || undefined}
        format={limit.step < 1 ? compact : undefined}
        onChange={onChange}
      />
    </V1Field>
  );
}

/** Выбор из нескольких с подписью над ним. `options`: `[{ value, label, title }]` — подписи уже переведены. */
export function Pick({ label, aria, value, options, onChange, note }) {
  return (
    <V1Field label={label} note={note}>
      <SegmentedControl
        label={aria || label}
        size="sm"
        value={value}
        onChange={onChange}
        options={options}
      />
    </V1Field>
  );
}

/**
 * Два названных исхода вместо «Да / Нет» (ведущая по замечанию владельца к альфе 154: пар «Да / Нет» в HUD не остаётся).
 * `options` — `[[true | false, подпись], …]` в порядке показа: «Как в игре / Свой цвет», «Сбрасывать / Копить».
 */
export function Pair({ label, value, onChange, note, options }) {
  useTr();
  return (
    <V1Field label={label} note={note}>
      <SegmentedControl
        label={label}
        size="sm"
        value={value ? "on" : "off"}
        onChange={(next) => onChange(next === "on")}
        options={options.map(([on, text]) => ({
          value: on ? "on" : "off",
          label: text,
        }))}
      />
    </V1Field>
  );
}

/** Цвет: образец, палитра и HEX. `alpha` — доля 0…1 и `onAlpha`: полоса прозрачности палитры (как у основного цвета прицела). */
export function Colour({
  label,
  aria,
  value,
  onChange,
  swatches = SWATCHES,
  alpha,
  onAlpha,
  note,
}) {
  const extra =
    typeof onAlpha === "function" ? { alpha, onAlphaChange: onAlpha } : {};
  return (
    <V1Field label={label} note={note}>
      <ColorField
        label={label}
        ariaLabel={aria || label}
        value={value}
        swatches={swatches}
        editable
        {...extra}
        onChange={onChange}
      />
    </V1Field>
  );
}

/** Полоса прозрачности палитры основного цвета: одно значение с ползунком «Непрозрачность», границы — из контракта. */
export function alphaOf(kind, value, set) {
  const item = reticleField(kind, "opacity");
  return {
    alpha: Math.min(1, Math.max(0, Number(value) / 100)),
    onAlpha: (alpha) =>
      set(
        "opacity",
        Math.min(item.max, Math.max(item.min, Math.round(alpha * 100))),
      ),
  };
}

const ARM_ICONS = Object.freeze({
  armTop: ArrowUp,
  armRight: ArrowRight,
  armBottom: ArrowDown,
  armLeft: ArrowLeft,
});

/** Какие линии креста стоят: T-образный — без верхней. */
export function ArmsField({ config, patch, label }) {
  useTr();
  const language = useUiLanguage();
  const buttons = [
    ["armTop", tr("Сверху")],
    ["armRight", tr("Справа")],
    ["armBottom", tr("Снизу")],
    ["armLeft", tr("Слева")],
  ];
  return (
    <V1Field label={label || tr("Какие линии")}>
      <div
        className="reticle-arms"
        role="group"
        aria-label={tr("Какие линии стоят")}
      >
        {buttons.map(([key, text]) => {
          const Icon = ARM_ICONS[key];
          return (
            <Button
              key={key}
              variant="secondary"
              size="sm"
              block
              icon={<Icon />}
              active={config[key]}
              aria-pressed={config[key]}
              onClick={() =>
                patch(
                  { [key]: !config[key] },
                  armPatchLabel(language, key, !config[key]),
                  key,
                )
              }
            >
              {text}
            </Button>
          );
        })}
      </div>
    </V1Field>
  );
}

/*
 * Снайперская сетка на плитке в 44 точки — окно в пол-экрана, и линии толщиной полторы точки там тоньше пикселя: риски, края
 * дуплекса и точки mil-dot слились бы в одинаковый крест. На плитке толщины утолщены — это знак вида, а не превью: точный
 * рисунок — в кадре (то же, что у плиток прежнего вида).
 */
export function sniperPictogram(config) {
  const boost = (key, factor, floor = 0) =>
    Math.max(floor, Number(config[key]) * factor);
  return {
    ...config,
    thickness: boost("thickness", 3),
    postThickness: boost("postThickness", 3.5),
    tickSize: boost("tickSize", config.tickStyle === "dot" ? 3 : 2),
    dotSize: config.dotSize > 0 ? boost("dotSize", 2, 8) : 0,
    ringThickness: boost("ringThickness", 2.5),
    chevronThickness: boost("chevronThickness", 2.5),
  };
}

/** Мини-рисунок прицела для плитки галереи или строки: настоящие фигуры, без картинок. Рисуется, только пока строка раскрыта (плитки живут внутри неё). */
export const ReticleMini = memo(function ReticleMini({
  kind,
  config,
  plate,
  screen = false,
  aspect = 1,
  zoom = 1,
  className = "reticle-preset-art",
}) {
  return (
    <ReticleThumb
      kind={kind}
      config={kind === "sniper" && !screen ? sniperPictogram(config) : config}
      plate={plate || PLATES[kind]}
      aspect={aspect}
      zoom={zoom}
      screen={screen}
      className={className}
    />
  );
});
