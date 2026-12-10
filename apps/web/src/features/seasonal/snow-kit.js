// Геометрия новогоднего набора v2: снег на кромке карточки, сугроб, гирлянда. Чистые функции без DOM; рисуют их
// SnowCap.jsx, SnowDrift.jsx и Garland.jsx. Образец — `gen/kit.js` доски «Новый год 2.0» (13.11.2026): путь строится под ширину
// и радиус карточки и ничего не растягивает (никакого preserveAspectRatio="none").
// 14.11.2026 (правка владельца: «снег растягивался, без пустых зазоров, больше зимы»): шапка и сугроб строятся под ТОЧНУЮ
// ширину блока (без шага 4 px), шапка обхватывает углы и свисает по бокам, сугроб набит в углы и не сходит на нет у краёв,
// три слоя и блёстки.

const round1 = (value) => Math.round(value * 10) / 10;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x, centre, width) => Math.exp(-(((x - centre) / width) ** 2));

// Детерминированный генератор: у одной и той же карточки один и тот же снег (seed — от её id).
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Число из строки: seed от id карточки. */
export function seedOf(text) {
  let hash = 2166136261;
  for (const char of String(text))
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0 || 1;
}

const cache = new Map();
const remember = (key, build) => {
  if (!cache.has(key)) {
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    cache.set(key, build());
  }
  return cache.get(key);
};

/**
 * Снег на верхней кромке карточки. Нижняя граница снега идёт по контуру карточки (бок → скругление → верх → скругление → бок),
 * верхняя — тот же контур, отодвинутый наружу на толщину t(s). Снег обхватывает оба угла: у края он тоньше (но не нулевой, конец
 * скруглён), к середине скругления набирает толщину и свисает по боку на 2/3 радиуса. На верху холмики, местами снег чуть
 * свисает на лицо карточки (1–4 px), чтобы он лежал, а не был наклеен. Путь строится под ТОЧНУЮ ширину: никаких шагов и растяжек.
 *
 * `kl` и `kr` (0..1) — во сколько раз сжат вылет шапки вбок слева и справа: у соседних карточек шапки не должны касаться друг
 * друга (владелец 20.11.2026), поэтому снег на стыке заканчивается в пределах своей карточки с зазором до соседней. 1 — вылет
 * как у одинокой карточки (бок наружу на толщину снега), 0 — снег не выходит за боковой край.
 */
export function snowCapShape({
  w,
  r = 16,
  seed = 1,
  t = 13,
  kl = 1,
  kr = 1,
  ice = true,
  lip = false,
}) {
  const left = Math.round(Math.min(1, Math.max(0, kl)) * 20) / 20;
  const right = Math.round(Math.min(1, Math.max(0, kr)) * 20) / 20;
  return remember(
    `cap:${seed}:${w}:${r}:${t}:${left}:${right}:${ice ? 1 : 0}:${lip ? 1 : 0}`,
    () => buildCap({ w, r, seed, t, kl: left, kr: right, ice, lip }),
  );
}

