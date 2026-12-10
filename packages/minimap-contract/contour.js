/*
 * Форма мини-карты и полосы HP и брони по её контуру (заказ владельца 07.12.2026: «чтобы можно было менять
 * форм-фактор самой мини-карты… сделать её круглой, и тогда хпшки шли бы вокруг неё»).
 *
 * Один договор на окно и компилятор, как `fills.js` и `vital-icons.js`: окно рисует те же многоугольники, что
 * компилятор кладёт в `minimap.gfx`, а маска `radarmasksm` в graphics.ytd (`minimap-blur.js`) строится по той же
 * форме. Что видно в окне, то и уходит в игру.
 *
 * ФОРМА. Видимую карту задаёт маска: игра читает её яркость, светлое — карта (`minimap-blur.js`). Сам радар фильма
 * остаётся прямоугольником 179×115 на прежнем месте и в прежнем масштабе — меняется только окно, в которое он
 * виден. Ползунок скругления `frame.rounding` 0…100:
 *   • 0 — прямоугольник, как сейчас (маска не трогается вовсе);
 *   • 0…50 — углы скругляются до полукруглых торцов (радиус — до половины меньшей стороны);
 *   • 50…100 — торцы сходятся: ширина карты убывает до её высоты, и на 100 карта — круг.
 * Круг вписан в высоту радара по его середине: радар и стрелка игрока стоят где стояли, бока за кругом
 * прозрачны. Растянутая карта («Положение», растяжение) растягивает и круг — как и всю мини-карту.
 *
 * ПОЛОСЫ ПО КОНТУРУ (структура «По контуру карты», `layout.vitalsLayout = "contour"`). Полоса — лента на
 * расстоянии «зазор от карты» от края формы, толщиной «толщина полосок»: её края — тот же скруглённый
 * прямоугольник, раздвинутый наружу (у прямоугольной карты наружные углы ленты круглые). Вся лента остаётся
 * внутри сцены 191×136: дальше неё игра мини-карту не рисует (проверено в игре 10.10.2026). Если поля сцены
 * (6 точек по бокам, 8 сверху, 13 снизу) не хватает, карта под лентой ужимается маской — сцена и запись
 * frontend.xml не растут (рост сцены сжимает карту паузы).
 *
 * Положение на контуре — длина пути от середины низа: «+» — вправо и вверх по правому краю, «−» — влево и вверх
 * по левому. Охват — доля контура, которую занимают полосы, симметрично вокруг низа (100 % — весь контур,
 * стык сверху посередине). Три вида:
 *   • «Кольца» — две ленты одна над другой: HP у карты, броня снаружи; каждая на весь охват, заливка идёт
 *     слева направо через низ (у полного контура — от верха вниз по левому краю);
 *   • «Половинки» — одна лента: HP — левая половина, броня — правая, от середины низа (между ними зазор) вверх
 *     к концам охвата; запас убывает от верхнего конца к низу;
 *   • «Одна полоса» — одна сплошная лента: HP и броня друг за другом, без зазора — HP первая половина, броня
 *     вторая, обе слева направо. Выключенная броня отдаёт HP всю ленту.
 *
 * ЗАЛИВКА В ИГРЕ. Длина дуги — кадр спрайта, как у значков-шкал (`vital-icons.js`): кадр 1 — пусто, кадр 1 + n
 * — лента «заполнена на n шагов из 100». Игра при каждом `SET_PLAYER_HEALTH` / `SET_PLAYER_ARMOUR` присылает
 * запас в процентах, дописка ставит кадр `gotoAndStop`. Штатные `healthBar` / `armourBar` остаются под своими
 * именами пустыми: игра тянет и красит их, как раньше (сетевой множитель брони, мигание и вспышка не ломаются),
 * а видно ленту.
 *
 * Система координат — точки сцены minimap.gfx (191×136, x вправо, y вниз).
 */

/** Сцена и радар minimap.gfx (те же числа, что `MINIMAP_SCENE` и `MINIMAP_RADAR` в `index.js`; сверяет тест). */
const SCENE = Object.freeze({ width: 191, height: 136 });
const RADAR = Object.freeze({ x: 6, y: 8, width: 179, height: 115 });

