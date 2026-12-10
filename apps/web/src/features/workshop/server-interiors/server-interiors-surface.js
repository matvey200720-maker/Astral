/*
 * «Интерьеры серверов»: поверхность под курсором — связный кусок развёртки одного листа. Чистые функции (счёт — в потоке): лежит ли она плиткой, берут ли её
 * тексели другие поверхности того же листа (тогда «только эту» островом не покрасить) и сколько ещё таких мест несёт лист.
 */

import { SERVER_INTERIORS_ISLAND_VERTICES } from "@modovik/climb-contract/recolor/server-interiors/work";

/* Растр листа для сравнения кусков и доля общих текселей, с которой поверхность уже не своя. */
const GRID = 256;
const SHARED_SHARE = 0.05;
/* Запас развёртки за краем листа, что ещё не повтор (тот же, что у разбора мест). */
const TILE = 1.02;
/* Прямоугольник вместо треугольников годится, когда в нём почти нет чужих текселей. */
const RECT_CLEAN = 0.01;

const round = (value) => Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;

/* Остров куска долями листа: сдвиг на целое (повтор за краем), рамка и треугольники до потолка вершин. Не влез в лист — `null`. */
function islandOf(mesh, triangles) {
  const points = triangles.flatMap((triangle) => uvOf(mesh, triangle));
  const shift = [0, 1].map((axis) => Math.floor(Math.min(...points.map((p) => p[axis])) + 0.001));
  const moved = points.map(([u, v]) => [u - shift[0], v - shift[1]]);
  if (moved.some(([u, v]) => u > TILE || v > TILE)) return null;
  const us = moved.map((p) => p[0]);
  const vs = moved.map((p) => p[1]);
  const rect = [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)].map(round);
  return { rect, ...(moved.length <= SERVER_INTERIORS_ISLAND_VERTICES ? { triangles: moved.flat().map(round) } : {}) };
}

/* Связные куски сетки: треугольники с общей вершиной (по номеру или по тому же месту и точке развёртки). */
function componentsOf(mesh) {
  const count = Math.floor(mesh.indices.length / 3);
  const parent = new Int32Array(count).map((_, index) => index);
  const find = (index) => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  };
  const seen = new Map();
  for (let triangle = 0; triangle < count; triangle += 1)
    for (let corner = 0; corner < 3; corner += 1) {
      const vertex = mesh.indices[triangle * 3 + corner];
      const key = `${mesh.positions[vertex * 3].toFixed(3)},${mesh.positions[vertex * 3 + 1].toFixed(3)},${mesh.positions[vertex * 3 + 2].toFixed(3)},${mesh.uvs[vertex * 2].toFixed(4)},${mesh.uvs[vertex * 2 + 1].toFixed(4)}`;
      if (seen.has(key)) parent[find(triangle)] = find(seen.get(key));
      else seen.set(key, triangle);
    }
  const groups = new Map();
  for (let triangle = 0; triangle < count; triangle += 1) {
    const root = find(triangle);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(triangle);
  }
  return [...groups.values()];
}

const uvOf = (mesh, triangle) =>
  [0, 1, 2].map((corner) => {
    const vertex = mesh.indices[triangle * 3 + corner];
    return [mesh.uvs[vertex * 2], mesh.uvs[vertex * 2 + 1]];
  });

const wrap = (value) => ((value % GRID) + GRID) % GRID;

