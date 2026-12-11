import { createElement as h } from "react";
import { tr, useTr } from "../../locales/ui.js";
import ColorInput from "./ColorInput.jsx";
import { normalizeHex, rememberColor, useRecentColors } from "./ColorPicker.jsx";
import { useFrameCoalescedChange } from "./color-coalesce.js";
import { workshopV1Enabled } from "../../features/workshop/workshop-v1/enabled.js";
import { Check, Plus } from "./icons.jsx";

const PLACES = 16;
const DEFAULTS = { colours: [], auto: "", names: null, specials: [], recent: 3, ariaName: null, alpha: 1, onAlphaChange: null, disabled: false, className: "" };

const joinClasses = (...names) => names.filter(Boolean).join(" ");
const lower = (code) => String(code).toLowerCase();
const mark = (Glyph) => h(Glyph, { weight: "bold", "aria-hidden": "true" });

// Умолчания только вместо undefined: null остаётся как есть, лишние свойства не берутся.
function withDefaults(props) {
  const own = { label: props.label, value: props.value, onChange: props.onChange };
  for (const [name, fallback] of Object.entries(DEFAULTS)) own[name] = props[name] === undefined ? fallback : props[name];
  return own;
}

// Выбранный код (ложное значение — «как в игре»): равен коду образца точно или без учёта регистра.
const isPicked = (picked, code) => picked === code || (picked !== null && code !== null && lower(picked) === lower(code));

// Образцы ряда как данные: код, подпись, добавочный класс, ключ.
const autoSpec = (word) => ({ key: "auto", code: null, name: tr(word) });
const specialSpec = ({ value, label, className }) => ({ key: `special-${value}`, code: value, name: tr(label), extra: className });
const recentSpec = (code) => ({ key: `recent-${code}`, code, name: `${tr("Недавний цвет")} ${code.toUpperCase()}`, extra: "is-recent" });

// Сколько «Недавних» влезает: ряд не длиннее двух строк по восемь, один путь занят образцом «Свой цвет».
const roomForRecent = (wanted, taken) => Math.max(0, Math.min(wanted, PLACES - (taken + 1)));

// Свободные клетки в конце последней строки образцов (по восемь в строке). От трёх «Палитра» встаёт в них, а не строкой ниже:
// пустых клеток в ряду не остаётся (палитры V1, слово владельца 11.12.2026). Встаёт по листу V1 (`data-tail`), прежняя мастерская как была.
const COLUMNS = 8;
const restOf = (count) => (COLUMNS - (count % COLUMNS)) % COLUMNS;
export const tailOf = (count) => {
  const rest = restOf(count);
  return rest >= 3 ? rest : 0;
};

// Одной-двух свободных клеток «Палитре» мало, а строкой ниже они остались бы дырой. Тогда недавних на одну-две меньше: свободных
// клеток три (или строка полная). Готовые образцы не трогаются: если дыру дают они сами, недавних столько, сколько есть.
export const recentsForTail = (taken, count) => {
  for (let k = count; k >= 0; k -= 1) {
    const rest = restOf(taken + k);
    if (rest === 0 || rest >= 3) return k;
  }
  return count;
};

function swatchButton(spec, { picked, label, ariaName, disabled, onPick }) {
  const { code, name, extra } = spec;
  const colour = normalizeHex(code);
  const lit = isPicked(picked, code);
  return h(
    "button",
    {
      key: spec.key,
      type: "button",
      className: joinClasses("ui-color-swatch", code == null && "is-auto", extra, lit && "is-active"),
      style: colour ? { background: colour } : undefined,
      "aria-label": ariaName ? ariaName(name) : `${label}: ${name}`,
      "aria-pressed": lit,
      title: name,
      disabled,
      onClick() {
        if (colour) rememberColor(code);
        onPick(code);
      },
    },
    lit && mark(Check),
  );
}

