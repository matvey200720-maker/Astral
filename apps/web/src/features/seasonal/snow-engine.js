// Падающий снег v3 (22.11.2026): холст 2D вместо повторяющихся плиток. Три слоя глубины, у каждой снежинки свой размер, скорость,
// покачивание и прозрачность; общий ветер с редкими порывами. Выглядит как кадр снегопада, а не как узор:
//   far  — дальний: мелкие тусклые точки, медленно;
//   mid  — средний: мягкие хлопья, часть из них — настоящие шестилучевые снежинки;
//   near — ближний: редкие крупные размытые пятна (как не в фокусе), чуть быстрее и сильнее раскачиваются.
// Дёшево: все рисунки готовятся один раз в спрайты, кадр — несколько десятков `drawImage`; цикл общий на все холсты окна, идёт не
// быстрее 30 кадров в секунду и стоит, пока нет ни одного холста в движении (скрытое окно, пауза внимания, закрытая страница).
// Без движения (выключено в настройках или система просит меньше движения) холст рисуется один раз — лёгкий статичный снег.
import { flakePath } from "./flake-geometry.js";
import { rng } from "./snow-kit.js";

const TAU = Math.PI * 2;
const FRAME_MS = 1000 / 30;
const STILL_SHARE = 0.6;
const MAX_STEP = 0.05;

// Правило (ведущая, 22.11): чёткая векторная снежинка в поле страницы — не крупнее `CRISP_MAX` px (крупнее она читается как потерявшийся значок
// интерфейса). Ближний слой — мягкие размытые хлопья с малой непрозрачностью и медленным вращением.
export const CRISP_MAX = 10;

// Плотность — штук на мегапиксель при `density = 1`; прочее — доли диапазонов [от, до].
export const LAYERS = Object.freeze([
  {
    name: "far",
    perMpx: 80,
    radius: [0.7, 1.25],
    fall: [15, 25],
    alpha: [0.36, 0.66],
    sway: [3, 7],
    depth: 0.45,
    sprite: "dot",
    crisp: 0,
    blurred: 0,
  },
  {
    name: "mid",
    perMpx: 30,
    radius: [1.8, 3.4],
    fall: [30, 46],
    alpha: [0.6, 0.95],
    sway: [8, 17],
    depth: 1,
    sprite: "soft",
    crisp: 0.32,
    blurred: 0,
  },
  {
    name: "near",
    perMpx: 9,
    radius: [4.5, 9],
    fall: [58, 88],
    alpha: [0.2, 0.4],
    sway: [14, 28],
    depth: 1.9,
    sprite: "bokeh",
    crisp: 0,
    blurred: 0.5,
  },
]);

const between = ([from, to], t) => from + (to - from) * t;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ── спрайты ──

const sprites = new Map();
// В потоке снега (`snow-worker.js`) нет `document`: спрайты там — OffscreenCanvas.
const makeCanvas = (size) => {
  const canvas =
    typeof document === "undefined"
      ? new OffscreenCanvas(size, size)
      : document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
};

// Ветер, px/с: ровный снос вправо плюс медленные волны и редкий порыв (общий для всех слоёв, слои берут свою долю `depth`).
export const windAt = (seconds) =>
  5 +
  6 * Math.sin(seconds * 0.11) +
  3.5 * Math.sin(seconds * 0.37 + 2) +
  13 * Math.max(0, Math.sin(seconds * 0.063 + 1)) ** 7;

