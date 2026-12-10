/*
 * Гирлянды на деревьях: что хранит работа и какие сетки уезжают в модель.
 *
 * Те же виды, что у столба фонаря, только вокруг изогнутого ствола из самой
 * модели (`trunk-axis.js`): гирлянда лампочками на проводе, витая трубка,
 * лента, звёзды и обручи. Тело (провод) — шейдер `default`, огоньки —
 * `emissive`, цвет — клетками того же листа 32×32, что у фонарей, лист свой у
 * каждой модели. Кадр редактора рисует те же сетки, что получит игра.
 */

import {
  along,
  builder,
  pathLength,
  sphere,
  star,
  tube,
} from "@modovik/street-light-contract/decor-shapes";
import {
  DECOR_CELL,
  DECOR_LODS,
  DECOR_RAINBOW,
  DECOR_RAINBOW_KINDS,
  decorCellUv,
} from "@modovik/street-light-contract/lamps";
import { crownLength, wrapCrown } from "./crown-wrap.js";
import { hugTrunk, wireRuns, wrapTrunk } from "./trunk-axis.js";

const TAU = Math.PI * 2;

export const TREE_GARLAND_KIND_IDS = Object.freeze([
  "garland",
  "spiral",
  "ribbon",
  "stars",
  "rings",
]);

/* Шаг витка и лампочек — в сантиметрах; участок ствола — в процентах длины. */
export const TREE_LIMITS = Object.freeze({
  pitch: Object.freeze([15, 150]),
  spacing: Object.freeze([8, 60]),
  size: Object.freeze([50, 200]),
  glow: Object.freeze([0, 400]),
  from: Object.freeze([0, 90]),
  to: Object.freeze([10, 100]),
  /* Огоньков и звёзд на модель вблизи, не больше. */
  lights: Object.freeze([60, 1500]),
});

/* Где висит гирлянда: «auto» — по группе дерева из описи. */
export const TREE_PLACES = Object.freeze(["auto", "trunk", "crown", "both"]);

/*
 * 0 в шаге витка, шаге огоньков и их числе — «по размеру дерева»: шаг витка
 * считается от обхвата ствола (у кроны — от её высоты), шаг огоньков — от
 * высоты, а предел числа — по виду дерева (`resolveTreeLook`). Так на пальме
 * в сорок метров и на кусте в метр гирлянда редкая и густая в меру, а не по
 * одной мерке.
 */
export const TREE_AUTO = 0;
export const TREE_AUTO_FIELDS = Object.freeze(["pitch", "spacing", "lights"]);
const AUTO_FIELDS = TREE_AUTO_FIELDS;

export const TREE_LOOK = Object.freeze({
  kind: "garland",
  colour: "#FFC46E",
  accent: "#FFC46E",
  rainbow: false,
  pitch: TREE_AUTO,
  spacing: TREE_AUTO,
  size: 100,
  glow: 150,
  from: 5,
  to: 100,
  lights: TREE_AUTO,
  place: "auto",
});

const clamp = (value, [low, high], fallback) => {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.min(high, Math.max(low, Math.round(number)))
    : fallback;
};
const isAuto = (value) => value === TREE_AUTO || value === "auto";
const colour = (value, fallback) =>
  /^#[0-9a-f]{6}$/i.test(String(value || ""))
    ? String(value).toUpperCase()
    : fallback;

export function normalizeTreeLook(source, base = TREE_LOOK) {
  const given = source && typeof source === "object" ? source : {};
  const look = {
    kind: TREE_GARLAND_KIND_IDS.includes(given.kind) ? given.kind : base.kind,
    colour: colour(given.colour, base.colour),
    accent: colour(given.accent, base.accent),
    rainbow: typeof given.rainbow === "boolean" ? given.rainbow : base.rainbow,
    place: TREE_PLACES.includes(given.place) ? given.place : base.place,
  };
  for (const key of Object.keys(TREE_LIMITS))
    look[key] =
      AUTO_FIELDS.includes(key) && isAuto(given[key])
        ? TREE_AUTO
        : clamp(given[key], TREE_LIMITS[key], base[key]);
  /* Участок короче десятой части ствола — не участок. */
  if (look.to - look.from < 10) look.to = Math.min(100, look.from + 10);
  return look;
}

