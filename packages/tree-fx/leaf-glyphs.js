/*
 * Свои формы листопада: клён, берёза, сердечко и звёздочка.
 *
 * Лист белый (цвет даёт правило частиц, как у значков дыма колёс), с
 * прожилками чуть темнее: перекрашенный лист читается листом, а не пятном.
 * Рисует приложение, текстур Rockstar в поставке нет. Одни и те же пиксели
 * идут и в кадр, и в DDS ядра игрока.
 *
 * Координаты значка — от −1 до 1, ось y вниз.
 */

export const LEAF_GLYPH_EDGE = 128;

/* Выборок на точку по каждой оси: края без лесенки. */
const SAMPLES = 4;
/* Яркость прожилки: цвет правила в ней чуть темнее. */
const VEIN_SHADE = 200;

const mirrored = (right) => [
  ...right,
  ...[...right]
    .reverse()
    .filter(([x]) => x !== 0)
    .map(([x, y]) => [-x, y]),
];

/* Клён: верхняя лопасть, две большие боковые, две малые нижние и черешок. */
const MAPLE = mirrored([
  [0, -0.95],
  [0.13, -0.66],
  [0.27, -0.72],
  [0.2, -0.3],
  [0.45, -0.53],
  [0.51, -0.4],
  [0.82, -0.5],
  [0.73, -0.24],
  [0.92, -0.14],
  [0.52, 0.08],
  [0.78, 0.24],
  [0.6, 0.29],
  [0.63, 0.46],
  [0.24, 0.37],
  [0.045, 0.43],
  [0.045, 0.94],
]);

/* Берёза: яйцевидный лист с острым кончиком и зубчатым краем. */
const BIRCH_TIP = -0.93;
const BIRCH_BASE = 0.6;
const BIRCH_TEETH = 11;

function birchOutline() {
  const right = [[0, BIRCH_TIP]];
  const steps = BIRCH_TEETH * 2;
  for (let index = 1; index < steps; index += 1) {
    /* t идёт от кончика (0) к основанию (1): шире всего ближе к основанию. */
    const t = index / steps;
    const body = 0.62 * Math.sin(Math.PI * t ** 1.18) ** 0.92;
    const tooth = index % 2 ? 1.07 : 0.94;
    right.push([body * tooth, BIRCH_TIP + (BIRCH_BASE - BIRCH_TIP) * t]);
  }
  right.push([0.04, BIRCH_BASE], [0.04, 0.94]);
  return mirrored(right);
}

const BIRCH = birchOutline();

function starPolygon(outer, inner) {
  const points = [];
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 ? inner : outer;
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    points.push([Math.cos(angle) * radius, Math.sin(angle) * radius + 0.06]);
  }
  return points;
}

const STAR = starPolygon(0.9, 0.38);

/*
 * Контур по строке выборок: где его рёбра пересекают высоту y. Точка внутри,
 * когда правее неё нечётное число пересечений. Пересечения считаются один раз
 * на строку, а не на каждую выборку: лист в 128 точек — это четверть миллиона
 * выборок, и расчёт по точке стоил окну и установке по 0,1 с на клён.
 */
function polygonRow(points, y) {
  const crossings = [];
  for (
    let index = 0, previous = points.length - 1;
    index < points.length;
    previous = index, index += 1
  ) {
    const [xi, yi] = points[index];
    const [xj, yj] = points[previous];
    if (yi > y !== yj > y)
      crossings.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
  }
  crossings.sort((a, b) => a - b);
  return (x) => {
    let right = crossings.length;
    while (right > 0 && x < crossings[right - 1]) right -= 1;
    return (crossings.length - right) % 2 === 1;
  };
}

const polygon = (points, veins) =>
  Object.freeze({ row: (y) => polygonRow(points, y), veins });

/* Сердце: (x² + y² − 1)³ − x²·y³ ≤ 0, ось y вверх. */
function insideHeart(x, y) {
  const u = x * 1.2;
  const v = -(y * 1.2) + 0.12;
  const a = u * u + v * v - 1;
  return a * a * a - u * u * v * v * v <= 0;
}

/* Прожилки — отрезки [x0, y0, x1, y1, полуширина]. */
const MAPLE_VEINS = Object.freeze([
  [0, 0.45, 0, -0.74, 0.024],
  [0, 0.3, 0.66, -0.38, 0.019],
  [0, 0.3, -0.66, -0.38, 0.019],
  [0, 0.34, 0.55, 0.31, 0.016],
  [0, 0.34, -0.55, 0.31, 0.016],
]);

const birchVeins = () => {
  const veins = [[0, BIRCH_BASE, 0, -0.78, 0.022]];
  for (const [at, reach] of [
    [0.38, 0.42],
    [0.12, 0.46],
    [-0.15, 0.4],
    [-0.42, 0.28],
  ])
    veins.push(
      [0, at, reach, at - 0.24, 0.012],
      [0, at, -reach, at - 0.24, 0.012],
    );
  return veins;
};

const BIRCH_VEINS = Object.freeze(birchVeins());

const SHAPES = Object.freeze({
  maple: polygon(MAPLE, MAPLE_VEINS),
  birch: polygon(BIRCH, BIRCH_VEINS),
  heart: Object.freeze({
    row: (y) => (x) => insideHeart(x, y),
    veins: Object.freeze([]),
  }),
  star: polygon(STAR, Object.freeze([])),
});

export const LEAF_GLYPH_IDS = Object.freeze(Object.keys(SHAPES));

function nearVein(veins, x, y) {
  for (const [x0, y0, x1, y1, half] of veins) {
    /* Далеко от рамки прожилки — расстояние считать незачем. */
    if (
      x < Math.min(x0, x1) - half ||
      x > Math.max(x0, x1) + half ||
      y < Math.min(y0, y1) - half ||
      y > Math.max(y0, y1) + half
    )
      continue;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const along = Math.min(
      1,
      Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)),
    );
    if (Math.hypot(x - x0 - along * dx, y - y0 - along * dy) <= half)
      return true;
  }
  return false;
}

/** Лист формы: `{ width, height, rgba }`, RGBA 8 бит. Неизвестная форма — ошибка. */
export function leafGlyphSheet(id, edge = LEAF_GLYPH_EDGE) {
  const shape = SHAPES[id];
  if (!shape) throw new RangeError(`Неизвестная форма листа: ${id}`);
  const size = Math.max(8, Math.min(512, Math.round(edge)));
  const rgba = new Uint8Array(size * size * 4);
  const point = (cell, sample) =>
    ((cell + (sample + 0.5) / SAMPLES) / size) * 2 - 1;
  for (let row = 0; row < size; row += 1) {
    const lines = [];
    for (let sy = 0; sy < SAMPLES; sy += 1) {
      const y = point(row, sy);
      lines.push({ y, inside: shape.row(y) });
    }
    for (let column = 0; column < size; column += 1) {
      let hits = 0;
      let veined = 0;
      for (const { y, inside } of lines)
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const x = point(column, sx);
          if (!inside(x)) continue;
          hits += 1;
          if (nearVein(shape.veins, x, y)) veined += 1;
        }
      const at = (row * size + column) * 4;
      const shade = hits
        ? Math.round(255 - ((255 - VEIN_SHADE) * veined) / hits)
        : 255;
      /* Цвет и у прозрачных точек белый: при сглаживании у края не вылезет тёмная кайма. */
      rgba[at] = shade;
      rgba[at + 1] = shade;
      rgba[at + 2] = shade;
      rgba[at + 3] = Math.round((hits / (SAMPLES * SAMPLES)) * 255);
    }
  }
  return { width: size, height: size, rgba };
}