function buildCap({ w, r, seed, t, kl = 1, kr = 1, ice = true, lip = false }) {
  const rand = rng(seed * 7919 + Math.round(w));
  const rad = Math.max(0, Math.min(r, w / 2));
  // Свес по бокам («уши»): короткий и несимметричный — слева и справа разной длины.
  const dl = rad * (0.08 + rand() * 0.16) + 1.5;
  const dr = rad * (0.1 + rand() * 0.3) + 1.5;
  const arc = (Math.PI * rad) / 2;
  const top = Math.max(0, w - 2 * rad);
  const total = dl + arc + top + arc + dr;
  const at = (s) => {
    if (s <= dl) return { x: 0, y: rad + dl - s, nx: -1, ny: 0 };
    s -= dl;
    if (s <= arc) {
      const a = Math.PI + (s / arc) * (Math.PI / 2);
      return {
        x: rad + rad * Math.cos(a),
        y: rad + rad * Math.sin(a),
        nx: Math.cos(a),
        ny: Math.sin(a),
      };
    }
    s -= arc;
    if (s <= top) return { x: rad + s, y: 0, nx: 0, ny: -1 };
    s -= top;
    if (s <= arc) {
      const a = 1.5 * Math.PI + (s / arc) * (Math.PI / 2);
      return {
        x: w - rad + rad * Math.cos(a),
        y: rad + rad * Math.sin(a),
        nx: Math.cos(a),
        ny: Math.sin(a),
      };
    }
    s -= arc;
    return { x: w, y: rad + Math.min(s, dr), nx: 1, ny: 0 };
  };
  const lumpCount = Math.max(2, Math.round(top / 34));
  const lumps = Array.from({ length: lumpCount }, (_, i) => ({
    c: dl + arc + (top * (i + 0.15 + rand() * 0.7)) / lumpCount,
    wdt: 11 + rand() * 18,
    h: t * (0.28 + rand() * 0.55),
  }));
  const sags = Array.from(
    { length: Math.max(1, Math.round(top / 70)) },
    () => ({
      c: dl + arc + top * rand(),
      wdt: 6 + rand() * 10,
      h: 1.6 + rand() * 2.4,
    }),
  );
  // Вторая октава: мелкая рябь по верху (три волны с разными шагами и фазами) — снег пушистый, а не вылеплен из теста.
  const grain = [0, 1, 2].map((k) => ({
    a: (t / 13) * [0.95, 0.6, 0.38][k],
    f: [0.2, 0.47, 0.93][k] * (0.85 + rand() * 0.3),
    p: rand() * Math.PI * 2,
  }));
  const edge = 2.4;
  const settle = dl * 0.7 + arc * 0.4;
  const thick = (s) => {
    const e = Math.min(s, total - s);
    let v = edge + (t * 0.64 - edge) * smooth(0, settle, e);
    v += t * 0.14 * bump(e, dl + arc * 0.5, arc * 0.5);
    // Широкий верх: посередине снег толще, чем у краёв (на узкой карточке почти незаметно).
    const u = top > 0 ? (s - dl - arc) / top : 0;
    if (u > 0 && u < 1)
      v *= 1 + 0.3 * Math.sin(Math.PI * u) * smooth(140, 420, top);
    const lumpFade = smooth(dl + arc * 0.5, dl + arc + 8, e);
    for (const l of lumps) v += l.h * bump(s, l.c, l.wdt) * lumpFade;
    for (const g of grain) v += g.a * Math.sin(s * g.f + g.p) * lumpFade;
    return Math.max(edge, v);
  };
  const hang = (s) => {
    const e = Math.min(s, total - s);
    let v = 0.6 + 1.1 * smooth(0, dl * 0.5, e);
    for (const g of sags) v += g.h * bump(s, g.c, g.wdt);
    return v;
  };
  const outer = [];
  const inner = [];
  const under = [];
  for (let s = 0; s <= total + 0.01; s += 1.6) {
    const p = at(Math.min(s, total));
    const tt = thick(s);
    const oo = hang(s);
    // вылет вбок сжимается по соседу (kl, kr); вверх снег лежит как прежде
    const side = p.nx < 0 ? kl : p.nx > 0 ? kr : 1;
    const ub = lip ? Math.min(tt, 2) : Math.min(tt, 3.6);
    if (lip) {
      // Снег внутри карточки (у неё свой overflow: hidden, наружу не выйти): ложится полосой вдоль верхней кромки, нижний край
      // комками уходит внутрь; кромка карточки на 1,4 px прикрыта, чтобы не просвечивала рамка.
      // у углов полоса тоньше (иначе скруглённые углы карточки белеют «ушами»), посередине толще
      const ease =
        0.38 +
        0.62 * smooth(dl + arc * 0.5, dl + arc + 14, Math.min(s, total - s));
      const depth = Math.min(tt, t) * ease;
      outer.push([p.x - p.nx * depth, p.y - p.ny * depth]);
      inner.push([p.x + p.nx * 1.4, p.y + p.ny * 1.4]);
      under.push([p.x - p.nx * (depth - ub), p.y - p.ny * (depth - ub)]);
    } else {
      outer.push([p.x + p.nx * tt * side, p.y + p.ny * tt]);
      inner.push([p.x - p.nx * oo, p.y - p.ny * oo]);
      under.push([p.x + p.nx * ub * side, p.y + p.ny * ub]);
    }
  }
  const pt = ([x, y]) => `${round1(x)} ${round1(y)}`;
  const line = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${pt(p)}`).join(" ");
  const back = (pts) =>
    pts
      .slice()
      .reverse()
      .map((p) => `L${pt(p)}`)
      .join(" ");
  const chord = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / 2;
  const first = 0;
  const last = outer.length - 1;
  // Концы скруглены полукруглыми дужками: снег не «обрывается», а закругляется на боку.
  const body =
    `${line(outer)} A${round1(chord(outer[last], inner[last]))} ${round1(chord(outer[last], inner[last]))} 0 0 1 ${pt(inner[last])} ` +
    `${back(inner).replace(/^L[^L]+/, "")} ` +
    `A${round1(chord(inner[first], outer[first]))} ${round1(chord(inner[first], outer[first]))} 0 0 1 ${pt(outer[first])} Z`;
  const shade = lip
    ? `${line(outer)} ${back(under)} Z`
    : `${line(under)} ${back(inner)} Z`;
  const rim = lip ? line(inner) : line(outer);
  const sparks = Array.from(
    { length: Math.max(3, Math.round(top / 52)) },
    () => {
      const s = dl + arc + top * rand();
      const p = at(s);
      return {
        cx: round1(p.x),
        cy: round1(
          lip
            ? p.y + thick(s) * (0.25 + rand() * 0.4)
            : p.y - thick(s) * (0.3 + rand() * 0.45),
        ),
        r: round1(0.7 + rand() * 0.7),
      };
    },
  );
  // Сосульки: у половины карточек их нет; у остальных одна–три, короткие, левее правого угла (там сердечко и кнопки карточки).
  const icicles = [];
  const room = Math.min(top - 24, w * 0.66 - rad);
  if (ice && room > 40 && rand() < 0.42) {
    const count = 1 + (rand() < 0.45 ? 1 : 0) + (rand() < 0.2 ? 1 : 0);
    let x = rad + 12 + rand() * Math.min(room * 0.35, 60);
    for (let i = 0; i < count && x < rad + room; i += 1) {
      const s = dl + arc + (x - rad);
      const base = lip ? Math.min(thick(s), t) : hang(s);
      icicles.push({
        x: round1(x),
        y: round1(base - 0.6),
        w: round1((2.2 + rand() * 2.4) * (t / 13)),
        len: round1((6 + rand() * 8 + (rand() < 0.15 ? 6 : 0)) * (t / 13)),
        lean: round1((rand() - 0.5) * 1.6),
      });
      x += 34 + rand() * 60;
    }
  }
  const pad = lip ? 2 : t * 1.9 + 2;
  return {
    lip,
    icicles,
    body,
    shade,
    rim,
    sparks,
    pad: round1(pad),
    height: round1(
      pad + rad + Math.max(dl, dr, ...icicles.map((c) => c.y + c.len + 2)) + 3,
    ),
    width: round1(w + 2),
  };
}

/**
 * Сугроб снизу внутри баннера или панели: три слоя (дальний сизый, средний, передний белый), снег набит в оба угла, а не
 * сходит у краёв на нет; посередине волны и холмики. Ширина углов считается от ширины блока (`reach` ≈ 13–20 % ширины).
 * Возвращает пути слоёв, кромку, блёстки и высоту.
 */
export function snowDriftShape({ w, h = 30, seed = 3 }) {
  return remember(`drift:${seed}:${w}:${h}`, () => buildDrift({ w, h, seed }));
}

function terrain({ w, rand, base, pile, lump, lumpW, wave, phase }) {
  const reachL = Math.min(w * 0.42, Math.max(64, w * (0.13 + rand() * 0.07)));
  const reachR = Math.min(w * 0.42, Math.max(64, w * (0.13 + rand() * 0.07)));
  const pileL = pile * (0.9 + rand() * 0.25);
  const pileR = pile * (0.9 + rand() * 0.25);
  const lumps = Array.from({ length: Math.max(3, Math.round(w / 64)) }, () => ({
    c: w * rand(),
    wdt: lumpW * (0.7 + rand() * 0.9),
    h: lump * (0.45 + rand() * 0.75),
  }));
  const period = w / (3 + rand() * 2.5);
  return (x) => {
    let v = base + wave * Math.sin((x / period) * Math.PI * 2 + phase);
    v += pileL * Math.exp(-((x / reachL) ** 2) * 2);
    v += pileR * Math.exp(-(((w - x) / reachR) ** 2) * 2);
    for (const l of lumps) v += l.h * bump(x, l.c, l.wdt);
    return v;
  };
}

function buildDrift({ w, h, seed }) {
  const rand = rng(seed * 104729 + Math.round(w));
  const rises = {
    back: terrain({
      w,
      rand,
      base: h * 0.88,
      pile: h * 0.5,
      lump: h * 0.18,
      lumpW: 38,
      wave: h * 0.07,
      phase: rand() * 6.28,
    }),
    mid: terrain({
      w,
      rand,
      base: h * 0.66,
      pile: h * 0.75,
      lump: h * 0.2,
      lumpW: 30,
      wave: h * 0.06,
      phase: rand() * 6.28,
    }),
    front: terrain({
      w,
      rand,
      base: h * 0.44,
      pile: h * 0.95,
      lump: h * 0.26,
      lumpW: 26,
      wave: h * 0.07,
      phase: rand() * 6.28,
    }),
  };
  let peak = 0;
  for (const rise of Object.values(rises))
    for (let x = 0; x <= w; x += 2) peak = Math.max(peak, rise(x));
  const height = Math.ceil(peak + 5);
  const surface = (rise) => {
    let line = "";
    for (let x = 0; x <= w + 0.01; x += 2)
      line += `${x ? " L" : "M"}${round1(x)} ${round1(height - rise(x))}`;
    return line;
  };
  const area = (rise) =>
    `M0 ${height} L${surface(rise).slice(1)} L${round1(w)} ${height} Z`;
  const glints = Array.from(
    { length: Math.max(3, Math.round(w / 170)) + 2 },
    () => {
      const x = 12 + rand() * (w - 24);
      return {
        cx: round1(x),
        cy: round1(height - rises.front(x) - 3 - rand() * 5),
        g: round1(2.6 + rand() * 2.2),
      };
    },
  );
  const dots = Array.from({ length: Math.round(w / 26) }, () => {
    const x = rand() * w;
    return {
      cx: round1(x),
      cy: round1(height - rises.front(x) * (0.15 + rand() * 0.8)),
      r: round1(0.5 + rand() * 0.8),
    };
  });
  return {
    back: area(rises.back),
    mid: area(rises.mid),
    front: area(rises.front),
    rim: surface(rises.front),
    midRim: surface(rises.mid),
    glints,
    dots,
    height,
  };
}

// Цвета диодов — номера градиентов спрайта (`SeasonSprite.jsx`): синий, зелёный, красный, жёлтый, бирюзовый, розовый,
// фиолетовый, оранжевый.
export const LED_TONES = Object.freeze([0, 1, 2, 3, 4, 5, 6, 7]);

// Цвет следующего диода: случайный, но не как у `keep` предыдущих — цвета перемешаны, а не чередуются по кругу.
function pickTone(rand, recent, keep) {
  const last = recent.slice(-keep);
  const free = LED_TONES.filter((tone) => !last.includes(tone));
  const tone = free[Math.floor(rand() * free.length)];
  recent.push(tone);
  return tone;
}

const between = (rand, [from, to]) => from + rand() * (to - from);
const LED = {
  length: [58, 214], // пролёт провода
  sag: [2.5, 11.5], // провис: длинные пролёты висят ниже, короткие натянуты
  top: [2.5, 6.5], // высота подвеса
  step: [8.5, 18.5], // шаг диодов
  radius: [1.8, 2.5],
  stem: [1.6, 4.2], // ножка от провода до капли
};

function spans(w, rand) {
  const list = [];
  let x = 0;
  let y = between(rand, LED.top);
  while (x < w) {
    const size = between(rand, LED.length);
    const long = (size - LED.length[0]) / (LED.length[1] - LED.length[0]);
    const span = {
      x0: x,
      y0: y,
      x1: x + size,
      y1: between(rand, LED.top),
      sag:
        LED.sag[0] + (LED.sag[1] - LED.sag[0]) * (0.55 * long + 0.45 * rand()),
    };
    list.push(span);
    x = span.x1;
    y = span.y1;
  }
  const last = list[list.length - 1];
  // последний пролёт кончается ровно у края; от него остался хвостик — тянется предыдущий
  if (list.length > 1 && w - last.x0 < 44) {
    list.pop();
    list[list.length - 1].x1 = w;
  } else {
    last.sag *= Math.min(1, (w - last.x0) / LED.length[0]);
    last.x1 = w;
  }
  return list;
}

// Точка провода под абсциссой x: квадратичная дуга, в середине провисает ровно на `sag` ниже прямой между подвесами.
function pointOn(list, x) {
  const span = list.find((one) => x <= one.x1) || list[list.length - 1];
  const width = span.x1 - span.x0;
  const t = Math.min(1, Math.max(0, (x - span.x0) / width));
  return {
    y: span.y0 + (span.y1 - span.y0) * t + 4 * span.sag * t * (1 - t),
    slope: (span.y1 - span.y0 + 4 * span.sag * (1 - 2 * t)) / width,
  };
}

const wirePath = (list, shift = 0) =>
  list
    .map(
      (span, index) =>
        `${index ? "" : `M${round1(span.x0)} ${round1(span.y0 + shift)} `}Q ${round1((span.x0 + span.x1) / 2)} ${round1((span.y0 + span.y1) / 2 + span.sag * 2 - shift * 1.2)} ${round1(span.x1)} ${round1(span.y1 + shift)}`,
    )
    .join(" ");

/**
 * Гирлянда под шапкой окна и на панелях (вид выбран владельцем 25.11): мелкие диоды восьми цветов на проводе от края до
 * края. Пролёты, провисы и шаг диодов идут одним случайным рядом из одного зерна слева направо: узор нигде не повторяется,
 * а растянутое окно только дописывает ряд. Свечение разложено на три слоя (диоды по очереди): мерцает opacity слоя.
 */
export function garlandShape({ w }) {
  return remember(`garland:${w}`, () => buildGarland(Math.max(60, w)));
}

function buildGarland(w) {
  const rand = rng(4096);
  const list = spans(w, rng(8128));
  const bulbs = [];
  const glows = [[], [], []];
  const recent = [];
  let depth = 0;
  for (
    let x = 8 + rand() * LED.step[0];
    x < w - 6;
    x += between(rand, LED.step)
  ) {
    const point = pointOn(list, x);
    const radius = round1(between(rand, LED.radius));
    const stem = round1(between(rand, LED.stem));
    const tone = pickTone(rand, recent, 2);
    const angle = round1(
      ((Math.atan(point.slope) * 180) / Math.PI) * 0.55 + (rand() - 0.5) * 56,
    );
    const y = round1(point.y + stem);
    glows[bulbs.length % 3].push({
      cx: round1(x),
      cy: round1(y + radius - 0.6),
      tone,
    });
    bulbs.push({ x: round1(x), y, angle, tone, radius, stem });
    depth = Math.max(depth, y + radius * 2);
  }
  return {
    wire: wirePath(list),
    strand: wirePath(list, 0.9),
    bulbs,
    glows,
    height: Math.ceil(depth + 3),
  };
}

/**
 * Гирлянда-спираль вокруг разделительной линии рейки (владелец 25.11: «чтобы она вот эту линию… как будто обвивала»). Провод —
 * винтовая линия вокруг вертикального стержня `x0`: x = x0 + R·sin θ, y растёт с θ, глубина z = cos θ. Передняя половина витка
 * (z ≥ 0) проходит перед линией, задняя — за ней: её рисуют первой, поверх неё стержень, а уже поверх стержня переднюю. Смотрим
 * чуть сверху (`tilt`): передние дуги ложатся ниже задних, и виток читается объёмным. Витки тугие (владелец 25.11: «чтобы они
 * ближе соприкасались к линии»): радиус — несколько точек, лампочки сидят у самой линии по обе стороны и висят вниз, чуть наружу;
 * задние меньше и тусклее. Разрезы витка — в крайних точках силуэта (θ = π/2 + πn), как у настоящей спирали. Лампочки — те же
 * диоды, что у гирлянды под шапкой (владелец 25.11: «везде новые диоды»): размер и ножка берутся из тех же пределов.
 */
export function spiralShape({
  height,
  x0,
  radius = 4.5,
  period = 52,
  tilt = 3,
}) {
  return remember(`spiral:${height}:${x0}:${radius}:${period}:${tilt}`, () =>
    buildSpiral({ height, x0, radius, period, tilt }),
  );
}

function buildSpiral({ height, x0, radius, period, tilt }) {
  const k = period / (Math.PI * 2);
  const point = (theta) => ({
    x: x0 + radius * Math.sin(theta),
    y: 4 + k * theta + tilt * (Math.cos(theta) - 1),
    z: Math.cos(theta),
  });
  const last = Math.max(0, (height - 16) / k);
  const step = Math.PI / 18;
  const front = [];
  const back = [];
  let run = [];
  let facing = Math.cos(0) >= 0;
  const flush = () => {
    if (run.length > 1)
      (facing ? front : back).push(
        `M${run.map((p) => `${round1(p.x)} ${round1(p.y)}`).join("L")}`,
      );
  };
  // шаг дробится на границах π/2 + πn, чтобы передние и задние дуги сходились точно в крайних точках
  const marks = [];
  for (let theta = 0; theta < last; theta += step) marks.push(theta);
  for (let edge = Math.PI / 2; edge < last; edge += Math.PI) marks.push(edge);
  marks.push(last);
  marks.sort((a, b) => a - b);
  let previous = null;
  for (const theta of marks) {
    if (previous !== null && theta - previous < 1e-6) continue;
    const mid = previous === null ? theta : (previous + theta) / 2;
    const next = Math.cos(mid) >= 0;
    if (previous !== null && next !== facing) {
      flush();
      facing = next;
      run = [point(previous)];
    }
    run.push(point(theta));
    previous = theta;
  }
  flush();
  const bulbs = [];
  const glows = { front: [[], [], []], back: [[], [], []] };
  const spots = [0.4, 1.6, 1];
  const paint = rng(6174);
  const sizes = rng(2718);
  const recent = [];
  let count = 0;
  for (let turn = 0; turn * Math.PI * 2 < last; turn += 1) {
    for (const [index, at] of spots.entries()) {
      // задняя лампочка (θ = π) — через виток, чтобы сзади было реже, чем спереди
      if (index === 2 && turn % 2) continue;
      const theta = turn * Math.PI * 2 + at * Math.PI;
      if (theta > last - 0.2) continue;
      const p = point(theta);
      const behind = p.z < 0;
      // слой мерцания — по очереди, цвет — тот же ряд из восьми, что и у гирлянды под шапкой
      const layer = count % 3;
      const tone = pickTone(paint, recent, 1);
      count += 1;
      const side = Math.sin(theta);
      // передние — диоды верхней половины пределов гирлянды, задние — мельче передних
      const full = between(sizes, [
        (LED.radius[0] + LED.radius[1]) / 2,
        LED.radius[1],
      ]);
      const radius = round1(behind ? full * 0.76 : full);
      const stem = round1(
        between(sizes, [LED.stem[0], (LED.stem[0] + LED.stem[1]) / 2]) *
          (behind ? 0.8 : 1),
      );
      const bulb = {
        x: round1(p.x),
        y: round1(p.y + stem),
        angle: Math.abs(side) < 0.2 ? 0 : side > 0 ? -20 : 20,
        radius,
        stem,
        tone,
        behind,
      };
      bulbs.push(bulb);
      glows[behind ? "back" : "front"][layer].push({
        cx: bulb.x,
        cy: round1(bulb.y + radius - 0.6),
        r: behind ? 4.5 : 6.2,
        tone,
      });
    }
  }
  return { front, back, bulbs, glows, height };
}
