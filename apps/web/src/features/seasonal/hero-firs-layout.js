// Зимние украшения героя главной (владелец 25.11). Ёлки белым контуром — только на слайдах, где предмет стоит справа над лентой
// миниатюр (ствол, одежда, карта, звук); на слайде с картинкой во весь герой их нет совсем. Ёлки не висят в воздухе: растут от
// нижней линии героя, под ними одна общая линия сугроба. По краям слайда — редкие нарисованные снежинки той же линией. Чистая
// геометрия: на входе размер героя и занятые прямоугольники (точки относительно героя), на выходе — группы, снежинки и линия земли.
import { GROVES } from "./LineFir.jsx";

const GAP = 14;
const EDGE = 12;
const GROUND_LIFT = 5; // земля чуть выше нижней кромки: линия сугроба лежит на нижней линии героя
const TRUNK = 135; // высота земли внутри рисунка группы (из 140 единиц крупной ёлки)
const MIN_FIRST = 56;
const MIN_SECOND = 46;
const MAX_HEIGHT = 190;
// чем больше ёлок разной высоты в группе, тем охотнее берётся она при близком размере
const WEIGHT = { three: 1.18, two: 1.06, one: 1 };

// Мягкие края картинки гаснут маской (home.css): у звука и карты занятым считается только видимая середина.
const FADED = { wave: { x: 0.14, y: 0.06 }, map: { x: 0.12, y: 0.03 } };

export function visibleMedia(rect, kind) {
  const inset = rect && FADED[kind];
  if (!inset) return rect || null;
  return {
    x: rect.x + rect.w * inset.x,
    y: rect.y + rect.h * inset.y,
    w: rect.w * (1 - inset.x * 2),
    h: rect.h * (1 - inset.y * 2),
  };
}

const ratio = (grove) => (GROVES[grove].width + 32) / 140;

const overlaps = (a, b, gap) =>
  a.x < b.x + b.w + gap &&
  a.x + a.w + gap > b.x &&
  a.y < b.y + b.h + gap &&
  a.y + a.h + gap > b.y;

// Свободные отрезки по горизонтали в полосе `top…bottom`: всё, что в неё заходит, вырезается вместе с отступом.
function freeSpans(blocked, top, bottom, width) {
  const cuts = blocked
    .filter((r) => r.y - GAP < bottom && r.y + r.h + GAP > top)
    .map((r) => [r.x - GAP, r.x + r.w + GAP])
    .sort((a, b) => a[0] - b[0]);
  const spans = [];
  let from = EDGE;
  for (const [start, end] of cuts) {
    if (start > from) spans.push([from, Math.min(start, width - EDGE)]);
    from = Math.max(from, end);
  }
  if (from < width - EDGE) spans.push([from, width - EDGE]);
  return spans.filter(([a, b]) => b > a);
}

// Самая крупная группа вида `grove`, стоящая на земле в самом широком свободном месте; не влезла даже самой малой — null.
function stand(grove, { hero, blocked, max, min }) {
  const baseline = hero.height - GROUND_LIFT;
  for (let height = Math.floor(max); height >= min; height -= 3) {
    const scale = height / 140;
    const w = ratio(grove) * height;
    const y = Math.floor(baseline - TRUNK * scale);
    if (y < EDGE) continue;
    const spans = freeSpans(blocked, y, hero.height, hero.width)
      .filter(([a, b]) => b - a >= w)
      .sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    if (!spans.length) continue;
    const [from, to] = spans[0];
    return {
      grove,
      height,
      x: Math.round(from + (to - from - w) / 2),
      y,
      w: Math.floor(w),
      h: Math.ceil(hero.height - y),
      baseline,
    };
  }
  return null;
}

const best = (groves, options) =>
  groves
    .map((grove) => stand(grove, options))
    .filter(Boolean)
    .sort(
      (a, b) => b.height * WEIGHT[b.grove] - a.height * WEIGHT[a.grove],
    )[0] || null;

