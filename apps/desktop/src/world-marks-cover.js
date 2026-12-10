/*
 * Метки редукса в мире для обложки (02.12.2026): зоны (ленты ВЗХ и зелёных зон) и таблички залазов стоят в ролике автора на своих местах в игре, а печь
 * рисовала схему острова и значки на чёрном. Здесь — кадр места игры с моделями автора на тех местах, куда их ставят карты самой части.
 *
 *   1. Модели автора и их места — из `.ymap` части (`readMapEntityPlaces`), каждая постановка; поворот — полный кватернион (таблички висят с наклоном).
 *   2. Метка кадра — первая постановка по порядку карт; точка на ней: у ленты (шире `RIBBON_SIDE`) — южная вершина, у таблички — середина.
 *      Точка ленты отклонена (море, закрыто, мелко) — следом запасные точки той же ленты (`ribbonStops`, 04.12.2026: доки ВЗХ).
 *   3. Мир вокруг — сборка места мастерской (`buildWorldPlaceMeshes` из `world-place-scene.js`, зовётся как есть, как у `stock-building.js`), модели автора
 *      вместо штатных — `overlayIndex`; модели меток круга — `modelsScene` по их местам; сцены сводит `mergeShopScenes`.
 *   4. Ракурс: глаз в `EYE_DISTANCE` м от точки, снаружи ленты или перед лицом таблички; луч к точкам метки не должен упираться в стены места (`clearShare`).
 *      Нет ракурса, где метку видно, — ответ с причиной, ничего не дорисовывается: печь оставляет прежнюю обложку.
 *
 * Ответ — `{ bytes, textures, sheets, plan, mark, report }` или `{ reason }`.
 */

import { keysFromDirectory } from "@modovik/rpf7/node";
import { placementRotation, placementTransform } from "@modovik/climb-contract/recolor/placement";
import { openGameIndex } from "./game-file-index.js";
import { readMapEntityPlaces } from "./map-entities-append.js";
import { modelParts, modelsScene } from "./mod-model-scene.js";
import { firstDrawable } from "./mod-place-scene.js";
import { joaatName } from "./place-isolation.js";
import { encodeShopScene } from "./recolor-shops-scene.js";
import { mergeShopScenes, overlayIndex, placedParts } from "./stock-building.js";
import { GRASS_OPACITY, grassTransmit, grassVolume } from "./world-marks-grass.js";
import { attachGameWater, buildWorldPlaceMeshes, worldReader } from "./world-place-scene.js";

/** Лента зоны, а не табличка: сторона следа модели в мире не меньше этой, м. */
export const RIBBON_SIDE = 20;
/** Круг мира вокруг метки, м, и высота над ней. */
export const MARK_REACH = 60;
const MARK_ABOVE = 30;
/** Глаз — в стольких метрах от точки метки; наклон взгляда — у ленты на земле и у таблички на стене. */
export const EYE_DISTANCE = 10;
const PITCH = Object.freeze({ ribbon: 0.32, sign: 0.12 });
/** Метка видна: доля её точек, до которых луч от глаза не упирается в мир, не меньше этой. */
export const VISIBLE_SHARE = 0.7;
/** Рамка кадра — точка метки с этим запасом, м: камера окна садится по ней (`scene-cover-shots.js`, рамка `models`). */
const FRAME_SLACK = 4;
/* Лента зоны тянется на десятки метров: у неё рамка шире и глаз дальше — в кадре лента и место вокруг, а не полоса травы под ногами. */
const RIBBON_SLACK = 8;
const RIBBON_EYE = 16;
/** Объектив кадра меток: вертикальный угол, градусы, пропорция кадра окна (1200×800) и сетка лучей проверки фона. Окно снимает им же (`inside`). */
export const MARK_LENS = Object.freeze({ fov: 60, aspect: 1.5, columns: 36, rows: 24 });
/** Наклоны глаза над меткой, рад: от пологого к крутому — первый, где в кадре нет фона. */
const ELEVATIONS = Object.freeze([0.45, 0.6, 0.75, 0.9, 1.05, 1.2]);
/** С небом игры за кадром (`sky`, окно кладёт его под снимок, `marks-sky.js`) — сначала пологие наклоны: метка на фоне неба, как её видит игрок. */
const SKY_ELEVATIONS = Object.freeze([0.15, 0.25, 0.35, ...ELEVATIONS]);
/** Клетка плана для лучей, м. */
const GRID_CELL = 4;
const slackOf = (kind) => (kind === "ribbon" ? RIBBON_SLACK : FRAME_SLACK);
const eyeDistance = (kind) => (kind === "ribbon" ? RIBBON_EYE : EYE_DISTANCE);
/** Полоса южного края ленты, м: в ней точка кадра — самая нижняя. */
const SOUTH_BAND = 0.5;
/** Сколько мест меток пробовать, если у первой нет ракурса или в кадре море. */
const MARK_TRIES = 6;
/** Причина отказа: море в кадре — сборка места красит его одним цветом (слово лида 1, 01.12.2026: заглушка цветом — брак). */
export const WATER_REASON = "вода в кадре, листов воды в сборке места нет";
/** Причина отказа: ни с одного наклона кадр не обходится без фона (неба сборка места не даёт, за краем круга пусто). */
export const SKY_REASON = "небо в кадре: нет ракурса без фона";
/**
 * Исходы испробованного места — закрытый набор кодов для записи печи (`covers.jsonl`, поле `marks`), не фразы:
 * `chosen` — по нему снят кадр; `not-richest` — место годное, но у ленты выбрано другое, где вокруг больше моделей игры;
 * `water` — море в кадре; `hidden` — метку не видно; `sky` — нет ракурса без фона; `empty` — вокруг файлов игры нет;
 * `scene` — модели меток не собрались в сцену.
 */
export const PLACE_OUTCOMES = Object.freeze(["chosen", "not-richest", "water", "hidden", "sky", "empty", "scene", "tiny"]);
/**
 * Заметность метки в кадре (дефект 80, 03.12.2026). «Видно 100 % точек» считает точки модели, а не кадр: табличка у стены, лежащая в рельефе камня, и лента, утонувшая в мостовой,
 * проходили (допуск луча — доля длины, у 10–16 м это 20–32 см), а в кадре метки не было. Теперь у места меряется доля площади кадра, которую занимают ВИДИМЫЕ (не закрытые миром)
 * метки автора круга: поверхность метки проецируется в кадр объектива `MARK_LENS`, а закрытость каждой точки — лучом от глаза с допуском в сантиметрах, не в долях. Меньше `MARK_MIN_SHARE` —
 * исход `tiny`, место не берётся; хватает `MARK_ENOUGH_SHARE` — прежний выбор (лента — где вокруг больше моделей игры, табличка — первое место), меньше — берётся место, где метки заметнее.
 * Контраст метки с фоном здесь не меряется: экспозицию и свет считает окно уже по снимку (у запретных зон красная заливка в десятки процентов кадра всё равно тусклая).
 * Пороги — по замеру 03.12.2026 на настоящем мире (зонд `hand-X-0312/calibrate.mjs`): видимая доля метки круга в кадре печи — брак: romarito `arrow` 0,08 % (на плоскости кровли, в кадре пусто),
 * andy-green `spex_8q6dmug` 0,25 % (линия 1–2 пикселя), лучшее место andy-green 0,48 %; принятые: климбы andy/bakugam/brutal 2,11 %, зелёная зона competitive 1,03 %, brutal-green 0,95 % (у старого
 * выбора 0,37 %). `MARK_MIN_SHARE` — выше 0,48 % с запасом 25 %; допуск `OCCLUSION_MARGIN` завышает видимое (у romarito предсказано 0,08 % при нуле в кадре), порог его покрывает.
 */
