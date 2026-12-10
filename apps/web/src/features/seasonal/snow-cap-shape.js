/*
 * Снег на сайте: шапка по настоящему контуру блока (владелец 26.11: снег лежит на поверхности, а не висит в воздухе; кладётся
 * по-живому и хаотично, как гирлянды, и где-то спадает). Чистые функции без DOM: из ширины, радиусов верхних углов и зерна
 * получаются пути SVG.
 *
 *   • Нижний край идёт ровно по верхнему контуру блока — дуга левого угла, прямая, дуга правого — и заходит на блок на `OVERLAP`
 *     точки, чтобы не оставалось волосяного зазора. На углу снег сползает по дуге и сходит на нет; за боковые края не выходит.
 *   • Верх — тот же контур, поднятый наружу и вверх. Шапка всегда одним пластом, без разрывов и обрубков: толщина меняется плавно —
 *     комья и утолщения, местами тонкая корка, — а к концам сходит на нет. На узком блоке она занимает часть ширины и смещена вбок.
 *   • Где-то спадает: редкие свисы кома через передний край, редкие неровные сосульки и крошки, что осыпаются с кромки.
 */
import { rng, seedOf } from "./snow-kit.js";

export const OVERLAP = 0.6; // насколько снег заходит на блок
export const SLIDE = (66 * Math.PI) / 180; // дальше этого угла от верхней точки дуги снег не держится
const NARROW = 260;
const STEP = 2;
const TIGHT = 12; // зазор до соседа сверху меньше — блоки стоят вплотную
const AIR = 3; // столько шапка не добирает до соседа сверху
const END_CALM = 28; // на стольких точках у концов шапки комья гаснут

const round1 = (value) => Math.round(value * 10) / 10;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Верхний контур блока: путь по длине `s` от левого ската через прямую к правому. `tilt` — крутизна ската в этой точке. */
export function contourOf(w, rl = 0, rr = rl) {
  const a = clamp(rl, 0, w / 2);
  const b = clamp(rr, 0, w / 2);
  const arcL = a * SLIDE;
  const arcR = b * SLIDE;
  const flat = Math.max(0, w - a - b);
  const total = arcL + flat + arcR;
  const at = (s) => {
    if (s < arcL) {
      const tilt = SLIDE - Math.max(0, s) / a;
      return {
        x: a - a * Math.sin(tilt),
        y: a - a * Math.cos(tilt),
        nx: -Math.sin(tilt),
        ny: -Math.cos(tilt),
        tilt,
      };
    }
    if (s <= arcL + flat || !arcR)
      return { x: a + Math.min(flat, s - arcL), y: 0, nx: 0, ny: -1, tilt: 0 };
    const tilt = Math.min(SLIDE, (s - arcL - flat) / b);
    return {
      x: w - b + b * Math.sin(tilt),
      y: b - b * Math.cos(tilt),
      nx: Math.sin(tilt),
      ny: -Math.cos(tilt),
      tilt,
    };
  };
  return { at, total, arcL, arcR, flat, a, b, w };
}

/** Насколько точка далека от верхнего контура блока — мерка «лежит, а не висит» для тестов и сторожа кадров. */
export function distanceToContour(x, y, w, rl = 0, rr = rl) {
  const a = clamp(rl, 0, w / 2);
  const b = clamp(rr, 0, w / 2);
  if (x < a) return Math.abs(Math.hypot(x - a, y - a) - a);
  if (x > w - b) return Math.abs(Math.hypot(x - (w - b), y - b) - b);
  return Math.abs(y);
}

// Где лежит шапка — всегда одним куском (владелец 26.11: без разрывов и круглых обрубков). Кнопка и плашка (`part`) — на
// 60–85 % кромки со сдвигом; карточка, панель, окно — по всему верху, с краёв сползая на оба скругления.
function spanOf(rand, line, part) {
  const { total, arcL, arcR, w } = line;
  if (part) {
    const length = total * (0.6 + rand() * 0.25);
    const side = rand();
    let from;
    if (side < 0.42) from = rand() * arcL * 0.3;
    else if (side < 0.84) from = total - rand() * arcR * 0.3 - length;
    else from = (total - length) * (0.3 + rand() * 0.4);
    from = clamp(from, 0, total - length);
    return [from, from + length];
  }
  const from =
    rand() < 0.75 ? rand() * arcL * 0.45 : arcL * 0.45 + rand() * w * 0.03;
  const to =
    rand() < 0.75
      ? total - rand() * arcR * 0.45
      : total - arcR * 0.45 - rand() * w * 0.03;
  return [from, to];
}