const busyOf = (hero) =>
  [...(hero.copy || []), ...(hero.head || []), hero.pager, hero.media].filter(
    Boolean,
  );

/**
 * @param {object} hero `{ width, height, copy: Rect[], head: Rect[], pager: Rect|null, media: Rect|null }`;
 *   `media` есть только у слайда «предмет на чёрном» (ствол, одежда, карта, звук). Без него это картинка во весь герой.
 * @returns {Array} одна-две группы разной высоты, обе на общей земле у нижней кромки.
 */
export function placeGroves(hero) {
  const { width, height, media } = hero;
  if (!media || !(width >= 480 && height >= 220)) return [];
  const blocked = busyOf(hero);
  const max = Math.min(MAX_HEIGHT, height * 0.48);
  const first = best(["three", "two", "one"], {
    hero,
    blocked,
    max,
    min: MIN_FIRST,
  });
  if (!first) return [];
  const second = best(["two", "one"], {
    hero,
    blocked: [...blocked, first],
    max: first.height * 0.66,
    min: MIN_SECOND,
  });
  return [first, second]
    .filter(Boolean)
    .map((spot, i) => ({ slot: i ? "second" : "first", ...spot }));
}

// Места для нарисованных снежинок: доли ширины и высоты героя, размер в точках, поворот. Больше по краям, пара — в пустом поле.
const FLAKES = [
  [0.012, 0.3, 14, 8],
  [0.016, 0.74, 21, -12],
  [0.022, 0.95, 11, 20],
  [0.2, 0.93, 13, -6],
  [0.292, 0.24, 11, 14],
  [0.372, 0.37, 22, -9],
  [0.43, 0.17, 14, 4],
  [0.505, 0.33, 10, 24],
  [0.56, 0.13, 17, -16],
  [0.665, 0.11, 10, 10],
  [0.752, 0.1, 13, -22],
  [0.842, 0.34, 12, 6],
  [0.872, 0.58, 25, 18],
  [0.93, 0.36, 15, -4],
  [0.972, 0.22, 11, 12],
  [0.978, 0.64, 18, -18],
  [0.955, 0.94, 14, 9],
  [0.625, 0.945, 11, -10],
];
const FLAKE_TOP = 38; // выше висит гирлянда под шапкой

/** Редкие контурные снежинки по полю слайда: не на подписи, кнопках, ленте, предмете и ёлках. */
export function placeFlakes(hero, spots = []) {
  const { width, height, media } = hero;
  if (!media || !(width >= 480 && height >= 220)) return [];
  const blocked = [...busyOf(hero), ...spots];
  const out = [];
  FLAKES.forEach(([fx, fy, size, tilt], index) => {
    const rect = {
      x: Math.round(
        Math.min(width - size - 6, Math.max(6, fx * width - size / 2)),
      ),
      y: Math.round(
        Math.min(
          height - size - 8,
          Math.max(FLAKE_TOP, fy * height - size / 2),
        ),
      ),
      w: size,
      h: size,
    };
    if (blocked.some((other) => overlaps(rect, other, 10))) return;
    if (out.some((other) => overlaps(rect, other, 8))) return;
    out.push({ ...rect, index, size, tilt });
  });
  return out;
}

/** Линия сугроба вдоль всей нижней кромки: пологая волна в две-три точки высоты. Путь в координатах героя. */
export function groundLine(width, height) {
  const base = height - GROUND_LIFT;
  const steps = Math.max(6, Math.round(width / 96));
  const step = width / steps;
  const round1 = (value) => Math.round(value * 10) / 10;
  let d = `M0 ${round1(base + 1)}`;
  for (let i = 1; i <= steps; i += 1) {
    const lift = i % 2 ? -2.6 - (i % 3) * 0.5 : 1.8;
    d += `Q${round1(step * (i - 0.5))} ${round1(base + lift)} ${round1(step * i)} ${round1(base + (i % 3 ? 0.4 : 1.2))}`;
  }
  return d;
}
