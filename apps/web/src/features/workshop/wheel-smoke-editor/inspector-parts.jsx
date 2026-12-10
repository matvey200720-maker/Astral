/*
 * Общие органы панели «Настройки автомобиля»: раздел, ползунок договора,
 * варианты строками и образцы цвета. Нужны панели дыма колёс и разделам
 * выхлопа (`exhaust/`), поэтому отдельным файлом.
 */

import { memo } from "react";
import { WHEEL_SMOKE_LIMITS } from "@modovik/ptfx-studio/wheel-smoke.js";
import Slider from "../../../components/ui/Slider.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import SectionHeading from "../section-help.jsx";

/* Образцы цвета: белый и чёрный дым, неон и частые просьбы. */
export const WHEEL_SMOKE_SWATCHES = Object.freeze([
  "#ffffff",
  "#151515",
  "#ff2a3c",
  "#ff7a1a",
  "#ffd34d",
  "#3dff5a",
  "#2fd4ff",
  "#2f7bff",
  "#ff4fd8",
  "#9b5cff",
]);

/* Метки цвета плитки шаблона с радугой. */
export const RAINBOW_MARKS = Object.freeze([
  "#ff3b3b",
  "#ffd34d",
  "#3dff5a",
  "#2f7bff",
  "#ff4fd8",
]);

export function Section({ title, label, help = null, children }) {
  return (
    <section
      className="ui-panel fx-section recolor-section"
      aria-label={label || title}
    >
      {/* Без имени и «?» строки заголовка нет: у одного своего цвета имя уже сказал выбранный вариант (п. 17). */}
      {(title || help) && <SectionHeading title={title} help={help} />}
      {children}
    </section>
  );
}

/* Варианты строками с галкой (`ChoiceRows`, п. 13: слова длинные, на fr и de плитки и сегмент ломались). */
export const choices = (items) =>
  items.map((item) => ({ value: item.id, label: tr(item.label) }));

/*
 * Ползунок перерисовывается, только когда поменялось его собственное число,
 * обработчик, подпись истории или «погашен»: проект целиком новый на каждом
 * шаге протяжки, и без этого каждый из десятков ползунков панели строился бы
 * заново на каждый шаг (измерение 26.11: перерисовка студии — четверть времени
 * протяжки «Огня выхлопа»).
 */
function sameSlider(before, after) {
  return (
    before.field === after.field &&
    before.project[before.field] === after.project[after.field] &&
    before.onChange === after.onChange &&
    before.prefix === after.prefix &&
    before.disabled === after.disabled
  );
}

export const SliderField = memo(function SliderField({
  field,
  project,
  onChange,
  prefix = "Дым",
  disabled = false,
}) {
  const tr = useTr();
  const limits = WHEEL_SMOKE_LIMITS[field];
  return (
    <Slider
      editable
      disabled={disabled}
      label={tr(limits.label)}
      value={project[field]}
      min={limits.min}
      max={limits.max}
      step={limits.step}
      unit={limits.unit === "%" ? "\u00a0%" : limits.unit}
      onChange={(value) =>
        onChange({ [field]: value }, `${prefix}: ${limits.label.toLowerCase()}`)
      }
    />
  );
}, sameSlider);
