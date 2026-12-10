import { useMemo } from "react";
import { rng, seedOf } from "./snow-kit.js";

// Ёлки белым контуром (владелец 25.11: «можно просто рисовку, не надо их цветными делать… белые просто очертания»). Один штрих на
// ёлку: ярусы с подогнутыми кончиками лап, короткий ствол, на макушке контурная звезда в четыре луча (мотив знака Astral). Штрих
// не масштабируется (`vector-effect`), поэтому толщина линии одна на любом размере. Рисунок детерминирован по seed.
const W = 100;
const H = 140;
const one = (value) => Math.round(value * 10) / 10;

// Правая половина силуэта по ярусам: [кончик лапы x, y, выход обратно к стволу x, y]. Левая половина — зеркало с лёгким разбросом.
const SHAPES = {
  tall: [
    [66, 40, 57.5, 37.5],
    [74, 63, 61, 61],
    [83, 90, 66, 87.5],
    [92, 119, 70, 116],
  ],
  wide: [
    [70, 46, 59, 42],
    [82, 80, 63, 76],
    [95, 119, 69, 115],
  ],
  slim: [
    [63, 36, 56, 34],
    [69, 55, 58, 53],
    [75, 75, 60, 73],
    [81, 97, 62, 95],
    [87, 120, 66, 117],
  ],
};

function firPath(kind, rand) {
  const tiers = SHAPES[kind] || SHAPES.tall;
  const apex = [50, 17];
  const half = (side) => {
    const points = [];
    let from = apex;
    for (const [tipX, tipY, backX, backY] of tiers) {
      const jitter = (rand() - 0.5) * 3.2;
      const tip = [50 + side * (tipX - 50 + jitter), tipY + (rand() - 0.5) * 2];
      const back = [50 + side * (backX - 50), backY + (rand() - 0.5) * 1.4];
      points.push({ from, tip, back });
      from = back;
    }
    return points;
  };
  const right = half(1);
  const left = half(-1);
  let d = `M${apex[0]} ${apex[1]}`;
  // вниз по правой стороне: скат чуть прогнут внутрь, кончик лапы подогнут вверх
  for (const { from, tip, back } of right) {
    const cx = from[0] + (tip[0] - from[0]) * 0.3;
    const cy = from[1] + (tip[1] - from[1]) * 0.78;
    d += `Q${one(cx)} ${one(cy)} ${one(tip[0])} ${one(tip[1])}`;
    d += `Q${one((tip[0] + back[0]) / 2)} ${one(tip[1] + 1.6)} ${one(back[0])} ${one(back[1])}`;
  }
  const bottomRight = right[right.length - 1].back;
  const bottomLeft = left[left.length - 1].back;
  // низ кроны и ствол
  d += `Q${one(bottomRight[0] - 6)} ${one(bottomRight[1] + 6)} 54 122L54 134L46 134L46 122`;
  d += `Q${one(bottomLeft[0] + 6)} ${one(bottomLeft[1] + 6)} ${one(bottomLeft[0])} ${one(bottomLeft[1])}`;
  // вверх по левой стороне — те же ярусы в обратном порядке
  for (let i = left.length - 1; i >= 0; i -= 1) {
    const { from, tip, back } = left[i];
    d += `Q${one((tip[0] + back[0]) / 2)} ${one(tip[1] + 1.6)} ${one(tip[0])} ${one(tip[1])}`;
    const cx = from[0] + (tip[0] - from[0]) * 0.3;
    const cy = from[1] + (tip[1] - from[1]) * 0.78;
    d += `Q${one(cx)} ${one(cy)} ${one(from[0])} ${one(from[1])}`;
  }
  return `${d}Z`;
}

// Звезда на макушке — четыре острых луча, нижний чуть длиннее: тот же жест, что у знака.
const STAR =
  "M50 1.5Q51.4 8 53.6 9.4Q57 10.6 60.5 11Q57 11.4 53.6 12.6Q51.4 14 50 20.5Q48.6 14 46.4 12.6Q43 11.4 39.5 11Q43 10.6 46.4 9.4Q48.6 8 50 1.5Z";

// Тонкие штрихи внутри кроны: два-три мазка по скатам, как в рисунке пером.
function strokes(kind, rand) {
  const tiers = SHAPES[kind] || SHAPES.tall;
  return tiers.slice(1).map(([tipX, tipY], index) => {
    const side = index % 2 ? -1 : 1;
    const x = 50 + side * (tipX - 50) * (0.34 + rand() * 0.1);
    const y = tipY - 8 - rand() * 3;
    return `M${one(x)} ${one(y)}q${one(side * 4.5)} ${one(4.5)} ${one(side * 10)} ${one(5.5)}`;
  });
}