/* Тексели треугольников куска в растре листа (за краем — повтор, как берёт игра): центр пикселя внутри треугольника. */
function paint(mask, mesh, triangles) {
  for (const triangle of triangles) {
    const p = uvOf(mesh, triangle).map(([u, v]) => [u * GRID, v * GRID]);
    const xs = p.map((q) => q[0]);
    const ys = p.map((q) => q[1]);
    const minX = Math.floor(Math.min(...xs));
    const maxX = Math.ceil(Math.max(...xs));
    const minY = Math.floor(Math.min(...ys));
    const maxY = Math.ceil(Math.max(...ys));
    if ((maxX - minX) * (maxY - minY) > 4 * GRID * GRID) {
      mask.fill(1);
      return;
    }
    const edge = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const sign = Math.sign(edge(p[0], p[1], p[2])) || 1;
    for (let y = minY; y <= maxY; y += 1)
      for (let x = minX; x <= maxX; x += 1) {
        const c = [x + 0.5, y + 0.5];
        if (sign * edge(p[0], p[1], c) >= 0 && sign * edge(p[1], p[2], c) >= 0 && sign * edge(p[2], p[0], c) >= 0)
          mask[wrap(y) * GRID + wrap(x)] = 1;
      }
  }
}

const spansMoreThanSheet = (mesh, triangles) => {
  const low = [Infinity, Infinity];
  const high = [-Infinity, -Infinity];
  for (const triangle of triangles)
    for (const [u, v] of uvOf(mesh, triangle)) {
      low[0] = Math.min(low[0], u);
      low[1] = Math.min(low[1], v);
      high[0] = Math.max(high[0], u);
      high[1] = Math.max(high[1], v);
    }
  return high[0] - low[0] > TILE || high[1] - low[1] > TILE;
};

/* Место, что можно предложить: с треугольниками — как есть, без них — прямоугольник, если чужих в нём почти нет. Иначе — почему нельзя: `wraps` (развёртка
 * заходит за край листа) или `complex` (сверх потолка вершин, а прямоугольник задевает соседей). */
function offered(mesh, own, others) {
  const island = islandOf(mesh, own);
  if (!island) return { island: null, why: "wraps" };
  if (island.triangles) return { island };
  const [u0, v0, u1, v1] = island.rect;
  let size = 0;
  let taken = 0;
  for (let y = Math.floor(v0 * GRID); y < Math.ceil(v1 * GRID); y += 1)
    for (let x = Math.floor(u0 * GRID); x < Math.ceil(u1 * GRID); x += 1) {
      size += 1;
      if (others[wrap(y) * GRID + wrap(x)]) taken += 1;
    }
  return size > 0 && taken / size > RECT_CLEAN ? { island: null, why: "complex" } : { island };
}

/**
 * `meshes` — все сетки с этим листом, `at` и `face` — сетка и треугольник под курсором. `{ tiled, shared, places, island }`: `places` — сколько ещё кусков
 * несут лист, `island` — место для «только эта поверхность» (`islands[]` договора) или `null`: свои тексели и треугольники до потолка вершин, сверх него —
 * прямоугольник, если в нём почти нет чужих. Свои тексели, а `island` нет — `why` говорит почему.
 * Поверхности нет (сетка без развёртки) — `null`.
 */
export function surfaceFacts(meshes, at, face) {
  const usable = meshes.map((mesh) => (mesh?.uvs && mesh?.indices?.length ? mesh : null));
  if (!usable[at]) return null;
  const groups = usable.map((mesh) => (mesh ? componentsOf(mesh) : []));
  const own = groups[at].find((triangles) => triangles.includes(face));
  if (!own) return null;
  const places = groups.reduce((sum, list) => sum + list.length, 0) - 1;
  if (spansMoreThanSheet(usable[at], own)) return { tiled: true, shared: true, places, island: null };
  const mine = new Uint8Array(GRID * GRID);
  paint(mine, usable[at], own);
  const others = new Uint8Array(GRID * GRID);
  groups.forEach((list, index) => {
    for (const triangles of list) if (!(index === at && triangles === own)) paint(others, usable[index], triangles);
  });
  let total = 0;
  let taken = 0;
  for (let i = 0; i < mine.length; i += 1)
    if (mine[i]) {
      total += 1;
      if (others[i]) taken += 1;
    }
  const shared = total > 0 && taken / total > SHARED_SHARE;
  return { tiled: false, shared, places, ...(shared ? { island: null } : offered(usable[at], own, others)) };
}