/**
 * Зерно разброса модели — от её имени: кадр редактора и установщик строят одну
 * и ту же гирлянду, а соседние деревья разных моделей лежат по-разному.
 */
export function treeSeed(model) {
  let hash = 0x811c9dc5;
  for (const char of String(model).toLowerCase()) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 1;
}

/* ------------------------------ сетки ------------------------------ */

/* Вершин на часть уровня: помощник сборки принимает до 12 000. */
export const TREE_LOD_VERTICES = Object.freeze({
  high: 12000,
  medium: 6000,
  low: 2400,
});

/*
 * Подробность уровней: точек на виток, граней провода (0 — провода нет),
 * лампочка [колец, долей] и через сколько лампочек брать следующую.
 */
const QUALITY = Object.freeze({
  high: Object.freeze({
    perTurn: 22,
    sides: 3,
    bulb: [2, 4],
    every: 1,
    grow: 1,
  }),
  medium: Object.freeze({
    perTurn: 12,
    sides: 3,
    bulb: [1, 4],
    every: 1,
    grow: 1.15,
  }),
  low: Object.freeze({
    perTurn: 8,
    sides: 0,
    bulb: [1, 3],
    every: 2,
    grow: 1.6,
  }),
});
const bulbVertices = ([rings, segments]) => rings * segments + 2;
/* Лампочка вблизи круглее (3 кольца по 6 долей): если вершин не хватает, берётся прежняя `QUALITY.high.bulb`. */
const FINE_BULB = Object.freeze([3, 6]);

/* Что просили: по настройке, а «auto» — по группе описи (пальмы по стволу, хвойные и кусты по кроне, прочие — ствол и крона). */
function wantedPlace(place, group) {
  if (TREE_PLACES.includes(place) && place !== "auto") return place;
  return group === "palm"
    ? "trunk"
    : group === "conifer" || group === "bush"
      ? "crown"
      : "both";
}

/**
 * Где повесить на этом дереве: по настройке, а «auto» — по группе описи:
 * пальмы по стволу, хвойные и кусты по кроне, лиственные — ствол и крона. Без
 * коры остаётся только крона, без листвы — только ствол. `null` — некуда.
 */
export function resolveTreePlace(
  place,
  { group = "", trunk = false, crown = false } = {},
) {
  const wanted = wantedPlace(place, group);
  if (!trunk) return crown ? "crown" : null;
  if (!crown) return "trunk";
  return wanted;
}

/**
 * Чего на дереве не нашлось из того, что человек просил (приёмка деревьев 27.11.2026: «По стволу» молча уходила в крону, и в окне
 * не было видно почему). `place` — настройка (`auto` — по группе описи), `got` — куда повисла (`resolveTreePlace`). `"trunk"` — просили
 * ствол, а повисла по кроне; `"crown"` — просили крону, а повисла по стволу; `null` — повисла как просили (или некуда: тогда
 * гирлянды нет и говорит «пусто»).
 */
export function placeLost(place, group, got) {
  const wanted = wantedPlace(place, group);
  if (got === "crown" && (wanted === "trunk" || wanted === "both"))
    return "trunk";
  if (got === "trunk" && (wanted === "crown" || wanted === "both"))
    return "crown";
  return null;
}

/* Предел числа огоньков, пока он «по размеру»: кусты — реже, пальмы — гуще. */
const AUTO_LIGHTS = Object.freeze({
  bush: 300,
  broadleaf: 700,
  conifer: 700,
  palm: 900,
});

const between = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * Вид гирлянды с числами вместо «по размеру» (0): шаг витка — от обхвата
 * ствола (у одной кроны — от её высоты, чтобы на кусте виток не был длиннее
 * куста), шаг огоньков — от высоты (выше дерево — реже огоньки, иначе их
 * предел съест верх), предел числа — по виду дерева. Заданное руками не
 * трогается. `place` — куда висит (`resolveTreePlace`).
 */
