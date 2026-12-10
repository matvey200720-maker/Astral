/*
 * Форма зоны: ширина линии, высота стенки (задача 23 ТЗ 18.10.2026, «Зоны — ширина, высота, неон»).
 *
 * Зона мода — тонкая лента по рельефу (зелёные зоны, линии бизвара, ВЗХ и порта: сантиметры шириной) или
 * плоская заливка участка (запретные). Из той же сетки Astral делает свою:
 *
 *   — ширина: лента становится нужной ширины. Сетка мода — набор треугольников без разбора на звенья (у зелёной
 *     ленты звено в метры, у обвода — в сантиметры), поэтому ось ленты ищется по соседям вершины по рёбрам
 *     треугольников: кольца растут, пока облако не вытянется вдоль ленты; его среднее лежит на оси, главная ось
 *     разброса идёт вдоль ленты, поперёк — край. Вершина уходит от оси на половину ширины в свою сторону. Высота не
 *     меняется — лента идёт по рельефу;
 *   — высота: лента вытягивается вверх — крышка на этой высоте и стенки по краям (у ленты это стенка
 *     толщиной в ширину ленты; у заливки — коробка участка). Стенки двусторонние: зона — прозрачная
 *     оболочка, её видно и снаружи, и изнутри.
 *
 * Чистая функция над массивами: её берут кадр редактора (сетка сцены) и установщик (сетка модели мода) — в игру
 * уходит ровно то, что видно в кадре. Свою развёртку (эффект цвета) строит вызывающий: здесь только форма.
 */

/* Сварка вершин: 1 мм. */
const WELD = 1000;
/* Соседи для оси ленты — кольца по рёбрам: не больше стольких, не меньше стольких вершин и облако вытянуто не меньше чем так. */
const MAX_RINGS = 6;
const MIN_NEIGHBOURS = 6;
const ELONGATED = 3;
/* Шторка свечения: ребро внутреннее, если в 5 см от него наружу лента на той же высоте (±1,5 м); сетка поиска — 4 м. */
const STEP = 0.05;
const LEVEL = 1.5;
const CELL = 4;

/**
 * Форма зоны из сетки мода.
 *
 * `source` — `{ positions: Float32Array (x, y, z), indices: Uint32Array|number[] }`; `width` — нужная ширина
 * ленты, м (`null` — не менять ширину: запретные зоны и «ширина как в моде»); `height` — высота стенки, м (0 —
 * без стенки). Ответ — `{ positions, indices, ground, cap, walls }`: сначала лента (`ground` индексов), затем
 * крышка (`cap` индексов) и стенки (`walls` — отрезков по краю, у каждого обе намотки).
 */
