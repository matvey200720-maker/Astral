// Живой слой окна «Орбиты» (17.12.2026): один холст под панелью, на нём орбиты вокруг кольца хода и искры у головы дуги.
// Только 2D-холст без фильтров и размытия: у слабых ПК кадры не просядут (потолок 30 кадров в секунду, до 40 частиц).
// Системную настройку «уменьшить движение» не читаем (решение владельца 14.10.2026): гасит только data-motion="off" — тогда рисуется
// один неподвижный кадр.
import { motionOff, paced } from "./motion.js";
import { orbits as scene } from "./fx-scene.js";

// Холст рассчитан на 960×600, но окно бывает выше (хост растит его под крупный текст, view.js fitWindow): высоту холст берёт у окна.
const [DESIGN_W, DESIGN_H] = [960, 600];
// Кадры холста: на ходу (скачивание, установка, вспышка «Готово», искры) — 30 в секунду; в покое (первый экран, «Готово» и ошибка после вспышки) орбиты
// только медленно плывут, и хватает 20. Кадр просится по сетке времени (motion.js, paced), а не на каждый показ монитора: у людей 60–144 Гц,
// и страница, которая будит себя на каждый показ, держит видеопроцесс занятым даже когда рисовать нечего.
const BUSY_MS = 1000 / 30;
const CALM_MS = 1000 / 20;
// Блик по стеклу панели и по главной кнопке: раз в SWEEP_EVERY_MS проходит один раз и стоит (прежде крутился без остановки,
// и страница держала 60–144 кадра в секунду ради бликов, которых глаз не видит три четверти времени). Не идёт на ходу установки.
const SWEEP_FIRST_MS = 1500;
const SWEEP_EVERY_MS = 16000;
const SWEEP_LEN_MS = 2800;
// Сияние за звездой «дышит» (раньше — CSS-анимация без конца): период 14 с, яркость 55–100 %, размер ±5 %.
const HALO_PERIOD_S = 14;
// Где кольцо, читаем не на каждом кадре (каждое чтение — раскладка страницы): сразу после смены экрана или размера окна — на каждом, пока кольцо
// едет в новое место, потом раз в полсекунды.
const GEOMETRY_HOT_MS = 1200;
const GEOMETRY_EVERY_MS = 500;
const MAX_DT = 0.1;
const TAU = Math.PI * 2;
// Дуга кольца идёт с «12 часов» по часовой; радиус дуги — 30 из 64 единиц рисунка (orbit.js).
const TOP = -Math.PI / 2;
const ARC_SHARE = 30 / 64;
// Красный есть только у ошибки (токен --astral-danger).
const DANGER = [217, 123, 117];
const WHITE = [255, 255, 255];
// Искр во вспышке «Готово».
const BURST = 40;

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

// Число из зерна: сцены повторяются от запуска к запуску (снимки сравнимы), а не пляшут случайно.
function seeded(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Свечение-«спрайт» одного цвета: рисуется один раз, потом только drawImage.
function makeGlow(rgb) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  const [r, gr, b] = rgb;
  const gradient = g.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, `rgba(${r},${gr},${b},1)`);
  gradient.addColorStop(0.28, `rgba(${r},${gr},${b},0.42)`);
  gradient.addColorStop(1, `rgba(${r},${gr},${b},0)`);
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  return canvas;
}

// Сияние за звездой: белое пятно, прозрачное к 72 % радиуса (как было у CSS-слоя `.orbit::before`); рисуется один раз, дальше drawImage.
function makeHalo() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  const gradient = g.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, "rgba(255,255,255,0.12)");
  gradient.addColorStop(0.72, "rgba(255,255,255,0)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  return canvas;
}

// Пул частиц: искры хода и праздник «Готово». Ничего не выделяется на кадре.
function createPool(count) {
  const items = Array.from({ length: count }, () => ({
    alive: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 1,
    size: 3,
    rgb: [255, 255, 255],
  }));
  let cursor = 0;
  return {
    items,
    emit(init) {
      for (let step = 0; step < count; step += 1) {
        const at = (cursor + step) % count;
        const item = items[at];
        if (item.alive) continue;
        cursor = (at + 1) % count;
        Object.assign(item, { alive: true, age: 0 });
        init(item);
        return item;
      }
      return null;
    },
  };
}

