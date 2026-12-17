/*
 * Место радара под рамкой обложки мини-карты, когда под рамкой карта автора (04.12.2026, лид 1, лист NICK REDUX V4: «зоны и дорога»).
 *
 * Прежде радар стоял всегда на одном месте — у Legion Square (`RADAR_SPOT`). У NICK REDUX V4 там край одной жёлтой зоны: её яркая кайма читалась как «толстая
 * дорога», а подпись автора «КУБЫ» обрезал верх рамки. Теперь место выбирается по файлам автора, без ролика:
 *   1. в кадре целиком читается подпись автора — по ней карту узнают (16.12.2026: у STRUGGLE и GRAY WORLD v2 под рамкой была голая дорога с полоской зоны). Из таких мест
 *      берётся ближайшее к прежнему: карточки каталога стоят у «Кубов», и вид их владельцу нравится, какой он есть;
 *   2. подписи нет нигде — зоны занимают заметную часть кадра (`solidShare`), а не полоску у края, затем больше разных зон (зона видна, если её оттенок закрывает
 *      хотя бы 2 % кадра), затем ближе к прежнему месту;
 *   3. при равенстве — меньше x, затем меньше y: кадр один и тот же при каждой печи.
 * Место отбрасывается, если подпись обрезана рамкой (она целиком в кадре или целиком вне его), если на ней стоит стрелка игрока (середина ширины, 0,77 высоты
 * окна, `minimap-game-arrow.js`) или цифры здоровья и брони (верх окна, `digitsShare`; без цифр места нет — это условие снимается).
 * Нет места ни с зоной, ни с подписью — прежнее `RADAR_SPOT`. Рамка — та, что рисует окно: ширина — охват радара игры (`radarGameSpan`), пропорция окна 179 : 115.
 * Со штатными плитками игры выбор не вызывается (`shooter-service.js: minimapLayer`), там обложки прежние байт в байт.
 *
 * Зона и подпись — по геометрии APG1 (`@modovik/vector-map`: группы «высота + цвет», треугольники в метрах мира, y — на север):
 *   • подпись — группа белого, чёрного или яркого цвета из мелких треугольников (буквы): не меньше 24 треугольников, медиана длинной стороны не больше 17 м.
 *     ЗАМЕР на плитках NICK REDUX V4: у букв 5,7–16 м, у яркой каймы зон 21–35 м, тёмная кайма (насыщенность около 45) не белая, не чёрная и не яркая.
 *     Буквы ближе 8 м друг к другу — одна подпись;
 *   • зона — цветная группа (насыщенность от 24 из 255), которая не подпись. Оттенки ближе 8° — одна зона: у NICK заливка, тёмная и яркая кайма одной зоны
 *     одного оттенка, а оттенки разных зон расходятся на 14° и больше.
 */

import { decodePackGeometry } from "@modovik/vector-map";
import { GAME_ARROW_SCALE, GAME_PLAYER_POINT, MARKER_SCENE_HEIGHT } from "../../../components/desktop/workshop/minimap-game-arrow.js";
import { radarGameSpan } from "./minimap-radar-game-look.js";

/** Окно радара в точках сцены (кадр радара редактора): по нему пропорция рамки и размер стрелки. */
const RADAR_WINDOW_SCENE = Object.freeze({ width: 179, height: 115 });
export const RADAR_FRAME_RATIO = RADAR_WINDOW_SCENE.width / RADAR_WINDOW_SCENE.height;

/** Центр Лос-Сантоса: игрок в 50 м южнее Legion Square, кусок шириной 450 м. Место радара по умолчанию. */
export const RADAR_SPOT = Object.freeze({ x: 195, y: -985, width: 450 });

