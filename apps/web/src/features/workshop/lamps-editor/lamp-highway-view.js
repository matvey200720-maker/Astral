/*
 * Кадр «Фонари вдоль трасс»: ночная загородная дорога, ряд столбов вдаль, светлые пятна на асфальте и цепочка огней на
 * горизонте (ТЗ 12.12.2026, образец устройства — «Под мостом», `lamp-bridge-view.js`).
 *
 * Сцена нарисована Astral: текстур и моделей Rockstar в поставке нет, силуэты столбов схематичны. Свет на ней не
 * рисунок: пятно под каждой лампой считается моделью света, снятой с живой GTA V (`light-model.js`), от ламп самого
 * игрока и правок работы — те же цвет, яркость, дальность и мягкость края, что у фонарей улиц, потому что это те же
 * фонари. Число и расстановка столбов — из раздела работы `highway`: плотность → шаг (`highwaySpacingMetres`), стороны,
 * вид столба (силуэт консоли), видимость издалека → расстояние, до которого столбы и их огни есть в кадре.
 *
 * Здесь — эталон на процессоре: сцена (ряд столбов, дорога, свет), свет на земле и экспозиция «глаз игры». Живой кадр
 * рисует шейдер `lamp-highway-shader.js` теми же формулами и добавляет сами столбы с лампами. Мир — как у кадра
 * фонаря: метры, ось Z вверх, дорога идёт вдоль +Y, камера смотрит вдоль неё чуть сверху.
 */

import {
  HIGHWAY_REACHES,
  LAMP_LIGHT_MODEL,
  lampAttenuation,
  lampCone,
  lampCoronaVisibility,
  highwaySpacingMetres,
  normalizeHighwaySection,
} from "@modovik/street-light-contract/lamps";
import { polePaintFactor } from "./lamp-decor-view.js";
import {
  CALIBRATION_LUMINANCE,
  LAMP_EXPOSURE,
  LAMP_GEOMETRY,
  LAMP_NIGHT,
  LAMP_VIEWS,
  asphaltGrain,
  cameraRay,
  horizonHeight,
  tonemapLamp,
} from "./lamp-view.js";

/** Сколько столбов шейдер держит в кадре: при шаге ≥ 40 м и дальности 320 м — до двадцати. */
export const HIGHWAY_MAX_POLES = 32;

/* Камера вида: глаз над дорогой, чуть выше столба-соседа, смотрит вдоль дороги. Орбита мастерской — вокруг `target`. */
export const HIGHWAY_VIEW = Object.freeze({
  target: Object.freeze([0, 0, 2]),
  distance: -LAMP_VIEWS.highway.position[1],
  pitch: 0.14,
  fov: LAMP_VIEWS.highway.fov,
});

/* Где вдоль дороги стоит первый столб (м от точки, куда смотрит камера): рядом, справа, в кадре целиком. */
export const HIGHWAY_FIRST = 8;

/*
 * Дорога кадра. Асфальт — четыре полосы с разметкой и обочиной; грунтовка (`dirt`) — узкая колея без разметки. Это выбор
 * кадра по включённым выключателям: включены только «Грунтовые и внедорожные дороги» — рисуется грунтовка.
 * `offset` — где стоит основание столба (м от оси): за обочиной, консоль уходит над проезжей частью.
 */
export const HIGHWAY_ROADS = Object.freeze({
  asphalt: Object.freeze({
    halfWidth: 7.2,
    shoulder: 10.4,
    edge: 7.0,
    lane: 3.6,
    centre: 0.2,
    line: 0.15,
    dash: 3,
    period: 9,
    albedo: LAMP_NIGHT.asphalt,
    tint: Object.freeze([1, 1, 1]),
    ruts: 0,
    offset: 9.1,
    step: "highway",
  }),
  dirt: Object.freeze({
    halfWidth: 3.4,
    shoulder: 5.6,
    edge: 0,
    lane: 0,
    centre: 0,
    line: 0,
    dash: 0,
    period: 1,
    albedo: 0.95,
    tint: Object.freeze([1, 0.84, 0.62]),
    ruts: 1,
    offset: 5.0,
    step: "track",
  }),
});

/* Обочина и земля за ней: альбедо (к ночному фону бетона) и оттенок. */
export const HIGHWAY_SHOULDER = Object.freeze({
  albedo: 0.62,
  tint: Object.freeze([1, 0.95, 0.82]),
});
export const HIGHWAY_TERRAIN = Object.freeze({
  albedo: 0.34,
  tint: Object.freeze([0.8, 0.9, 0.7]),
});