/** Пределы скругления карты, проценты: 0 — прямоугольник, 100 — круг. */
export const MINIMAP_ROUNDING_LIMITS = Object.freeze([0, 100]);

/** Скругление, на котором углы стали полукруглыми торцами; дальше карта сужается до круга. */
export const MINIMAP_ROUNDING_PILL = 50;

/** Виды полос по контуру. */
export const MINIMAP_CONTOUR_MODES = Object.freeze([
  "rings",
  "halves",
  "single",
]);

/**
 * Пределы ручек: охват — проценты контура (от «только низ» до «весь контур»), зазоры — в единицах толщины
 * полосок (`effects.barThickness`, у штатной полосы 8 = 6 точек сцены).
 */
export const MINIMAP_CONTOUR_LIMITS = Object.freeze({
  coverage: Object.freeze([25, 100]),
  gap: Object.freeze([0, 12]),
  spacing: Object.freeze([0, 12]),
});

/** Охват, с которым вид встаёт при выборе: кольца и одна полоса — весь контур, половинки — низ и половина боков. */
export const MINIMAP_CONTOUR_COVERAGE = Object.freeze({
  rings: 100,
  halves: 60,
  single: 100,
});

export const DEFAULT_MINIMAP_CONTOUR = Object.freeze({
  mode: "halves",
  coverage: MINIMAP_CONTOUR_COVERAGE.halves,
  gap: 2,
  spacing: 2,
});

/** Точек сцены на единицу толщины полосок и зазоров: `barThickness` 8 — штатные 6 точек. */
export const MINIMAP_CONTOUR_UNIT = 0.75;

/** Шагов заливки ленты: кадр 1 — пусто, кадр 1 + n — n процентов запаса. */
export const MINIMAP_CONTOUR_STEPS = 100;

/** Запас до края сцены: сглаживание края ленты не должно уходить за кадр. */
const SCENE_PAD = 0.5;

/** Наибольший угол шага дуги, радианы: на дуге радиусом 60 точек хорда отходит от неё на 0,07 точки. */
const ARC_STEP = Math.PI / 32;

const round = (value, digits = 4) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};
const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
};

/* ---------------------------------------------------------------------------------------------------------------- */
/* Настройки                                                                                                        */
/* ---------------------------------------------------------------------------------------------------------------- */

/** Скругление карты: целое 0…100, чужое — 0 (прямоугольник, как было). */
export function normalizeMinimapRounding(value) {
  return Math.round(
    clamp(value, MINIMAP_ROUNDING_LIMITS[0], MINIMAP_ROUNDING_LIMITS[1], 0),
  );
}

/** Ручки полос по контуру: вид, охват, зазор от карты и между полосами. */
export function normalizeMinimapContour(input) {
  const source = input && typeof input === "object" ? input : {};
  const mode = MINIMAP_CONTOUR_MODES.includes(source.mode)
    ? source.mode
    : DEFAULT_MINIMAP_CONTOUR.mode;
  const half = (value) => Math.round(value * 2) / 2;
  return {
    mode,
    coverage: Math.round(
      clamp(
        source.coverage,
        MINIMAP_CONTOUR_LIMITS.coverage[0],
        MINIMAP_CONTOUR_LIMITS.coverage[1],
        MINIMAP_CONTOUR_COVERAGE[mode],
      ),
    ),
    gap: half(
      clamp(
        source.gap,
        MINIMAP_CONTOUR_LIMITS.gap[0],
        MINIMAP_CONTOUR_LIMITS.gap[1],
        DEFAULT_MINIMAP_CONTOUR.gap,
      ),
    ),
    spacing: half(
      clamp(
        source.spacing,
        MINIMAP_CONTOUR_LIMITS.spacing[0],
        MINIMAP_CONTOUR_LIMITS.spacing[1],
        DEFAULT_MINIMAP_CONTOUR.spacing,
      ),
    ),
  };
}

/** Стоят ли полосы по контуру: структура «По контуру карты», HP при карте (не «отдельно от карты»). */
export function minimapContourActive(config) {
  const layout = config?.layout;
  return layout?.vitalsLayout === "contour" && layout?.vitalsDetached !== true;
}

/** Ручки контура проекта (у проекта без них — по умолчанию). */
export const minimapContourOf = (config) =>
  normalizeMinimapContour(config?.layout?.contour);