export const SPOT_RULES = Object.freeze({
  /** Шаг сетки зон, м: зона считается по центрам клеток. */
  cell: 10,
  /** Шаг мест-кандидатов от `RADAR_SPOT`, м. */
  step: 20,
  /** Доля кадра, которую должна закрыть зона, чтобы считаться видимой. */
  zoneShare: 0.02,
  /** Зоны вместе закрывают не меньше этой доли кадра — место «с зоной», а не с её краем. */
  solidShare: 0.15,
  /** Цифры здоровья и брони — верх окна, доля его высоты: подпись под ними не читается. */
  digitsShare: 0.16,
  /** Читаемая подпись: высота и ширина рамки букв в долях кадра (мельче не прочесть, крупнее — не подпись, а рисунок из мелких треугольников). */
  nameHeight: [0.06, 0.5],
  nameWidth: [0.08, 0.85],
  /** Насыщенность цвета (наибольший канал минус наименьший, 0…255), с которой группа цветная. */
  zoneSaturation: 24,
  /** Оттенки ближе этого (градусы) — одна зона. */
  hueGap: 8,
  /** Подпись: треугольников не меньше, медиана длинной стороны не больше (м), буквы ближе (м) — одна подпись. */
  textTriangles: 24,
  textSide: 17,
  textJoin: 8,
  /** Яркий рисунок, который тянется дальше этого (м), — кайма зоны, а не подпись. */
  contour: 600,
  /** Поле между читаемой подписью и рамкой, доля ширины кадра: буквы не встают впритык к краю. */
  nameMargin: 0.03,
  /** Цвет подписи: яркий (насыщенность от 150) или белый/чёрный (насыщенность до 16, наибольший канал от 200 или до 24). */
  vivid: 150,
  grey: 16,
  white: 200,
  black: 24,
});

/** Стрелка игрока по высоте — доля окна радара. */
const ARROW_SHARE = (MARKER_SCENE_HEIGHT * GAME_ARROW_SCALE) / RADAR_WINDOW_SCENE.height;

const rgbOf = (color) => [1, 3, 5].map((at) => parseInt(String(color).slice(at, at + 2), 16) || 0);

function hueOf([r, g, b]) {
  const max = Math.max(r, g, b);
  const span = max - Math.min(r, g, b);
  if (!span) return 0;
  const raw = max === r ? (g - b) / span : max === g ? 2 + (b - r) / span : 4 + (r - g) / span;
  return (((raw * 60) % 360) + 360) % 360;
}

function longSide(p, i) {
  const ab = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
  const bc = Math.hypot(p[i + 4] - p[i + 2], p[i + 5] - p[i + 3]);
  const ca = Math.hypot(p[i] - p[i + 4], p[i + 1] - p[i + 5]);
  return Math.max(ab, bc, ca);
}

function medianLongSide(p) {
  const sides = new Float64Array(Math.floor(p.length / 6));
  for (let at = 0; at < sides.length; at += 1) sides[at] = longSide(p, at * 6);
  sides.sort();
  return sides.length ? sides[sides.length >> 1] : 0;
}

/** Подпись или зона: `"label"`, `"zone"` или `null`. */
export function groupRole(group, rules = SPOT_RULES) {
  const rgb = rgbOf(group.color);
  const max = Math.max(...rgb);
  const saturation = max - Math.min(...rgb);
  const triangles = Math.floor(group.positions.length / 6);
  const inked = saturation >= rules.vivid || (saturation <= rules.grey && (max >= rules.white || max <= rules.black));
  if (inked && triangles >= rules.textTriangles && medianLongSide(group.positions) <= rules.textSide) {
    /* Яркая кайма из мелких треугольников — не буквы: у tresk, GODMODE (Majestic) и ЗАВИСИМОСТЬ она тянется на 2,5 км и склеивала «КУБЫ» в одну «подпись» на полгорода. */
    const contour = saturation >= rules.vivid && labelBoxes([group], rules.textJoin).some((box) => Math.max(box.x1 - box.x0, box.y1 - box.y0) > rules.contour);
    if (!contour) return "label";
  }
  return saturation >= rules.zoneSaturation ? "zone" : null;
}

/** Оттенки зон → номер зоны: отсортированные оттенки делятся там, где разрыв больше `hueGap`; первая и последняя группы по кругу сливаются. */
function hueFamilies(hues, gap) {
  const sorted = [...new Set(hues)].sort((a, b) => a - b);
  const family = new Map();
  let index = 0;
  sorted.forEach((hue, at) => {
    if (at > 0 && hue - sorted[at - 1] > gap) index += 1;
    family.set(hue, index);
  });
  if (sorted.length > 1 && index > 0 && 360 - sorted.at(-1) + sorted[0] <= gap) {
    for (const [hue, value] of family) if (value === index) family.set(hue, 0);
  }
  return family;
}

/** Треугольники группы по одному: `(ax, ay, bx, by, cx, cy)`. */
function eachTriangle(p, visit) {
  for (let i = 0; i + 5 < p.length; i += 6) visit(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
}

/** Отметить клетки сетки, центр которых внутри треугольника. */
function fillTriangle(grid, cover, ax, ay, bx, by, cx, cy) {
  const { x0, y0, nx, ny, cell } = grid;
  const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / cell - 0.5));
  const i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / cell - 0.5));
  const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / cell - 0.5));
  const j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / cell - 0.5));
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (!area) return;
  for (let j = j0; j <= j1; j += 1) {
    const y = y0 + (j + 0.5) * cell;
    for (let i = i0; i <= i1; i += 1) {
      const x = x0 + (i + 0.5) * cell;
      const w0 = ((bx - x) * (cy - y) - (cx - x) * (by - y)) * area;
      const w1 = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) * area;
      const w2 = ((ax - x) * (by - y) - (bx - x) * (ay - y)) * area;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) cover[j * nx + i] = 1;
    }
  }
}