// Тонкие места: слой плавно уходит почти в корку и так же плавно набирает толщину — пласт не рвётся.
function thinsOf(rand, w, [from, to]) {
  let count;
  if (w >= 700) count = 2 + (rand() < 0.5 ? 1 : 0);
  else if (w >= 420) count = 1 + (rand() < 0.5 ? 1 : 0);
  else if (w >= NARROW) count = rand() < 0.7 ? 1 : 0;
  else count = rand() < 0.35 ? 1 : 0;
  const length = to - from;
  return Array.from({ length: count }, (_, i) => ({
    centre: from + length * (0.14 + (0.72 * (i + 0.15 + rand() * 0.7)) / count),
    half: 18 + rand() * Math.min(54, length * 0.09),
    pull: 0.74 + rand() * 0.26,
  }));
}

// Толщина шапки по длине: тело, округлые комья разной высоты, тонкие места, мелкая рябь, круглые концы.
function thicknessOf(rand, line, [from, to], depth, maxUp) {
  const length = to - from;
  const fadeA = Math.min(
    length * 0.45,
    7 + rand() * Math.min(34, length * 0.25),
  );
  const fadeB = Math.min(
    length * 0.45,
    7 + rand() * Math.min(34, length * 0.25),
  );
  const count = Math.max(1, Math.round(length / (24 + rand() * 24)));
  const lumps = Array.from({ length: count }, (_, i) => {
    const centre = from + (length * (i + 0.1 + rand() * 0.8)) / count;
    const half = 9 + rand() * 24;
    const height = depth * (0.16 + rand() * rand() * 0.86);
    return { centre, half: Math.max(half, height * 1.8), height }; // высокий ком шире: толщина меняется плавно, без ступенек
  });
  const base = depth * (0.34 + rand() * 0.2);
  const waves = [
    [0.9, 0.19],
    [0.5, 0.43],
  ].map(([size, pace]) => ({
    size: (size * depth) / 10,
    pace: pace * (0.8 + rand() * 0.4),
    phase: rand() * Math.PI * 2,
  }));
  const round = (distance, fade) => {
    const k = clamp(distance / fade, 0, 1);
    return Math.sqrt(k * (2 - k));
  };
  // потолок высоты мягкий: у самой границы комья прижимаются, но не срезаются в плоскую макушку
  const knee = maxUp * 0.66;
  const under = (v) =>
    v <= knee
      ? v
      : knee + (maxUp - knee) * (1 - Math.exp((knee - v) / (maxUp - knee)));
  const crust = Math.min(clamp(depth * 0.2, 1.5, 2.4), maxUp);
  const thins = thinsOf(rand, line.w, [from, to]);
  return (s) => {
    const u = clamp((s - from) / length, 0, 1);
    let top = 0;
    let sum = 0;
    for (const lump of lumps) {
      const q = (s - lump.centre) / lump.half;
      if (q <= -1 || q >= 1) continue;
      const v = lump.height * (1 - q * q) ** 1.15; // купол с покатыми боками и мягким стыком, а не «зубец»
      sum += v;
      top = Math.max(top, v);
    }
    // у самых концов комья и рябь приглушены: к краю слой только убывает и спадает по дуге, а не задирается
    const near = clamp(Math.min(s - from, to - s) / END_CALM, 0, 1);
    let v =
      base * (0.72 + 0.56 * Math.sin(Math.PI * u)) +
      (top + (sum - top) * 0.24) * near;
    for (const wave of waves)
      v += wave.size * Math.sin(s * wave.pace + wave.phase) * near;
    v *= 1 - 0.5 * (line.at(s).tilt / SLIDE); // на скате держится меньше
    v = under(v);
    for (const thin of thins) {
      const q = (s - thin.centre) / thin.half;
      if (q > -1 && q < 1)
        v -=
          Math.max(0, v - crust) *
          (0.5 + 0.5 * Math.cos(Math.PI * q)) *
          thin.pull;
    }
    // тоньше корки пласт нигде не становится — кроме круглых концов, где сходит на нет
    return Math.max(crust, v) * round(s - from, fadeA) * round(to - s, fadeB);
  };
}