export function resolveTreeLook(
  look,
  { place = null, group = "", trunks = [], crown = null } = {},
) {
  if (look.pitch && look.spacing && look.lights) return look;
  const main = trunks?.[0] || null;
  const onTrunk = main && place !== "crown";
  const height = onTrunk ? main.length : crown ? crown.top - crown.bottom : 2;
  const pitch = onTrunk
    ? between(35 + 45 * TAU * main.radius, 30, TREE_LIMITS.pitch[1])
    : between((height / 9) * 50, TREE_LIMITS.pitch[0], 120);
  const spacing = between(13 + 0.8 * height, 14, 38);
  return {
    ...look,
    pitch: look.pitch || Math.round(pitch),
    spacing: look.spacing || Math.round(spacing),
    lights: look.lights || AUTO_LIGHTS[group] || 700,
  };
}

/* Участок гирлянды по длине оси ствола: низ — не ближе 35 см к основанию. */
export function treeSpan(trunk, look) {
  const from = Math.max(0.35, (trunk.length * look.from) / 100);
  const to = Math.min(trunk.length - 0.08, (trunk.length * look.to) / 100);
  return to - from > 0.5 ? { from, to } : null;
}

const glowCell = (look, index) =>
  look.rainbow && DECOR_RAINBOW_KINDS.includes(look.kind)
    ? DECOR_CELL.rainbow + (index % DECOR_RAINBOW.length)
    : index % 2 === 0
      ? DECOR_CELL.colour
      : DECOR_CELL.accent;

/* Граней трубки у спирали и обруча. */
const tubeSides = (lod) => (lod === "high" ? 4 : 3);
const MIN_PER_TURN = 6;
const starVertices = (lod) => (lod === "low" ? 22 : 62);
const ringStep = (pitch) => Math.max(0.3, pitch * 1.6);
const ringCount = (span, pitch) =>
  Math.max(1, Math.floor((span.to - span.from) / ringStep(pitch)) + 1);

/* Вершин провода, ленты или обручей при таком шаге и числе точек на виток. */
function wireCost(kind, spans, lod, pitch, perTurn) {
  const turns = spans.reduce(
    (sum, { span }) => sum + (span.to - span.from) / pitch,
    0,
  );
  if (kind === "garland") return turns * perTurn * QUALITY[lod].sides;
  if (kind === "spiral") return turns * perTurn * tubeSides(lod);
  if (kind === "ribbon") return turns * perTurn * 4;
  if (kind === "rings")
    return (
      spans.reduce((sum, { span }) => sum + ringCount(span, pitch), 0) *
      (Math.max(10, perTurn) + 1) *
      tubeSides(lod)
    );
  return 0;
}

/*
 * Уложиться в предел вершин: сначала реже точки на витке, потом реже витки
 * (так бывает только вдали), а лампочкам и звёздам достаётся остаток —
 * одинаково по всем стволам модели.
 */
function fit(look, spans, lod, cap, bulb) {
  const quality = QUALITY[lod];
  const limit = TREE_LOD_VERTICES[lod] * 0.95;
  /* У гирлянды проводу — не больше двух пятых: главное в ней огоньки. */
  const share = look.kind === "garland" ? 0.4 : 1;
  let pitch = look.pitch / 100;
  let perTurn = quality.perTurn;
  while (
    perTurn > MIN_PER_TURN &&
    wireCost(look.kind, spans, lod, pitch, perTurn) > limit * share
  )
    perTurn -= 1;
  while (wireCost(look.kind, spans, lod, pitch, perTurn) > limit * share)
    pitch *= 1.08;
  const base = (look.spacing / 100) * quality.every;
  /* Длина провода без построения: виток — гипотенуза окружности и шага. */
  const lengthOf = (step) =>
    spans.reduce(
      (sum, { trunk, span }) =>
        sum +
        ((span.to - span.from) / step) *
          Math.hypot(TAU * (trunk.radius + 0.04), step),
      0,
    );
  let lamps = 0;
  if (look.kind === "garland")
    lamps = Math.min(cap, lengthOf(pitch) / base) * bulbVertices(bulb);
  if (look.kind === "stars")
    lamps = Math.min(cap, lengthOf(pitch * 2) / (base * 3)) * starVertices(lod);
  const room =
    limit -
    (look.kind === "garland"
      ? wireCost(look.kind, spans, lod, pitch, perTurn)
      : 0);
  return { pitch, perTurn, spacing: base * Math.max(1, lamps / room) };
}

