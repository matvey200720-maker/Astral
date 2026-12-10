import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import { seedOf, snowCapShape } from "./snow-kit.js";

// Снег на верхней кромке карточки. `host` — карточка: position: relative, содержимое не режется (снег торчит над кромкой).
// `outline` — потомок карточки, чьи скругления и ширина задают контур (у карточки главной это кадр, у карточки каталога —
// сама карточка). Путь строится под ТОЧНУЮ ширину и радиус (с 14.11 без шага в 4 px: по бокам не остаётся зазора) и
// пересчитывается при смене ширины; svg ложится в карточку порталом, так что ни одного лишнего узла вокруг неё нет.
// Зазор слева и справа до соседней карточки той же строки (до кромки её рамки), px; нет соседа — бесконечность.
// Сосед — ближайший брат узла по DOM, который стоит с ним в одной строке (общая высота не меньше трети).
const MIN_AIR = 8;
const gapTo = (host, neighbour, side) => {
  if (!neighbour || neighbour.nodeType !== 1) return Infinity;
  const a = host.getBoundingClientRect();
  const b = neighbour.getBoundingClientRect();
  if (!b.width || !b.height) return Infinity;
  const shared = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (shared < Math.min(a.height, b.height) / 3) return Infinity;
  return side === "left" ? a.left - b.right : b.left - a.right;
};

// Во сколько раз сжать боковой вылет шапки: каждая из двух шапок на стыке занимает не больше половины зазора за вычетом
// воздуха между ними (MIN_AIR); одинокая карточка (или край ряда) снег не сжимает.
const squeezeOf = (gap, thickness) =>
  Number.isFinite(gap)
    ? Math.min(1, Math.max(0, (gap - MIN_AIR) / 2 / (thickness * 0.95)))
    : 1;

// Свободное место над карточкой: зазор до ближайшего брата выше, который перекрывает её по горизонтали (карточка предыдущего ряда
// той же сетки). Шапка поднимается над кромкой до полутора своих толщин и не должна налезать на соседа сверху: в плотной сетке
// она становится тоньше. Просматриваем не больше 16 предыдущих узлов: в сетке их столько, сколько колонок, и ещё ряд.
// Прижатая к верху своей обёртки карточка смотрит и на соседей обёртки: подпись раздела часто стоит там, а не рядом с карточкой.
export const clearanceAbove = (host) => {
  const a = host.getBoundingClientRect();
  let best = Infinity;
  let from = host;
  for (let level = 0; from && level < 3; level += 1) {
    let node = from.previousElementSibling;
    for (let seen = 0; node && seen < 16; seen += 1) {
      const b = node.getBoundingClientRect();
      const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      if (
        b.width &&
        b.height &&
        across > a.width * 0.4 &&
        a.top - b.bottom >= -1
      )
        best = Math.min(best, a.top - b.bottom);
      node = node.previousElementSibling;
    }
    const wrap = from.parentElement;
    if (Number.isFinite(best) || !wrap) break;
    if (a.top - wrap.getBoundingClientRect().top > 4) break;
    from = wrap;
  }
  return best;
};
const thinFor = (clearance, thickness) =>
  Number.isFinite(clearance)
    ? Math.min(thickness, Math.max(5, (clearance - 4) / 1.55))
    : thickness;

// Хозяин режет своё содержимое (overflow не visible): шапка снаружи кромки была бы обрезана, поэтому снег ложится внутри, полосой вдоль
// верхней кромки (`lip` в `snowCapShape`). Скругление хозяина режет его края само.
const CLIPS = ["hidden", "clip", "auto", "scroll"];
const clips = (host) => {
  const style = getComputedStyle(host);
  return CLIPS.includes(style.overflowX) || CLIPS.includes(style.overflowY);
};

