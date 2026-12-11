/*
 * Место обязательного выбора (п. 13 альфы 154, «не настроил — покажи где»): обёртка поля, которое нельзя оставить пустым
 * («на какие стволы: Все / Выбранные»). Внутри строки с `required` — место, куда «Применить» ставит фокус, обводку и подпись;
 * вне строки — объявляет себя само. Устройство — `required.js`.
 */
import { useRef } from "react";
import { useTr } from "../../../locales/ui.js";
import { useV1RequiredPlace } from "./required.js";
import "./v1.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");

/**
 * - `missing` — выбор пуст; `label` — подпись у места («Выберите стволы»), по умолчанию — подпись строки или «Нужно выбрать».
 * - `children` — само поле.
 */
export function V1Required({ missing, label, className = "", children }) {
  useTr();
  const ref = useRef(null);
  const need = useV1RequiredPlace(Boolean(missing), ref);
  return (
    <div
      ref={ref}
      className={cx("ui-v1-required", need.flagged && "is-flagged", className)}
      data-v1-required={missing ? "missing" : "ok"}
    >
      {children}
      {need.flagged ? (
        <p className="ui-v1-required-note" role="alert">
          {label || need.label}
        </p>
      ) : null}
    </div>
  );
}
