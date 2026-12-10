// Обёртка-канон знаков Astral: холст 24 × 24, размер в одну em, штрих 1,5,
// круглые концы и углы, цвет от текста, без заливки. Знаки рисуют только фигуры.

// Холст записан двумя колонками; порядок имён — порядок атрибутов в разметке.
const CANVAS_NAMES = [
  "viewBox",
  "width",
  "height",
  "fill",
  "stroke",
  "strokeWidth",
  "strokeLinecap",
  "strokeLinejoin",
  "aria-hidden",
  "focusable",
];
const CANVAS_VALUES = ["0 0 24 24", "1em", "1em", "none", "currentColor", "1.5", "round", "round", "true", "false"];

// Замороженный набор общий для всех вызовов: сам холст не меняется никогда.
const CANVAS = Object.freeze(Object.fromEntries(CANVAS_NAMES.map((name, at) => [name, CANVAS_VALUES[at]])));

// Свойства вызывающего ложатся поверх холста: существующий ключ остаётся на своём
// месте, новые идут следом, а `children` всегда замыкает набор.
export const Glyph = ({ children, ...rest }) => {
  const attributes = { ...CANVAS, ...rest, children };
  return <svg {...attributes} />;
};
