import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useAttentionAllows, useFrameGate } from "../../attention.js";
import { useMotionEnabled } from "../../motion-preference.js";
import { garlandShape } from "./snow-kit.js";

// Гирлянда: двойной провод неровными дугами и мелкие стеклянные диоды восьми цветов на коротких ножках (геометрия —
// `garlandShape`). Свечение — три слоя (диоды по очереди), мерцает opacity слоя: композитор, без перерисовки SVG. Градиенты
// лежат в общем спрайте (`SeasonSprite.jsx`).
//
// Мерцание — редкие вспышки, а не непрерывная пульсация (14.11.2026, замер: бесконечная анимация заставляет композитор отдавать
// кадр каждые 16 мс, пока окно видно; на видеочипе слабее Mac это 8 % GPU на пустом экране). Слои свечения в покое не анимируются;
// вспыхивает по очереди один слой из трёх: на 1,4–2 с притухает и разгорается (`is-dip`, одна конечная анимация), потом пауза
// 3–6,5 с и следующий слой. Вспышки не накладываются, поэтому кадры идут около четверти времени, а не всё время. Огни идут только
// пока внимание окна полное и сама гирлянда на экране (`useFrameGate`: свёрнутое и скрытое окно, закрытая страница, редактор, где её
// нет) и пока движение не выключено: тогда горят ровно.
const GLOW_RADIUS = 6.2;
const DIP_MS = [1600, 2000, 1400];
const GAP_MS = [3000, 6500];

export function useDips(ref, running) {
  useEffect(() => {
    const root = ref.current;
    if (!running || !root) return undefined;
    const layers = [...root.querySelectorAll(".xg-glow")];
    if (!layers.length) return undefined;
    let timer = 0;
    let next = 0;
    const wait = () => GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0]);
    const flare = () => {
      const layer = layers[next % layers.length];
      const ms = DIP_MS[next % DIP_MS.length];
      next += 1;
      layer.classList.add("is-dip");
      timer = setTimeout(() => {
        layer.classList.remove("is-dip");
        timer = setTimeout(flare, wait());
      }, ms);
    };
    timer = setTimeout(flare, Math.random() * wait());
    return () => {
      clearTimeout(timer);
      layers.forEach((layer) => layer.classList.remove("is-dip"));
    };
  }, [ref, running]);
}

// Ширина окна: пересчитывается по `resize`, не чаще раза в кадр.
function useWidth(fixed) {
  const [width, setWidth] = useState(() => fixed ?? window.innerWidth);
  useEffect(() => {
    if (fixed !== undefined) return undefined;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setWidth(window.innerWidth));
    };
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
    };
  }, [fixed]);
  return fixed ?? width;
}

/** Огни идут только при полном внимании окна и пока гирлянда на экране; `paused` гасит и мерцание. */
export function useGarlandLife(ref) {
  const decor = useAttentionAllows("decor");
  const onScreen = useFrameGate(ref);
  const motion = useMotionEnabled();
  useDips(ref, decor && onScreen && motion);
  return { paused: !(decor && onScreen) };
}

/** Диод гирлянды — единственный вид лампочки в окне: ножка к проводу, стеклянная капля и блик. Начало — под ножкой. */
// memo (perf-nav 09.12.2026): слой украшений перерисовывается на каждую правку страницы (`SeasonDecor` следит за DOM), а этот
// рисунок от неё не зависит — без memo каждый переход заново собирал сотни его узлов.
export const Led = memo(function Led({ tone, radius, stem }) {
  return (
    <g className="xg-led">
      <path d={`M0 ${-stem}V-0.4`} stroke="#4a4a52" strokeWidth=".7" />
      <circle cy={radius - 0.6} r={radius} fill={`url(#xg-b${tone})`} />
      <circle
        cx={-radius * 0.34}
        cy={radius - 1.3}
        r={radius * 0.3}
        fill="#fff"
        fillOpacity=".8"
      />
    </g>
  );
});

export default function Garland({ width, className = "", style = undefined }) {
  const measured = useWidth(width);
  const rootRef = useRef(null);
  const { paused } = useGarlandLife(rootRef);
  const shape = useMemo(() => garlandShape({ w: measured }), [measured]);
  const full = shape.height + 10;
  return (
    <div
      ref={rootRef}
      className={`xmas-garland ${paused ? "is-paused" : ""} ${className}`
        .replace(/\s+/g, " ")
        .trim()}
      aria-hidden="true"
      style={{ width: measured, height: shape.height, ...style }}
    >
      {shape.glows.map((circles, layer) => (
        <svg
          className={`xg-glow xg-glow${layer}`}
          width={measured}
          height={full}
          viewBox={`0 0 ${measured} ${full}`}
          key={layer}
        >
          {circles.map((circle) => (
            <circle
              cx={circle.cx}
              cy={circle.cy}
              r={GLOW_RADIUS}
              fill={`url(#xg-g${circle.tone})`}
              opacity=".85"
              key={circle.cx}
            />
          ))}
        </svg>
      ))}
      <svg
        className="xg-wire"
        width={measured}
        height={shape.height}
        viewBox={`0 0 ${measured} ${shape.height}`}
      >
        <path d={shape.wire} fill="none" stroke="#2a2a2f" strokeWidth="1.3" />
        <path d={shape.strand} fill="none" stroke="#45454c" strokeWidth=".8" />
        {shape.bulbs.map((bulb) => (
          <g
            transform={`translate(${bulb.x} ${bulb.y}) rotate(${bulb.angle})`}
            key={bulb.x}
          >
            <Led tone={bulb.tone} radius={bulb.radius} stem={bulb.stem} />
          </g>
        ))}
      </svg>
    </div>
  );
}
