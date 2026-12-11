/*
 * Тонкая обводка выбранного объекта на кадре (правка 2 владельца к V1, 10.12.2026): только где без неё непонятно, что выбрано.
 * Рисуется, лишь когда редактор включил её сам (`<EditorShell selection="outline">`): при `"none"` и в прежней мастерской — ничего.
 * Без подъёма, свечения и ручек: волосок и, если нужно, подпись над ним.
 */
import { useStageSelection } from "./stage-selection.js";
import "./v1.css";

const unit = (value) => (typeof value === "number" ? `${value}px` : value);

/**
 * `box`: `{ left, top, width, height }` — числа (px) или строки CSS (`"12%"`) относительно ближайшего `position: relative` кадра.
 * `label` — подпись над обводкой («Полоса HP»), необязательна.
 */
export function V1StageOutline({ box, label = null, className = "" }) {
  const look = useStageSelection();
  if (!look.outline || look.legacy || !box) return null;
  const style = {
    left: unit(box.left),
    top: unit(box.top),
    width: unit(box.width),
    height: unit(box.height),
  };
  return (
    <span
      className={["ui-v1-stage-outline", className].filter(Boolean).join(" ")}
      style={style}
      aria-hidden="true"
    >
      {label ? (
        <span className="ui-v1-stage-outline-label">{label}</span>
      ) : null}
    </span>
  );
}