/*
 * Насколько от оси отстоит кора вокруг точки обруча: по соседним лучам, чтобы
 * выступ рядом в обруч не вошёл.
 */
function clearReach(trunk, z, angle, halfHeight, halfAngle) {
  let reach = 0;
  for (const rise of [-1, 0, 1])
    for (const turn of [-1, -0.5, 0, 0.5, 1])
      reach = Math.max(
        reach,
        trunk.surfaceAt(
          Math.min(trunk.top, Math.max(trunk.bottom, z + rise * halfHeight)),
          angle + turn * halfAngle,
        ),
      );
  return reach;
}

/*
 * Посадить вещь размером `size` у ствола: её середина не ближе размера к
 * коре, поэтому ни одна вершина под кору не уходит.
 */
function seat(trunk, point, size) {
  const seated = trunk.settle(point, size);
  return { point: seated, outward: trunk.outwardAt(seated) };
}

const points = (path) => path.map((item) => item.point);

/* Куски провода по стволу: на развилках и в щелях между ветками он рвётся. */
const runsOf = (path) => wireRuns(path).map(points);

/*
 * `count` мест на кусках пути: по длине кусков поровну, на каждом куске хотя
 * бы одно, если он не короче половины шага. Место — `{ point, tangent }`.
 */
function spots(runs, step, count) {
  const lengths = runs.map(pathLength);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const found = [];
  runs.forEach((run, index) => {
    const share = Math.round((count * lengths[index]) / (total || 1));
    const many = Math.max(lengths[index] >= step / 2 ? 1 : 0, share);
    for (let at = 0; at < many; at += 1)
      found.push(along(run, (at + 0.5) / many));
  });
  return found;
}

const runsLength = (runs) =>
  runs.reduce((sum, run) => sum + pathLength(run), 0);