/*
 * Силуэты трёх видов столба в системе самого столба: ось столба — на x = 0, консоль уходит к дороге (в сторону −x),
 * лампа — на конце консоли. Городской — размеры `prop_streetlight_01` (`LAMP_GEOMETRY`), придорожный и бетонный —
 * схематичные: тонкий столб с длинной консолью и толстый бетонный с короткой. Не модели игры, а знак вида.
 */
const lampSideOf = () => {
  const g = LAMP_GEOMETRY;
  const dx = g.pole.x;
  const shift = ([x, y, z]) => [x - dx, y, z];
  return {
    pole: {
      radius: g.pole.radius,
      height: g.pole.height,
      base: g.pole.base,
      baseHeight: g.pole.baseHeight,
    },
    arm: { from: shift(g.arm.from), to: shift(g.arm.to), radius: g.arm.radius },
    head: { centre: shift(g.head.centre), radii: [...g.head.radii] },
    light: shift(g.light),
  };
};

export const HIGHWAY_POLE_SHAPES = Object.freeze({
  city: Object.freeze(lampSideOf()),
  road: Object.freeze({
    pole: { radius: 0.09, height: 9.6, base: 0.16, baseHeight: 0.5 },
    arm: { from: [0, 0, 9.5], to: [-2.7, 0, 9.95], radius: 0.05 },
    head: { centre: [-2.78, 0, 9.9], radii: [0.5, 0.2, 0.1] },
    light: [-2.8, 0, 9.76],
  }),
  concrete: Object.freeze({
    pole: { radius: 0.19, height: 10.4, base: 0.3, baseHeight: 0.7 },
    arm: { from: [0, 0, 10.3], to: [-2, 0, 10.7], radius: 0.07 },
    head: { centre: [-2.08, 0, 10.6], radii: [0.52, 0.21, 0.12] },
    light: [-2.1, 0, 10.46],
  }),
});

/* Ось лампы в системе столба: наклонена на 15° к дороге, как у модели (`LAMP_GEOMETRY.axis`). */
export const HIGHWAY_LAMP_AXIS = Object.freeze([...LAMP_GEOMETRY.axis]);

/* Где столб начинает гаснуть, не доходя до дальности: плавный выход вместо хлопка. */
export const HIGHWAY_FADE = 18;

/* Разметка светлее асфальта: белая и жёлтая осевая (как под мостом). */
export const MARK_WHITE = Object.freeze([2.6, 2.6, 2.6]);
export const MARK_YELLOW = Object.freeze([2.4, 1.95, 0.8]);

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Столбы ряда: `[x, y, сторона]` (сторона +1 — справа по ходу, −1 — слева). По очереди — один столб на станцию, сторона
 * чередуется, первым справа; «с двух сторон» — два на станцию; «только справа» — один справа. Станции — через `spacing`
 * метров, от первой у камеры до дальности и немного за ней.
 */
export function highwayPoles(sectionInput, { spacing, offset, reach }) {
  const section = normalizeHighwaySection(sectionInput);
  const poles = [];
  const last = HIGHWAY_FIRST + reach + HIGHWAY_FADE;
  for (let k = 0; poles.length < HIGHWAY_MAX_POLES; k += 1) {
    const y = HIGHWAY_FIRST + k * spacing;
    if (y > last) break;
    const right = k % 2 === 0;
    if (section.sides === "both") {
      poles.push([-offset, y, -1], [offset, y, 1]);
    } else if (section.sides === "right") {
      poles.push([offset, y, 1]);
    } else {
      poles.push(right ? [offset, y, 1] : [-offset, y, -1]);
    }
  }
  return poles.slice(0, HIGHWAY_MAX_POLES);
}

/**
 * Сцена кадра по виду работы (`lamp-look.js`) и разделу `highway`. `body` — корпус столба выбранного вида
 * (`{ paint, metal, opacity }`, краска вида в «Столбе»).
 */
export function highwayScene(look, input, body = null) {
  const section = normalizeHighwaySection(input);
  const on = section.roads || section.tracks;
  const roadKind = section.roads || !section.tracks ? "asphalt" : "dirt";
  const road = HIGHWAY_ROADS[roadKind];
  const lamp = look.lamp;
  const reach = HIGHWAY_REACHES[section.reach];
  const spacing = highwaySpacingMetres(section, road.step);
  return {
    on,
    section,
    roadKind,
    road,
    shape: HIGHWAY_POLE_SHAPES[section.pole],
    spacing,
    reach,
    poles: on
      ? highwayPoles(section, { spacing, offset: road.offset, reach })
      : [],
    light: {
      intensity: lamp.intensity,
      falloff: lamp.falloff,
      falloffExponent: lamp.falloffExponent,
      coneOuterAngle: lamp.coneOuterAngle,
      colour: lamp.colour.map((value) => value / CALIBRATION_LUMINANCE),
    },
    glass: lamp.glass,
    corona: look.corona,
    body: {
      paint: polePaintFactor(body?.paint || null),
      metal: Number.isFinite(body?.metal) ? body.metal : 1,
      opacity: Number.isFinite(body?.opacity) ? body.opacity : 1,
    },
  };
}

