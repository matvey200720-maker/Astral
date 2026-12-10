import { useId } from "react";

/* Номер градиента без двоеточий и кавычек `useId`: он идёт в `url(#…)`. */
const useGradientId = () => `wk${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

/*
 * Знаки «Витрины недели» из утверждённого макета (холст «Итог: витрина над корзиной», 05.12.2026): розовый кристалл — буст
 * сервера Discord, золотое сердце — поддержка проекта, кристалл с сердцем — значок на рейке. Цвета — сами знаки (как красный
 * подарок адвента), не цвета темы. Закрытую сторону гасит лист страницы (серый фильтр), не сам знак.
 */
const DIAMOND = "M7 4h10l4 5-9 12L3 9z";
const DIAMOND_FACETS = "M3 9h18M7 4l2.5 5L12 4l2.5 5L17 4M9.5 9L12 21l2.5-12";
const HEART =
  "M12 20.5C12 20.5 3.5 15.4 3.5 9.3 3.5 6.6 5.6 4.5 8.2 4.5c1.6 0 3 .8 3.8 2.1.8-1.3 2.2-2.1 3.8-2.1 2.6 0 4.7 2.1 4.7 4.8 0 6.1-8.5 11.2-8.5 11.2z";
const PINK = ["#ffb3ec", "#ff5fcf", "#9b4dff"];
const GOLD = ["#ffe7ad", "#f2c46d", "#c2832a"];

function Gradient({ id, stops }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor={stops[0]} />
      <stop offset=".5" stopColor={stops[1]} />
      <stop offset="1" stopColor={stops[2]} />
    </linearGradient>
  );
}

export function DiamondGlyph({ size = 14, className = "" }) {
  const id = useGradientId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className || undefined}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <Gradient id={id} stops={PINK} />
      </defs>
      <path d={DIAMOND} fill={`url(#${id})`} />
      <path
        d={DIAMOND_FACETS}
        stroke="rgba(255,255,255,.6)"
        strokeWidth=".8"
        fill="none"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HeartGlyph({ size = 14, className = "" }) {
  const id = useGradientId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className || undefined}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <Gradient id={id} stops={GOLD} />
      </defs>
      <path d={HEART} fill={`url(#${id})`} />
      <path
        d="M6.6 8.6c.3-1.1 1.1-1.8 2.1-1.9"
        stroke="rgba(255,255,255,.75)"
        strokeWidth="1"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Знак стороны: кристалл буста или сердце поддержки. */
export function SideGlyph({ side, size = 14, className = "" }) {
  return side === "support" ? (
    <HeartGlyph size={size} className={className} />
  ) : (
    <DiamondGlyph size={size} className={className} />
  );
}

/** Значок рейки: кристалл и маленькое сердце в углу. */
export function DiamondHeartGlyph({ className = "" }) {
  const id = useGradientId();
  return (
    <svg
      viewBox="0 0 24 24"
      className={className || undefined}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <Gradient id={`${id}d`} stops={PINK} />
        <Gradient id={`${id}h`} stops={GOLD} />
      </defs>
      <g transform="translate(-1.2 -1.6) scale(.92)">
        <path d={DIAMOND} fill={`url(#${id}d)`} />
        <path
          d={DIAMOND_FACETS}
          stroke="rgba(255,255,255,.6)"
          strokeWidth=".85"
          fill="none"
          strokeLinejoin="round"
        />
      </g>
      <g transform="translate(11.2 10.8) scale(.54)">
        <path
          d={HEART}
          fill={`url(#${id}h)`}
          stroke="#0f0f10"
          strokeWidth="3.2"
          paintOrder="stroke"
        />
      </g>
    </svg>
  );
}