export const MARK_MIN_SHARE = 0.006;
export const MARK_ENOUGH_SHARE = 0.01;
/** Допуск закрытости точки метки, м: метка глубже этого под поверхностью мира в кадре не видна (камень, мостовая закрывают её), ближе — z-борьба и видна. */
export const OCCLUSION_MARGIN = 0.05;
/** Не больше лучей на один кадр (остальная площадь — по среднему тех, что проверены), и ближняя плоскость кадра, м. */
export const SHARE_RAYS = 600;
const NEAR = 0.3;
/**
 * Передний план ленты (дефект 80, ВЗХ 03.12.2026): ракурс годится по точкам метки, а полкадра перед ней может занимать крыша соседнего дома (кадр ВЗХ — нога порта 35 % лучей
 * в кровлю, в стороне нашлись глаза с 0–10 %). Доля лучей объектива, чей первый удар выше метки на `FOREGROUND_RISE` м и ближе двух дальностей глаза; больше `FOREGROUND_LIMIT` —
 * глаз запасной, `pickView` ищет дальше.
 */
export const FOREGROUND_RISE = 3;
export const FOREGROUND_LIMIT = 0.2;
const FOREGROUND_RAYS = Object.freeze({ columns: 14, rows: 9 });

/** Дальности глаза по порядку: первая — прежняя, следующие — ближе, если метка мелкая. */
const EYE_LADDER = Object.freeze({ ribbon: [RIBBON_EYE, 12], sign: [EYE_DISTANCE, 7, 5] });
const MODEL_FILE = /\.(ydr|yft)$/i;
const MAP_FILE = /\.ymap$/i;

const stemOf = (name) => String(name || "").toLowerCase().replace(/\.[a-z0-9]+$/, "");
const entityOf = (place) => ({ position: place.position, rotation: place.rotation, scaleXY: place.scale?.[0] ?? 1, scaleZ: place.scale?.[1] ?? 1 });

/** Модели автора по местам его карт: `[{ name, entity }]` в порядке карт и сущностей; карта, что не читается, ничего не ставит. */
export function ownMarks(files) {
  const byHash = new Map();
  for (const file of files || []) if (MODEL_FILE.test(String(file?.name || "")) && file.bytes?.length) byHash.set(joaatName(stemOf(file.name)) >>> 0, file.name);
  const marks = [];
  for (const map of (files || []).filter((file) => MAP_FILE.test(String(file?.name || "")) && file.bytes?.length)) {
    let places = [];
    try {
      places = readMapEntityPlaces(map.bytes);
    } catch {
      continue;
    }
    for (const place of places) {
      const name = byHash.get(place.archetype >>> 0);
      if (name) marks.push({ name, entity: entityOf(place) });
    }
  }
  return marks;
}

function boxOf(points) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at + 2 < points.length; at += 3)
    for (let axis = 0; axis < 3; axis += 1) {
      if (points[at + axis] < min[axis]) min[axis] = points[at + axis];
      if (points[at + axis] > max[axis]) max[axis] = points[at + axis];
    }
  return { min, max };
}

const flatten = (parts) => {
  const total = parts.reduce((sum, part) => sum + part.positions.length, 0);
  const out = new Float32Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part.positions, at);
    at += part.positions.length;
  }
  return out;
};

/** Цвета листов-красок частей равны, если ни один канал не расходится больше чем на столько. */
const TINT_SAME = 48;
/** Вершин на цвет для поиска места встречи: равномерная выборка (метка в сотню тысяч вершин не нужна целиком). */
const MEETING_VERTICES = 400;

/**
 * Где у ленты части РАЗНОГО цвета (лист-краска части, `tint`) ближе всего друг к другу: `{ point, gap }` (середина пары, расстояние) или `null`, если цвет один или у частей нет
 * листа-краски. Среди пар в пределах метра от лучшей берётся самая южная (детерминированно).
 */
export function meetingPoint(placed) {
  const groups = [];
  for (const part of placed) {
    if (!part.tint) continue;
    const group = groups.find((one) => one.tint.every((value, axis) => Math.abs(value - part.tint[axis]) <= TINT_SAME));
    if (group) group.parts.push(part);
    else groups.push({ tint: part.tint, parts: [part] });
  }
  if (groups.length < 2) return null;
  const vertices = groups.map((group) => {
    const all = [];
    for (const part of group.parts) for (let at = 0; at + 2 < part.positions.length; at += 3) all.push([part.positions[at], part.positions[at + 1], part.positions[at + 2]]);
    const stride = Math.max(1, Math.ceil(all.length / MEETING_VERTICES));
    return all.filter((_, index) => index % stride === 0);
  });
  const pairs = [];
  let best = Infinity;
  for (let first = 0; first < groups.length; first += 1)
    for (let second = first + 1; second < groups.length; second += 1)
      for (const a of vertices[first])
        for (const b of vertices[second]) {
          const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          if (distance > best + 1) continue;
          if (distance < best) best = distance;
          pairs.push({ distance, point: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] });
        }
  const close = pairs.filter((pair) => pair.distance <= best + 1);
  if (!close.length) return null;
  close.sort((a, b) => a.point[1] - b.point[1] || a.point[0] - b.point[0] || a.point[2] - b.point[2]);
  return { point: close[0].point, gap: best };
}

/**
 * Точка метки в мире: `{ kind, point, outward, samples, box }`. `parts` — части модели в своих осях, `entity` — место. Лента — южная вершина и взгляд снаружи (от середины
 * следа к точке); табличка — середина и взгляд по нормали её плоскости (обе стороны — `outward` и `back`); табличка, лежащая плашмя, — взгляд с юга.
 */