const BUILDERS = {
  garland({ look, lod, trunk, span, plan, s, body, glow, counter, phase }) {
    const quality = QUALITY[lod];
    const wireRadius = 0.006 * s;
    const runs = runsOf(
      wrapTrunk(trunk, {
        ...span,
        pitch: plan.pitch,
        perTurn: plan.perTurn,
        /* Провод — в двух сантиметрах от коры (у толстого — по его толщине). */
        gap: Math.max(0.02, wireRadius + 0.012),
        phase,
      }),
    );
    if (quality.sides)
      for (const run of runs)
        tube(body, run, wireRadius, quality.sides, DECOR_CELL.wire);
    const count = Math.min(
      plan.capOf(trunk),
      Math.round(runsLength(runs) / plan.spacing),
    );
    const size = 0.026 * s * quality.grow;
    for (const { point } of spots(runs, plan.spacing, count)) {
      /* Лампочка торчит от провода наружу ровно настолько, чтобы не войти в кору. */
      const bulb = seat(trunk, point, size * 1.6);
      sphere(
        glow,
        bulb.point,
        size,
        plan.bulb,
        glowCell(look, counter.next()),
        1.35,
      );
    }
  },
  spiral({ lod, trunk, span, plan, s, glow, phase }) {
    const radius = 0.012 * s;
    const runs = runsOf(
      wrapTrunk(trunk, {
        ...span,
        pitch: plan.pitch,
        perTurn: plan.perTurn,
        /* Трубка — в 1,4 см от коры своей самой близкой гранью, как провод гирлянды. */
        gap: radius + 0.014,
        phase,
      }),
    );
    for (const run of runs)
      tube(glow, run, radius, tubeSides(lod), DECOR_CELL.colour);
  },
  /* Две полосы через полвитка: основной цвет и второй — леденец. */
  ribbon({ trunk, span, plan, s, glow, phase }) {
    const width = 0.07 * s;
    for (const [half, cell] of [
      [0, DECOR_CELL.colour],
      [Math.PI, DECOR_CELL.accent],
    ]) {
      const path = wrapTrunk(trunk, {
        ...span,
        pitch: plan.pitch,
        perTurn: plan.perTurn,
        gap: 0.008,
        phase: phase + half,
      });
      let previous = null;
      for (const { point, outward, cut } of path) {
        /* Края ленты садятся на кору так же, как её середина. */
        const edge = (dz) =>
          trunk.settle([point[0], point[1], point[2] + dz], 0.009);
        const [low, high] = [edge(-width / 2), edge(width / 2)];
        /* Край, что сел под соседнюю ветку или в щель, ленту рвёт: полосы там нет. */
        if (trunk.unfit(low, 0.009) || trunk.unfit(high, 0.009)) {
          previous = null;
          continue;
        }
        const pair = [
          glow.vertex(low, outward, cell),
          glow.vertex(high, outward, cell),
        ];
        if (previous && !cut) {
          glow.face(previous[0], pair[0], pair[1]);
          glow.face(previous[0], pair[1], previous[1]);
        }
        previous = pair;
      }
    }
  },
  stars({ look, lod, trunk, span, plan, s, glow, counter, phase }) {
    const outer = 0.07 * s * (lod === "low" ? 1.4 : 1);
    const thickness = 0.016 * s;
    const runs = runsOf(
      wrapTrunk(trunk, {
        ...span,
        pitch: plan.pitch * 2,
        perTurn: Math.max(12, plan.perTurn),
        gap: 0.03 * s,
        phase,
      }),
    );
    const count = Math.min(
      plan.capOf(trunk),
      Math.round(runsLength(runs) / (plan.spacing * 3)),
    );
    for (const place of spots(runs, plan.spacing * 3, count)) {
      const spot = seat(trunk, place.point, outer * 1.18 + thickness / 2);
      star(
        glow,
        spot.point,
        spot.outward,
        [0, 0, 1],
        outer,
        outer * 0.43,
        thickness,
        glowCell(look, counter.next()),
        lod !== "low",
      );
    }
  },
  /* Обруч повторяет сечение коры на своей высоте, а не круг: выступы его не режут. */
  rings({ look, lod, trunk, span, plan, s, glow, counter }) {
    const radius = 0.014 * s;
    const count = ringCount(span, plan.pitch);
    const sectors = Math.max(10, plan.perTurn);
    for (let index = 0; index < count; index += 1) {
      const z = trunk.heightAt(
        count === 1
          ? (span.from + span.to) / 2
          : span.from + ((span.to - span.from) * index) / (count - 1),
      );
      const half = Math.PI / sectors;
      const samples = Array.from({ length: sectors + 1 }, (_, sector) => {
        const angle = (sector / sectors) * TAU;
        return {
          angle,
          z,
          radius: clearReach(trunk, z, angle, radius, half) + radius + 0.006,
          along: sector,
        };
      });
      const cell = glowCell(look, counter.next());
      /* Обруч, у которого под веткой выпал кусок, — дуги, а не круг через ветку. */
      for (const arc of runsOf(hugTrunk(trunk, samples, radius + 0.008, 2)))
        tube(glow, arc, radius, tubeSides(lod), cell);
    }
  },
};

/* Куски пути по кроне: через дыру в листве трубка не тянется. */
function strands(lights, reach) {
  const found = [];
  let current = [];
  for (const light of lights) {
    const last = current[current.length - 1];
    if (
      last &&
      Math.hypot(
        ...light.point.map((value, axis) => value - last.point[axis]),
      ) > reach
    ) {
      found.push(current);
      current = [];
    }
    current.push(light);
  }
  if (current.length) found.push(current);
  return found.filter((strand) => strand.length > 1);
}