/** Подписи автора: рамки слитых букв `{ x0, y0, x1, y1 }` (м мира). Буквы ближе `join` — одна подпись (объединение по сетке корзин). */
export function labelBoxes(groups, join = SPOT_RULES.textJoin) {
  const boxes = [];
  for (const group of groups) {
    eachTriangle(group.positions, (ax, ay, bx, by, cx, cy) => {
      boxes.push(Math.min(ax, bx, cx), Math.min(ay, by, cy), Math.max(ax, bx, cx), Math.max(ay, by, cy));
    });
  }
  const count = boxes.length / 4;
  const parent = Int32Array.from({ length: count }, (_, at) => at);
  const root = (at) => {
    while (parent[at] !== at) {
      parent[at] = parent[parent[at]];
      at = parent[at];
    }
    return at;
  };
  const bucket = 32;
  const buckets = new Map();
  const half = join / 2;
  for (let at = 0; at < count; at += 1) {
    const [x0, y0, x1, y1] = [boxes[at * 4] - half, boxes[at * 4 + 1] - half, boxes[at * 4 + 2] + half, boxes[at * 4 + 3] + half];
    for (let by = Math.floor(y0 / bucket); by <= Math.floor(y1 / bucket); by += 1) {
      for (let bx = Math.floor(x0 / bucket); bx <= Math.floor(x1 / bucket); bx += 1) {
        const key = `${bx}|${by}`;
        const list = buckets.get(key) ?? buckets.set(key, []).get(key);
        for (const other of list) {
          if (root(other) === root(at)) continue;
          const o = other * 4;
          if (boxes[o] - half <= x1 && boxes[o + 2] + half >= x0 && boxes[o + 1] - half <= y1 && boxes[o + 3] + half >= y0) parent[root(other)] = root(at);
        }
        list.push(at);
      }
    }
  }
  const merged = new Map();
  for (let at = 0; at < count; at += 1) {
    const key = root(at);
    const box = merged.get(key);
    const [x0, y0, x1, y1] = [boxes[at * 4], boxes[at * 4 + 1], boxes[at * 4 + 2], boxes[at * 4 + 3]];
    if (!box) merged.set(key, { x0, y0, x1, y1 });
    else Object.assign(box, { x0: Math.min(box.x0, x0), y0: Math.min(box.y0, y0), x1: Math.max(box.x1, x1), y1: Math.max(box.y1, y1) });
  }
  return [...merged.values()].sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0 || a.x1 - b.x1 || a.y1 - b.y1);
}

const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const inside = (box, frame) => box.x0 >= frame.x0 && box.x1 <= frame.x1 && box.y0 >= frame.y0 && box.y1 <= frame.y1;

/** Рамка кадра и стрелка игрока для места `(x, y)` при ширине охвата `width`. */
export function frameAt(x, y, width) {
  const hw = width / 2;
  const hh = width / RADAR_FRAME_RATIO / 2;
  const frame = { x0: x - hw, x1: x + hw, y0: y - hh, y1: y + hh };
  const height = 2 * hh;
  const px = frame.x0 + GAME_PLAYER_POINT.x * width;
  const py = frame.y1 - GAME_PLAYER_POINT.y * height;
  const arrow = (ARROW_SHARE * height) / 2;
  return { frame, arrow: { x0: px - arrow, x1: px + arrow, y0: py - arrow, y1: py + arrow } };
}

/** Почему место не годится: подпись обрезана рамкой, под стрелкой или под цифрами (`digits` — доля верха окна, 0 — не проверять); `""` — годится. */
export function labelTrouble(x, y, width, labels, digits = 0) {
  const { frame, arrow } = frameAt(x, y, width);
  const clear = frame.y1 - digits * (frame.y1 - frame.y0);
  for (const box of labels) {
    if (!overlaps(box, frame)) continue;
    if (!inside(box, frame)) return "подпись обрезана рамкой";
    if (overlaps(box, arrow)) return "стрелка на подписи";
    if (box.y1 > clear) return "цифры на подписи";
  }
  return "";
}