/** Доля света столба на расстоянии от глаза: у дальности он гаснет (в игре столб за пределом видимости не рисуется). */
export function highwayPoleVisibility(scene, pole, origin) {
  const distance = Math.hypot(origin[0] - pole[0], origin[1] - pole[1]);
  return 1 - smoothstep(scene.reach - HIGHWAY_FADE, scene.reach, distance);
}

/** Где лампа столба и куда смотрит её ось (в мире). */
export function highwayLampOf(scene, pole) {
  const [x, y, side] = pole;
  const [lx, ly, lz] = scene.shape.light;
  return {
    position: [x + side * lx, y + ly, lz],
    axis: [
      HIGHWAY_LAMP_AXIS[0] * side,
      HIGHWAY_LAMP_AXIS[1],
      HIGHWAY_LAMP_AXIS[2],
    ],
  };
}

/* Свет одной лампы на поверхности: доля к ночному фону бетона (модель игры), линейно, до экспозиции. */
function lampOnSurface(scene, pole, point, normal) {
  const { position, axis } = highwayLampOf(scene, pole);
  const v = [
    position[0] - point[0],
    position[1] - point[1],
    position[2] - point[2],
  ];
  const d = Math.hypot(...v);
  if (!(d > 1e-3)) return [0, 0, 0];
  const l = v.map((value) => value / d);
  const facing = normal[0] * l[0] + normal[1] * l[1] + normal[2] * l[2];
  if (facing <= 0) return [0, 0, 0];
  const cone = lampCone(
    -(l[0] * axis[0] + l[1] * axis[1] + l[2] * axis[2]),
    scene.light.coneOuterAngle,
  );
  if (!cone) return [0, 0, 0];
  const strength =
    LAMP_LIGHT_MODEL.groundScale *
    LAMP_NIGHT.concreteLuminance *
    scene.light.intensity *
    lampAttenuation(d, scene.light.falloff, scene.light.falloffExponent) *
    cone *
    facing;
  return scene.light.colour.map((value) => value * strength);
}

/** Свет всех столбов на земле в точке: глаз `origin` решает, какие из них ещё в кадре. */
export function highwayOnGround(scene, point, origin) {
  const out = [0, 0, 0];
  for (const pole of scene.poles) {
    if (Math.abs(pole[1] - point[1]) > scene.light.falloff) continue;
    const vis = highwayPoleVisibility(scene, pole, origin);
    if (vis <= 0) continue;
    const light = lampOnSurface(scene, pole, point, [0, 0, 1]);
    for (let index = 0; index < 3; index += 1) out[index] += light[index] * vis;
  }
  return out;
}

/* Разметка под точкой дороги: множитель альбедо или `null`. */
function laneMark(road, x, y) {
  if (!(road.line > 0)) return null;
  const ax = Math.abs(x);
  const half = road.line / 2;
  if (Math.abs(ax - road.edge) <= half) return MARK_WHITE;
  if (Math.abs(ax - road.centre) <= half) return MARK_YELLOW;
  const phase = ((y % road.period) + road.period) % road.period;
  if (phase < road.dash && Math.abs(ax - road.lane) <= half) return MARK_WHITE;
  return null;
}

/* Альбедо земли в точке: полотно дороги с разметкой, обочина, земля за ней; зерно вдали — среднее, без ряби. */
export function highwayAlbedo(scene, x, y, distance) {
  const road = scene.road;
  const ax = Math.abs(x);
  const fade = Math.exp(-distance / 18);
  const grain = 0.93 + (asphaltGrain(x, y) - 0.93) * fade;
  if (ax <= road.halfWidth) {
    const mark = laneMark(road, x, y);
    const markFade = Math.exp(-distance / 70);
    /* Колея грунтовки: две полосы, где ездят колёса, темнее середины. */
    const rut = road.ruts
      ? 1 - 0.24 * (1 - smoothstep(0.3, 0.5, Math.abs(ax - 1.0)))
      : 1;
    return [0, 1, 2].map(
      (index) =>
        grain *
        road.albedo *
        road.tint[index] *
        rut *
        (mark ? 1 + (mark[index] - 1) * markFade : 1),
    );
  }
  const surface = ax <= road.shoulder ? HIGHWAY_SHOULDER : HIGHWAY_TERRAIN;
  return surface.tint.map((value) => grain * surface.albedo * value);
}

