/*
 * Общие мелочи вкладок большой карты в виде V1: запись проекта теми же путями, что у прежних панелей, и небольшие органы, которые
 * повторяются в строках (выбор из двух названных исходов, цвет с готовыми образцами, подсказка).
 *
 * Проект правим только через `k.onSection(часть, подпись, ключ)` и `k.apply(проект, подпись, ключ)` (одна запись истории, одинаковый
 * ключ подряд сливается в один шаг отмены) — те же вызовы, что у прежней панели; новых полей проекта нет.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ColorField from "../../../ui/ColorField.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import { Swatches } from "../world-map-panel-parts.jsx";

/** Правка части `base` теми же словами, что у `MapPanel.jsx`: (патч, подпись, ключ) → запись проекта. */
export function useBasePatch(k) {
  const { config, onSection } = k;
  return useMemo(
    () => (patch, label, prop) =>
      onSection({ base: { ...config.base, ...patch } }, label, prop),
    [config.base, onSection],
  );
}

/** Подсказка серым под органом. */
export function Hint({ children }) {
  return <p className="ui-v1-field-note">{children}</p>;
}

/**
 * Два названных исхода вместо «Да / Нет» (ведущая по замечанию владельца к альфе 154: пар «Да / Нет» в HUD не остаётся).
 * `options` — `[[true | false, подпись], …]` в порядке показа.
 */
export function Pair({ label, value, onChange, options }) {
  return (
    <div className="lmv1-yesno">
      <span title={typeof label === "string" ? label : undefined}>{label}</span>
      <SegmentedControl
        size="sm"
        label={label}
        value={value ? "on" : "off"}
        onChange={(next) => onChange(next === "on")}
        options={options.map(([on, text]) => ({
          value: on ? "on" : "off",
          label: text,
        }))}
      />
    </div>
  );
}

/** Цвет проекта: образец, готовые цвета, «Свой». Пустое значение показывается запасным цветом. */
export function ColourV1({ label, value, fallback = "#000000", onChange }) {
  return (
    <ColorField
      label={label}
      ariaLabel={label}
      value={value || fallback}
      editable
      onChange={onChange}
    />
  );
}

/** Готовые цвета кисти и фигур: тот же ряд, что в прежней панели карты (`Swatches`). */
export function SwatchesV1({ label, value, onChange }) {
  return <Swatches label={label} value={value} onChange={onChange} />;
}

export {
  baseDefaults,
  baseDiffers,
  factoryMap,
  sameValue,
} from "./base-utils.js";

/**
 * Какая строка открыта, когда у строк есть свой инструмент кадра (значки, табло, метки): строка и инструмент идут вместе.
 * `rowTool` — строка → инструмент, который её обслуживает; `toolRow` — инструмент → строка, которую надо раскрыть.
 * Открыть строку — выбрать её инструмент; смена инструмента снаружи (клавиша, «Открыть набор») раскрывает свою строку.
 */
export function useRowTool({ tool, chooseTool, rowTool, toolRow, firstRow }) {
  const [open, setOpen] = useState(toolRow[tool] ?? firstRow);
  const seen = useRef(tool);
  useEffect(() => {
    if (seen.current === tool) return;
    seen.current = tool;
    const row = toolRow[tool];
    if (row) setOpen(row);
  }, [tool, toolRow]);
  const onOpenChange = useCallback(
    (id) => {
      setOpen(id);
      const wanted = id ? rowTool[id] : undefined;
      if (wanted && wanted !== tool) {
        /* Смену инструмента мы вызвали сами: она не должна раскрыть «свою» строку инструмента вместо той, по которой щёлкнули
           (иначе «Подписи зон» после «Моих значков» не раскрывались: открывались «Подписи на карте»). */
        seen.current = wanted;
        chooseTool(wanted);
      }
    },
    [rowTool, tool, chooseTool],
  );
  return [open, onOpenChange, setOpen];
}