/* ---------------------------------------------------------------------------------------------------------------- */
/* Форма карты                                                                                                      */
/* ---------------------------------------------------------------------------------------------------------------- */

/** Толщина ленты в точках сцены. */
export const minimapContourThickness = (barThickness) =>
  Math.max(0.5, (Number(barThickness) || 8) * MINIMAP_CONTOUR_UNIT);

/**
 * Сколько точек от края карты наружу занимают полосы: зазор и лента (у колец — две ленты и зазор между ними).
 * Ноль — полос по контуру нет.
 */
export function minimapContourExtent(config) {
  if (!minimapContourActive(config)) return 0;
  const contour = minimapContourOf(config);
  const thickness = minimapContourThickness(config?.effects?.barThickness);
  const gap = contour.gap * MINIMAP_CONTOUR_UNIT;
  if (contour.mode !== "rings") return gap + thickness;
  const both =
    config?.layout?.widgets?.healthBar?.visible !== false &&
    config?.layout?.widgets?.armorBar?.visible !== false;
  return both
    ? gap + thickness * 2 + contour.spacing * MINIMAP_CONTOUR_UNIT
    : gap + thickness;
}

/**
 * Форма видимой карты в точках сцены: `{ x, y, width, height, radius, rounding, inset }` — скруглённый
 * прямоугольник (у круга ширина = высота, радиус — половина). `extent` — сколько места снаружи нужно полосам.
 * `inset` — на сколько карта ужата с каждой стороны, чтобы полосы остались в сцене.
 */
export function minimapShapeBox(rounding, extent = 0) {
  const value = normalizeMinimapRounding(rounding) / 100;
  const room = Math.max(0, Number(extent) || 0) + SCENE_PAD;
  const inset = {
    left: Math.max(0, room - RADAR.x),
    right: Math.max(0, room - (SCENE.width - RADAR.x - RADAR.width)),
    top: Math.max(0, room - RADAR.y),
    bottom: Math.max(0, room - (SCENE.height - RADAR.y - RADAR.height)),
  };
  /* Без полос радар остаётся радаром: запас до края сцены нужен только ленте. */
  if (!(extent > 0)) for (const side of Object.keys(inset)) inset[side] = 0;
  const left = RADAR.x + inset.left;
  const top = RADAR.y + inset.top;
  const right = RADAR.x + RADAR.width - inset.right;
  const bottom = RADAR.y + RADAR.height - inset.bottom;
  const boxWidth = Math.max(1, right - left);
  const boxHeight = Math.max(1, bottom - top);
  const short = Math.min(boxWidth, boxHeight);
  const pill = MINIMAP_ROUNDING_PILL / 100;
  let width = boxWidth;
  let height = boxHeight;
  let radius;
  if (value <= pill) radius = (value / pill) * (short / 2);
  else {
    const toCircle = (value - pill) / (1 - pill);
    width = boxWidth - toCircle * (boxWidth - short);
    height = boxHeight - toCircle * (boxHeight - short);
    radius = short / 2;
  }
  const centreX = (left + right) / 2;
  const centreY = (top + bottom) / 2;
  return {
    x: round(centreX - width / 2),
    y: round(centreY - height / 2),
    width: round(width),
    height: round(height),
    radius: round(Math.min(radius, width / 2, height / 2)),
    rounding: Math.round(value * 100),
    inset: Object.fromEntries(
      Object.entries(inset).map(([side, amount]) => [side, round(amount)]),
    ),
  };
}

/** Форма карты проекта: скругление из рамки, место под полосы по контуру. */
export function minimapMapShape(config) {
  return minimapShapeBox(config?.frame?.rounding, minimapContourExtent(config));
}

/**
 * Отличается ли видимая карта от штатного прямоугольника радара: тогда маска `radarmasksm` строится по форме
 * (`minimapShapeCoverage`). Нет — маска такая, как была.
 */
export function minimapShapeActive(shape) {
  if (!shape) return false;
  return (
    shape.radius > 1e-3 ||
    Math.abs(shape.x - RADAR.x) > 1e-3 ||
    Math.abs(shape.y - RADAR.y) > 1e-3 ||
    Math.abs(shape.width - RADAR.width) > 1e-3 ||
    Math.abs(shape.height - RADAR.height) > 1e-3
  );
}