export function markPoint(parts, entity) {
  const local = boxOf(flatten(parts));
  const world = flatten(placedParts(parts, placementTransform(entity)));
  const box = boxOf(world);
  const side = Math.max(box.max[0] - box.min[0], box.max[1] - box.min[1]);
  const centre = box.min.map((value, axis) => (value + box.max[axis]) / 2);
  const samples = [];
  const step = Math.max(3, Math.floor(world.length / 3 / 48)) * 3;
  if (side >= RIBBON_SIDE) {
    const placed = placedParts(parts, placementTransform(entity));
    /* Части двух цветов (ВЗХ автора: синяя линия «вход/выход» и красная, 03.12.2026): точка — где разноцветные части ближе всего, обе линии в кадре; выбор по числу вершин случаен (у porta1 красная больше синей на 3,6 %). */
    const meeting = meetingPoint(placed);
    if (meeting) {
      const around = RIBBON_SLACK + meeting.gap / 2;
      const picked = [];
      for (const part of placed)
        for (let at = 0; at + 2 < part.positions.length; at += 3)
          if (Math.hypot(part.positions[at] - meeting.point[0], part.positions[at + 1] - meeting.point[1]) <= around) picked.push([part.positions[at], part.positions[at + 1], part.positions[at + 2]]);
      const stride = Math.max(1, Math.ceil(picked.length / 48));
      const kept = picked.filter((_, index) => index % stride === 0);
      const toward = [meeting.point[0] - centre[0], meeting.point[1] - centre[1]];
      const reach = Math.hypot(...toward) || 1;
      return { kind: "ribbon", point: meeting.point, outward: [toward[0] / reach, toward[1] / reach], back: null, samples: kept.length ? kept : [meeting.point], box };
    }
    /* Точка — на главной части ленты (больше всех вершин): у порта ВЗХ три части синие и одна красная, в ролике автора — синяя полоса (01.12.2026). */
    const main = placed.reduce((best, part) => (part.positions.length > best.positions.length ? part : best), placed[0]);
    const world = main.positions;
    /* Южная вершина у земли: у обвода-стенки (ВЗХ, порт) над той же точкой следа стоит и верх стенки — берётся нижняя. */
    let south = 0;
    for (let at = 3; at + 2 < world.length; at += 3) if (world[at + 1] < world[south + 1]) south = at;
    for (let at = 0; at + 2 < world.length; at += 3)
      if (world[at + 1] - world[south + 1] < SOUTH_BAND && world[at + 2] < world[south + 2]) south = at;
    const point = [world[south], world[south + 1], world[south + 2]];
    const away = [point[0] - centre[0], point[1] - centre[1]];
    const length = Math.hypot(...away) || 1;
    /* Точки проверки «видно» — вся лента в рамке кадра: крыша, закрывшая её половину, — уже не годный ракурс. */
    for (let at = 0; at + 2 < world.length; at += 3) if (Math.hypot(world[at] - point[0], world[at + 1] - point[1]) <= RIBBON_SLACK) samples.push([world[at], world[at + 1], world[at + 2]]);
    while (samples.length > 48) samples.splice(0, samples.length, ...samples.filter((_, index) => index % 2 === 0));
    return { kind: "ribbon", point, outward: [away[0] / length, away[1] / length], back: null, samples: samples.length ? samples : [point], box };
  }
  const extent = [0, 1, 2].map((axis) => local.max[axis] - local.min[axis]);
  const thin = extent.indexOf(Math.min(...extent));
  const axis = [0, 0, 0];
  axis[thin] = 1;
  const normal = placementRotation(entity)(axis);
  const flat = Math.hypot(normal[0], normal[1]);
  for (let at = 0; at + 2 < world.length; at += step) samples.push([world[at], world[at + 1], world[at + 2]]);
  const outward = flat < 0.3 ? [0, -1] : [normal[0] / flat, normal[1] / flat];
  return { kind: "sign", point: centre, outward, back: flat < 0.3 ? null : [-outward[0], -outward[1]], samples: samples.length ? samples : [centre], box };
}

/** Запасных точек на ленту и шаг между ними, м (у обвода ВЗХ в доках точка встречи линий стоит у воды, а годные кадры — дальше по той же ленте, 04.12.2026). */
export const RIBBON_STOPS = 6;
const STOP_SPACING = 30;
const STOP_POOL = 4000;

/**
 * Запасные точки ленты — для мест, где точка `markPoint` отклонена (вода, закрыто, мелко): по вершинам ленты в мире, каждая следующая — самая дальняя от уже взятых
 * (не ближе `STOP_SPACING` м), у стенки — нижняя вершина над той же точкой следа. Взгляд — снаружи, от середины следа к точке. Порядок от первой точки детерминирован.
 * @returns {Array<{ kind: "ribbon", point, outward, back: null, samples, box }>} до `count` точек, без первой.
 */
export function ribbonStops(parts, entity, first, count = RIBBON_STOPS) {
  if (first?.kind !== "ribbon" || count <= 0) return [];
  const world = flatten(placedParts(parts, placementTransform(entity)));
  const all = [];
  for (let at = 0; at + 2 < world.length; at += 3) all.push([world[at], world[at + 1], world[at + 2]]);
  const stride = Math.max(1, Math.ceil(all.length / STOP_POOL));
  const pool = all.filter((_, index) => index % stride === 0);
  const centre = first.box.min.map((value, axis) => (value + first.box.max[axis]) / 2);
  const taken = [first.point];
  const stops = [];
  while (stops.length < count) {
    let far = null;
    let reach = -1;
    for (const vertex of pool) {
      let near = Infinity;
      for (const point of taken) near = Math.min(near, Math.hypot(vertex[0] - point[0], vertex[1] - point[1]));
      if (near > reach) [far, reach] = [vertex, near];
    }
    if (!far || reach < STOP_SPACING) break;
    /* Нижняя вершина над той же точкой следа: у обвода-стенки — земля, а не верх стенки. */
    const point = pool.reduce((low, vertex) => (Math.hypot(vertex[0] - far[0], vertex[1] - far[1]) <= 1 && vertex[2] < low[2] ? vertex : low), far);
    taken.push(point);
    const away = [point[0] - centre[0], point[1] - centre[1]];
    const length = Math.hypot(...away) || 1;
    const around = all.filter((vertex) => Math.hypot(vertex[0] - point[0], vertex[1] - point[1]) <= RIBBON_SLACK);
    const keep = Math.max(1, Math.ceil(around.length / 48));
    const samples = around.filter((_, index) => index % keep === 0);
    stops.push({ kind: "ribbon", point: [...point], outward: [away[0] / length, away[1] / length], back: null, samples: samples.length ? samples : [[...point]], box: first.box });
  }
  return stops;
}

/** Треугольники сеток места, что задевают коробку `area` (оси сцены): плоский массив по девять чисел. */
export function trianglesNear(meshes, area) {
  const out = [];
  for (const mesh of meshes || []) {
    const { positions, indices } = mesh;
    if (!positions || !indices) continue;
    for (let at = 0; at + 2 < indices.length; at += 3) {
      const a = indices[at] * 3;
      const b = indices[at + 1] * 3;
      const c = indices[at + 2] * 3;
      let inside = true;
      for (let axis = 0; axis < 3 && inside; axis += 1) {
        const low = Math.min(positions[a + axis], positions[b + axis], positions[c + axis]);
        const high = Math.max(positions[a + axis], positions[b + axis], positions[c + axis]);
        if (high < area.min[axis] || low > area.max[axis]) inside = false;
      }
      if (inside) for (const at3 of [a, b, c]) out.push(positions[at3], positions[at3 + 1], positions[at3 + 2]);
    }
  }
  return Float32Array.from(out);
}

/* Отрезок `from → to` пересекает треугольник (Мёллер — Трумбор), не доходя до `to` на `GRACE` доли: точка на самой метке своим полом не закрывается. */
const GRACE = 0.02;
function segmentHits(triangles, from, to) {
  return segmentScan(triangles, from, to, true) !== null;
}

/** Доля отрезка `from → to` до ближайшего треугольника (та же граница, что у `segmentHits`) или `null`, если отрезок чист. */
function segmentFirst(triangles, from, to) {
  return segmentScan(triangles, from, to, false);
}

const unit = (from, to) => {
  const dir = to.map((value, axis) => value - from[axis]);
  const size = Math.hypot(...dir) || 1;
  return dir.map((value) => value / size);
};