function FirShape({ seed, kind }) {
  const shape = useMemo(() => {
    const rand = rng(seedOf(`line-fir:${seed}`));
    return { body: firPath(kind, rand), marks: strokes(kind, rand).join("") };
  }, [seed, kind]);
  return (
    <>
      <path className="xw-line-fir-body" d={shape.body} />
      <path className="xw-line-fir-marks" d={shape.marks} />
      <path className="xw-line-fir-star" d={STAR} />
    </>
  );
}

/** Одна ёлка (пустые состояния): `className` задаёт место. */
export default function LineFir({
  seed = "fir",
  kind = "tall",
  className = "",
  style = undefined,
}) {
  return (
    <svg
      className={`xw-line-fir ${className}`.trim()}
      style={style}
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      aria-hidden="true"
      focusable="false"
    >
      <FirShape seed={seed} kind={kind} />
    </svg>
  );
}

// Группы: [сдвиг по x, масштаб, силуэт]; все стоят на одной земле (y = 134 крупной ёлки).
export const GROVES = {
  three: {
    width: 192,
    firs: [
      [0, 0.68, "wide"],
      [52, 1, "tall"],
      [136, 0.52, "slim"],
    ],
  },
  two: {
    width: 142,
    firs: [
      [0, 1, "slim"],
      [78, 0.64, "wide"],
    ],
  },
  one: { width: 100, firs: [[0, 1, "tall"]] },
};

// Земля под ёлками: волна сугроба одной линией, концы уходят в ничто, и пара коротких «наплывов» под ней.
function groundPath(seed, width) {
  const rand = rng(seedOf(`ground:${seed}`));
  const from = -14;
  const to = width + 14;
  const steps = 6;
  let d = `M${from} ${one(135 + rand() * 2)}`;
  for (let i = 1; i <= steps; i += 1) {
    const x = from + ((to - from) * i) / steps;
    const lift = i % 2 ? -3.2 - rand() * 2 : 1.4 + rand();
    d += `Q${one(x - (to - from) / steps / 2)} ${one(135 + lift)} ${one(x)} ${one(135 + rand() * 1.6)}`;
  }
  d += `M${one(width * 0.16)} 140.5q${one(width * 0.11)} -3 ${one(width * 0.22)} 0`;
  d += `M${one(width * 0.62)} 141q${one(width * 0.08)} -2.4 ${one(width * 0.17)} 0`;
  return d;
}

// Крупинки вокруг крон: редкие точки, как снег на рисунке.
function specks(seed, width) {
  const rand = rng(seedOf(`specks:${seed}`));
  return Array.from({ length: Math.round(width / 16) }, () => ({
    x: one(-8 + rand() * (width + 16)),
    y: one(4 + rand() * 92),
    r: one(0.6 + rand() * 1.1),
    o: one(0.25 + rand() * 0.5),
  }));
}

/** Группа ёлок на волне сугроба. `height` — высота крупной ёлки в точках; ширина идёт из пропорций группы. `ground={false}` —
 *  когда землю под группами рисуют одной общей линией (герой главной). */
export function LineGrove({
  seed = "grove",
  grove = "three",
  height = 120,
  ground = true,
  className = "",
  style = undefined,
}) {
  const spec = GROVES[grove] || GROVES.three;
  const drift = useMemo(() => groundPath(seed, spec.width), [seed, spec]);
  const dots = useMemo(() => specks(seed, spec.width), [seed, spec]);
  const box = { w: spec.width + 32, h: 146 };
  const scale = height / H;
  return (
    <svg
      className={`xw-line-grove ${className}`.trim()}
      style={style}
      viewBox={`-16 0 ${box.w} ${box.h}`}
      width={one(box.w * scale)}
      height={one(box.h * scale)}
      aria-hidden="true"
      focusable="false"
    >
      {spec.firs.map(([x, size, kind], index) => (
        <g
          key={x}
          transform={`translate(${x} ${one(134 * (1 - size))}) scale(${size})`}
        >
          <FirShape seed={`${seed}:${index}`} kind={kind} />
        </g>
      ))}
      {ground && <path className="xw-line-ground" d={drift} />}
      {dots.map((dot) => (
        <circle
          className="xw-line-speck"
          key={`${dot.x}:${dot.y}`}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
          opacity={dot.o}
        />
      ))}
    </svg>
  );
}
