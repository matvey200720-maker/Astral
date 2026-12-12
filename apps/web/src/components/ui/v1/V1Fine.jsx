/*
 * «Тонкая настройка» внутри раскрытой строки V1 (круг 2, правка 3): все мелкие пункты объекта, что есть в приложении сейчас (ржавчина,
 * грязь, износ, свечение, высота линии, ширина, яркость…). Ничего не вырезается — блок только сворачивается. И `V1Field` — подпись органа
 * со значением справа в одну строку.
 */
import { useId, useState } from "react";
import { tr, useTr } from "../../../locales/ui.js";
import { CaretDown } from "../icons.jsx";
import { useManualShut } from "./fold.js";
import "./v1.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");
const textOf = (value) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/**
 * Сворачиваемый блок.
 * - `title` — по умолчанию «Тонкая настройка»; `count` — число пунктов в плашке.
 * - `open` / `onOpenChange` — управляемо; без них — `defaultOpen` (свёрнут).
 * - `columns`: 1 или 2 — ползунки в две колонки, как у Мегамолла.
 */
export function V1Fine({
  title,
  count = null,
  open,
  defaultOpen = false,
  onOpenChange,
  columns = 1,
  className = "",
  children,
}) {
  useTr();
  const [own, setOwn] = useState(defaultOpen);
  /* Повторный щелчок сворачивает блок и тогда, когда родитель держит его открытым и закрытие не принял (`fold.js`). */
  const [shown, setShut] = useManualShut(open !== undefined ? open : own);
  const bodyId = useId();
  const text = title ?? tr("Тонкая настройка");
  const flip = () => {
    const next = !shown;
    if (next && (open !== undefined ? open : own)) setShut(false);
    else {
      if (open === undefined) setOwn(next);
      if (!next) setShut(true);
    }
    onOpenChange?.(next);
  };
  return (
    <div className={cx("ui-v1-fine", shown && "is-open", className)}>
      <button
        type="button"
        className="ui-v1-fine-row"
        aria-expanded={shown}
        aria-controls={shown ? bodyId : undefined}
        onClick={flip}
        title={textOf(text) || undefined}
      >
        <CaretDown className="ui-v1-fine-caret" aria-hidden="true" />
        <b>{text}</b>
        {count !== null && count !== undefined ? (
          <span className="ui-v1-fine-count">{count}</span>
        ) : null}
      </button>
      {shown ? (
        <div
          className={cx("ui-v1-fine-body", columns === 2 && "is-two")}
          id={bodyId}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Подпись органа: `label` слева, `value` справа («8 px», «#72CC72»), орган под ними (`children`). `wide` — во всю ширину в двух колонках.
 */
export function V1Field({
  label = null,
  value = null,
  note = null,
  wide = false,
  className = "",
  children,
}) {
  return (
    <div className={cx("ui-v1-field", wide && "is-wide", className)}>
      {label || value !== null ? (
        <div className="ui-v1-field-head">
          {label ? (
            <span title={textOf(label) || undefined}>{label}</span>
          ) : null}
          {value !== null && value !== undefined ? <b>{value}</b> : null}
        </div>
      ) : null}
      {children}
      {note ? <p className="ui-v1-field-note">{note}</p> : null}
    </div>
  );
}
