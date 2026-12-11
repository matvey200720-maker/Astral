/*
 * Часть внутри раскрытой строки V1 с глазом у заголовка (слово владельца 10.12.2026, альфа 154, п. 3: пара «Рамка полосок: Да / Нет»
 * — «выглядит кринжово»).
 *
 * Любое «показывать / не показывать» часть — глазом у её заголовка, а не сегментами (Да/Нет, Вкл/Выкл, «Убрать» третьим вариантом).
 * Включена — настройки части под заголовком; выключена — глаз перечёркнут, заголовок приглушён, настройки свёрнуты. Сегменты
 * остаются для настоящего выбора («Как в игре / Свой цвет»).
 */
import { useId, useRef } from "react";
import { useTr } from "../../../locales/ui.js";
import { V1Help } from "./V1Help.jsx";
import { V1RowEye } from "./V1Row.jsx";
import { useV1RequiredPlace } from "./required.js";
import "./v1.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");
const textOf = (value) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/**
 * Часть раскрытой строки: «Подложка полосок», «Рамка полосок».
 * - `title` (или `label`) — заголовок части; `note` — серым справа («2.0 px»); `help` — «?» в той же строке, перед глазом (п. 9).
 * - `hint` — пояснение под частью (видно и у скрытой: что будет в игре). Так же устроен `V1EyeField` у design-world
 *   (`label`, `note` под частью) — он переходник на эту часть.
 * - `visible` / `onVisibleChange(next)` — глаз у заголовка; без них часть без глаза, настройки видны всегда.
 * - `children` — настройки части; рисуются, только когда часть видна.
 * - `required` — `{ missing, label }`: часть — место обязательного выбора (п. 13): обводка, подпись и фокус по «Применить».
 */
export function V1Part({
  title: givenTitle,
  label,
  note = null,
  hint = null,
  visible,
  onVisibleChange,
  help,
  required,
  className = "",
  children,
}) {
  useTr();
  const title = givenTitle ?? label;
  const bodyId = useId();
  const partRef = useRef(null);
  const need = useV1RequiredPlace(
    required ? Boolean(required.missing) : undefined,
    partRef,
  );
  const eye = typeof visible === "boolean" && Boolean(onVisibleChange);
  const shown = !eye || visible;
  const name = textOf(title);
  const body =
    children !== undefined && children !== null && children !== false;
  return (
    <div
      ref={partRef}
      className={cx(
        "ui-v1-part",
        eye && !visible && "is-hidden",
        need.flagged && "is-required-missing",
        className,
      )}
      role="group"
      aria-label={name || undefined}
      data-v1-required={
        required ? (required.missing ? "missing" : "ok") : undefined
      }
    >
      <div className="ui-v1-part-head">
        <b title={name || undefined}>{title}</b>
        {note ? <em title={textOf(note) || undefined}>{note}</em> : null}
        <V1Help text={help} />
        {eye ? (
          <V1RowEye
            visible={visible}
            onChange={onVisibleChange}
            name={name}
            controls={shown && body ? bodyId : undefined}
          />
        ) : null}
      </div>
      {shown && body ? (
        <div className="ui-v1-part-body" id={bodyId}>
          {children}
        </div>
      ) : null}
      {need.flagged ? (
        <p className="ui-v1-required-note" role="alert">
          {required?.label || need.label}
        </p>
      ) : null}
      {hint ? <p className="ui-v1-field-note ui-v1-part-hint">{hint}</p> : null}
    </div>
  );
}