function segmentScan(triangles, from, to, any, grace = GRACE) {
  const dir = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  let first = null;
  for (let at = 0; at + 8 < triangles.length; at += 9) {
    const e1 = [triangles[at + 3] - triangles[at], triangles[at + 4] - triangles[at + 1], triangles[at + 5] - triangles[at + 2]];
    const e2 = [triangles[at + 6] - triangles[at], triangles[at + 7] - triangles[at + 1], triangles[at + 8] - triangles[at + 2]];
    const p = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-9) continue;
    const inv = 1 / det;
    const s = [from[0] - triangles[at], from[1] - triangles[at + 1], from[2] - triangles[at + 2]];
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
    if (t > 1e-4 && t < 1 - grace) {
      if (any) return t;
      if (first === null || t < first) first = t;
    }
  }
  return first;
}

/** Доля точек `samples`, до которых отрезок от `eye` не упирается в треугольники места. */
export function clearShare(triangles, samples, eye) {
  if (!samples.length) return 0;
  let clear = 0;
  for (const sample of samples) if (!segmentHits(triangles, eye, sample)) clear += 1;
  return clear / samples.length;
}

/* Взгляд окна: глаз в стороне (sin yaw, −cos yaw) от середины рамки (`stage-camera.js`, орбита) — yaw по направлению «от метки к глазу». */
const yawOf = ([dx, dy]) => Math.atan2(dx, -dy);
const turned = ([x, y], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];

/**
 * Ракурс на метку в осях сцены (`mark` уже со сдвигом начала): `{ yaw, pitch, eye, clear }` первого направления, откуда метку видно, или `null`. Порядок: лицом (снаружи ленты,
 * перед табличкой), обратная сторона таблички, затем повороты на ±45°, ±90°.
 */
export function pickView(triangles, mark, grid = null, { sky = false, distance = null } = {}) {
  /* С сеткой места — подбор наклона от пологого к крутому, пока в кадре не останется фона (неба и пустоты за краем места); без неё — один наклон. */
  const elevations = grid ? (sky ? SKY_ELEVATIONS : ELEVATIONS) : [mark.kind === "ribbon" ? PITCH.ribbon : PITCH.sign];
  const lead = [mark.outward, ...(mark.back ? [mark.back] : [])];
  const tries = [...lead, ...lead.flatMap((dir) => [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2].map((angle) => turned(dir, angle)))];
  let best = null;
  let hole = false;
  /* Лента: годный глаз с высоким передним планом (крыша или стена рядом занимает кадр) — запасной; берётся первый чистый, а нет чистых — наименее загороженный. */
  let roofed = null;
  for (const dir of tries)
    for (const pitch of elevations) {
      const reach = distance ?? eyeDistance(mark.kind);
      const flat = Math.cos(pitch) * reach;
      const eye = [mark.point[0] + dir[0] * flat, mark.point[1] + dir[1] * flat, mark.point[2] + Math.sin(pitch) * reach];
      const clear = clearShare(triangles, mark.samples, eye);
      if (clear < VISIBLE_SHARE) {
        if (!best || clear > best.clear) best = { clear };
        continue;
      }
      const look = lookAt(eye, mark.point);
      if (grid && backgroundRays(grid, eye, look, { sky }) > 0) {
        hole = true;
        continue;
      }
      if (grid && mark.kind === "ribbon") {
        const foreground = foregroundShare(grid, eye, look, mark.point[2], reach);
        if (foreground > FOREGROUND_LIMIT) {
          if (!roofed || foreground < roofed.foreground) roofed = { yaw: yawOf(dir), pitch, eye, clear, look, foreground };
          continue;
        }
        return { yaw: yawOf(dir), pitch, eye, clear, look, foreground };
      }
      return { yaw: yawOf(dir), pitch, eye, clear, look };
    }
  if (roofed) return roofed;
  if (hole) return { clear: VISIBLE_SHARE, blocked: true, sky: true };
  return best ? { ...best, blocked: true } : null;
}

/** Взгляд из `eye` на `target` для глаза окна (`inside` кадра, `stage-camera.js`): направление (sin yaw, cos yaw) по земле, наклон вниз — отрицательный. */
export function lookAt(eye, target) {
  const [dx, dy, dz] = target.map((value, axis) => value - eye[axis]);
  return { yaw: Math.atan2(dx, dy), pitch: Math.atan2(dz, Math.hypot(dx, dy)), fov: MARK_LENS.fov };
}

/** Треугольники места по клеткам плана (`cell` м): луч проверяется только с клетками, через которые идёт. */
export function triangleGrid(meshes, cell = GRID_CELL) {
  const cells = new Map();
  const keyOf = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  for (const mesh of meshes || []) {
    const { positions, indices } = mesh;
    if (!positions || !indices) continue;
    for (let at = 0; at + 2 < indices.length; at += 3) {
      const corners = [indices[at] * 3, indices[at + 1] * 3, indices[at + 2] * 3];
      const xs = corners.map((index) => positions[index]);
      const ys = corners.map((index) => positions[index + 1]);
      for (let cx = Math.floor(Math.min(...xs) / cell); cx <= Math.floor(Math.max(...xs) / cell); cx += 1)
        for (let cy = Math.floor(Math.min(...ys) / cell); cy <= Math.floor(Math.max(...ys) / cell); cy += 1) {
          const key = `${cx},${cy}`;
          if (!cells.has(key)) cells.set(key, []);
          const list = cells.get(key);
          for (const index of corners) list.push(positions[index], positions[index + 1], positions[index + 2]);
        }
    }
  }
  const packed = new Map();
  for (const [key, list] of cells) packed.set(key, Float32Array.from(list));
  return { cell, cells: packed, keyOf };
}

/* Луч `from → from + dir·far` задевает треугольник места: клетки плана по ходу луча, каждая — один раз. */
function rayMeetsPlace(grid, from, dir, far) {
  const end = from.map((value, axis) => value + dir[axis] * far);
  const seen = new Set();
  const step = grid.cell / 2;
  for (let t = 0; t <= far + step; t += step) {
    const key = grid.keyOf(from[0] + dir[0] * Math.min(t, far), from[1] + dir[1] * Math.min(t, far));
    if (seen.has(key)) continue;
    seen.add(key);
    const triangles = grid.cells.get(key);
    if (triangles && segmentHits(triangles, from, end)) return true;
  }
  return false;
}

/**
 * Сколько лучей объектива `MARK_LENS` из `eye` по взгляду `look` уходят мимо места: в небо или за край круга (там чёрное поле окна). Кадр годится, когда ноль —
 * у сборки места нет неба (слово лида 1, 01.12.2026: чёрное небо — дыра). С небом игры под снимком (`sky`) луч выше горизонта фоном не считается: он уходит в
 * небо. Луч ниже горизонта обязан задеть место, без полосы допуска (слово лида 1): мимо места под горизонтом — обрез круга мира, та же дыра, только голубая.
 */
export function backgroundRays(grid, eye, look, { sky = false } = {}) {
  const forward = [Math.sin(look.yaw) * Math.cos(look.pitch), Math.cos(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch)];
  const right = [Math.cos(look.yaw), -Math.sin(look.yaw), 0];
  const up = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const halfY = Math.tan(((MARK_LENS.fov / 2) * Math.PI) / 180);
  const halfX = halfY * MARK_LENS.aspect;
  const far = 2 * (MARK_REACH + RIBBON_EYE);
  let escaped = 0;
  for (let row = 0; row < MARK_LENS.rows; row += 1)
    for (let column = 0; column < MARK_LENS.columns; column += 1) {
      /* Лучи по краям кадра включительно: фон у самой кромки — тоже фон. */
      const x = MARK_LENS.columns > 1 ? (2 * column) / (MARK_LENS.columns - 1) - 1 : 0;
      const y = MARK_LENS.rows > 1 ? (2 * row) / (MARK_LENS.rows - 1) - 1 : 0;
      const ray = [0, 1, 2].map((axis) => forward[axis] + right[axis] * x * halfX + up[axis] * y * halfY);
      const size = Math.hypot(...ray);
      if (sky && ray[2] / size > 0) continue;
      if (!rayMeetsPlace(grid, eye, ray.map((value) => value / size), far)) escaped += 1;
    }
  return escaped;
}