/** Знаковое расстояние от точки до края формы, точки сцены: внутри — меньше нуля. */
export function minimapShapeDistance(shape, x, y) {
  const radius = Math.max(0, shape.radius);
  const halfX = shape.width / 2 - radius;
  const halfY = shape.height / 2 - radius;
  const qx = Math.abs(x - (shape.x + shape.width / 2)) - halfX;
  const qy = Math.abs(y - (shape.y + shape.height / 2)) - halfY;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - radius;
}

/**
 * Яркость маски `radarmasksm` под форму: `width`×`height` точек маски, `box` — где в маске лежит радар
 * (`minimapRadarMaskBox`), `level` — яркость площадки (0…255). Край — сглаженный в одну точку маски: внутри
 * `level`, снаружи 0. Возвращает яркость по точкам (строки сверху вниз).
 */
export function minimapShapeMask({ width, height, box, level }, shape) {
  const out = new Uint8ClampedArray(width * height);
  const perPointX = (box.right - box.left) / RADAR.width;
  const perPointY = (box.bottom - box.top) / RADAR.height;
  /* Ширина сглаживания — одна точка маски в точках сцены. */
  const soft = 1 / Math.max(1e-6, Math.min(perPointX, perPointY));
  for (let row = 0; row < height; row += 1) {
    const y = RADAR.y + (row + 0.5 - box.top) / perPointY;
    for (let column = 0; column < width; column += 1) {
      const x = RADAR.x + (column + 0.5 - box.left) / perPointX;
      const distance = minimapShapeDistance(shape, x, y);
      const cover = Math.min(1, Math.max(0, 0.5 - distance / soft));
      out[row * width + column] = Math.round(level * cover);
    }
  }
  return out;
}

/**
 * Форма карты для CSS окна: `clip-path: inset(… round …)` в процентах радара. Тот же скруглённый прямоугольник,
 * что уходит в маску игры.
 */
export function minimapShapeClipPath(shape) {
  if (!minimapShapeActive(shape)) return "";
  const percent = (value) => `${round(value * 100, 3)}%`;
  const top = (shape.y - RADAR.y) / RADAR.height;
  const right = (RADAR.x + RADAR.width - shape.x - shape.width) / RADAR.width;
  const bottom =
    (RADAR.y + RADAR.height - shape.y - shape.height) / RADAR.height;
  const left = (shape.x - RADAR.x) / RADAR.width;
  const radiusX = shape.radius / RADAR.width;
  const radiusY = shape.radius / RADAR.height;
  return `inset(${percent(top)} ${percent(right)} ${percent(bottom)} ${percent(left)} round ${percent(radiusX)} / ${percent(radiusY)})`;
}

/* ---------------------------------------------------------------------------------------------------------------- */
/* Контур                                                                                                           */
/* ---------------------------------------------------------------------------------------------------------------- */

/** Скруглённый прямоугольник формы, раздвинутый наружу на `offset` точек: тот же вид, радиус больше на `offset`. */
export function minimapShapeOffset(shape, offset) {
  return {
    x: shape.x - offset,
    y: shape.y - offset,
    width: shape.width + offset * 2,
    height: shape.height + offset * 2,
    radius: Math.max(0, shape.radius + offset),
  };
}

/**
 * Участки контура по порядку обхода от середины низа вправо: прямые и четверти дуг. Обход — вправо по низу,
 * вверх по правому краю, влево по верху, вниз по левому, вправо по низу до середины.
 */
function contourSegments(rect) {
  const r = Math.min(rect.radius, rect.width / 2, rect.height / 2);
  const left = rect.x;
  const right = rect.x + rect.width;
  const top = rect.y;
  const bottom = rect.y + rect.height;
  const centre = rect.x + rect.width / 2;
  const line = (x0, y0, x1, y1, normal) => ({
    kind: "line",
    x0,
    y0,
    x1,
    y1,
    normal,
    length: Math.hypot(x1 - x0, y1 - y0),
  });
  /* Дуга: центр, радиус, угол начала и конца (0 — вправо, по оси y вниз), идёт против часовой на экране. */
  const arc = (cx, cy, from, to) => ({
    kind: "arc",
    cx,
    cy,
    r,
    from,
    to,
    length: Math.abs(to - from) * r,
  });
  return [
    line(centre, bottom, right - r, bottom, [0, 1]),
    arc(right - r, bottom - r, Math.PI / 2, 0),
    line(right, bottom - r, right, top + r, [1, 0]),
    arc(right - r, top + r, 0, -Math.PI / 2),
    line(right - r, top, left + r, top, [0, -1]),
    arc(left + r, top + r, -Math.PI / 2, -Math.PI),
    line(left, top + r, left, bottom - r, [-1, 0]),
    arc(left + r, bottom - r, -Math.PI, (-3 * Math.PI) / 2),
    line(left + r, bottom, centre, bottom, [0, 1]),
  ];
}