// Точка верха: от контура наружу, но больше вверх, чем вбок, — и никогда за боковой край блока.
function lifted(point, thickness, w) {
  const dx = point.nx * 0.55;
  const dy = point.ny * 0.55 - 0.45;
  const norm = Math.hypot(dx, dy) || 1;
  return [
    clamp(point.x + (dx / norm) * thickness, 0, w),
    point.y + (dy / norm) * thickness,
  ];
}
const sunk = (point, w) => [
  clamp(point.x - point.nx * OVERLAP, 0, w),
  point.y - point.ny * OVERLAP,
];

const draw = (points) =>
  points
    .map(([x, y], i) => `${i ? "L" : "M"}${round1(x)} ${round1(y)}`)
    .join(" ");
const back = (points) =>
  points.reduceRight(
    (text, [x, y]) => `${text} L${round1(x)} ${round1(y)}`,
    "",
  );

// Холодная тень в толще: своей волной по длине — то уже, то шире, иначе читается ровной полосой по низу.
function shadeOf(rand, depth) {
  const full = clamp(depth * 0.4, 2, 5.5); // голубая изнанка v4: заметная полоса по низу, а не волосок
  const [a, b] = [0.07 + rand() * 0.07, 0.19 + rand() * 0.12];
  const [p, q] = [rand() * Math.PI * 2, rand() * Math.PI * 2];
  return (s, t) =>
    Math.min(
      t * 0.5,
      full *
        clamp(
          0.55 + 0.45 * Math.sin(s * a + p) + 0.3 * Math.sin(s * b + q),
          0.08,
          1.2,
        ),
    );
}

const CONTACT = 1.8; // тоньше этого снег тени на блок не бросает: иначе по дуге тянется серая черта

function patchOf(line, span, thick, depth, shadeAt) {
  const [from, to] = span;
  const top = [];
  const base = [];
  const under = [];
  const touching = [[]];
  const steps = Math.max(4, Math.ceil((to - from) / STEP));
  for (let i = 0; i <= steps; i += 1) {
    const s = from + ((to - from) * i) / steps;
    const point = line.at(s);
    const t = thick(s);
    top.push(lifted(point, t, line.w));
    base.push(sunk(point, line.w));
    under.push(lifted(point, shadeAt(s, t), line.w));
    if (t >= CONTACT) touching[touching.length - 1].push(base[base.length - 1]);
    else if (touching[touching.length - 1].length) touching.push([]);
  }
  return {
    from,
    to,
    thick,
    peak: Math.min(...top.map((p) => p[1])),
    base: draw(base),
    contact: touching
      .filter((run) => run.length > 1)
      .map(draw)
      .join(" "),
    body: `${draw(top)}${back(base)} Z`,
    shade: `${draw(under)}${back(base)} Z`,
    rim: draw(top),
  };
}

// Случайное место на прямой части какого-нибудь комка, не ближе `air` к уже занятым.
function spotOn(rand, line, patches, taken, { half, minThick, air }) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const patch = patches[Math.floor(rand() * patches.length)];
    const low = Math.max(patch.from + half + 4, line.arcL + half + 1);
    const high = Math.min(
      patch.to - half - 4,
      line.arcL + line.flat - half - 1,
    );
    if (high <= low) continue;
    const s = low + rand() * (high - low);
    if (patch.thick(s) < minThick) continue;
    const x = line.at(s).x;
    if (taken.some((other) => Math.abs(other.x - x) < other.half + half + air))
      continue;
    taken.push({ x, half });
    return { x, patch, s };
  }
  return null;
}

// Свис кома через передний край: округлый, неровный, с одной стороны оттянут.
function lobeAt(rand, x, half, drop) {
  const lean = (rand() - 0.5) * half * 0.6;
  const left = 0.5 + rand() * 0.2;
  const right = 0.45 + rand() * 0.2;
  const d =
    `M${round1(x - half)} -1.4 ` +
    `C${round1(x - half * left)} -0.2 ${round1(x - half * 0.55 + lean)} ${round1(drop)} ${round1(x + lean)} ${round1(drop)} ` +
    `C${round1(x + half * 0.55 + lean)} ${round1(drop)} ${round1(x + half * right)} -0.2 ${round1(x + half)} -1.4 Z`;
  const shine = `M${round1(x - half * 0.34 + lean * 0.5)} ${round1(drop * 0.34)} Q${round1(x - half * 0.16 + lean)} ${round1(drop * 0.7)} ${round1(x + half * 0.12 + lean)} ${round1(drop * 0.74)}`;
  return { x: round1(x), half: round1(half), drop: round1(drop), d, shine };
}