/* Ближний удар луча `from + dir·t`, t до `far`: `{ t, z }` или `null`. Клетки плана по ходу луча, пока найденный удар не окажется ближе пройденного. */
function rayNearest(grid, from, dir, far) {
  let best = null;
  const seen = new Set();
  const step = grid.cell / 2;
  for (let t = 0; t <= far + step; t += step) {
    if (best && best.t <= t - step) break;
    const along = Math.min(t, far);
    const key = grid.keyOf(from[0] + dir[0] * along, from[1] + dir[1] * along);
    if (seen.has(key)) continue;
    seen.add(key);
    const triangles = grid.cells.get(key);
    if (!triangles) continue;
    for (let at = 0; at + 8 < triangles.length; at += 9) {
      const e1 = [triangles[at + 3] - triangles[at], triangles[at + 4] - triangles[at + 1], triangles[at + 5] - triangles[at + 2]];
      const e2 = [triangles[at + 6] - triangles[at], triangles[at + 7] - triangles[at + 1], triangles[at + 8] - triangles[at + 2]];
      const p = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]];
      const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-9) continue;
      const inv = 1 / det;
      const s = [from[0] - triangles[at], from[1] - triangles[at + 1], from[2] - triangles[at + 2]];
      const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv;
      if (u < 0 || u > 1) continue;
      const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) * inv;
      if (v < 0 || u + v > 1) continue;
      const hit = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
      if (hit > 1e-3 && hit <= far && (!best || hit < best.t)) best = { t: hit, z: from[2] + dir[2] * hit };
    }
  }
  return best;
}

/** Доля лучей кадра (сетка `FOREGROUND_RAYS`, объектив `MARK_LENS`), чей первый удар выше `pointZ` на `FOREGROUND_RISE` м и ближе двух `reach` — глаз `eye`, взгляд `look`. */
export function foregroundShare(grid, eye, look, pointZ, reach) {
  const forward = [Math.sin(look.yaw) * Math.cos(look.pitch), Math.cos(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch)];
  const right = [Math.cos(look.yaw), -Math.sin(look.yaw), 0];
  const up = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const halfY = Math.tan(((MARK_LENS.fov / 2) * Math.PI) / 180);
  const halfX = halfY * MARK_LENS.aspect;
  const { columns, rows } = FOREGROUND_RAYS;
  let high = 0;
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < columns; column += 1) {
      const x = (2 * (column + 0.5)) / columns - 1;
      const y = (2 * (row + 0.5)) / rows - 1;
      const ray = [0, 1, 2].map((axis) => forward[axis] + right[axis] * x * halfX + up[axis] * y * halfY);
      const size = Math.hypot(...ray);
      const hit = rayNearest(grid, eye, ray.map((value) => value / size), 2 * reach);
      if (hit && hit.z > pointZ + FOREGROUND_RISE) high += 1;
    }
  return high / (columns * rows);
}

/* Отрезок `from → to` закрыт миром: треугольники клеток плана по ходу отрезка, допуск у конца — `margin` метров (а не доля длины, как у проверки точек). */
function blockedBetween(grid, from, to, margin) {
  const dir = to.map((value, axis) => value - from[axis]);
  const length = Math.hypot(...dir);
  if (!(length > 0)) return false;
  const grace = Math.min(0.5, margin / length);
  const seen = new Set();
  const step = grid.cell / 2;
  for (let t = 0; t <= length + step; t += step) {
    const along = Math.min(t, length) / length;
    const key = grid.keyOf(from[0] + dir[0] * along, from[1] + dir[1] * along);
    if (seen.has(key)) continue;
    seen.add(key);
    const triangles = grid.cells.get(key);
    if (triangles && segmentScan(triangles, from, to, true, grace) !== null) return true;
  }
  return false;
}