// Свой цвет из значения, где рядом с ним живут и коды образцов («dark», «white»): только запись с «#».
export const ownColourOf = (value) => (typeof value === "string" && value.startsWith("#") ? normalizeHex(value) : "");

// «Свой цвет»: метка с полем цвета; правки поля идут наружу не чаще раза за кадр.
// Той же меткой кончают ряды, где образцы — свои (фон кадра, краска машины): плитки остаются, палитра рядом.
// `wide` — строка «Палитра» со словом под рядом образцов (в быстром ряду): безымянная плитка-радуга палитрой не читалась (слово владельца 09.12.2026).
// `tail` — сколько свободных клеток в конце последней строки занимает строка «Палитра» (0 — своя строка). Слово «Свой цвет»
// отдельным узлом: в узкой строке лист прячет его, код цвета остаётся, полная подпись — в подсказке.
export function OwnColour({ label, value, lit, disabled, alpha, onAlphaChange, onChange, wide = false, tail = 0 }) {
  const { draft, input, commit, flush } = useFrameCoalescedChange(onChange);
  const shown = draft ?? normalizeHex(value);
  const named = lit && shown;
  const title = tr("Свой цвет");
  const field = h(ColorInput, {
    className: "ui-color-native",
    value: shown || "#ffffff",
    "aria-label": `${label}: ${tr("свой цвет")}`,
    disabled,
    alpha,
    onAlphaChange,
    onChange(event) {
      const settled = event.nativeEvent.type === "change";
      (settled ? commit : input)(event.target.value);
    },
    onBlur: flush,
  });
  if (wide) {
    return h(
      "label",
      {
        className: joinClasses("ui-color-swatch is-custom is-wide", lit && "is-active"),
        style: named || tail ? { ...(named ? { "--ui-own-colour": shown } : null), ...(tail ? { "--ui-own-tail": tail } : null) } : undefined,
        "data-tail": tail || undefined,
        title: named ? `${title} ${shown.toUpperCase()}` : tr("Палитра"),
      },
      field,
      h("i", { className: "ui-color-swatch-dot", "aria-hidden": "true" }),
      h("span", null, named ? [h("span", { key: "word", className: "ui-color-swatch-word" }, `${title} `), shown.toUpperCase()] : tr("Палитра")),
      lit && mark(Check),
    );
  }
  return h(
    "label",
    {
      className: joinClasses("ui-color-swatch is-custom", lit && "is-active"),
      style: named ? { background: shown } : undefined,
      title: named ? `${title} ${shown.toUpperCase()}` : title,
    },
    field,
    mark(lit ? Check : Plus),
  );
}

export default function ColorSwatches(props) {
  const own = withDefaults(props);
  const { label, value, onChange, disabled } = own;
  useTr();
  const stored = useRecentColors();
  const picked = value || null;

  const base = [...(own.auto ? [autoSpec(own.auto)] : []), ...own.colours.map((code) => ({ key: code, code, name: (own.names && own.names(code)) || code })), ...own.specials.map(specialSpec)];
  const fresh = stored.filter((code) => !base.some((spec) => isPicked(code, spec.code)));
  const room = Math.min(fresh.length, roomForRecent(own.recent, base.length));
  const recents = fresh.slice(0, workshopV1Enabled() ? recentsForTail(base.length, room) : room).map(recentSpec);
  const shown = [...base, ...recents];
  const lit = picked !== null && !shown.some((spec) => isPicked(picked, spec.code));

  const rootProps = { className: joinClasses("ui-color-swatches is-quick", own.className), role: "group", "aria-label": label, "aria-disabled": disabled || undefined };
  const env = { picked, label, ariaName: own.ariaName, disabled, onPick: onChange };
  const swatches = shown.map((spec) => swatchButton(spec, env));
  return h("div", rootProps, swatches, h(OwnColour, { label, value, lit, disabled, alpha: own.alpha, onAlphaChange: own.onAlphaChange, onChange, wide: true, tail: tailOf(shown.length) }));
}