function dotSprite() {
  const canvas = makeCanvas(32);
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(246,250,255,1)");
  g.addColorStop(0.3, "rgba(226,238,255,.72)");
  g.addColorStop(1, "rgba(206,224,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return canvas;
}

function softSprite() {
  const canvas = makeCanvas(64);
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.34, "rgba(240,247,255,.82)");
  g.addColorStop(0.62, "rgba(214,230,255,.28)");
  g.addColorStop(1, "rgba(200,220,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}

// Крупное пятно не в фокусе: почти ровный диск с чуть более светлой кромкой — так выглядят снежинки у самого объектива.
function bokehSprite() {
  const canvas = makeCanvas(96);
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, "rgba(236,244,255,.7)");
  g.addColorStop(0.5, "rgba(236,244,255,.72)");
  g.addColorStop(0.8, "rgba(236,244,255,.42)");
  g.addColorStop(1, "rgba(236,244,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  return canvas;
}

// Настоящая снежинка: те же штрихи, что у значков (`flake-geometry.js`), с лёгким свечением.
function flakeSprite(design) {
  const size = 96;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 26, size / 26);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const path = new Path2D(flakePath(design));
  ctx.strokeStyle = "rgba(190,214,255,.5)";
  ctx.lineWidth = 3.6;
  ctx.stroke(path);
  ctx.strokeStyle = "rgba(255,255,255,1)";
  ctx.lineWidth = 1.9;
  ctx.stroke(path);
  return canvas;
}

// Хлопья не в фокусе (ближний слой): мягкие круглые пятна без рисунка. Три вида чуть различаются плотностью и кромкой; рисунок луча у
// размытого хлопка читался значком (ведущая 22.11), поэтому его здесь нет.
const BLUR_LOOK = {
  a: [0.3, 0.2, 0.34],
  b: [0.24, 0.26, 0.5],
  c: [0.34, 0.14, 0.26],
};

function blurredFlakeSprite(design) {
  const size = 96;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const [core, mid, edge] = BLUR_LOOK[design] || BLUR_LOOK.a;
  const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, `rgba(236,244,255,${core})`);
  g.addColorStop(0.55, `rgba(232,241,255,${mid})`);
  g.addColorStop(0.82, `rgba(226,238,255,${edge * 0.5})`);
  g.addColorStop(1, "rgba(226,238,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function spriteFor(key) {
  if (!sprites.has(key)) {
    const make = {
      dot: dotSprite,
      soft: softSprite,
      bokeh: bokehSprite,
      "flake-a": () => flakeSprite("a"),
      "flake-b": () => flakeSprite("b"),
      "flake-c": () => flakeSprite("c"),
      "blur-a": () => blurredFlakeSprite("a"),
      "blur-b": () => blurredFlakeSprite("b"),
      "blur-c": () => blurredFlakeSprite("c"),
    }[key];
    sprites.set(key, make());
  }
  return sprites.get(key);
}

// ── частицы ──

function seedParticles(w, h, density, seed, names) {
  const rand = rng(seed);
  const area = (w * h) / 1e6;
  const list = [];
  for (const layer of LAYERS) {
    if (names && !names.includes(layer.name)) continue;
    const count = Math.max(2, Math.round(area * layer.perMpx * density));
    for (let i = 0; i < count; i += 1) {
      const crisp = rand() < layer.crisp;
      const blurred = !crisp && rand() < layer.blurred;
      const radius = between(layer.radius, rand());
      list.push({
        layer,
        x: rand() * w,
        y: rand() * h,
        r: radius,
        fall: between(layer.fall, rand()),
        // настоящие снежинки — штучные и яркие: на них глаз и держится
        alpha: crisp ? 0.6 + rand() * 0.3 : between(layer.alpha, rand()),
        sway: between(layer.sway, rand()),
        rate: 0.35 + rand() * 0.55,
        phase: rand() * TAU,
        // у настоящей снежинки размер побольше: на крошечной рисунок не читается
        flake: crisp
          ? `flake-${"abc"[Math.floor(rand() * 3)]}`
          : blurred
            ? `blur-${"abc"[Math.floor(rand() * 3)]}`
            : "",
        turn: rand() * TAU,
        // вращение медленное: у размытых хлопьев — оборот за минуту-две
        spin: (rand() - 0.5) * (blurred ? 0.14 : 0.6),
      });
    }
  }
  return list;
}

function paint(ctx, particles, w, h, seconds, scale) {
  ctx.clearRect(0, 0, w * scale, h * scale);
  for (const p of particles) {
    // у нижнего края снег гаснет, чтобы не обрываться на кромке окна
    const fade = 1 - smooth(h - 56, h, p.y);
    // у верхнего — появляется: не возникает из воздуха
    const rise = smooth(-4, 26, p.y);
    const alpha = p.alpha * fade * rise;
    if (alpha < 0.02) continue;
    const x = p.x + p.sway * Math.sin(seconds * p.rate + p.phase);
    ctx.globalAlpha = alpha;
    if (p.flake) {
      // чёткие значки мелкие (≤ CRISP_MAX), размытые хлопья — крупные пятна
      const size = p.flake.startsWith("blur")
        ? p.r * 5
        : Math.min(CRISP_MAX, Math.max(8, p.r * 3.4));
      ctx.save();
      ctx.translate(x * scale, p.y * scale);
      ctx.rotate(p.turn + p.spin * seconds);
      const half = (size / 2) * scale;
      ctx.drawImage(spriteFor(p.flake), -half, -half, half * 2, half * 2);
      ctx.restore();
    } else {
      const size =
        p.layer.sprite === "dot"
          ? p.r * 3.2
          : p.layer.sprite === "soft"
            ? p.r * 4.4
            : p.r * 2.6;
      const half = (size / 2) * scale;
      const sprite = spriteFor(p.layer.sprite);
      // ближние пятна чуть вытянуты по ходу падения — как смазанные движением
      const stretch = p.layer.name === "near" ? 1.18 : 1;
      ctx.drawImage(
        sprite,
        x * scale - half,
        p.y * scale - half * stretch,
        half * 2,
        half * 2 * stretch,
      );
    }
  }
  ctx.globalAlpha = 1;
}

// ── общий цикл ──

const live = new Set();
let frame = 0;
let timer = 0;
let last = 0;

/* Кадр просится только тогда, когда пора рисовать (08.12): раньше rAF шёл на каждый кадр развёртки и пропускал лишние — на мониторе
   240 Гц окно просыпалось 240 раз в секунду ради 30 кадров снега (замер: «raf:tick 60/с» на каждом экране в простое). Теперь до
   следующего кадра снега — таймер, сам кадр в окне — rAF. В потоке снега (`snow-worker.js`, нет `document`) кадр — тоже таймер, без
   rAF: rAF потока подписывал холст-заглушку в окне на каждый кадр развёртки, и окно пересчитывало стили 60 раз в секунду
   (замер: Каталог 60 → 7,7). Холст потока отдаёт кадр сам, в конце задачи таймера. */
const inThread = typeof document === "undefined";
const nextFrame = (callback) =>
  !inThread && typeof requestAnimationFrame === "function"
    ? requestAnimationFrame(callback)
    : setTimeout(() => callback(performance.now()), 0);

function schedule(now) {
  const wait = Math.max(0, FRAME_MS - (now - last) - 2);
  if (wait <= 0) {
    frame = nextFrame(tick);
    return;
  }
  timer = setTimeout(() => {
    timer = 0;
    if (live.size) frame = nextFrame(tick);
  }, wait);
}

function tick(now) {
  frame = 0;
  if (!live.size) return;
  if (now - last >= FRAME_MS - 3) {
    const dt = Math.min(MAX_STEP, (now - last) / 1000 || FRAME_MS / 1000);
    last = now;
    for (const snowfall of live) snowfall.advance(dt, now / 1000);
  }
  schedule(now);
}

const wake = () => {
  if (!frame && !timer && live.size) {
    last = performance.now();
    frame = nextFrame(tick);
  }
};

/** Холст неба с падающим снегом (HTML-холст или OffscreenCanvas в потоке). Управляется снаружи: `resize(w, h, ratio?)`,
    `play(true|false)`, `still(true|false)`, `destroy`. `ratio` — масштаб экрана окна: в потоке своего `devicePixelRatio` нет. */
export function createSnowfall(
  canvas,
  { density = 1, seed = 7, layers = null } = {},
) {
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return null;
  let width = 0;
  let height = 0;
  let scale = 1;
  let particles = [];
  let holding = true;
  let calm = false;
  let seconds = 0;

  const draw = () => paint(ctx, particles, width, height, seconds, scale);
  const control = {
    advance(dt, clock) {
      seconds = clock;
      const wind = windAt(clock);
      for (const p of particles) {
        p.y += p.fall * dt;
        p.x += wind * p.layer.depth * dt;
        if (p.y > height + 14) {
          p.y = -12 - Math.random() * 40;
          p.x = Math.random() * width;
        }
        if (p.x > width + 20) p.x -= width + 40;
        else if (p.x < -20) p.x += width + 40;
      }
      draw();
    },
    resize(nextWidth, nextHeight, ratio) {
      const w = Math.max(1, Math.round(nextWidth));
      const h = Math.max(1, Math.round(nextHeight));
      if (w === width && h === height) return;
      width = w;
      height = h;
      /* Холст снега — не больше CSS-пикселей окна: на экране с масштабом 150–200 % буфер во всё окно был в 2,25–4 раза больше,
         а мягкие хлопья от этого не чётче. Меньше буфер — меньше заливки и пересылки на видеочип в каждом кадре (08.12). */
      scale = Math.min(ratio || globalThis.devicePixelRatio || 1, 1);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      particles = seedParticles(
        w,
        h,
        density * (calm ? STILL_SHARE : 1),
        seed,
        layers,
      );
      draw();
    },
    // Движение: идти или стоять на паузе (кадр остаётся на экране).
    play(on) {
      holding = !on;
      if (on && !calm) {
        live.add(control);
        wake();
      } else live.delete(control);
    },
    // Без движения: статичный лёгкий снег, цикл не нужен.
    still(on) {
      if (calm === on) return;
      calm = on;
      if (on) live.delete(control);
      if (width) {
        particles = seedParticles(
          width,
          height,
          density * (on ? STILL_SHARE : 1),
          seed,
        );
        draw();
      }
      if (!on && !holding) {
        live.add(control);
        wake();
      }
    },
    destroy() {
      live.delete(control);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
  return control;
}

/** Служебное для тестов: сколько холстов сейчас в движении. */
export const runningCount = () => live.size;