/**
 * Линейный свет сцены вдоль луча — без экспозиции, только земля и небо (столбы рисует шейдер):
 * `{ colour: [r, g, b], distance }`. `origin` — глаз: от него считается, какие столбы ещё в кадре.
 */
export function traceHighwayRay(scene, origin, dir) {
  if (dir[2] >= -1e-6 || origin[2] <= 0) {
    const up = clamp(dir[2], 0, 1);
    if (dir[2] < horizonHeight(dir))
      return { colour: [...LAMP_NIGHT.hills], distance: Infinity };
    const mix = smoothstep(0, 0.45, up);
    return {
      colour: LAMP_NIGHT.skyHorizon.map(
        (value, index) => value + (LAMP_NIGHT.skyZenith[index] - value) * mix,
      ),
      distance: Infinity,
    };
  }
  const t = -origin[2] / dir[2];
  const point = [origin[0] + dir[0] * t, origin[1] + dir[1] * t, 0];
  const albedo = highwayAlbedo(scene, point[0], point[1], t);
  const view = 0.25 + 0.75 * smoothstep(0.05, 0.45, -dir[2]);
  const light = highwayOnGround(scene, point, origin);
  return {
    colour: LAMP_NIGHT.concrete.map(
      (value, index) => albedo[index] * (value * view + light[index]),
    ),
    distance: t,
  };
}

/** Камера вида для холста `width × height`: глаз над дорогой, взгляд — в точку орбиты. */
export function highwayCamera(width, height) {
  const { target, distance, pitch, fov } = HIGHWAY_VIEW;
  const position = [
    target[0],
    target[1] - Math.cos(pitch) * distance,
    target[2] + Math.sin(pitch) * distance,
  ];
  const forward = [
    target[0] - position[0],
    target[1] - position[1],
    target[2] - position[2],
  ];
  const length = Math.hypot(...forward);
  forward.forEach((value, index) => {
    forward[index] = value / length;
  });
  const right = [1, 0, 0];
  /* up = right × forward. */
  const up = [0, -forward[2], forward[1]];
  const tanY = Math.tan((fov * Math.PI) / 360);
  return {
    position,
    forward,
    right,
    up,
    tanY,
    tanX: tanY * (width / Math.max(1, height)),
    fov,
  };
}

/** Средняя яркость кадра без столбов и огней вдали (как у `lampFrameLuminance`): по ней глаз игры прикрывается. */
export function highwayFrameLuminance(scene, camera, columns = 40, rows = 24) {
  let sum = 0;
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < columns; column += 1) {
      const dir = cameraRay(
        camera,
        (column + 0.5) / columns,
        (row + 0.5) / rows,
      );
      sum += luminance(traceHighwayRay(scene, camera.position, dir).colour);
    }
  return sum / (columns * rows);
}

/** Экспозиция глаза игры: ярче фонари — светлее кадр — глаз прикрывается (та же кривая, что у фонаря). */
export function highwayExposure(scene, camera) {
  const L = Math.max(highwayFrameLuminance(scene, camera), 1e-6);
  const { scale, power, offset, min, max } = LAMP_EXPOSURE;
  return clamp(scale * L ** power + offset, min, max);
}

/** Огни на горизонте: ореол дальнего столба проступает дальше ~50 м и к ста метрам становится звездой. */
export const highwayCoronaVisibility = lampCoronaVisibility;

/**
 * Кадр на процессоре — для проверки и сверки шейдера: RGBA `width × height` и экспозиция. Без столбов и огней: земля,
 * небо и пятна света на ней.
 */
export function renderHighwayImage(scene, width, height) {
  const camera = highwayCamera(width, height);
  const ev = highwayExposure(scene, camera);
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const dir = cameraRay(camera, (x + 0.5) / width, (y + 0.5) / height);
      const display = tonemapLamp(
        traceHighwayRay(scene, camera.position, dir).colour,
        ev,
      );
      const at = (y * width + x) * 4;
      pixels[at] = display[0] * 255;
      pixels[at + 1] = display[1] * 255;
      pixels[at + 2] = display[2] * 255;
      pixels[at + 3] = 255;
    }
  return { pixels, ev };
}