/** Длина контура скруглённого прямоугольника, точки сцены. */
export function minimapContourLength(rect) {
  return contourSegments(rect).reduce((sum, part) => sum + part.length, 0);
}

/** Точка и наружная нормаль участка на доле `t` (0…1) его длины. */
function segmentPoint(part, t) {
  if (part.kind === "line")
    return {
      x: part.x0 + (part.x1 - part.x0) * t,
      y: part.y0 + (part.y1 - part.y0) * t,
      nx: part.normal[0],
      ny: part.normal[1],
    };
  const angle = part.from + (part.to - part.from) * t;
  const nx = Math.cos(angle);
  const ny = Math.sin(angle);
  return { x: part.cx + part.r * nx, y: part.cy + part.r * ny, nx, ny };
}

/**
 * Точки средней линии ленты от `from` до `to` (длина пути от середины низа, `from` < `to`; отрицательные —
 * влево от середины, путь замкнут): начало, конец, изломы участков и шаги дуг.
 */
function centreLine(rect, from, to) {
  const parts = contourSegments(rect);
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  if (!(total > 0) || !(to > from)) return [];
  const points = [];
  const push = (point) => {
    const last = points[points.length - 1];
    if (
      last &&
      Math.abs(last.x - point.x) < 1e-9 &&
      Math.abs(last.y - point.y) < 1e-9 &&
      Math.abs(last.nx - point.nx) < 1e-9 &&
      Math.abs(last.ny - point.ny) < 1e-9
    )
      return;
    points.push(point);
  };
  /* Обход кругами: путь [from, to] раскладывается по участкам контура со сдвигом на целые длины. Угол без
     скругления — дуга нулевой длины: точка одна, нормаль поворачивается, и наружный край ленты огибает угол. */
  let lap = Math.floor(from / total) * total;
  while (lap < to) {
    let start = lap;
    for (const part of parts) {
      const end = start + part.length;
      const a = Math.max(from, start);
      const b = Math.min(to, end);
      const inside = part.length > 0 ? b > a : start > from && start < to;
      if (inside) {
        const t0 = part.length > 0 ? (a - start) / part.length : 0;
        const t1 = part.length > 0 ? (b - start) / part.length : 1;
        const pieces =
          part.kind === "arc"
            ? Math.max(
                1,
                Math.ceil(
                  (Math.abs(part.to - part.from) * (t1 - t0)) / ARC_STEP,
                ),
              )
            : 1;
        for (let at = 0; at <= pieces; at += 1)
          push(segmentPoint(part, t0 + ((t1 - t0) * at) / pieces));
      }
      start = end;
    }
    lap += total;
  }
  return points;
}

/**
 * Лента вдоль контура `rect` (средняя линия) толщиной `thickness` от `from` до `to`: контуры многоугольников в
 * точках сцены. Целый обход — два контура (наружный и внутренний, по чётности внутри дыра), часть — один.
 * Обход — тот же, что у кольца-значка (`vital-icons.js`): площадь по формуле шнурования (y вниз) у наружного
 * контура больше нуля, у дыры меньше. Фигура SWF заливает справа от ребра (`definePolygonsShape`).
 */
export function minimapContourBandPolygons(rect, thickness, from, to) {
  const total = minimapContourLength(rect);
  if (!(to - from > 1e-6) || !(total > 0)) return [];
  const half = thickness / 2;
  const toPoint = (point, side) => [
    round(point.x + point.nx * half * side),
    round(point.y + point.ny * half * side),
  ];
  /* Округление концов до десятитысячных: «весь контур» — с допуском. */
  if (to - from >= total - 1e-3) {
    const line = centreLine(rect, from, from + total);
    const ring = line.slice(0, -1);
    return [
      ring.map((point) => toPoint(point, 1)).reverse(),
      ring.map((point) => toPoint(point, -1)),
    ];
  }
  const line = centreLine(rect, from, to);
  if (line.length < 2) return [];
  return [
    [
      ...line.map((point) => toPoint(point, -1)),
      ...line.map((point) => toPoint(point, 1)).reverse(),
    ],
  ];
}

