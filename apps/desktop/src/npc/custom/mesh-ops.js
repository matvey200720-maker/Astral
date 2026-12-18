/*
 * Операции над сеткой своей модели (14.12.2026): склейка частей, упрощение с переносом весов, ближайшая вершина.
 *
 * Сетка здесь — `{ positions: Float32Array, normals: Float32Array|null, uvs: Float32Array|null (по вершине), indices: Uint32Array,
 * materials: Int32Array (по треугольнику), joints: Uint16Array|null, weights: Float32Array|null (по четыре на вершину) }`.
 * Упрощение — `@modovik/gun-studio/mesh-simplify` (квадрики ошибки, швы развёртки держатся), веса и кости упрощённых вершин берутся у ближайшей
 * вершины исходной сетки.
 */

import {
  simplifyMesh,
  smoothNormals,
  weld,
} from "@modovik/gun-studio/mesh-simplify";

/** Склеить части GLB в одну сетку. Материал треугольника — материал части. */
export function mergeMeshes(meshes) {
  let vertexTotal = 0;
  let indexTotal = 0;
  let skinned = false;
  for (const mesh of meshes) {
    vertexTotal += mesh.positions.length / 3;
    indexTotal += mesh.indices.length;
    if (mesh.joints && mesh.weights) skinned = true;
  }
  const positions = new Float32Array(vertexTotal * 3);
  const normals = new Float32Array(vertexTotal * 3);
  const uvs = new Float32Array(vertexTotal * 2);
  const indices = new Uint32Array(indexTotal);
  const materials = new Int32Array(indexTotal / 3);
  const joints = skinned ? new Uint16Array(vertexTotal * 4) : null;
  const weights = skinned ? new Float32Array(vertexTotal * 4) : null;
  let vertexAt = 0;
  let indexAt = 0;
  for (const mesh of meshes) {
    const count = mesh.positions.length / 3;
    positions.set(mesh.positions, vertexAt * 3);
    if (mesh.normals) normals.set(mesh.normals, vertexAt * 3);
    if (mesh.uvs) uvs.set(mesh.uvs.subarray(0, count * 2), vertexAt * 2);
    if (joints && mesh.joints && mesh.weights) {
      joints.set(mesh.joints, vertexAt * 4);
      weights.set(mesh.weights, vertexAt * 4);
    }
    for (let k = 0; k < mesh.indices.length; k += 1)
      indices[indexAt + k] = mesh.indices[k] + vertexAt;
    materials.fill(
      mesh.material ?? 0,
      indexAt / 3,
      (indexAt + mesh.indices.length) / 3,
    );
    vertexAt += count;
    indexAt += mesh.indices.length;
  }
  return { positions, normals, uvs, indices, materials, joints, weights };
}

/** Сетка точек для поиска ближайшей: ячейки хэшем. */
export function pointGrid(positions, cells = 48) {
  const count = positions.length / 3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i += 1)
    for (let k = 0; k < 3; k += 1) {
      const value = positions[i * 3 + k];
      if (value < min[k]) min[k] = value;
      if (value > max[k]) max[k] = value;
    }
  const size = Math.max(
    max[0] - min[0],
    max[1] - min[1],
    max[2] - min[2],
    1e-6,
  );
  const cell = size / cells;
  const key = (x, y, z) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);
  const map = new Map();
  for (let i = 0; i < count; i += 1) {
    const k = key(
      Math.floor((positions[i * 3] - min[0]) / cell),
      Math.floor((positions[i * 3 + 1] - min[1]) / cell),
      Math.floor((positions[i * 3 + 2] - min[2]) / cell),
    );
    const list = map.get(k);
    if (list) list.push(i);
    else map.set(k, [i]);
  }
  return { positions, min, cell, key, map, cells };
}

/** Ближайшая вершина сетки к точке (кольцами ячеек). */
export function nearestPoint(grid, x, y, z) {
  const { positions, min, cell, key, map } = grid;
  const cx = Math.floor((x - min[0]) / cell);
  const cy = Math.floor((y - min[1]) / cell);
  const cz = Math.floor((z - min[2]) / cell);
  let best = -1;
  let bestD = Infinity;
  for (let ring = 0; ring <= grid.cells + 2; ring += 1) {
    for (let dx = -ring; dx <= ring; dx += 1)
      for (let dy = -ring; dy <= ring; dy += 1)
        for (let dz = -ring; dz <= ring; dz += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== ring)
            continue;
          const list = map.get(key(cx + dx, cy + dy, cz + dz));
          if (!list) continue;
          for (const i of list) {
            const ex = positions[i * 3] - x;
            const ey = positions[i * 3 + 1] - y;
            const ez = positions[i * 3 + 2] - z;
            const d = ex * ex + ey * ey + ez * ez;
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          }
        }
    /* Нашли, и кольцо дальше уже не ближе найденного. */
    if (best >= 0 && Math.sqrt(bestD) <= ring * cell) break;
  }
  return best;
}

