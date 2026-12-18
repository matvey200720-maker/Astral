/*
 * Поле клавиши Astral ReShade: кнопка с текущей клавишей. Щелчок — «Нажмите
 * клавишу…» и захват следующего нажатия: Esc отменяет, Backspace и Delete
 * снимают назначение, остальное — новая клавиша (с Ctrl, Shift, Alt, если они
 * были зажаты). Сами модификаторы клавишей не считаются — поле ждёт основную.
 *
 * Поле только ловит нажатие и отдаёт `{ vk, ctrl, shift, alt }` (`null` —
 * снять). Запреты и предупреждения решает тот, кто поле поставил: ему видны
 * остальные клавиши (`astral-keys.js`), он и пишет причину под полем.
 *
 * Для чтения с экрана: кнопка называется «имя: клавиша», пока поле ждёт
 * нажатие, оно нажато (`aria-pressed`), подсказка и отказ — в `role="status"`.
 * Когда нажатие принято или отменено, фокус остаётся на кнопке.
 */

import { useEffect, useRef, useState } from "react";
import Kbd from "../../components/ui/Kbd.jsx";
import { tr, useTr } from "../../locales/ui.js";
import { MODIFIER_CODES, keyFromEvent, keyText } from "./key-codes.js";

export default function KeyCapture({
  value = null,
  onChange,
  label,
  disabled = false,
  className = "",
}) {
  useTr();
  const button = useRef(null);
  const [listening, setListening] = useState(false);
  const [unknown, setUnknown] = useState(false);

  useEffect(() => {
    if (!listening) return undefined;
    const finish = () => {
      setListening(false);
      setUnknown(false);
      requestAnimationFrame(() => button.current?.focus());
    };
    const onKey = (event) => {
      /* Пока поле ждёт, клавиша не должна ещё и действовать: Alt — меню окна, F5 — перезагрузка. */
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || MODIFIER_CODES.includes(event.code)) return;
      if (event.code === "Escape") {
        finish();
        return;
      }
      if (event.code === "Backspace" || event.code === "Delete") {
        onChange?.(null);
        finish();
        return;
      }
      const key = keyFromEvent(event);
      if (!key) {
        setUnknown(true);
        return;
      }
      onChange?.(key);
      finish();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, onChange]);

  const shown = value ? keyText(value) : "";
  const hint = unknown
    ? tr("Такой клавиши в списке нет")
    : listening
      ? tr("Esc — отмена, Backspace или Delete — снять назначение")
      : "";
  return (
    <span className={`astral-key-field${className ? ` ${className}` : ""}`}>
      <button
        ref={button}
        type="button"
        className="astral-key"
        disabled={disabled}
        aria-pressed={listening}
        aria-label={`${label}: ${shown || tr("не назначена")}`}
        data-listening={listening ? "true" : "false"}
        onClick={() => {
          setUnknown(false);
          setListening((on) => !on);
        }}
        onBlur={() => {
          setListening(false);
          setUnknown(false);
        }}
      >
        {listening ? (
          <span className="astral-key-wait">{tr("Нажмите клавишу…")}</span>
        ) : shown ? (
          <Kbd>{shown}</Kbd>
        ) : (
          <span className="astral-key-none">{tr("не назначена")}</span>
        )}
      </button>
      <span className="astral-key-hint" role="status" aria-live="polite">
        {hint}
      </span>
    </span>
  );
}
