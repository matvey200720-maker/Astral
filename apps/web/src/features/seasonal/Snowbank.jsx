import { memo, useId, useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import { measureCap } from "./cap-box.js";
import { reliefOf } from "./relief.js";
import { capShape, snowPlan } from "./snow-cap-shape.js";
import { seedOf } from "./snow-kit.js";

// Снег на кромке карточки (владелец 26.11: «закруглённость по бокам не вверх, а спадает вниз, как на сайте»): один пласт по
// настоящему контуру блока — нижний край идёт по кромке вместе с дугами углов, на углу снег сползает по дуге и сходит на нет,
// вверх концы не загибаются и вбок за блок не выходят. Форму строит `snow-cap-shape.js` (та же, что на сайте); градиенты
// `xs-cap-*` и `xs-ice` — в `SeasonSprite.jsx`. Раскладку хозяина не трогает: абсолютный слой поверх, мимо мыши.
//
// Панели с текстом у верхней кромки (настройки, «Загрузки», профиль, ReShade) — `lip`: свисы заходят на лицо всего на несколько
// точек, сосулек нет. Панель с `overflow: hidden` обрезала бы снег, поэтому её шапка живёт у родителя (`anchor` — сама панель).

// толщина из записи цели (7–12) в толщину пласта в точках; 27.11: 1,8 вместо 1,2 — шапка читалась белой обводкой, а у прежнего
// растра v4 был объём (кромка поднималась на 4–15 точек и толщина гуляла вдоль всей длины)
const DEPTH = 1.8;
const MAX_RISE = 22;
// ниже этого блок — кнопка или плашка: шапка на части кромки; у карточек, панелей и окон — на весь верх
const LOW_BLOCK = 60;

const edgeOf = (host, outline, anchor) =>
  anchor || (outline && host.querySelector(outline)) || host;
const sameBox = (a, b) =>
  Boolean(a) && Object.keys(b).every((key) => a[key] === b[key]);

// Тень на карточке (только там, где снег толще кромки), свисы, тело с холодной тенью в толще и светом по верху, сосульки,
// блёстки. `xw-cap-base` не рисуется — это сама линия прилегания, по ней сторож окна меряет «лежит по контуру».
// memo (perf-nav 09.12.2026): слой украшений перерисовывается на каждую правку страницы (`SeasonDecor` следит за DOM), а этот
// рисунок от неё не зависит — без memo каждый переход заново собирал сотни его узлов.
const Drawing = memo(function Drawing({ shape, relief }) {
  return (
    <>
      {relief && (
        <defs>
          <pattern
            id={`${relief.id}b`}
            patternUnits="userSpaceOnUse"
            x={relief.bodyShift}
            y={-shape.pad - 4}
            width={relief.width}
            height={relief.bodyHeight}
          >
            <image
              href={relief.body}
              width={relief.width}
              height={relief.bodyHeight}
              preserveAspectRatio="none"
            />
          </pattern>
          <pattern
            id={`${relief.id}u`}
            patternUnits="userSpaceOnUse"
            x={relief.underShift}
            y={-10}
            width={relief.width}
            height={relief.underHeight}
          >
            <image
              href={relief.under}
              width={relief.width}
              height={relief.underHeight}
              preserveAspectRatio="none"
            />
          </pattern>
        </defs>
      )}
      {shape.patches.map((patch) => (
        <g key={patch.from}>
          <path className="xw-cap-base" d={patch.base} />
          <path className="xw-cap-contact" d={patch.contact} />
        </g>
      ))}
      {shape.lobes.map((lobe) => (
        <g key={lobe.x}>
          <path className="xw-cap-drop" d={lobe.d} />
          <path d={lobe.d} fill="url(#xs-cap-lobe)" />
          {relief && (
            <path
              className="xw-cap-relief is-lobe"
              d={lobe.d}
              fill={`url(#${relief.id}b)`}
            />
          )}
          <path className="xw-cap-shine" d={lobe.shine} />
        </g>
      ))}
      {shape.patches.map((patch) => (
        <g key={patch.from}>
          <path
            className="xw-cap-body"
            d={patch.body}
            fill="url(#xs-cap-snow)"
          />
          {relief && (
            <path
              className="xw-cap-relief"
              d={patch.body}
              fill={`url(#${relief.id}b)`}
            />
          )}
          {relief ? (
            <path
              className="xw-cap-under"
              d={patch.shade}
              fill={`url(#${relief.id}u)`}
            />
          ) : (
            <path className="xw-cap-shade" d={patch.shade} />
          )}
        </g>
      ))}
      {shape.icicles.map((ice) => (
        <g key={ice.x} className="xw-cap-ice">
          <path d={ice.d} fill="url(#xs-ice)" />
          <path className="xw-cap-shine" d={ice.shine} />
        </g>
      ))}
      {shape.sparks.map((spark) => (
        <circle
          key={`${spark.x}:${spark.y}`}
          className="xw-cap-spark"
          cx={spark.x}
          cy={spark.y}
          r={spark.r}
        />
      ))}
    </>
  );
});

export default function Snowbank({
  host,
  seed = "card",
  outline = "",
  thickness = 11,
  ice = true,
  sink = false,
  lip = 0,
  hang,
  place = "",
  anchor = null,
  whole = false,
}) {
  const mark = useId();
  const [box, setBox] = useState(null);
  useAnchored(host);
  useLayoutEffect(() => {
    if (!host) return undefined;
    const edge = edgeOf(host, outline, anchor);
    const measure = () => {
      const next = measureCap(host, edgeOf(host, outline, anchor));
      setBox((prev) => (sameBox(prev, next) ? prev : next));
    };
    measure();
    const before = edge.getAttribute("data-xw-edge") || "";
    edge.setAttribute("data-xw-edge", `${before} ${mark}`.trim());
    const unmark = () => {
      const rest = (edge.getAttribute("data-xw-edge") || "")
        .split(" ")
        .filter((name) => name && name !== mark);
      if (rest.length) edge.setAttribute("data-xw-edge", rest.join(" "));
      else edge.removeAttribute("data-xw-edge");
    };
    if (typeof ResizeObserver !== "function") return unmark;
    const watcher = new ResizeObserver(measure);
    watcher.observe(host);
    if (host.parentElement) watcher.observe(host.parentElement);
    if (edge !== host) watcher.observe(edge);
    return () => {
      watcher.disconnect();
      unmark();
    };
  }, [host, outline, anchor, mark]);

  const { w = 0, h = 0, rl = 0, rr = 0, cap = 0, room = 60 } = box || {};
  const shape = useMemo(() => {
    if (w <= 24) return null;
    const plan = snowPlan({
      // `sink`: над блоком мало места (галерея под панелью кнопок) — невысокий пласт с запасом на свисы в пустое поле блока
      room: sink ? Math.max(room, 10) : room,
      place,
      depth: thickness * DEPTH,
      maxUp: Math.min(MAX_RISE, cap || MAX_RISE),
      hang: hang ?? (lip ? 3 : ice ? 7 : 4),
      ice: ice && !lip,
    });
    return (
      plan &&
      capShape({
        w,
        rl,
        rr,
        seed: String(seed),
        part: !whole && h > 0 && h < LOW_BLOCK,
        ...plan,
      })
    );
  }, [
    w,
    h,
    rl,
    rr,
    cap,
    room,
    sink,
    place,
    thickness,
    hang,
    lip,
    ice,
    seed,
    whole,
  ]);
  const relief = useMemo(
    () =>
      shape && {
        ...reliefOf(seedOf(String(seed))),
        id: `xr${mark.replace(/\W/g, "")}`,
      },
    [shape, seed, mark],
  );
  if (!host || !shape) return null;

  return createPortal(
    <div
      className={`xw-bank${lip ? " is-panel" : ""}`}
      data-xw-for={mark}
      style={{
        left: box.left,
        top: box.top - shape.pad,
        width: box.w,
        height: shape.height,
      }}
      aria-hidden="true"
    >
      <svg
        width={box.w}
        height={shape.height}
        viewBox={`0 ${-shape.pad} ${box.w} ${shape.height}`}
        focusable="false"
      >
        <Drawing shape={shape} relief={relief} />
      </svg>
    </div>,
    host,
  );
}