/** Подписи, которые в кадре прочтут: размер рамки букв в пределах `nameHeight` и `nameWidth` кадра шириной `width`. */
function readableNames(labels, width, rules) {
  const height = width / RADAR_FRAME_RATIO;
  const within = (value, [low, high]) => value >= low && value <= high;
  return labels.filter((box) => within((box.y1 - box.y0) / height, rules.nameHeight) && within((box.x1 - box.x0) / width, rules.nameWidth));
}

/**
 * Место радара на карте автора. `geometry` — разобранный APG1 (`decodePackGeometry`), `width` — охват кадра по ширине (м).
 * Ответ: `{ x, y, width, zones, moved }` — `width` прежняя (`RADAR_SPOT.width`: охват окна на строгом пути считает само окно), `zones` — зон в кадре,
 * `moved` — место не прежнее. Ни зон, ни читаемых подписей — `RADAR_SPOT` и `zones: 0`.
 */
export function pickRadarSpot(geometry, { width, rules = SPOT_RULES } = {}) {
  const groups = Array.isArray(geometry?.groups) ? geometry.groups : [];
  const roles = groups.map((group) => groupRole(group, rules));
  const zoneGroups = groups.filter((_, at) => roles[at] === "zone");
  const fallback = { x: RADAR_SPOT.x, y: RADAR_SPOT.y, width: RADAR_SPOT.width, zones: 0, moved: false };
  if (!(width > 0)) return fallback;
  /* Подписи автора, которые прочтут: белые или яркие буквы (чёрное — их обводка и дороги). Карта бывает и без зон, с одними надписями (STRUGGLE v1). */
  const labelGroups = groups.filter((_, at) => roles[at] === "label");
  const bright = labelGroups.filter((group) => Math.max(...rgbOf(group.color)) > rules.black);
  const names = readableNames(labelBoxes(bright, rules.textJoin), width, rules);
  if (!zoneGroups.length && !names.length) return fallback;
  const hues = zoneGroups.map((group) => hueOf(rgbOf(group.color)));
  const family = hueFamilies(hues, rules.hueGap);
  const families = Math.max(-1, ...family.values()) + 1;

  /* Сетка зон — по рамке всех цветных треугольников и читаемых подписей с запасом в кадр. */
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const box of names) {
    minX = Math.min(minX, box.x0);
    maxX = Math.max(maxX, box.x1);
    minY = Math.min(minY, box.y0);
    maxY = Math.max(maxY, box.y1);
  }
  for (const group of zoneGroups) {
    const p = group.positions;
    for (let i = 0; i + 1 < p.length; i += 2) {
      minX = Math.min(minX, p[i]);
      maxX = Math.max(maxX, p[i]);
      minY = Math.min(minY, p[i + 1]);
      maxY = Math.max(maxY, p[i + 1]);
    }
  }
  const hw = width / 2;
  const hh = width / RADAR_FRAME_RATIO / 2;
  const cell = rules.cell;
  const x0 = RADAR_SPOT.x + Math.floor((minX - hw - RADAR_SPOT.x) / cell) * cell;
  const y0 = RADAR_SPOT.y + Math.floor((minY - hh - RADAR_SPOT.y) / cell) * cell;
  const grid = { x0, y0, cell, nx: Math.ceil((maxX + hw - x0) / cell) + 1, ny: Math.ceil((maxY + hh - y0) / cell) + 1 };

  /* Места-кандидаты: от `RADAR_SPOT` с шагом `step`, пока кадр задевает зоны. */
  const step = rules.step;
  const [a0, a1] = [Math.ceil((minX - hw - RADAR_SPOT.x) / step), Math.floor((maxX + hw - RADAR_SPOT.x) / step)];
  const [b0, b1] = [Math.ceil((minY - hh - RADAR_SPOT.y) / step), Math.floor((maxY + hh - RADAR_SPOT.y) / step)];
  const columns = a1 - a0 + 1;
  const rows = b1 - b0 + 1;
  const zones = new Uint8Array(columns * rows);
  const filled = new Float32Array(columns * rows);
  const window = (center, half, origin, size) => [Math.ceil((center - half - origin) / cell - 0.5), Math.floor((center + half - origin) / cell - 0.5), size];
  const cover = new Uint8Array(grid.nx * grid.ny);
  const sums = new Int32Array((grid.nx + 1) * (grid.ny + 1));
  for (let index = 0; index < families; index += 1) {
    cover.fill(0);
    zoneGroups.forEach((group, at) => {
      if (family.get(hues[at]) === index) eachTriangle(group.positions, (...corners) => fillTriangle(grid, cover, ...corners));
    });
    /* Суммы по прямоугольникам: клеток зоны в кадре — четыре чтения. */
    for (let j = 0; j < grid.ny; j += 1) {
      let row = 0;
      for (let i = 0; i < grid.nx; i += 1) {
        row += cover[j * grid.nx + i];
        sums[(j + 1) * (grid.nx + 1) + i + 1] = sums[j * (grid.nx + 1) + i + 1] + row;
      }
    }
    for (let b = 0; b < rows; b += 1) {
      const [j0, j1] = window(RADAR_SPOT.y + (b0 + b) * step, hh, y0, grid.ny);
      for (let a = 0; a < columns; a += 1) {
        const [i0, i1] = window(RADAR_SPOT.x + (a0 + a) * step, hw, x0, grid.nx);
        const total = (i1 - i0 + 1) * (j1 - j0 + 1);
        const [ci0, ci1, cj0, cj1] = [Math.max(0, i0), Math.min(grid.nx - 1, i1), Math.max(0, j0), Math.min(grid.ny - 1, j1)];
        if (ci1 < ci0 || cj1 < cj0) continue;
        const stride = grid.nx + 1;
        const got = sums[(cj1 + 1) * stride + ci1 + 1] - sums[cj0 * stride + ci1 + 1] - sums[(cj1 + 1) * stride + ci0] + sums[cj0 * stride + ci0];
        filled[b * columns + a] += got / total;
        if (got >= rules.zoneShare * total) zones[b * columns + a] += 1;
      }
    }
  }

  /* Места, где подпись автора стоит в кадре целиком и ниже цифр. */
  const named = new Uint8Array(columns * rows);
  const margin = rules.nameMargin * width;
  for (const box of names) {
    const fromA = Math.max(0, Math.ceil((box.x1 + margin - hw - RADAR_SPOT.x) / step) - a0);
    const toA = Math.min(columns - 1, Math.floor((box.x0 - margin + hw - RADAR_SPOT.x) / step) - a0);
    const fromB = Math.max(0, Math.ceil((box.y1 - hh * (1 - 2 * rules.digitsShare) - RADAR_SPOT.y) / step) - b0);
    const toB = Math.min(rows - 1, Math.floor((box.y0 - margin + hh - RADAR_SPOT.y) / step) - b0);
    for (let b = fromB; b <= toB; b += 1) for (let a = fromA; a <= toA; a += 1) named[b * columns + a] = 1;
  }
  const solid = (at) => (filled[at] >= rules.solidShare ? 1 : 0);

  /* С подписью — ближе к прежнему месту; без подписи — зона заметна, больше зон, ближе; дальше меньше x и y. Первое место без бед с подписями. */
  const order = [];
  for (let at = 0; at < zones.length; at += 1) if (zones[at] > 0 || named[at]) order.push(at);
  const placeOf = (at) => ({ x: RADAR_SPOT.x + (a0 + (at % columns)) * step, y: RADAR_SPOT.y + (b0 + Math.floor(at / columns)) * step });
  const distance = (at) => {
    const { x, y } = placeOf(at);
    return (x - RADAR_SPOT.x) ** 2 + (y - RADAR_SPOT.y) ** 2;
  };
  const byZones = (p, q) => (named[p] ? 0 : solid(q) - solid(p) || zones[q] - zones[p]);
  order.sort((p, q) => named[q] - named[p] || byZones(p, q) || distance(p) - distance(q) ||placeOf(p).x - placeOf(q).x || placeOf(p).y - placeOf(q).y);
  const labels = labelBoxes(labelGroups, rules.textJoin);
  for (const digits of [rules.digitsShare, 0])
    for (const at of order) {
      const { x, y } = placeOf(at);
      if (labelTrouble(x, y, width, labels, digits)) continue;
      return { x, y, width: RADAR_SPOT.width, zones: zones[at], moved: x !== RADAR_SPOT.x || y !== RADAR_SPOT.y };
    }
  return fallback;
}

/**
 * Место радара автора для окна-съёмщика: байты APG1 под рамкой и число приближения автора (`zoom`, его `minimap.ymt`; без него — штатный охват).
 * Ответ — `{ x, y, width }` для `radarFieldUrl`; геометрия не читается — `RADAR_SPOT`.
 */
export function authorRadarSpot(bytes, zoom = null) {
  const geometry = bytes?.length ? decodePackGeometry(bytes) : null;
  const { x, y, width } = geometry ? pickRadarSpot(geometry, { width: radarGameSpan(zoom ?? undefined) }) : RADAR_SPOT;
  return { x, y, width };
}