/* Подробность кроны: шаг витка по высоте и между огоньками, под предел. */
function crownPlan(look, crown, lod, cap) {
  const tubes =
    look.kind === "spiral" || look.kind === "ribbon" || look.kind === "rings";
  let turn = Math.max(0.35, (look.pitch / 100) * 2);
  let step =
    (look.spacing / 100) * QUALITY[lod].every * (look.kind === "stars" ? 3 : 1);
  if (tubes) step = Math.max(0.2, step);
  const options = { from: look.from / 100, to: look.to / 100 };
  const wanted = crownLength(crown, { ...options, turn }) / step;
  if (wanted > cap) {
    const k = Math.sqrt(wanted / cap);
    turn *= k;
    step *= k;
  }
  return { ...options, turn, step, cap, tubes };
}

function buildCrown({ look, lod, crown, plan, s, glow, counter, seed }) {
  let lights = wrapCrown(crown, {
    from: plan.from,
    to: plan.to,
    turn: plan.turn,
    step: plan.step,
    gap: 0.02,
    seed,
    rings: look.kind === "rings",
  });
  /* Предел — ровной выборкой по всей кроне, а не обрезкой верхушки. */
  if (!plan.tubes && lights.length > plan.cap)
    lights = Array.from(
      { length: plan.cap },
      (_, index) => lights[Math.floor((index * lights.length) / plan.cap)],
    );
  const quality = QUALITY[lod];
  if (look.kind === "garland") {
    const size = 0.026 * s * quality.grow;
    for (const light of lights) {
      const centre = light.point.map(
        (value, axis) => value + light.outward[axis] * size * 0.5,
      );
      sphere(
        glow,
        centre,
        size,
        plan.bulb,
        glowCell(look, counter.next()),
        1.35,
      );
    }
    return;
  }
  if (look.kind === "stars") {
    const outer = 0.07 * s * (lod === "low" ? 1.4 : 1);
    for (const light of lights) {
      const flat = Math.hypot(light.outward[0], light.outward[1]) || 1;
      const outward = [light.outward[0] / flat, light.outward[1] / flat, 0];
      const centre = light.point.map(
        (value, axis) => value + outward[axis] * 0.012 * s,
      );
      star(
        glow,
        centre,
        outward,
        [0, 0, 1],
        outer,
        outer * 0.43,
        0.016 * s,
        glowCell(look, counter.next()),
        lod !== "low",
      );
    }
    return;
  }
  const radius = (look.kind === "ribbon" ? 0.016 : 0.01) * s;
  strands(lights, plan.step * 3.5).forEach((strand, index) => {
    if (look.kind !== "ribbon") {
      const cell =
        look.kind === "rings" ? glowCell(look, index) : DECOR_CELL.colour;
      tube(glow, points(strand), radius, tubeSides(lod), cell);
      return;
    }
    /* Лента по кроне — отрезки двух цветов через один. */
    for (let from = 0, part = 0; from < strand.length - 1; from += 3, part += 1)
      tube(
        glow,
        points(strand.slice(from, from + 4)),
        radius,
        tubeSides(lod),
        part % 2 ? DECOR_CELL.accent : DECOR_CELL.colour,
      );
  });
}

function finish(mesh, lod) {
  const count = mesh.cells.length;
  if (!count) return null;
  if (count > TREE_LOD_VERTICES[lod])
    throw new RangeError(
      `Гирлянда вышла на ${count} вершин — больше ${TREE_LOD_VERTICES[lod]}.`,
    );
  const uvs = new Float32Array(count * 2);
  mesh.cells.forEach((cell, index) => {
    const [u, v] = decorCellUv(cell);
    uvs[index * 2] = u;
    uvs[index * 2 + 1] = v;
  });
  return {
    positions: Float32Array.from(mesh.positions),
    normals: Float32Array.from(mesh.normals),
    uvs,
    indices: Uint16Array.from(mesh.indices),
    cells: Uint8Array.from(mesh.cells),
    vertices: count,
  };
}