/**
 * Обводка формы карты («Рамка» → обводка, 07.12.2026): лента шириной `width` точек снаружи края формы, весь контур.
 * У прямоугольной карты без полос по контуру обводка — прежние прямоугольники (`minimapFrameRects`), стороны — по
 * выбору; у скруглённой и круглой — только целиком.
 */
export function minimapShapeOutlinePolygons(shape, width) {
  if (!(width > 0) || !shape) return [];
  const rect = minimapShapeOffset(shape, width / 2);
  const total = minimapContourLength(rect);
  return minimapContourBandPolygons(rect, width, -total / 2, total / 2);
}

/* ---------------------------------------------------------------------------------------------------------------- */
/* План полос                                                                                                       */
/* ---------------------------------------------------------------------------------------------------------------- */

/**
 * Полосы по контуру проекта: `{ shape, thickness, mode, bands }` либо `null` (структура не «По контуру»).
 * Лента `band`: `side` — "health" или "armour"; `rect` — средняя линия; `from`, `to` — участок пути (точки от
 * середины низа); `anchor` — откуда растёт заливка: "start" (от `from`) или "end" (от `to`); `perimeter` — длина средней линии.
 */
export function minimapContourPlan(config) {
  if (!minimapContourActive(config)) return null;
  const contour = minimapContourOf(config);
  const shape = minimapMapShape(config);
  const thickness = minimapContourThickness(config?.effects?.barThickness);
  const gap = contour.gap * MINIMAP_CONTOUR_UNIT;
  const spacing = contour.spacing * MINIMAP_CONTOUR_UNIT;
  const widgets = config?.layout?.widgets || {};
  const showHealth = widgets.healthBar?.visible !== false;
  const showArmour = widgets.armorBar?.visible !== false;
  const coverage = contour.coverage / 100;
  const inner = minimapShapeOffset(shape, gap + thickness / 2);
  const bands = [];
  const spanOf = (rect) => {
    const length = minimapContourLength(rect);
    return {
      length,
      from: (-coverage * length) / 2,
      to: (coverage * length) / 2,
    };
  };
  if (contour.mode === "rings") {
    const outer = minimapShapeOffset(
      shape,
      gap + thickness + spacing + thickness / 2,
    );
    if (showHealth) {
      const span = spanOf(inner);
      bands.push({
        side: "health",
        rect: inner,
        from: span.from,
        to: span.to,
        anchor: "start",
        perimeter: span.length,
      });
    }
    if (showArmour) {
      const rect = showHealth ? outer : inner;
      const span = spanOf(rect);
      bands.push({
        side: "armour",
        rect,
        from: span.from,
        to: span.to,
        anchor: "start",
        perimeter: span.length,
      });
    }
  } else if (contour.mode === "halves") {
    const span = spanOf(inner);
    /* У целого контура зазор и сверху, где половинки встречаются. */
    const far = coverage >= 1 ? spacing / 2 : 0;
    const start = Math.min(span.to - far, spacing / 2);
    if (showHealth)
      bands.push({
        side: "health",
        rect: inner,
        from: span.from + far,
        to: -start,
        anchor: "end",
        perimeter: span.length,
      });
    if (showArmour)
      bands.push({
        side: "armour",
        rect: inner,
        from: start,
        to: span.to - far,
        anchor: "start",
        perimeter: span.length,
      });
  } else {
    const span = spanOf(inner);
    const middle = (span.from + span.to) / 2;
    if (showHealth)
      bands.push({
        side: "health",
        rect: inner,
        from: span.from,
        to: showArmour ? middle : span.to,
        anchor: "start",
        perimeter: span.length,
      });
    if (showArmour)
      bands.push({
        side: "armour",
        rect: inner,
        from: showHealth ? middle : span.from,
        to: span.to,
        anchor: "start",
        perimeter: span.length,
      });
  }
  return {
    shape,
    thickness,
    mode: contour.mode,
    contour,
    bands: bands.map((band) => ({
      ...band,
      from: round(band.from),
      to: round(Math.max(band.from, band.to)),
    })),
  };
}

