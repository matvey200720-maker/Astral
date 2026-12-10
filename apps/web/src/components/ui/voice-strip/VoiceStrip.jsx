import { useEffect, useMemo, useRef } from "react";
import { tr, useTr } from "../../../locales/ui.js";

/*
 * Полоска голоса — единственный вид звука в Astral (владелец, 05.12.2026: «так как это выглядит лучше»). Тот же рисунок, что у
 * обложки звукового мода (`@modovik/weapon-sound-pack`, `waveformPng`): 64 столбика по громкости, тихие — точками, громкие —
 * скруглёнными столбиками. Нажал на полоску — звук играет тут же, без окна поверх страницы; пока играет, сыгранная часть светлая,
 * остальное приглушено; второе нажатие — пауза, третье — дальше с того же места. Чем играть, решает владелец полоски (`onToggle`):
 * звук по адресу (`SoundStrip.jsx`) или буфер мастерской (`WaveformPlayer.jsx`).
 *
 * Лёгкость (полоска стоит на десятках карточек сетки):
 *  • весь рисунок — один `<path>` на слой (столбик — отрезок с круглыми концами, точка — отрезок нулевой длины), слоёв два: весь
 *    рисунок и он же сыгранный, срезанный `clip-path` по `--voice-progress`;
 *  • толщина столбика — от ширины самой полоски (`cqi`), отрезки рисуются без растяжения штриха: на любой ширине столбик круглый;
 *  • путь считается один раз на набор пиков (`useMemo`), ход звука пишется одной переменной CSS в стиль корня и только у играющей
 *    полоски — React на кадрах не перерисовывается.
 */

export const STRIP_BARS = 64;

// Рамка рисунка: столбик — единица ширины, высота — сотня; середина — 50, громкий столбик доходит до 10 и 90.
const MID = 50;
const REACH = 40;
const FRAME = { viewBox: `0 0 ${STRIP_BARS} 100`, preserveAspectRatio: "none" };

const round = (value) => Math.round(value * 100) / 100;

/** Путь всей полоски по пикам 0…1: по отрезку на столбик; тихий столбик — отрезок нулевой длины, круглые концы рисуют точку. */
export function stripPath(peaks) {
  const parts = [];
  for (let at = 0; at < STRIP_BARS; at += 1) {
    const peak = Number(peaks?.[at]);
    const half = round(Number.isFinite(peak) ? Math.min(1, Math.max(0, peak)) * REACH : 0);
    parts.push(`M${at + 0.5} ${round(MID - half)}V${round(MID + half)}`);
  }
  return parts.join("");
}

const EMPTY_PATH = stripPath(null);

const PROGRESS = "--voice-progress";

// Доля сыгранного по часам звука (`duration`, `currentTime`, как у <audio>); длина неизвестна — ничего.
const shareOf = (clock) => (clock && clock.duration > 0 ? Math.min(1, Math.max(0, clock.currentTime / clock.duration)) : null);

/*
 * Ход звука — в стиль корня. Играет — каждый кадр, пока полоска на экране; пауза — одна запись с того места, где встал; в покое —
 * ноль. Кадров анимации у остальных полосок нет.
 */
function followProgress(node, state, clockOf) {
  if (!node) return undefined;
  const paint = (value) => node.style.setProperty(PROGRESS, String(value));
  if (state === "idle") {
    paint(0);
    return undefined;
  }
  const once = () => {
    const share = shareOf(clockOf?.());
    if (share !== null) paint(share);
  };
  once();
  if (state !== "playing" || typeof requestAnimationFrame !== "function") return undefined;
  const cursor = { frame: 0 };
  const next = () => {
    cursor.frame = requestAnimationFrame(() => {
      once();
      next();
    });
  };
  next();
  return () => cancelAnimationFrame(cursor.frame);
}

/**
 * Полоска голоса.
 *
 * @param {object} props
 * @param {number[]|null} props.peaks громкость 64 столбиков 0…1; нет — ряд точек (звук ещё читается)
 * @param {"idle"|"playing"|"paused"} props.state
 * @param {() => ({duration:number,currentTime:number}|null)} [props.clockOf] часы играющего звука
 * @param {() => void} props.onToggle нажатие: играть, пауза, дальше
 * @param {string} [props.label] имя звука для подписи кнопки
 * @param {"stage"|"row"|"card"} [props.size] где стоит: большой кадр, строка списка, карточка
 * @param {string} [props.className]
 * @param {boolean} [props.disabled]
 * @param {string} [props.title] подсказка (по умолчанию — подпись кнопки)
 */
export default function VoiceStrip({ peaks, state = "idle", clockOf, onToggle, label = "", size = "row", className = "", disabled = false, nested = false, title, stripRef, lead = null, children }) {
  useTr();
  const ownRef = useRef(null);
  const rootRef = stripRef || ownRef;
  const path = useMemo(() => (peaks ? stripPath(peaks) : EMPTY_PATH), [peaks]);
  useEffect(() => followProgress(rootRef.current, state, clockOf), [rootRef, state, clockOf]);
  const verb = state === "playing" ? tr("Пауза") : tr("Слушать");
  const caption = label ? `${verb}: ${label}` : verb;
  const press = (event) => {
    /* Полоска на карточке: нажатие играет звук, а не открывает карточку под ней. */
    event.stopPropagation();
    event.preventDefault();
    if (!disabled) onToggle?.();
  };
  const common = {
    ref: rootRef,
    className: `voice-strip${className ? ` ${className}` : ""}`,
    "data-size": size,
    "data-state": state,
    "data-empty": peaks ? undefined : "",
    "aria-pressed": state === "playing",
    "aria-label": caption,
    title: title ?? caption,
    onClick: press,
  };
  const art = (
    <span className="voice-strip-art" aria-hidden="true">
      <svg className="voice-strip-wave" {...FRAME} focusable="false">
        <path d={path} />
      </svg>
      <svg className="voice-strip-played" {...FRAME} focusable="false">
        <path d={path} />
      </svg>
    </span>
  );
  /* Внутри другой кнопки (плитка каталога — сама кнопка) вложенная <button> недопустима: там полоска — элемент с ролью кнопки. */
  if (nested)
    return (
      <span
        {...common}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") press(event);
        }}
      >
        {lead}
        {art}
        {children}
      </span>
    );
  return (
    <button {...common} type="button" disabled={disabled}>
      {lead}
      {art}
      {children}
    </button>
  );
}