export function zoneShapeMesh(source, { width = null, height = 0 } = {}) {
  const { positions, indices } = source;
  /* 1. Сварка вершин по месту и треугольники по сваренным номерам. */
  const keys = new Map();
  const remap = new Int32Array(positions.length / 3);
  const welded = [];
  for (let vertex = 0; vertex < remap.length; vertex += 1) {
    const x = positions[vertex * 3];
    const y = positions[vertex * 3 + 1];
    const z = positions[vertex * 3 + 2];
    const key = `${Math.round(x * WELD)},${Math.round(y * WELD)},${Math.round(z * WELD)}`;
    let id = keys.get(key);
    if (id === undefined) {
      id = keys.size;
      keys.set(key, id);
      welded.push(x, y, z);
    }
    remap[vertex] = id;
  }
  const count = keys.size;
  const triangles = [];
  for (let at = 0; at + 2 < indices.length; at += 3) {
    const a = remap[indices[at]];
    const b = remap[indices[at + 1]];
    const c = remap[indices[at + 2]];
    if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
  }

  /* 2. Ширина: вершина — от оси ленты на половину ширины. */
  const points = Float64Array.from(welded);
  if (width !== null && width > 0) {
    /* Соседи по рёбрам треугольников: вершины звена и ближних звеньев — расстоянием их не взять (у зелёной ленты звено
       в метры, у обвода — в сантиметры). */
    const next = Array.from({ length: count }, () => new Set());
    for (let at = 0; at < triangles.length; at += 3)
      for (let side = 0; side < 3; side += 1) {
        const a = triangles[at + side];
        const b = triangles[at + ((side + 1) % 3)];
        next[a].add(b);
        next[b].add(a);
      }
    const moves = new Float64Array(count * 2);
    for (let id = 0; id < count; id += 1) {
      /* Кольца соседей, пока облако не вытянется вдоль ленты (или кольца не кончатся). */
      const seen = new Set([id]);
      let frontier = [id];
      let mx = 0;
      let my = 0;
      let xx = 0;
      let xy = 0;
      let yy = 0;
      let ratio = 0;
      for (let ring = 0; ring < MAX_RINGS; ring += 1) {
        const added = [];
        for (const from of frontier) for (const to of next[from]) if (!seen.has(to)) {
          seen.add(to);
          added.push(to);
        }
        if (!added.length) break;
        frontier = added;
        if (seen.size < MIN_NEIGHBOURS) continue;
        mx = 0;
        my = 0;
        for (const other of seen) {
          mx += points[other * 3];
          my += points[other * 3 + 1];
        }
        mx /= seen.size;
        my /= seen.size;
        xx = 0;
        xy = 0;
        yy = 0;
        for (const other of seen) {
          const ex = points[other * 3] - mx;
          const ey = points[other * 3 + 1] - my;
          xx += ex * ex;
          xy += ex * ey;
          yy += ey * ey;
        }
        const half = Math.hypot((xx - yy) / 2, xy);
        const major = (xx + yy) / 2 + half;
        const minor = Math.max(1e-12, (xx + yy) / 2 - half);
        ratio = Math.sqrt(major / minor);
        if (ratio >= ELONGATED) break;
      }
      if (ratio < 1.5) continue;
      /* Главная ось разброса — вдоль ленты; поперёк — вектор края. */
      const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
      const ax = -Math.sin(angle);
      const ay = Math.cos(angle);
      const side = (points[id * 3] - mx) * ax + (points[id * 3 + 1] - my) * ay;
      if (Math.abs(side) < 1e-4) continue;
      const push = width / 2 - Math.abs(side);
      moves[id * 2] = ax * Math.sign(side) * push;
      moves[id * 2 + 1] = ay * Math.sign(side) * push;
    }
    for (let id = 0; id < count; id += 1) {
      points[id * 3] += moves[id * 2];
      points[id * 3 + 1] += moves[id * 2 + 1];
    }
  }

  /* 3. Лента, крышка и стенки по краю. */
  const out = [];
  const outIndices = [];
  for (let id = 0; id < count; id += 1) out.push(points[id * 3], points[id * 3 + 1], points[id * 3 + 2]);
  for (const id of triangles) outIndices.push(id);
  const ground = outIndices.length;
  let cap = 0;
  let walls = 0;
  if (height > 0) {
    /* Край — ребро, у которого один треугольник. */
    const edges = new Map();
    const edgeKey = (a, b) => (a < b ? a * count + b : b * count + a);
    for (let at = 0; at < triangles.length; at += 3)
      for (let side = 0; side < 3; side += 1) {
        const a = triangles[at + side];
        const b = triangles[at + ((side + 1) % 3)];
        const key = edgeKey(a, b);
        const found = edges.get(key);
        if (found) found.count += 1;
        else edges.set(key, { a, b, count: 1 });
      }
    const top = (id) => count + id;
    for (let id = 0; id < count; id += 1) out.push(points[id * 3], points[id * 3 + 1], points[id * 3 + 2] + height);
    for (let at = 0; at < triangles.length; at += 3) outIndices.push(top(triangles[at]), top(triangles[at + 2]), top(triangles[at + 1]));
    cap = outIndices.length - ground;
    for (const { a, b, count: used } of edges.values()) {
      if (used !== 1) continue;
      /* Двусторонняя стенка: обе намотки. */
      outIndices.push(a, b, top(b), a, top(b), top(a), a, top(b), b, a, top(a), top(b));
      walls += 1;
    }
  }
  return { positions: Float32Array.from(out), indices: Uint32Array.from(outIndices), ground, cap, walls };
}

/**
 * Шторка свечения вверх (06.12.2026) над лентой зоны: по каждому ребру края ленты (ребро одного треугольника) —
 * прямоугольник высотой `height`. Шторка односторонняя и смотрит от своего треугольника наружу: у ленты два края в
 * ширину ленты друг от друга, и с любой стороны видна одна шторка из двух — свет не задваивается. У заливки край —
 * контур участка; стыки кусков заливки внутри неё (за ребром на той же высоте снова заливка) — не край. Ширина ленты —
 * как у формы вида (`width`, `null` — мода).
 *
 * Ответ — `{ positions, indices, uvs }`: у каждой вершины края — низ и верх; `uvs` — (U, V) листа шторки
 * (`zoneRiseSheet`): U — доля высоты в центрах крайних столбцов листа (низ — первый столбец, верх — последний: на краю
 * листа фильтр не берёт соседний край), V — доля высоты × число полос.
 */