/** Лента стороны, заполненная на долю `fraction` (0…1): контуры многоугольников. */
export function minimapContourBandShape(band, thickness, fraction) {
  const share = Math.min(1, Math.max(0, Number(fraction) || 0));
  const span = band.to - band.from;
  if (!(share > 0) || !(span > 0)) return [];
  const length = span * share;
  return band.anchor === "end"
    ? minimapContourBandPolygons(
        band.rect,
        thickness,
        band.to - length,
        band.to,
      )
    : minimapContourBandPolygons(
        band.rect,
        thickness,
        band.from,
        band.from + length,
      );
}

/**
 * Ступени цвета ленты стороны — те же пороги и цвета, что у прямых полос (`minimapTierColor` в `index.js`): у HP
 * малый запас есть всегда (игра красит полосу при малом HP), средний — с «цветом по запасу»; у брони средний и малый
 * — с её ступенями. Малая ступень мигает при `effects.vitalBlinkLow` — та же ручка, что у шкал-значков.
 * @param {"health" | "armour"} side
 */
export function minimapContourTiers(effects, side) {
  const source = effects || {};
  const health = side === "health";
  const midOn = health
    ? source.healthTiers === true
    : source.armorTiers === true;
  const lowOn = health || midOn;
  return {
    tiers: ["normal", ...(midOn ? ["mid"] : []), ...(lowOn ? ["low"] : [])],
    colours: health
      ? {
          normal: source.healthColor,
          mid: source.healthMidColor,
          low: source.lowHealthColor,
        }
      : {
          normal: source.armorColor,
          mid: source.armorMidColor,
          low: source.armorLowColor,
        },
    lowAt: Math.round(
      Number(health ? source.lowHealthThreshold : source.armorLowThreshold) ||
        0,
    ),
    midBelow: Math.round(
      Number(health ? source.healthMidThreshold : source.armorMidThreshold) ||
        0,
    ),
    lowInclusive: health,
    blink: lowOn && source.vitalBlinkLow === true,
  };
}

/** Ступень ленты при запасе `percent`: "low", "mid" или "normal" — то же условие, что видимость ступеней в игре. */
export function minimapContourTier(tiers, percent) {
  const value = Number(percent) || 0;
  if (
    tiers.tiers.includes("low") &&
    (tiers.lowInclusive ? value <= tiers.lowAt : value < tiers.lowAt)
  )
    return "low";
  if (tiers.tiers.includes("mid") && value < tiers.midBelow) return "mid";
  return "normal";
}

/** Номер кадра заливки (с единицы) для запаса в процентах — то же считает код в `minimap.gfx`. */
export function minimapContourFrame(percent) {
  const value = Number(percent);
  if (!Number.isFinite(value) || value <= 0) return 1;
  return (
    1 +
    Math.min(
      MINIMAP_CONTOUR_STEPS,
      Math.ceil((value * MINIMAP_CONTOUR_STEPS) / 100 - 1e-9),
    )
  );
}

/** Доля ленты на кадре `frame` (с единицы). */
export const minimapContourFrameShare = (frame) =>
  Math.min(1, Math.max(0, (Number(frame) - 1) / MINIMAP_CONTOUR_STEPS));

/**
 * Кадры ленты: `frames[n]` — заполнено на n шагов из `MINIMAP_CONTOUR_STEPS` (`frames[0]` пуст), `track` — вся
 * лента (подложка).
 */
export function minimapContourBandFrames(band, thickness) {
  return {
    steps: MINIMAP_CONTOUR_STEPS,
    track: minimapContourBandShape(band, thickness, 1),
    frames: Array.from({ length: MINIMAP_CONTOUR_STEPS + 1 }, (_, step) =>
      minimapContourBandShape(band, thickness, step / MINIMAP_CONTOUR_STEPS),
    ),
  };
}

/** Сцена и радар, по которым считает договор, — для сверки с `index.js` в тестах. */
export const MINIMAP_CONTOUR_GEOMETRY = Object.freeze({
  scene: SCENE,
  radar: RADAR,
});
