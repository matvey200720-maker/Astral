import { memo, useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import { rng, seedOf } from "./snow-kit.js";

// Иней: ледяной узор по двум углам поверхности (верхний левый — сильнее, нижний правый — слабее: свет идёт слева сверху) и тонкая
// светлая кромка по рамке. Узор — папоротник из прямых штрихов, его форма меняется от `seed` (у соседних карточек он разный),
// ширина штриха одна на всё окно (1 px). Клики не ловит, раскладку не двигает; рамка и скругление берутся у хозяина.
const round1 = (value) => Math.round(value * 10) / 10;

/** Узор угла: путь в квадрате 0…48 от угла (0, 0) к диагонали. Три стебля, у каждого пары веточек, убывающих к концу. */
export function frostPath(seed = 1) {
  const rand = rng(seedOf(`frost:${seed}`));
  const stems = [
    { angle: 17 + rand() * 9, length: 26 + rand() * 8 },
    { angle: 43 + rand() * 6, length: 40 + rand() * 6 },
    { angle: 67 + rand() * 9, length: 26 + rand() * 8 },
  ];
  const parts = [];
  for (const stem of stems) {
    const rad = (stem.angle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    parts.push(`M0 0L${round1(dx * stem.length)} ${round1(dy * stem.length)}`);
    for (const at of [0.3, 0.5, 0.68, 0.84]) {
      const root = [dx * stem.length * at, dy * stem.length * at];
      const reach = stem.length * (1 - at) * (0.5 + rand() * 0.18);
      for (const side of [-1, 1]) {
        const away = rad + (side * 52 * Math.PI) / 180;
        parts.push(
          `M${round1(root[0])} ${round1(root[1])}l${round1(Math.cos(away) * reach)} ${round1(Math.sin(away) * reach)}`,
        );
      }
    }
  }
  return parts.join("");
}

// memo (perf-nav 09.12.2026): слой украшений перерисовывается на каждую правку страницы (`SeasonDecor` следит за DOM), а этот
// рисунок от неё не зависит — без memo каждый переход заново собирал сотни его узлов.
const Corner = memo(function Corner({ seed, place }) {
  const d = useMemo(() => frostPath(seed), [seed]);
  return (
    <svg
      className={`xw-frost-corner is-${place}`}
      viewBox="0 0 48 48"
      width="48"
      height="48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
    >
      <path d={d} />
    </svg>
  );
});

const PAIR = ["tl", "br"];

// Узоры по виду иня (владелец и ведущая 22.11): на карточках узор — в одном углу и не у каждой, примерно у каждой третьей, детерминированно
// по seed (у соседних разные); у крупных кадров и окон — в двух углах (у окон тише); у панелей с текстом — только кромка.
//   sparse — карточки: у трети один угол;  two — кадры, герой: два угла;  quiet — окна: два угла, тише;  rim — без узоров.
export const frostCorners = (variant, seed, corners = PAIR) => {
  if (variant === "rim") return [];
  if (variant === "sparse") {
    const h = seedOf(`frost:${seed}`);
    return h % 3 === 0 ? [h % 2 ? "tl" : "br"] : [];
  }
  return corners;
};

/** Слой иня: светлая кромка, мягкий свет в углах и узоры по виду `variant` (см. выше). `strong` — крупная поверхность. */
export function FrostLayer({
  seed = "frost",
  strong = false,
  variant = "two",
  corners = PAIR,
}) {
  const places = frostCorners(variant, seed, corners);
  return (
    <span
      className={`xw-frost is-${variant}${strong ? " is-strong" : ""}`}
      aria-hidden="true"
    >
      {places.map((place) => (
        <Corner seed={`${seed}:${place}`} place={place} key={place} />
      ))}
    </span>
  );
}

// Углы, где узор не ляжет на текст и органы (владелец 25.11: «иней не касается текста ни в одном окне»). Сначала привычные два
// (слева сверху и справа снизу), заняты — берутся два других; свободных нет — остаётся только светлая кромка.
const CORNER_ORDER = ["tl", "br", "tr", "bl"];
export const FROST_SPAN = 56; // сторона квадрата узора с запасом, точки

const cornerBox = (place, w, h) => ({
  x: place.endsWith("l") ? 0 : w - FROST_SPAN,
  y: place.startsWith("t") ? 0 : h - FROST_SPAN,
  w: FROST_SPAN,
  h: FROST_SPAN,
});
const touches = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Свободные углы поверхности `w`×`h` при занятых прямоугольниках `busy` (в её точках): не больше двух. */
export function freeCorners(w, h, busy) {
  return CORNER_ORDER.filter((place) => {
    const box = cornerBox(place, w, h);
    return !busy.some((rect) => touches(box, rect));
  }).slice(0, 2);
}

/** Прямоугольники подписей и органов хозяина в его точках (сами украшения не в счёт). */
function busyRects(host) {
  const base = host.getBoundingClientRect();
  const out = [];
  const push = (r) => {
    if (r.width > 0 && r.height > 0)
      out.push({
        x: r.left - base.left,
        y: r.top - base.top,
        w: r.width,
        h: r.height,
      });
  };
  const walker = document.createTreeWalker(host, 4 /* SHOW_TEXT */);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    if (node.parentElement?.closest('[aria-hidden="true"]')) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects?.() || []) push(rect);
  }
  for (const node of host.querySelectorAll(
    "button, a, input, select, textarea",
  ))
    push(node.getBoundingClientRect());
  return out;
}

function useFreeCorners(host, active) {
  const [corners, setCorners] = useState(active ? [] : PAIR);
  useLayoutEffect(() => {
    if (!active || !host) return undefined;
    let timer = 0;
    const measure = () => {
      timer = 0;
      const next = freeCorners(
        host.offsetWidth,
        host.offsetHeight,
        busyRects(host),
      );
      setCorners((prev) => (prev.join() === next.join() ? prev : next));
    };
    const queue = () => {
      if (!timer) timer = window.setTimeout(measure, 200);
    };
    measure();
    const mutations = new MutationObserver(queue);
    mutations.observe(host, { childList: true, subtree: true });
    const sizes =
      typeof ResizeObserver === "function" ? new ResizeObserver(queue) : null;
    sizes?.observe(host);
    return () => {
      window.clearTimeout(timer);
      mutations.disconnect();
      sizes?.disconnect();
    };
  }, [host, active]);
  return corners;
}

/** Иней внутри `host` порталом. `avoid` — узоры только в тех углах, где нет подписей и органов (окна и панели). */
export default function Frost({
  host,
  seed = "frost",
  strong = false,
  variant = "two",
  avoid = false,
}) {
  useAnchored(host);
  const corners = useFreeCorners(host, avoid);
  if (!host) return null;
  return createPortal(
    <FrostLayer
      seed={seed}
      strong={strong}
      variant={variant}
      corners={avoid ? corners : PAIR}
    />,
    host,
  );
}
