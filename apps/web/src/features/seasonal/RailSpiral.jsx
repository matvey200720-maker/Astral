import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import { Led, useGarlandLife } from "./Garland.jsx";
import { spiralShape } from "./snow-kit.js";

// Гирлянда вдоль левой рейки, обвивающая разделительную линию между кнопками и страницей. Слои снизу вверх: задние дуги и задние
// лампочки (тусклые) → сама линия («стержень», на который намотан провод) → тени передних дуг → передние дуги и лампочки. Свечение
// разложено на три слоя по цветам, мерцает так же редкими вспышками, как гирлянда под шапкой. Мышь пропускает, раскладку не двигает.
const HALF = 16; // половина ширины рисунка: радиус витка плюс лампочка и свечение
const BOTTOM_GAP = 26; // нить кончается над сугробом у подножия рейки: снег на гирлянды не кладём

function useSize(host) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!host) return undefined;
    const measure = () => {
      const next = {
        w: Math.round(host.offsetWidth),
        h: Math.round(host.offsetHeight),
      };
      setSize((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const watcher = new ResizeObserver(measure);
    watcher.observe(host);
    return () => watcher.disconnect();
  }, [host]);
  return size;
}

const glowLayers = (glows, side) =>
  glows.map((circles, tone) => (
    <g className={`xg-glow xg-glow${tone} is-${side}`} key={`${side}${tone}`}>
      {circles.map((circle) => (
        <circle
          cx={circle.cx}
          cy={circle.cy}
          r={circle.r}
          fill={`url(#xg-g${circle.tone})`}
          key={`${circle.cx}:${circle.cy}`}
        />
      ))}
    </g>
  ));

const bulbsOf = (bulbs, behind) =>
  bulbs
    .filter((bulb) => bulb.behind === behind)
    .map((bulb) => (
      <g
        className="xw-spiral-bulb"
        transform={`translate(${bulb.x} ${bulb.y}) rotate(${bulb.angle})`}
        key={`${bulb.x}:${bulb.y}`}
      >
        <Led tone={bulb.tone} radius={bulb.radius} stem={bulb.stem} />
      </g>
    ));

// memo (perf-nav 09.12.2026): слой украшений перерисовывается на каждую правку страницы (`SeasonDecor` следит за DOM), а этот
// рисунок от неё не зависит — без memo каждый переход заново собирал сотни его узлов.
export const Spiral = memo(function Spiral({ height }) {
  const rootRef = useRef(null);
  const { paused } = useGarlandLife(rootRef);
  const width = HALF * 2;
  const shape = useMemo(() => spiralShape({ height, x0: HALF }), [height]);
  return (
    <div
      ref={rootRef}
      className={`xw-spiral xmas-garland${paused ? " is-paused" : ""}`}
      style={{ width, height }}
      aria-hidden="true"
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        focusable="false"
      >
        <g className="xw-spiral-back">
          {glowLayers(shape.glows.back, "back")}
          <path className="xw-spiral-wire" d={shape.back.join("")} />
          {bulbsOf(shape.bulbs, true)}
        </g>
        <rect
          className="xw-spiral-rod"
          x={HALF - 1}
          y="0"
          width="2"
          height={height - 4}
        />
        <g className="xw-spiral-front">
          <path className="xw-spiral-shadow" d={shape.front.join("")} />
          <path className="xw-spiral-wire" d={shape.front.join("")} />
          <path className="xw-spiral-gleam" d={shape.front.join("")} />
          {glowLayers(shape.glows.front, "front")}
          {bulbsOf(shape.bulbs, false)}
        </g>
      </svg>
    </div>
  );
});

/** Где висит спираль: у правой границы рейки; поднятая в слой окон (`lift`) — в тех же точках окна. */
export function strandStyle(rect, width, lifted) {
  const left = width + 0.5 - HALF;
  return lifted ? { left: rect.left + left, top: rect.top } : { left };
}

// Уровень рейки, пока у неё открыта панель выше неё по слою («Загрузки»). Важное правило рейки (`navigation-rail.css`)
// перебивается только важным объявлением на самом узле.
const RAISED_LAYER = "80";

function useRaised(host, raise) {
  useLayoutEffect(() => {
    if (!host || !raise) return undefined;
    host.style.setProperty("z-index", RAISED_LAYER, "important");
    return () => host.style.removeProperty("z-index");
  }, [host, raise]);
}

/**
 * Спираль на правой границе рейки (она же левая граница страницы), от верха до сугроба у подножия. `lift` — слой окон: пока
 * открыта панель у рейки, спираль переезжает туда, над затемнение и панель, и не обрывается об их край. `raise` — вся рейка
 * поднимается над панелью, лежащей выше неё по слою.
 */
export default function RailSpiral({ host, lift = null, raise = false }) {
  useAnchored(host);
  useRaised(host, raise);
  const { w, h } = useSize(host);
  if (!host || h < 200 || w < 40) return null;
  return createPortal(
    <div
      className={`xw-rail-strand${lift ? " is-lifted" : ""}`}
      style={strandStyle(
        lift ? host.getBoundingClientRect() : null,
        w,
        Boolean(lift),
      )}
    >
      <Spiral height={h - BOTTOM_GAP} />
    </div>,
    lift || host,
  );
}