/* Многоугольник камеры (`[x, y, z]`) по одну сторону плоскости: `inside(p)` ≥ 0 — внутри (Сазерленд — Ходжмен). */
function clipPolygon(polygon, inside) {
  const out = [];
  for (let at = 0; at < polygon.length; at += 1) {
    const a = polygon[at];
    const b = polygon[(at + 1) % polygon.length];
    const da = inside(a);
    const db = inside(b);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

/**
 * Какая доля площади кадра занята видимой меткой. `triangles` — треугольники меток (плоский массив по девять чисел, оси сцены), `eye` и `look` — глаз окна (`inside` плана),
 * `grid` — сетка мира (`triangleGrid`; без неё закрытость не считается — верхняя оценка). Объектив — `MARK_LENS`. Каждый треугольник обрезается рамкой кадра и ближней плоскостью,
 * площадь — в долях кадра; закрытость — лучом от глаза к его центру и к серединам «центр — вершина» крупных (допуск `OCCLUSION_MARGIN`). Лучей не больше `maxRays`: площадь
 * сверх них берётся по средней видимости проверенных. `cover(from, to)` — доля света, что проходит сквозь траву (`grassTransmit`, 0…1): луч, открытый миру, всё равно
 * ослаблен травой (дефект 80, продолжение). Ответ — `{ share, drawn, rays, bare }`: `share` — видимая доля с травой, `bare` — она же без травы, `drawn` — доля до учёта закрытости.
 */
export function markFootprint({ triangles, eye, look, grid = null, margin = OCCLUSION_MARGIN, maxRays = SHARE_RAYS, cover = null }) {
  const forward = [Math.sin(look.yaw) * Math.cos(look.pitch), Math.cos(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch)];
  const right = [Math.cos(look.yaw), -Math.sin(look.yaw), 0];
  const up = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const halfY = Math.tan(((MARK_LENS.fov / 2) * Math.PI) / 180);
  const halfX = halfY * MARK_LENS.aspect;
  const camera = (x, y, z) => {
    const d = [x - eye[0], y - eye[1], z - eye[2]];
    return [d[0] * right[0] + d[1] * right[1] + d[2] * right[2], d[0] * up[0] + d[1] * up[1] + d[2] * up[2], d[0] * forward[0] + d[1] * forward[1] + d[2] * forward[2]];
  };
  const planes = [(p) => p[2] - NEAR, (p) => p[2] * halfX - p[0], (p) => p[2] * halfX + p[0], (p) => p[2] * halfY - p[1], (p) => p[2] * halfY + p[1]];
  const polygons = [];
  for (let at = 0; at + 8 < triangles.length; at += 9) {
    let polygon = [camera(triangles[at], triangles[at + 1], triangles[at + 2]), camera(triangles[at + 3], triangles[at + 4], triangles[at + 5]), camera(triangles[at + 6], triangles[at + 7], triangles[at + 8])];
    for (const inside of planes) {
      polygon = clipPolygon(polygon, inside);
      if (polygon.length < 3) break;
    }
    if (polygon.length < 3) continue;
    let area = 0;
    for (let index = 0; index < polygon.length; index += 1) {
      const a = polygon[index];
      const b = polygon[(index + 1) % polygon.length];
      area += (a[0] / (a[2] * halfX)) * (b[1] / (b[2] * halfY)) - (b[0] / (b[2] * halfX)) * (a[1] / (a[2] * halfY));
    }
    const share = Math.abs(area) / 2 / 4;
    if (!(share > 0)) continue;
    const centre = [0, 1, 2].map((axis) => polygon.reduce((sum, p) => sum + p[axis], 0) / polygon.length);
    polygons.push({ share, centre, polygon });
  }
  const world = (p) => [0, 1, 2].map((axis) => eye[axis] + p[0] * right[axis] + p[1] * up[axis] + p[2] * forward[axis]);
  const drawn = polygons.reduce((sum, one) => sum + one.share, 0);
  if (!grid || !polygons.length) return { share: Math.min(1, drawn), drawn: Math.min(1, drawn), rays: 0, bare: Math.min(1, drawn) };
  /* Крупные первыми (при равной площади — порядок сетки): им хватает нескольких лучей, мелочь по остатку лучей. */
  const order = polygons.map((one, index) => ({ one, index })).sort((a, b) => b.one.share - a.one.share || a.index - b.index);
  let rays = 0;
  let seen = 0;
  let bare = 0;
  let tested = 0;
  for (const { one } of order) {
    if (rays >= maxRays) break;
    const points = [one.centre];
    if (one.share > 0.0015) for (const corner of one.polygon) points.push([0, 1, 2].map((axis) => (one.centre[axis] + corner[axis]) / 2));
    const take = points.slice(0, Math.max(1, Math.min(points.length, maxRays - rays)));
    let clear = 0;
    let soft = 0;
    for (const point of take) {
      const end = world(point);
      if (blockedBetween(grid, eye, end, margin)) continue;
      clear += 1;
      soft += cover ? cover(eye, end) : 1;
    }
    rays += take.length;
    bare += one.share * (clear / take.length);
    seen += one.share * (soft / take.length);
    tested += one.share;
  }
  /* Площадь сверх лучей — по средней видимости проверенных: крупные проверены все, а мелочь одного цвета и места закрыта похоже. */
  const rest = drawn - tested;
  const spread = (value) => value + (tested > 0 ? rest * (value / tested) : 0);
  return { share: Math.min(1, spread(seen)), drawn: Math.min(1, drawn), rays, bare: Math.min(1, spread(bare)) };
}

/** Треугольники частей модели (`placed` — вершины уже в сцене) одним массивом по девять чисел. */
export function partTriangles(placed) {
  const out = [];
  for (const part of placed) {
    const { positions, indices } = part;
    if (!positions || !indices) continue;
    for (let at = 0; at + 2 < indices.length; at += 3) for (let k = 0; k < 3; k += 1) out.push(positions[indices[at + k] * 3], positions[indices[at + k] * 3 + 1], positions[indices[at + k] * 3 + 2]);
  }
  return Float32Array.from(out);
}

/* Кадр для проверки моря: угол зрения с запасом против объектива окна (рамка садится по коробке метки, глаз может отъехать), сетка лучей. */
const WATER_VIEW = Object.freeze({ across: (80 * Math.PI) / 180, aspect: 1.5, columns: 32, rows: 20, far: 2 * MARK_REACH + 2 * EYE_DISTANCE });

/**
 * Видно ли из `eye` в сторону `target` хоть одну плоскость моря (`water` — треугольники моря, плоский массив по девять чисел). Сборка места красит море одним цветом,
 * без листов воды игры (01.12.2026), и кадр с таким морем не берётся. Без `grid` — строже кадра окна: заслонённое домами море тоже считается. С сеткой места (`triangleGrid`)
 * считается только видимое: луч дошёл до воды раньше любой геометрии места (стена, дом, пол над водой — воду закрывают).
 */
export function waterInView(water, eye, target, grid = null) {
  if (!water.length) return false;
  /* Первая точка воды на отрезке: с сеткой места (`grid`, она уже собрана для проверки ракурса) вода считается, только если до неё луч дошёл раньше любой геометрии места. */
  const seen = (end) => {
    if (!grid) return segmentHits(water, eye, end);
    const hit = segmentFirst(water, eye, end);
    if (hit === null) return false;
    const reach = end.map((value, axis) => eye[axis] + (value - eye[axis]) * hit);
    return !rayMeetsPlace(grid, eye, unit(eye, reach), Math.hypot(...reach.map((value, axis) => value - eye[axis])));
  };
  const look = target.map((value, axis) => value - eye[axis]);
  const length = Math.hypot(...look) || 1;
  const forward = look.map((value) => value / length);
  const flat = Math.hypot(forward[0], forward[1]) || 1;
  const right = [forward[1] / flat, -forward[0] / flat, 0];
  const up = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const halfX = Math.tan(WATER_VIEW.across / 2);
  const halfY = halfX / WATER_VIEW.aspect;
  for (let row = 0; row < WATER_VIEW.rows; row += 1)
    for (let column = 0; column < WATER_VIEW.columns; column += 1) {
      const x = (2 * (column + 0.5)) / WATER_VIEW.columns - 1;
      const y = (2 * (row + 0.5)) / WATER_VIEW.rows - 1;
      const ray = [0, 1, 2].map((axis) => forward[axis] + right[axis] * x * halfX + up[axis] * y * halfY);
      const size = Math.hypot(...ray);
      const end = eye.map((value, axis) => value + (ray[axis] / size) * WATER_VIEW.far);
      if (seen(end)) return true;
    }
  return false;
}

/** Треугольники моря сцены места (материал `water` сборки мастерской). */
export function waterTriangles(built) {
  const meshes = (built?.meshes || []).filter((mesh) => built.materials?.[mesh.material]?.id === "water");
  return meshes.length ? trianglesNear(meshes, { min: [-Infinity, -Infinity, -Infinity], max: [Infinity, Infinity, Infinity] }) : new Float32Array(0);
}

const shiftMark = (mark, origin) => {
  const move = (point) => point.map((value, axis) => value - origin[axis]);
  return { ...mark, point: move(mark.point), samples: mark.samples.map(move), box: { min: move(mark.box.min), max: move(mark.box.max) } };
};

/**
 * Сцена места с травой: материалы и листы травы встают после материалов и листов земли (листы игры по мере сборки отдаёт тот же крюк, порядок сохраняется),
 * сетки травы — в ту же часть сцены. В отчёте — числа травы и общие вершины и треугольники.
 */
export function withGrass(base, grass) {
  const materialShift = base.materials.length;
  const textureShift = base.textures.length;
  const report = { ...base.report };
  for (const key of ["grassMaps", "grassBlades", "grassFar", "grassCut", "grassDropped", "grassNoModel", "grassTriangles", "vertices", "triangles", "meshes"]) report[key] = (base.report?.[key] || 0) + (grass.report?.[key] || 0);
  return {
    ...base,
    bounds: {
      min: base.bounds.min.map((value, axis) => Math.min(value, grass.bounds.min[axis])),
      max: base.bounds.max.map((value, axis) => Math.max(value, grass.bounds.max[axis])),
    },
    materials: [...base.materials, ...grass.materials.map((material) => ({ ...material, id: `grass:${material.id}`, ...(Number.isInteger(material.texture) ? { texture: material.texture + textureShift } : {}) }))],
    textures: [...base.textures, ...grass.textures],
    meshes: [...base.meshes, ...grass.meshes.map((mesh) => ({ ...mesh, material: mesh.material + materialShift, part: 0 }))],
    report,
  };
}

/**
 * Кадр меток в мире. `files` — файлы части (модели, карты, листы), `source` — `{ root, keys }` игры; `onTexture` — крюк листов игры по мере сборки (`sheetsAlongside`).
 * `sky` — окно кладёт под снимок небо игры (`view.sky` плана): ракурс может быть пологим, лучи над горизонтом фоном не считаются.
 * Ответ — `{ bytes, textures, sheets, plan, mark, report }` либо `{ reason }`.
 */
export async function worldMarksCover({ files, source, indexFile = null, log = () => {}, onTexture = null, build = buildWorldPlaceMeshes, sky = false, thresholds = null }) {
  if (!source?.root || !source?.keys) return { reason: "нет игры: метки в мире снимаются только на месте игры" };
  const marks = ownMarks(files);
  if (!marks.length) return { reason: "карты части не ставят её модели в мир" };
  const models = (files || []).filter((file) => MODEL_FILE.test(String(file?.name || "")) && file.bytes?.length);
  const partsOf = new Map();
  const partsFor = (name) => {
    if (!partsOf.has(name)) {
      const file = models.find((one) => one.name === name);
      let parts = null;
      try {
        const drawable = file ? firstDrawable(file.bytes) : null;
        parts = drawable ? modelParts(drawable) : null;
      } catch {
        parts = null;
      }
      partsOf.set(name, parts?.length ? parts : null);
    }
    return partsOf.get(name);
  };
  const keys = await keysFromDirectory(source.keys || "");
  const index = await openGameIndex(source.root, { keys, cacheFile: indexFile, log });
  const reasons = [];
  /* Отказ места — и в ответ, и в журнал печи: по нему видно, почему кадр снят не там (render.log). */
  const reject = (text) => {
    reasons.push(text);
    log(`место отклонено — ${text}`);
  };
  /* Каждое испробованное место — `{ name, kind, outcome }` с кодом исхода (`PLACE_OUTCOMES`): и при успехе, и при отказе уходит в ответ. */
  const attempts = [];
  /* `share` — видимая доля кадра под метками круга (дефект 80), у отказов до замера её нет. */
  const attempt = (candidate, found, outcome, share = null) => {
    const entry = { name: candidate.name, kind: found.kind, outcome, ...(found.stop ? { stop: found.stop } : {}), ...(Number.isFinite(share) ? { share: Math.round(share * 1e5) / 1e5 } : {}) };
    attempts.push(entry);
    return entry;
  };
  const limits = { min: thresholds?.min ?? MARK_MIN_SHARE, enough: thresholds?.enough ?? MARK_ENOUGH_SHARE, opacity: thresholds?.opacity ?? GRASS_OPACITY };
  /* Трава места по метке круга (`worldMarksCover` докладывает траву в кадр после выбора глаза, а видимую долю считал без неё): слой травы — один на место, для любого глаза в пределах круга. */
  const grassCoverOf = async (origin, world) => {
    try {
      const started = Date.now();
      const grass = await build({ origin, reach: MARK_REACH, top: MARK_ABOVE, grass: { eye: [origin[0], origin[1], origin[2] + EYE_DISTANCE / 2], only: true } }, world, { log, onTexture });
      if (!(grass?.report?.grassBlades > 0) || !grass.meshes?.length) return null;
      const gathered = Date.now();
      const volume = grassVolume(grass.meshes);
      log(`место: трава для видимой доли — травинок ${grass.report.grassBlades}, сборка ${gathered - started} мс, слой ${Date.now() - gathered} мс`);
      return (from, to) => grassTransmit(volume, from, to, { opacity: limits.opacity });
    } catch (error) {
      log(`трава для видимой доли не собралась: ${error?.message || error}`);
      return null;
    }
  };
  /* Метки автора круга вокруг `origin`: те, что задевают круг (до их места не дальше круга и собственного размаха: лента на 350 м стоит серединой далеко от южной вершины). */
  const circleOf = (origin) => {
    const circle = [];
    for (const other of marks) {
      const at = other.entity.position;
      const otherParts = partsFor(other.name);
      if (!otherParts) continue;
      const own = boxOf(flatten(otherParts));
      const spread = Math.hypot(own.max[0] - own.min[0], own.max[1] - own.min[1]) * Math.max(other.entity.scaleXY || 1, other.entity.scaleZ || 1);
      if (Math.hypot(at[0] - origin[0], at[1] - origin[1]) > MARK_REACH + spread) continue;
      circle.push({ name: other.name, entity: other.entity, parts: otherParts, shifted: { ...other.entity, position: at.map((value, axis) => value - origin[axis]) } });
    }
    return circle;
  };
  /* Какое из двух годных мест лучше: видимое вдоволь (`enough`) важнее скудного; среди «вдоволь» — где вокруг больше моделей игры (как было), среди скудных — где метки заметнее. */
  const outranks = (a, b, enough) => {
    const fullA = a.share >= enough;
    const fullB = b.footprint.share >= enough;
    if (fullA !== fullB) return fullA;
    return fullA ? a.richness > b.richness : a.share > b.footprint.share;
  };
  try {
    const own = overlayIndex(index, files);
    /* Море — штатное игры, тем же чтением, что у сборки мастерской. */
    const world = attachGameWater(worldReader(own.index), source.root, keys);
    const tried = new Set();
    /* Ленты зон — раньше табличек и плашек: у части «Зоны» рядом с лентами лежат мелкие метки другого набора (`gucciv3_vzx` у зелёных), а кадр — про зоны. */
    const ordered = marks
      .map((candidate) => {
        const parts = partsFor(candidate.name);
        return parts ? { candidate, parts, found: markPoint(parts, candidate.entity) } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.found.kind === "ribbon" ? 0 : 1) - (b.found.kind === "ribbon" ? 0 : 1));
    /* Лента: из годных мест (видно, моря нет) берётся то, где вокруг больше моделей игры, — у обвода ВЗХ первое место бывает голым полем. Табличка — первое годное.
       Отклонена первая точка ленты — следом её запасные точки (`ribbonStops`), пока одна не подойдёт; бюджет `MARK_TRIES` считает постановки, а не точки. */
    const stopsOf = ({ candidate, parts, found }) => [found, ...ribbonStops(parts, candidate.entity, found)].map((point, stop) => ({ candidate, found: stop ? { ...point, stop } : point, stop }));
    const queue = ordered.flatMap((entry, at) => stopsOf(entry).map((one) => ({ ...one, at })));
    const settled = new Set();
    const placed = new Set();
    let best = null;
    for (const { candidate, found, stop, at } of queue) {
      if (stop > 0 && settled.has(at)) continue;
      if (stop === 0 && placed.size >= MARK_TRIES) break;
      /* Ленты зон держатся раньше табличек; табличка уступает дорогу следующей только пока метки в кадре видны мало. */
      if (best && (best.mark.kind === "ribbon" ? found.kind !== "ribbon" : best.footprint.share >= limits.enough)) break;
      const origin = found.point.map((value) => Math.round(value * 10) / 10);
      const key = origin.map((value) => Math.round(value / 5)).join(",");
      if (tried.has(key)) continue;
      tried.add(key);
      placed.add(at);
      const built = await build({ origin, reach: MARK_REACH, top: MARK_ABOVE }, world, { log, onTexture });
      if (!built?.meshes?.length) {
        attempt(candidate, found, "empty");
        reject(`${candidate.name}: вокруг метки файлов игры нет`);
        continue;
      }
      const mark = shiftMark(found, origin);
      const around = eyeDistance(mark.kind) + slackOf(mark.kind);
      const area = { min: mark.point.map((value) => value - around), max: mark.point.map((value) => value + around) };
      const grid = triangleGrid(built.meshes);
      const near = trianglesNear(built.meshes, area);
      /* Метки круга и их треугольники в сцене: по ним меряется доля кадра под видимыми метками (дефект 80). */
      const circle = circleOf(origin);
      const circleTriangles = partTriangles(circle.flatMap((item) => placedParts(item.parts, placementTransform(item.shifted))));
      /* Трава места собирается один раз и только когда место дошло до замера (у мест без травы сборка — миллисекунды: карты травы не задевают круг). */
      let coverOf;
      const lazyCover = async () => (coverOf === undefined ? (coverOf = await grassCoverOf(origin, world)) : coverOf);
      /* Глаз — прежний; метка мелкая или закрыта миром — ближе (`EYE_LADDER`), пока не хватит. Причина отказа — по прежнему глазу: он главный. */
      let verdict = null;
      let pick = null;
      for (const distance of EYE_LADDER[mark.kind]) {
        const view = pickView(near, mark, grid, { sky, distance });
        const miss = (code, text) => {
          if (!verdict) verdict = { code, text };
        };
        if (view?.sky) {
          miss("sky", SKY_REASON);
          continue;
        }
        if (!view || view.blocked) {
          miss("hidden", `метка не видна (видно ${Math.round((view?.clear || 0) * 100)} % точек)`);
          continue;
        }
        /* Море — только видимое из глаза: заслонённое домами или лежащее под полом места кадр не портит (дефект 77, 03.12.2026). */
        if (waterInView(waterTriangles(built), view.eye, mark.point, grid)) {
          miss("water", WATER_REASON);
          continue;
        }
        const footprint = markFootprint({ triangles: circleTriangles, eye: view.eye, look: view.look, grid, cover: await lazyCover() });
        if (!pick || footprint.share > pick.footprint.share) pick = { view, footprint, distance };
        if (footprint.share >= limits.min) break;
      }
      if (!pick) {
        attempt(candidate, found, verdict.code);
        reject(`${candidate.name}: ${verdict.text}`);
        continue;
      }
      const { view, footprint } = pick;
      const foregroundText = Number.isFinite(view.foreground) ? `, передний план ${Math.round(view.foreground * 100)} % кадра` : "";
      const shareText = `${(footprint.share * 100).toFixed(2)} % кадра (до учёта закрытости ${(footprint.drawn * 100).toFixed(2)} %, без травы ${(footprint.bare * 100).toFixed(2)} %, глаз ${pick.distance} м${foregroundText})`;
      if (footprint.share < limits.min) {
        attempt(candidate, found, "tiny", footprint.share);
        reject(`${candidate.name}: метка в кадре не различима — ${shareText}`);
        continue;
      }
      const richness = built.report?.models || 0;
      log(`место ${candidate.name}${found.stop ? ` (запасная точка ${found.stop})` : ""}: ${mark.kind}, моделей игры вокруг ${richness}, метки ${shareText}`);
      /* Годное место: пока что `not-richest`, исход `chosen` получит то, что останется лучшим. */
      const entry = attempt(candidate, found, "not-richest", footprint.share);
      settled.add(at);
      if (!best || outranks({ share: footprint.share, richness }, best, limits.enough)) best = { candidate, origin, built, mark, view, richness, entry, footprint, circle, grid, distance: pick.distance, cover: coverOf || null };
      /* Табличка — первое место, где метки видны вдоволь; пока видно мало — остальные места, в пределах бюджета. */
      if (mark.kind !== "ribbon" && footprint.share >= limits.enough) break;
    }
    if (best) {
      const { candidate, origin, built, mark, view, circle, footprint } = best;
      best.entry.outcome = "chosen";
      /* Модели меток круга — на своих местах; та же модель может стоять много раз. */
      const items = circle.map((item) => ({ name: item.name, move: placementTransform(item.shifted), turn: placementRotation(item.entity), exact: true }));
      /* Трава игры — по найденному глазу: пачка рисуется, пока травинка не дальше её дальности от глаза кадра. Ракурс выбран по сцене без травы (листья не заслоняют метку в проверке). */
      let ground = built;
      try {
        const eye = view.eye.map((value, axis) => value + origin[axis]);
        const grass = await build({ origin, reach: MARK_REACH, top: MARK_ABOVE, grass: { eye, only: true } }, world, { log, onTexture });
        if (grass?.report?.grassBlades > 0 && grass.meshes?.length) ground = withGrass(built, grass);
      } catch (error) {
        log(`трава не собралась: ${error?.message || error}`);
      }
      const lifted = await modelsScene({ files, plan: { items }, asScene: true });
      if (!lifted?.scene) {
        best.entry.outcome = "scene";
        return { reason: `${candidate.name}: модели меток не собрались в сцену`, tried: attempts };
      }
      const merged = mergeShopScenes(ground, lifted.scene);
      const bytes = encodeShopScene(merged, { level: 4 });
      const slack = slackOf(mark.kind);
      const bounds = { min: mark.point.map((value) => value - slack), max: mark.point.map((value) => value + slack) };
      /* Доля кадра под самой выбранной меткой (остальные метки круга рядом — в `footprint`): в запись печи. */
      const ownTriangles = partTriangles(placedParts(partsFor(candidate.name), placementTransform({ ...candidate.entity, position: candidate.entity.position.map((value, axis) => value - origin[axis]) })));
      const own = markFootprint({ triangles: ownTriangles, eye: view.eye, look: view.look, grid: best.grid, cover: best.cover });
      log(`метка ${candidate.name}: ${mark.kind}, видно ${Math.round(view.clear * 100)} %, моделей меток в кадре ${items.length}, видимая доля кадра: все метки ${(footprint.share * 100).toFixed(2)} %, эта ${(own.share * 100).toFixed(2)} %, глаз ${best.distance} м`);
      return {
        bytes,
        textures: merged.textures.filter((texture) => texture.game),
        sheets: lifted.sheets,
        /* Глаз окна — ровно тот, что проверен на фон (`inside`): орбита окна сама считает дальность, и проверка не знала бы кадра. */
        /* `sky.place` — место метки в мире: по нему регион неба (город или нет), как в игре. */
        plan: {
          layout: "assembly",
          items: [],
          view: { yaw: view.yaw, pitch: view.pitch, bounds, centre: mark.point, inside: { eye: view.eye, ...view.look }, ...(sky ? { sky: { place: origin } } : {}) },
        },
        mark: { name: candidate.name, kind: mark.kind, ...(mark.stop ? { stop: mark.stop } : {}), origin, clear: view.clear, share: Math.round(footprint.share * 1e5) / 1e5, ownShare: Math.round(own.share * 1e5) / 1e5, eyeDistance: best.distance },
        tried: attempts,
        report: ground.report,
      };
    }
  } finally {
    await index.close?.().catch(() => {});
  }
  return { reason: reasons.length ? reasons.join("; ") : "у меток части нет читаемых моделей", tried: attempts };
}