export function createFx({ root, orbitEl }) {
  const sky = root.querySelector("#sky");
  if (!sky) return null;

  const canvas = Object.assign(document.createElement("canvas"), {
    className: "fx-canvas",
  });
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  sky.append(canvas);

  const halo = makeHalo();
  const glows = new Map();
  const glow = (rgb) => {
    const key = rgb.join(",");
    if (!glows.has(key)) glows.set(key, makeGlow(rgb));
    return glows.get(key);
  };
  const sparks = createPool(scene.sparkCount);
  const env = {
    ctx,
    W: DESIGN_W,
    H: DESIGN_H,
    TAU,
    TOP,
    DANGER,
    rand: seeded(scene.seed),
    glow,
    sparks,
  };
  const state = scene.create(env);

  // Модель кадра: то, что сцены читают, чтобы реагировать на ход.
  const m = {
    t: 0,
    dt: 0,
    still: false,
    kind: "idle",
    target: 0,
    p: 0,
    shut: false,
    danger: false,
    uninstall: false,
    geom: { ok: false, cx: 0, cy: 0, r: 0, w: 0 },
    head: { x: 0, y: 0, angle: TOP },
    burst: 0,
    burstAt: -10,
    screen: "",
  };

  let dpr = 1;
  const fit = () => {
    const scale =
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--fit"),
      ) || 1;
    dpr = clamp((window.devicePixelRatio || 1) * scale, 1, 1.5);
    env.W = root.offsetWidth || DESIGN_W;
    env.H = root.offsetHeight || DESIGN_H;
    canvas.width = Math.round(env.W * dpr);
    canvas.height = Math.round(env.H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  fit();
  const refit = () => {
    fit();
    geometryMoved();
  };
  window.addEventListener("resize", refit);

  // Где сейчас кольцо в единицах макета: окно масштабируется целиком, так что берём коробки и делим на масштаб.
  const readGeometry = () => {
    const rect = orbitEl.getBoundingClientRect();
    const frame = root.getBoundingClientRect();
    const k = frame.width / env.W || 1;
    if (rect.width < 4 || frame.width < 4) {
      m.geom.ok = false;
      return;
    }
    Object.assign(m.geom, {
      ok: true,
      cx: (rect.left + rect.width / 2 - frame.left) / k,
      cy: (rect.top + rect.height / 2 - frame.top) / k,
      r: (rect.width / k) * ARC_SHARE,
      w: rect.width / k,
    });
  };

  const tint = () => (m.danger ? DANGER : WHITE);

  const emitHead = (count) => {
    if (!m.geom.ok) return;
    const { cx, cy, r } = m.geom;
    const angle = m.head.angle;
    const rgb = tint();
    for (let n = 0; n < count; n += 1) {
      sparks.emit((s) => {
        const spread = (env.rand() - 0.5) * 0.5;
        const speed = 8 + env.rand() * 26;
        // Искра слетает с головы чуть назад по дуге и наружу — получается хвост.
        const back = angle - Math.PI / 2 + spread;
        s.x = cx + Math.cos(angle) * r;
        s.y = cy + Math.sin(angle) * r;
        s.vx = Math.cos(back) * speed * 0.7 + Math.cos(angle) * speed * 0.5;
        s.vy = Math.sin(back) * speed * 0.7 + Math.sin(angle) * speed * 0.5;
        s.life = 0.45 + env.rand() * 0.6;
        s.size = 2 + env.rand() * 3.4;
        s.rgb = rgb;
      });
    }
  };

  const doBurst = () => {
    if (!m.geom.ok) return;
    const { cx, cy } = m.geom;
    m.burstAt = m.t;
    for (let n = 0; n < BURST; n += 1) {
      sparks.emit((s) => {
        const angle = env.rand() * TAU;
        const speed = 34 + env.rand() * 150;
        s.x = cx + Math.cos(angle) * m.geom.r * 0.9;
        s.y = cy + Math.sin(angle) * m.geom.r * 0.9;
        s.vx = Math.cos(angle) * speed;
        s.vy = Math.sin(angle) * speed;
        s.life = 0.8 + env.rand() * 1.0;
        s.size = 2 + env.rand() * 3.6;
        s.rgb = WHITE;
      });
    }
  };

  let liveSparks = 0;
  const stepSparks = (dt) => {
    liveSparks = 0;
    for (const s of sparks.items) {
      if (!s.alive) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.alive = false;
        continue;
      }
      liveSparks += 1;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - Math.min(1, dt * 1.6);
      s.vy *= 1 - Math.min(1, dt * 1.6);
    }
  };

  const drawSparks = () => {
    ctx.globalCompositeOperation = "lighter";
    for (const s of sparks.items) {
      if (!s.alive) continue;
      const fade = 1 - s.age / s.life;
      const size = s.size * (0.4 + 0.6 * fade);
      ctx.globalAlpha = fade * 0.85;
      ctx.drawImage(glow(s.rgb), s.x - size, s.y - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  };

  // Ударная волна «Готово»: два тонких кольца растут от кольца хода и гаснут.
  const drawShock = () => {
    if (!m.geom.ok) return;
    const age = m.t - m.burstAt;
    if (age < 0 || age > 1.6) return;
    ctx.strokeStyle = "#fff";
    for (let ring = 0; ring < 2; ring += 1) {
      const k = (age - ring * 0.18) / 1.3;
      if (k <= 0 || k >= 1) continue;
      ctx.globalAlpha = (1 - k) * (ring ? 0.22 : 0.5);
      ctx.lineWidth = ring ? 1 : 1.6;
      ctx.beginPath();
      ctx.arc(
        m.geom.cx,
        m.geom.cy,
        m.geom.r * (1 + k * (ring ? 1.9 : 1.5)),
        0,
        TAU,
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  // Вспышка «Готово»: мягкое белое сияние из центра кольца, гаснет за секунду.
  const drawFlash = () => {
    if (!m.geom.ok) return;
    const age = m.t - m.burstAt;
    if (age < 0 || age > 1.1) return;
    const k = age / 1.1;
    const radius = m.geom.r * (1.4 + 2.6 * k);
    const gradient = ctx.createRadialGradient(
      m.geom.cx,
      m.geom.cy,
      0,
      m.geom.cx,
      m.geom.cy,
      radius,
    );
    gradient.addColorStop(0, "rgba(255,255,255,0.55)");
    gradient.addColorStop(0.4, "rgba(255,255,255,0.12)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalAlpha = (1 - k) * (1 - k);
    ctx.fillStyle = gradient;
    ctx.fillRect(
      m.geom.cx - radius,
      m.geom.cy - radius,
      radius * 2,
      radius * 2,
    );
    ctx.globalAlpha = 1;
  };

  // Сияние за звездой дышит: яркость 55–100 %, размер ±5 % (14 с на круг). Круглое окно обновления берёт отступ поменьше, как прежний CSS-слой.
  const drawHalo = () => {
    if (!m.geom.ok) return;
    const k = 0.5 - 0.5 * Math.cos((TAU * m.t) / HALO_PERIOD_S);
    const half = m.geom.w / 2 + (m.geom.w >= 160 ? 40 : 34);
    const reach = half * (0.96 + 0.1 * k);
    ctx.globalAlpha = 0.55 + 0.45 * k;
    ctx.drawImage(
      halo,
      m.geom.cx - reach,
      m.geom.cy - reach,
      reach * 2,
      reach * 2,
    );
    ctx.globalAlpha = 1;
  };

  const render = (dt) => {
    ctx.clearRect(0, 0, env.W, env.H);
    drawHalo();
    scene.frame(env, state, m);
    stepSparks(dt);
    drawFlash();
    drawShock();
    drawSparks();
  };

  // Покой: ничего не идёт, искр нет и вспышка «Готово» отгорела (орбиты после неё светлеют ещё 1,6 с).
  const calm = () =>
    m.kind !== "progress" &&
    m.kind !== "wait" &&
    liveSparks === 0 &&
    m.t - m.burstAt > 1.8;

  let geometryAt = -Infinity;
  let geometryHotUntil = 0;
  const geometryMoved = () => {
    geometryHotUntil = performance.now() + GEOMETRY_HOT_MS;
  };
  const refreshGeometry = (now) => {
    if (now < geometryHotUntil || now - geometryAt >= GEOMETRY_EVERY_MS) {
      geometryAt = now;
      readGeometry();
    }
  };

  let last = 0;
  let waiting = false;
  let cancelNext = () => {};
  const step = (now) => {
    const dt = last ? Math.min(MAX_DT, (now - last) / 1000) : 1 / 30;
    last = now;
    m.t += dt;
    m.dt = dt;
    // Показанная доля догоняет цель: дуга кольца идёт пружиной, искры — за ней.
    m.p += (m.target - m.p) * (1 - Math.exp(-dt * 5));
    refreshGeometry(now);
    const running =
      m.kind === "wait" || (m.kind === "progress" && m.target <= 0.001);
    m.head.angle = running ? TOP + m.t * 5 : TOP + TAU * m.p;
    if (m.geom.ok) {
      m.head.x = m.geom.cx + Math.cos(m.head.angle) * m.geom.r;
      m.head.y = m.geom.cy + Math.sin(m.head.angle) * m.geom.r;
    }
    if (m.kind === "progress" || m.kind === "wait")
      emitHead(running ? 1 : Math.abs(m.target - m.p) > 0.002 ? 2 : 1);
    render(dt);
  };

  const loop = (now) => {
    waiting = false;
    // Окно скрыто или свёрнуто: кадр не рисуем и следующий не просим, вернёмся по visibilitychange.
    if (motionOff() || document.hidden) return;
    try {
      step(now);
    } finally {
      waiting = true;
      cancelNext = paced(calm() ? CALM_MS : BUSY_MS, loop);
    }
  };

  const start = () => {
    if (waiting || motionOff()) return;
    waiting = true;
    cancelNext = paced(BUSY_MS, loop);
  };

  // Неподвижный кадр для ?motion=off: фон без хода и без искр; доля хода показана сразу, без пружины.
  const still = () => {
    m.t = 3;
    m.dt = 0;
    m.still = true;
    m.p = m.target;
    readGeometry();
    m.head.angle = TOP + TAU * m.p;
    ctx.clearRect(0, 0, env.W, env.H);
    drawHalo();
    scene.frame(env, state, m);
    m.still = false;
  };

  const update = ({ ring = { kind: "idle", value: 0 }, screen = "" } = {}) => {
    const kind = ring.kind ?? "idle";
    const entering = kind !== m.kind;
    if (entering || screen !== m.screen) geometryMoved();
    m.kind = kind;
    m.screen = screen;
    m.danger = kind === "error";
    m.uninstall = screen.startsWith("uninstall");
    m.target =
      kind === "done" || kind === "error"
        ? 1
        : kind === "progress"
          ? clamp(Number(ring.value) || 0, 0, 1)
          : 0;
    if (kind === "idle") m.p = 0;
    const percent =
      kind === "progress"
        ? Math.round(m.target * 100)
        : kind === "done"
          ? 100
          : 0;
    orbitEl.dataset.pct =
      kind === "idle" || kind === "wait" || kind === "error"
        ? ""
        : String(percent);
    if (entering && kind === "done")
      window.setTimeout(
        () => (m.kind === "done" ? ((m.shut = true), doBurst()) : null),
        900,
      );
    if (entering && kind !== "done") m.shut = false;
    if (motionOff()) settle();
    else start();
  };

  // При ?motion=off кадр рисуется не в цикле, а по событиям, поэтому ждёт, пока раскладка и шрифты встанут: кольцо уезжает, когда заголовок получает текст.
  let settling = [];
  const settle = () => {
    settling.forEach(window.clearTimeout);
    still();
    settling = [120, 450].map((ms) =>
      window.setTimeout(() => motionOff() && still(), ms),
    );
    document.fonts?.ready.then(() => motionOff() && still());
  };
  // Заголовок меняет высоту (шрифт догрузился, строка перенеслась) — кольцо едет, а кадр без движения сам не узнает: следим за ним.
  const relayout = new ResizeObserver(() => {
    geometryMoved();
    if (motionOff()) still();
  });
  ["#hero-title", "#hero-sub"].forEach((selector) => {
    const node = root.querySelector(selector);
    if (node) relayout.observe(node);
  });
  document.fonts?.addEventListener?.("loadingdone", settle);

  if (motionOff()) settle();
  else start();

  // Блик по стеклу панели и по кнопке: проходит раз в SWEEP_EVERY_MS (атрибут data-sweep на <html>, анимации — skin.css).
  let sweepTimer = window.setTimeout(function sweep() {
    sweepTimer = window.setTimeout(sweep, SWEEP_EVERY_MS);
    const busy = m.kind === "progress" || m.kind === "wait";
    if (document.hidden || motionOff() || busy) return;
    document.documentElement.setAttribute("data-sweep", "");
    window.setTimeout(
      () => document.documentElement.removeAttribute("data-sweep"),
      SWEEP_LEN_MS,
    );
  }, SWEEP_FIRST_MS);

  // Окно скрыто или свёрнуто: холст встаёт сам (rAF молчит), а CSS-анимации гасит атрибут paused (skin.css).
  const onVisible = () => {
    last = 0;
    document.documentElement.toggleAttribute("data-paused", document.hidden);
    if (!document.hidden) start();
  };
  document.addEventListener("visibilitychange", onVisible);

  return {
    update,
    destroy() {
      cancelNext();
      window.clearTimeout(sweepTimer);
      document.documentElement.removeAttribute("data-sweep");
      settling.forEach(window.clearTimeout);
      relayout.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", settle);
      window.removeEventListener("resize", refit);
      document.removeEventListener("visibilitychange", onVisible);
      document.documentElement.removeAttribute("data-paused");
      canvas.remove();
    },
  };
}