function icicleAt(rand, x, length) {
  const width = 1.8 + rand() * 2.2;
  const lean = (rand() - 0.5) * 1.8;
  const y = -0.4;
  return {
    x: round1(x),
    length: round1(length),
    d:
      `M${round1(x - width / 2)} ${y} Q${round1(x - width * 0.3)} ${round1(y + length * 0.6)} ${round1(x + lean)} ${round1(y + length)} ` +
      `Q${round1(x + width * 0.3)} ${round1(y + length * 0.6)} ${round1(x + width / 2)} ${y} Z`,
    shine: `M${round1(x - width * 0.16)} ${round1(y + 1)} L${round1(x + lean * 0.5 - width * 0.07)} ${round1(y + length * 0.7)}`,
  };
}

// Блёстки в толще и крошки, что осыпаются с кромки.
function sparksOf(rand, line, patches) {
  const covered = patches.reduce(
    (sum, patch) => sum + patch.to - patch.from,
    0,
  );
  return Array.from({ length: Math.max(1, Math.round(covered / 58)) }, () => {
    const patch = patches[Math.floor(rand() * patches.length)];
    const s = patch.from + rand() * (patch.to - patch.from);
    const [x, y] = lifted(
      line.at(s),
      patch.thick(s) * (0.25 + rand() * 0.5),
      line.w,
    );
    return { x: round1(x), y: round1(y), r: round1(0.5 + rand() * 0.8) };
  });
}

function crumbsOf(rand, line, patches, fall, chance) {
  if (line.w < 90 || !patches.length || rand() >= chance) return [];
  return Array.from({ length: rand() < 0.35 ? 2 : 1 }, () => {
    const patch = patches[Math.floor(rand() * patches.length)];
    const point = line.at(
      patch.from + (patch.to - patch.from) * (0.15 + rand() * 0.7),
    );
    return {
      x: round1(point.x),
      y: round1(point.y + 0.5),
      size: round1(1.7 + rand() * 1.3),
      fall: round1(Math.max(4, fall * (0.55 + rand() * 0.45))),
      drift: round1((rand() - 0.5) * 8),
      time: round1(3.8 + rand() * 3.6),
      delay: round1(-rand() * 7),
    };
  });
}

function finish(line, patches, { lobes, icicles, sparks, crumbs }) {
  const peak = Math.min(0, ...patches.map((patch) => patch.peak));
  const lowest = Math.max(
    0,
    ...lobes.map((lobe) => lobe.drop),
    ...icicles.map((ice) => ice.length),
    line.a * (1 - Math.cos(SLIDE)),
    line.b * (1 - Math.cos(SLIDE)),
  );
  const pad = Math.ceil(-peak + 2);
  return {
    patches: patches.map(({ from, to, base, contact, body, shade, rim }) => ({
      from,
      to,
      base,
      contact,
      body,
      shade,
      rim,
    })),
    lobes,
    icicles,
    sparks,
    crumbs,
    pad,
    rise: round1(-peak),
    height: pad + Math.ceil(lowest + 5),
  };
}

const STACK = 24; // в отмеченной стопке (вопросы, списки) нижние строки без снега при зазоре до этого
const CHAIN = 14; // такой же блок вплотную сверху — тоже стопка (плашки и ссылки столбиком на телефоне)

/**
 * Какой снег поместится. В тесной стопке снег только у верхнего блока — у нижних его нет совсем (владелец 26.11: любой кусок в
 * щели читается обрывком). У остальных выше зазора до соседа сверху минус `AIR` шапка не растёт; над кем вплотную подпись —
 * низкая шапка.
 */