/**
 * Сетки гирлянды одной модели на уровне детализации: `{ body, glow, place }` —
 * тело и огоньки (`null`, если части нет), в той же форме, что у украшений
 * столба. `trunks` — стволы модели (`findTrunks`), `look` — вид этой модели,
 * `crown` — крона (`findCrown`), `group` — группа из описи, `seed` — зерно
 * разброса по кроне. Нет ствола у дерева (`trunks` пуст) — гирлянда только по
 * кроне, как бы ни было выбрано «Где висит». При свечении 0 всё уезжает телом.
 */
export function treeGarlandMeshes(
  given,
  trunks,
  lod = "high",
  { crown = null, group = "", seed = 1 } = {},
) {
  const level = DECOR_LODS.includes(lod) ? lod : "high";
  const allSpans = (trunks || [])
    .map((trunk) => ({ trunk, span: treeSpan(trunk, given) }))
    .filter((item) => item.span);
  const place = resolveTreePlace(given.place, {
    group,
    trunk: allSpans.length > 0,
    crown: Boolean(crown),
  });
  if (!place) return { body: null, glow: null, place: null };
  const look = resolveTreeLook(given, {
    place,
    group,
    trunks: allSpans.map((item) => item.trunk),
    crown,
  });
  /* Соседние деревья не в такт: виток начинается под своим углом, радуга — с своего цвета. */
  const phase = ((seed % 360) * Math.PI) / 180;
  const shift = seed % DECOR_RAINBOW.length;
  const spans = place === "crown" ? [] : allSpans;
  const cap = Math.max(10, Math.round(look.lights / QUALITY[level].every));
  const trunkCap = place === "both" ? Math.round(cap * 0.35) : cap;
  const total =
    spans.reduce((sum, { span }) => sum + (span.to - span.from), 0) || 1;
  const bulb = level === "high" ? FINE_BULB : QUALITY[level].bulb;
  const plan = fit(look, spans, level, trunkCap, bulb);
  plan.bulb = bulb;
  plan.capOf = (trunk) => {
    const own = spans.find((item) => item.trunk === trunk);
    return Math.max(
      3,
      Math.round((trunkCap * (own.span.to - own.span.from)) / total),
    );
  };
  const crowned =
    place === "trunk"
      ? null
      : crownPlan(look, crown, level, place === "both" ? cap - trunkCap : cap);
  if (crowned) crowned.bulb = bulb;
  const limit = TREE_LOD_VERTICES[level];
  const s = look.size / 100;
  /* Прикидка длины провода чуть занижает выступы коры: не влезло — те же сетки чуть реже. */
  for (let attempt = 0; ; attempt += 1) {
    const body = builder();
    const lights = builder();
    const glow = look.glow > 0 ? lights : body;
    let lamps = 0;
    const counter = { next: () => lamps++ + shift };
    for (const { trunk, span } of spans)
      BUILDERS[look.kind]({
        look,
        lod: level,
        trunk,
        span,
        plan,
        s,
        body,
        glow,
        counter,
        phase,
      });
    if (crowned)
      buildCrown({
        look,
        lod: level,
        crown,
        plan: crowned,
        s,
        glow,
        counter,
        seed,
      });
    const biggest = Math.max(body.cells.length, lights.cells.length);
    if (biggest <= limit || attempt >= 8)
      return { body: finish(body, level), glow: finish(lights, level), place };
    /* Сначала упрощается лампочка, и только потом огоньки редеют. */
    if (plan.bulb === FINE_BULB) {
      plan.bulb = QUALITY.high.bulb;
      if (crowned) crowned.bulb = plan.bulb;
      continue;
    }
    const stretch = (biggest / limit) * 1.02;
    /* Не влезли огоньки — реже лампочки; не влез провод — реже витки. */
    if (lights.cells.length > limit) {
      plan.spacing *= stretch;
      if (crowned) {
        crowned.step *= stretch;
        crowned.cap = Math.floor(crowned.cap / stretch);
      }
    }
    if (body.cells.length > limit || look.kind !== "garland")
      plan.pitch *= stretch;
    if (crowned && crowned.tubes) crowned.turn *= stretch;
  }
}