const read = (host, outlineSelector, thickness) => {
  const outline =
    (outlineSelector && host.querySelector(outlineSelector)) || host;
  const radius =
    parseFloat(getComputedStyle(outline).borderTopLeftRadius) || 16;
  const same = outline === host;
  const lip = clips(host);
  const width = Math.round(outline.offsetWidth);
  return {
    w: width,
    r: Math.min(radius, width / 2),
    left: same ? 0 : outline.offsetLeft,
    top: same ? 0 : outline.offsetTop,
    lip,
    t: lip
      ? Math.min(thickness, 9)
      : Math.round(thinFor(clearanceAbove(host), thickness) * 2) / 2,
    kl: squeezeOf(gapTo(host, host.previousElementSibling, "left"), thickness),
    kr: squeezeOf(gapTo(host, host.nextElementSibling, "right"), thickness),
  };
};

export default function SnowCap({
  host,
  seed = "card",
  outline = "",
  thickness = 10.5,
  ice = true,
}) {
  const [box, setBox] = useState(null);
  useAnchored(host);

  useLayoutEffect(() => {
    if (!host) return undefined;
    const measure = () => {
      const next = read(host, outline, thickness);
      setBox((prev) =>
        prev &&
        prev.w === next.w &&
        prev.r === next.r &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.t === next.t &&
        prev.lip === next.lip &&
        prev.kl === next.kl &&
        prev.kr === next.kr
          ? prev
          : next,
      );
    };
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const watcher = new ResizeObserver(measure);
    watcher.observe(host);
    // зазор до соседа меняется и тогда, когда сам узел не менял размер (сосед пришёл, ушёл, ряд перестроился)
    if (host.parentElement) watcher.observe(host.parentElement);
    return () => watcher.disconnect();
  }, [host, outline, thickness]);

  if (!host || !box || box.w <= 24) return null;
  const shape = snowCapShape({
    w: box.w,
    r: box.r,
    seed: seedOf(seed),
    // толщина гуляет: у соседних карточек снег лежит не одинаково (±22 % по id)
    t: box.lip ? box.t : box.t * (0.78 + 0.44 * ((seedOf(seed) % 997) / 997)),
    kl: box.kl,
    kr: box.kr,
    ice,
    lip: box.lip,
  });
  return createPortal(
    <svg
      className={`xmas-snowcap${shape.lip ? " is-lip" : ""}`}
      width={shape.width}
      height={shape.height}
      viewBox={`-1 ${-shape.pad} ${shape.width} ${shape.height}`}
      style={{ left: box.left - 1, top: box.top - shape.pad }}
      aria-hidden="true"
    >
      <path
        d={shape.body}
        fill={shape.lip ? "url(#xs-lip)" : "url(#xs-snow)"}
      />
      <path
        d={shape.shade}
        fill={shape.lip ? "rgba(120,150,205,.3)" : "rgba(96,128,184,.34)"}
      />
      <path
        d={shape.rim}
        fill="none"
        stroke="#fff"
        strokeWidth="1"
        opacity=".75"
      />
      {shape.icicles.map((c) => (
        <g key={c.x}>
          <path
            d={`M${c.x - c.w / 2} ${c.y}Q${c.x - c.w * 0.32} ${c.y + c.len * 0.62} ${c.x + c.lean} ${c.y + c.len}Q${c.x + c.w * 0.32} ${c.y + c.len * 0.62} ${c.x + c.w / 2} ${c.y}Z`}
            fill="url(#xs-ice)"
          />
          <path
            d={`M${c.x - c.w * 0.18} ${c.y + 0.8}L${c.x + c.lean * 0.45 - c.w * 0.08} ${c.y + c.len * 0.72}`}
            fill="none"
            stroke="#fff"
            strokeOpacity=".7"
            strokeWidth=".7"
            strokeLinecap="round"
          />
        </g>
      ))}
      {shape.sparks.map((spark) => (
        <circle
          cx={spark.cx}
          cy={spark.cy}
          r={spark.r}
          fill="#fff"
          key={`${spark.cx}:${spark.cy}`}
        />
      ))}
    </svg>,
    host,
  );
}