export function snowPlan({
  room,
  place = "",
  same = false,
  depth,
  maxUp = 40,
  hang = 6,
  ice = true,
}) {
  if ((place === "lower" && room <= STACK) || (same && room <= CHAIN))
    return null;
  const rise = Math.min(maxUp, room - AIR);
  if (room >= TIGHT) return { depth, maxUp: rise, hang, ice };
  if (rise < 2) return null;
  return {
    depth: Math.min(depth, rise * 1.2),
    maxUp: rise,
    hang: Math.min(hang, 3),
    ice: false,
  };
}

/**
 * Шапка на блоке. `w` — ширина, `rl` и `rr` — радиусы верхних углов, `seed` — своё зерно блока, `depth` — толщина снега,
 * `maxUp` — потолок высоты (под самой шапкой сайта и под соседом сверху), `hang` — насколько свис может зайти на лицо блока
 * (ограничен полем до подписи), `ice` — можно ли сосульки, `part` — кнопка или плашка: шапка на части кромки.
 */
export function capShape({
  w,
  rl = 12,
  rr = rl,
  seed = "block",
  depth = 8,
  maxUp = 40,
  hang = 6,
  ice = true,
  part = false,
}) {
  const key = `${w}:${rl}:${rr}:${seed}:${depth}:${maxUp}:${hang}:${ice ? 1 : 0}:${part ? 1 : 0}`;
  let shape = shapes.get(key);
  if (!shape) {
    if (shapes.size >= SHAPES_LIMIT) shapes.delete(shapes.keys().next().value);
    shape = buildCapShape({ w, rl, rr, seed, depth, maxUp, hang, ice, part });
    shapes.set(key, shape);
  }
  return shape;
}

// Форма — чистая функция входов (зерно от seed и ширины): то же значение отдаём тем же объектом, а не строим заново при каждом
// монтировании карточки (прокрутка каталога перемонтировала шапки и считала их заново). Не более SHAPES_LIMIT последних.
const SHAPES_LIMIT = 600;
const shapes = new Map();

function buildCapShape({ w, rl, rr, seed, depth, maxUp, hang, ice, part }) {
  const rand = rng(
    (seedOf(seed) ^ Math.imul(Math.round(w) + 17, 2654435761)) >>> 0,
  );
  for (let i = 0; i < 4; i += 1) rand(); // первые числа у близких зёрен похожи
  const line = contourOf(w, rl, rr);
  const narrow = w < NARROW;
  const shadeAt = shadeOf(rand, depth);
  const span = spanOf(rand, line, part);
  // у соседних карточек и толщина своя: от тонковатой до пышной
  const patches = [
    patchOf(
      line,
      span,
      thicknessOf(rand, line, span, depth * (0.76 + rand() * 0.52), maxUp),
      depth,
      shadeAt,
    ),
  ];
  const taken = [];
  const lobes = [];
  let wanted = 0;
  if (hang > 0 && patches.length) {
    if (narrow) wanted = rand() < 0.45 ? 1 : 0;
    else if (w < 460)
      wanted = (rand() < 0.72 ? 1 : 0) + (rand() < 0.28 ? 1 : 0);
    else wanted = 1 + (rand() < 0.7 ? 1 : 0);
  }
  for (let i = 0; i < wanted; i += 1) {
    const half = narrow ? 3.5 + rand() * 6 : 5 + rand() * 14;
    const spot = spotOn(rand, line, patches, taken, {
      half,
      minThick: depth * 0.3,
      air: 14,
    });
    if (spot)
      lobes.push(lobeAt(rand, spot.x, half, hang * (0.5 + rand() * 0.5)));
  }
  const icicles = [];
  let drips = 0;
  if (ice && hang > 0 && patches.length) {
    if (narrow) drips = rand() < 0.22 ? 1 : 0;
    else if (rand() < 0.58) drips = 1 + (rand() < 0.5 ? 1 : 0);
  }
  for (let i = 0; i < drips; i += 1) {
    // не частоколом: сосулька не ближе 36 точек от соседней сосульки и свиса
    const spot = spotOn(rand, line, patches, taken, {
      half: 2,
      minThick: 1.4,
      air: 36,
    });
    if (spot)
      icicles.push(
        icicleAt(rand, spot.x, Math.max(3.5, hang * (0.5 + rand() * 1.1))),
      );
  }
  return finish(line, patches, {
    lobes,
    icicles,
    sparks: patches.length ? sparksOf(rand, line, patches) : [],
    crumbs: crumbsOf(rand, line, patches, hang + 6, 0.3),
  });
}
