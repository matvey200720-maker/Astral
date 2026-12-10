import { useMemo } from "react";
import { rng } from "./snow-kit.js";

// Хвоя на главной (владелец 19.11.2026: «зелёная хвоя, венок, как на двери»): рождественский венок из ели с красным бантом и
// ягодами у заголовка «Мастерская» и еловые веточки с ягодами в углах её карточек. Только SVG в палитре «Тихой ночи», без
// растра и без фильтров; иглы считаются один раз по seed. Венок и веточки не снег: к снежным шапкам они не относятся, но и друг
// на друга не ложатся (венок у заголовка, веточки на карточках ниже).
const one = (value) => Math.round(value * 10) / 10;
const GREENS = ["#2a6a45", "#1f5538", "#37805a", "#2f7350", "#25603f"];
const RED = "#d23b46";
const RED_DARK = "#a32c36";
const GOLD = "#f2c46d";

function wreathParts(seed) {
  const rand = rng(seed);
  const needles = [];
  const steps = 56;
  for (let k = 0; k < steps; k += 1) {
    const theta = (k / steps) * Math.PI * 2;
    const r = 23 + (rand() - 0.5) * 2.4;
    const x = 36 + Math.cos(theta) * r;
    const y = 36 + Math.sin(theta) * r;
    for (const side of [-1, 1, 0]) {
      // иглы расходятся от кольца наружу и внутрь, чуть вперёд по ходу кольца
      const out = side === 0 ? 0 : side;
      const a = theta + (rand() - 0.5) * 0.9 + (out ? out * 0.35 : Math.PI);
      const length = 6 + rand() * 5;
      needles.push({
        d: `M${one(x)} ${one(y)} L${one(x + Math.cos(a) * length)} ${one(y + Math.sin(a) * length)}`,
        stroke: GREENS[Math.floor(rand() * GREENS.length)],
      });
    }
  }
  const berries = [];
  for (let k = 0; k < 8; k += 1) {
    const theta =
      ((k * 0.125 + 0.04 + rand() * 0.05) * Math.PI * 2) % (Math.PI * 2);
    // низ кольца занят бантом
    if (Math.sin(theta) > 0.78 && Math.abs(Math.cos(theta)) < 0.5) continue;
    const r = 23 + (rand() - 0.5) * 7;
    berries.push({
      x: one(36 + Math.cos(theta) * r),
      y: one(36 + Math.sin(theta) * r),
      r: one(1.7 + rand() * 0.7),
      gold: k === 3 || k === 6,
    });
  }
  return { needles, berries };
}

/** Венок: кольцо из хвои, ягоды, красный бант внизу. Рисуется абсолютно у заголовка и раскладку не двигает. */
export function Wreath({ size = 58, seed = 5, className = "" }) {
  const { needles, berries } = useMemo(() => wreathParts(seed), [seed]);
  return (
    <svg
      className={`xmas-wreath ${className}`.trim()}
      viewBox="0 0 72 74"
      width={size}
      height={one((size * 74) / 72)}
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="36"
        cy="36"
        r="23"
        fill="none"
        stroke="#1b3d2b"
        strokeWidth="4.5"
      />
      <g strokeWidth="1.7" strokeLinecap="round" fill="none">
        {needles.map((needle, index) => (
          <path d={needle.d} stroke={needle.stroke} key={index} />
        ))}
      </g>
      {berries.map((berry, index) => (
        <g key={index}>
          <circle
            cx={berry.x}
            cy={berry.y}
            r={berry.r}
            fill={berry.gold ? GOLD : RED}
          />
          <circle
            cx={one(berry.x - berry.r * 0.3)}
            cy={one(berry.y - berry.r * 0.35)}
            r={one(berry.r * 0.3)}
            fill="#ffffff"
            fillOpacity=".7"
          />
        </g>
      ))}
      <g strokeLinejoin="round">
        <path
          d="M34.5 60.5 L29 71.5 L33.6 69.6 L35.6 73 Z"
          fill={RED_DARK}
          stroke="#7d2028"
          strokeWidth=".6"
        />
        <path
          d="M37.5 60.5 L43 71.5 L38.4 69.6 L36.4 73 Z"
          fill={RED_DARK}
          stroke="#7d2028"
          strokeWidth=".6"
        />
        <path
          d="M36 59.5 C26 49.5 16.5 55.5 21.5 63.5 C26 66.5 33 63 36 59.5 Z"
          fill={RED}
          stroke={RED_DARK}
          strokeWidth=".8"
        />
        <path
          d="M36 59.5 C46 49.5 55.5 55.5 50.5 63.5 C46 66.5 39 63 36 59.5 Z"
          fill={RED}
          stroke={RED_DARK}
          strokeWidth=".8"
        />
        <circle
          cx="36"
          cy="60"
          r="3.1"
          fill="#e5525c"
          stroke={RED_DARK}
          strokeWidth=".8"
        />
        <path
          d="M25 56.6 Q 29 55.6 31.5 58.6"
          fill="none"
          stroke="#ffffff"
          strokeOpacity=".4"
          strokeWidth=".9"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

// Веточка по полилинии `stem` (точки в системе 0..68 × 0..36): иглы по обе стороны стебля, короче к кончику.
const STEM = [
  [66, 3],
  [52, 8],
  [38, 15],
  [24, 22],
  [8, 31],
];
const BERRIES = [
  [36, 14.5],
  [41.5, 12.5],
  [39, 19.5],
];

function twigNeedles(seed) {
  const rand = rng(seed);
  const out = [];
  for (let s = 0; s < STEM.length - 1; s += 1) {
    const [x0, y0] = STEM[s];
    const [x1, y1] = STEM[s + 1];
    const angle = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < 5; i += 1) {
      const t = i / 5;
      const progress = (s + t) / (STEM.length - 1);
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const length = 10 * (1 - progress * 0.5) + rand() * 2;
      for (const side of [-1, 1]) {
        const a = angle + side * (0.85 + rand() * 0.3);
        out.push({
          d: `M${one(x)} ${one(y)} L${one(x + Math.cos(a) * length)} ${one(y + Math.sin(a) * length)}`,
          stroke: GREENS[Math.floor(rand() * GREENS.length)],
        });
      }
    }
  }
  return out;
}

/** Еловая веточка с ягодами для верхнего угла карточки: свисает от угла к центру, мышь пропускает. */
export function FirTwig({ seed = 7, className = "" }) {
  const needles = useMemo(() => twigNeedles(seed), [seed]);
  return (
    <svg
      className={`xmas-twig ${className}`.trim()}
      viewBox="0 0 68 36"
      width="68"
      height="36"
      aria-hidden="true"
      focusable="false"
    >
      <g strokeWidth="1.7" strokeLinecap="round" fill="none">
        {needles.map((needle, index) => (
          <path d={needle.d} stroke={needle.stroke} key={index} />
        ))}
      </g>
      <path
        d={`M${STEM.map(([x, y]) => `${x} ${y}`).join(" L")}`}
        fill="none"
        stroke="#4a3a28"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {BERRIES.map(([x, y], index) => (
        <g key={index}>
          <circle cx={x} cy={y} r="2.3" fill={RED} />
          <circle
            cx={x - 0.7}
            cy={y - 0.8}
            r=".7"
            fill="#ffffff"
            fillOpacity=".7"
          />
        </g>
      ))}
    </svg>
  );
}
