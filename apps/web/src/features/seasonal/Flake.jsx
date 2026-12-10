import { designOf, flakePath } from "./flake-geometry.js";

// Снежинка как тонкий графический мотив: разделители, пустые состояния, значок сезона. Шесть лучей, штрих 1 px при размере 24
// (`strokeWidth` — в единицах рисунка, 24 / размер), цвет — текущий (`currentColor`). Рисунок `design` — a, b, c; без него —
// по `seed` (соседние места не повторяются).
export function Flake({
  design,
  seed = 0,
  size = 16,
  className = "",
  title = "",
  style = undefined,
}) {
  const kind = design || designOf(seed);
  return (
    <svg
      className={`xw-flake ${className}`.trim()}
      style={style}
      width={size}
      height={size}
      viewBox="-12 -12 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={Math.max(0.9, 24 / size)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : "true"}
      role={title ? "img" : undefined}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <path d={flakePath(kind)} />
    </svg>
  );
}

// Разделитель: тонкая линия с мягкими концами и снежинкой посередине. Размер задают родитель и токены, цвет — холодный иней.
export function FlakeRule({ seed = 1, className = "" }) {
  return (
    <div className={`xw-rule ${className}`.trim()} aria-hidden="true">
      <i />
      <Flake seed={seed} size={14} />
      <i />
    </div>
  );
}