export function zoneRiseMesh(source, { width = null, height = 2.5, sheetWidth = 16, repeats = 2 } = {}) {
  const ribbon = zoneShapeMesh(source, { width, height: 0 });
  const points = ribbon.positions;
  const triangles = ribbon.indices;
  const count = points.length / 3;
  /* Ребро → его треугольники и третья вершина первого; край — ребро одного треугольника. */
  const edges = new Map();
  const edgeKey = (a, b) => (a < b ? a * count + b : b * count + a);
  for (let at = 0; at + 2 < triangles.length; at += 3)
    for (let side = 0; side < 3; side += 1) {
      const a = triangles[at + side];
      const b = triangles[at + ((side + 1) % 3)];
      const c = triangles[at + ((side + 2) % 3)];
      const key = edgeKey(a, b);
      const found = edges.get(key);
      if (found) found.count += 1;
      else edges.set(key, { a, b, c, count: 1 });
    }
  /* Заливки мода (запретные) сшиты из кусков со стыками: ребро одного треугольника против двух рёбер соседа считается
     краем, хотя за ним снова заливка. Такое ребро — не край: в `STEP` от его середины наружу лента на той же высоте. */
  const cells = new Map();
  const cellOf = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  for (let at = 0; at + 2 < triangles.length; at += 3) {
    const xs = [0, 1, 2].map((k) => points[triangles[at + k] * 3]);
    const ys = [0, 1, 2].map((k) => points[triangles[at + k] * 3 + 1]);
    for (let cx = Math.floor(Math.min(...xs) / CELL); cx <= Math.floor(Math.max(...xs) / CELL); cx += 1)
      for (let cy = Math.floor(Math.min(...ys) / CELL); cy <= Math.floor(Math.max(...ys) / CELL); cy += 1) {
        const key = `${cx},${cy}`;
        const list = cells.get(key);
        if (list) list.push(at);
        else cells.set(key, [at]);
      }
  }
  const covered = (x, y, z) => {
    for (const at of cells.get(cellOf(x, y)) || []) {
      const [a, b, c] = [triangles[at], triangles[at + 1], triangles[at + 2]];
      const [ax, ay, az] = [points[a * 3], points[a * 3 + 1], points[a * 3 + 2]];
      const [bx, by, bz] = [points[b * 3], points[b * 3 + 1], points[b * 3 + 2]];
      const [cx, cy, cz] = [points[c * 3], points[c * 3 + 1], points[c * 3 + 2]];
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(area) < 1e-9) continue;
      const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area;
      const v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area;
      const w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      if (Math.abs(u * az + v * bz + w * cz - z) <= LEVEL) return true;
    }
    return false;
  };
  const slot = new Map();
  const out = [];
  const uvs = [];
  const indices = [];
  const low = 0.5 / sheetWidth;
  const high = 1 - 0.5 / sheetWidth;
  const vertex = (id) => {
    let at = slot.get(id);
    if (at !== undefined) return at;
    at = out.length / 3;
    slot.set(id, at);
    const x = points[id * 3];
    const y = points[id * 3 + 1];
    const z = points[id * 3 + 2];
    out.push(x, y, z, x, y, z + height);
    uvs.push(low, 0, high, repeats);
    return at;
  };
  for (const { a, b, c, count: used } of edges.values()) {
    if (used !== 1) continue;
    /* Нормаль шторки (b − a) × вверх должна смотреть от третьей вершины треугольника, иначе ребро берётся обратным. */
    const ex = points[b * 3] - points[a * 3];
    const ey = points[b * 3 + 1] - points[a * 3 + 1];
    const cx = points[c * 3] - points[a * 3];
    const cy = points[c * 3 + 1] - points[a * 3 + 1];
    const [from, to] = ey * cx - ex * cy > 0 ? [b, a] : [a, b];
    /* Лицо шторки — (to − from) × вверх: за серединой ребра на этой стороне снова лента — ребро внутреннее. */
    const fx = points[to * 3] - points[from * 3];
    const fy = points[to * 3 + 1] - points[from * 3 + 1];
    const length = Math.hypot(fx, fy);
    if (length > 1e-6) {
      const mx = (points[to * 3] + points[from * 3]) / 2 + (fy / length) * STEP;
      const my = (points[to * 3 + 1] + points[from * 3 + 1]) / 2 - (fx / length) * STEP;
      if (covered(mx, my, (points[to * 3 + 2] + points[from * 3 + 2]) / 2)) continue;
    }
    const p = vertex(from);
    const q = vertex(to);
    /* Низ — `p`, `q`, верх — `p + 1`, `q + 1`: против часовой, если смотреть снаружи. */
    indices.push(p, q, q + 1, p, q + 1, p + 1);
  }
  return { positions: Float32Array.from(out), indices: Uint32Array.from(indices), uvs: Float32Array.from(uvs) };
}

/** Рамка сетки: `{ min, max }` по трём осям. */
export function zoneMeshBounds(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at + 2 < positions.length; at += 3)
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], positions[at + axis]);
      max[axis] = Math.max(max[axis], positions[at + axis]);
    }
  return { min, max };
}