/** Развернуть упрощённую сетку (углы с развёрткой и нормалью) в вершины-углы без дублей. */
function buildIndexed(reduced, source, sourceGrid) {
  const corners = reduced.triangles.length;
  const normalsPerCorner = smoothNormals(reduced.positions, reduced.triangles);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = new Uint32Array(corners);
  const keys = new Map();
  for (let c = 0; c < corners; c += 1) {
    const v = reduced.triangles[c];
    const triangle = Math.floor(c / 3);
    const slot = c % 3;
    const u = reduced.uvs[triangle * 6 + slot * 2];
    const w = reduced.uvs[triangle * 6 + slot * 2 + 1];
    const nx = normalsPerCorner[c * 3];
    const ny = normalsPerCorner[c * 3 + 1];
    const nz = normalsPerCorner[c * 3 + 2];
    const key = `${v}|${u.toFixed(5)}|${w.toFixed(5)}|${nx.toFixed(2)}|${ny.toFixed(2)}|${nz.toFixed(2)}`;
    let at = keys.get(key);
    if (at === undefined) {
      at = positions.length / 3;
      keys.set(key, at);
      positions.push(
        reduced.positions[v * 3],
        reduced.positions[v * 3 + 1],
        reduced.positions[v * 3 + 2],
      );
      normals.push(nx, ny, nz);
      uvs.push(u, w);
    }
    indices[c] = at;
  }
  const count = positions.length / 3;
  let joints = null;
  let weights = null;
  if (source.joints && source.weights) {
    joints = new Uint16Array(count * 4);
    weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      const near = nearestPoint(
        sourceGrid,
        positions[i * 3],
        positions[i * 3 + 1],
        positions[i * 3 + 2],
      );
      joints.set(source.joints.subarray(near * 4, near * 4 + 4), i * 4);
      weights.set(source.weights.subarray(near * 4, near * 4 + 4), i * 4);
    }
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: Float32Array.from(uvs),
    indices,
    materials: Int32Array.from(reduced.materials),
    joints,
    weights,
  };
}

/** Число треугольников. */
export const triangleCount = (mesh) => mesh.indices.length / 3;

/**
 * Упростить сетку до `target` треугольников (если она больше). Меньше исходной — не раздувается.
 * Ответ: сетка с теми же полями, `report.from` и `report.to`.
 */
export function simplifyIndexed(mesh, target) {
  const from = triangleCount(mesh);
  const welded = weld(mesh.positions);
  const triangles = new Int32Array(mesh.indices.length);
  for (let k = 0; k < triangles.length; k += 1)
    triangles[k] = welded.map[mesh.indices[k]];
  const corners = new Float32Array(from * 6);
  if (mesh.uvs)
    for (let t = 0; t < from; t += 1)
      for (let slot = 0; slot < 3; slot += 1) {
        const v = mesh.indices[t * 3 + slot];
        corners[t * 6 + slot * 2] = mesh.uvs[v * 2];
        corners[t * 6 + slot * 2 + 1] = mesh.uvs[v * 2 + 1];
      }
  /* Один вызов упрощения упирается в предел проходов (120 тыс. → 16 тыс. за 200 проходов не доходит, замер 14.12): повторяем на результате,
     пока не дойдём до цели или пока шаг не станет слишком мелким. */
  let current = {
    positions: welded.positions,
    triangles,
    uvs: corners,
    materials: mesh.materials,
  };
  let rounds = 0;
  for (; rounds < 6; rounds += 1) {
    const reduced = simplifyMesh(current, target);
    const before = current.triangles.length / 3;
    const after = reduced.triangles.length / 3;
    current = reduced;
    if (after <= target * 1.02 || after >= before * 0.97) break;
  }
  const out = buildIndexed(current, mesh, pointGrid(mesh.positions));
  return { mesh: out, from, to: triangleCount(out), rounds: rounds + 1 };
}

/** Пересобрать упрощение с переносом атрибутов, когда сетка уже нужного размера, но без нормалей/развёртки (нужны индексы вершин как есть). */
export function ensureNormals(mesh) {
  if (mesh.normals && mesh.normals.length === mesh.positions.length)
    return mesh;
  const welded = weld(mesh.positions);
  const triangles = new Int32Array(mesh.indices.length);
  for (let k = 0; k < triangles.length; k += 1)
    triangles[k] = welded.map[mesh.indices[k]];
  const perCorner = smoothNormals(welded.positions, triangles);
  const normals = new Float32Array(mesh.positions.length);
  for (let c = 0; c < mesh.indices.length; c += 1) {
    const v = mesh.indices[c];
    normals[v * 3] += perCorner[c * 3];
    normals[v * 3 + 1] += perCorner[c * 3 + 1];
    normals[v * 3 + 2] += perCorner[c * 3 + 2];
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= l;
    normals[i + 1] /= l;
    normals[i + 2] /= l;
  }
  return { ...mesh, normals };
}

/** Соседи вершин по рёбрам: `Int32Array[]`. */
export function vertexNeighbours(mesh) {
  const count = mesh.positions.length / 3;
  const sets = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = mesh.indices[t];
    const b = mesh.indices[t + 1];
    const c = mesh.indices[t + 2];
    sets[a].add(b).add(c);
    sets[b].add(a).add(c);
    sets[c].add(a).add(b);
  }
  return sets.map((set) => Int32Array.from(set));
}
