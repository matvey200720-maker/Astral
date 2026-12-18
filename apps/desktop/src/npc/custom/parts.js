/*
 * Части педа (14.12.2026): тело модели делится на «голова», «верх», «низ» — как у штатного педа (`head_000`, `uppr_000`, `lowr_000`).
 *
 * Игра рисует педа по частям, каждая часть — свой drawable со своим листом. Вершина попадает в часть своей главной костью педа
 * (по весам), треугольник — в часть большинства своих вершин. Скелет (98 костей) у штатного педа сидит в `head_*`, и эта часть остаётся
 * на месте, поэтому «голова» есть всегда (если у модели нет ни одной вершины на голове — берётся пустая заглушка).
 *
 * У штатных педов геометрия режется примерно на 4096 вершин (замер: максимум 4093). Часть длиннее режется на куски по высоте.
 */

import { NPC_OUTPUT_LIMITS } from "./limits.js";

export const PART_NAMES = ["head", "uppr", "lowr"];

/** Часть кости педа по имени. */
export function partOfBone(name) {
  if (name === "SKEL_Head" || name === "SKEL_Neck_1") return "head";
  if (/_Thigh$|_Calf$|_Foot$|_Toe0$|^SKEL_Pelvis$/.test(name)) return "lowr";
  return "uppr";
}

/** Главная кость вершины. */
function dominantBone(mesh, v) {
  let best = 0;
  let bestWeight = -1;
  for (let k = 0; k < 4; k += 1) {
    const w = mesh.weights[v * 4 + k];
    if (w > bestWeight) {
      bestWeight = w;
      best = mesh.joints[v * 4 + k];
    }
  }
  return best;
}

/** Сетка из выбранных треугольников: вершины перенумерованы. */
function subMesh(mesh, triangles) {
  const map = new Map();
  const positions = [];
  const normals = [];
  const uvs = [];
  const joints = [];
  const weights = [];
  const indices = new Uint32Array(triangles.length * 3);
  triangles.forEach((triangle, slot) => {
    for (let k = 0; k < 3; k += 1) {
      const v = mesh.indices[triangle * 3 + k];
      let at = map.get(v);
      if (at === undefined) {
        at = positions.length / 3;
        map.set(v, at);
        positions.push(
          mesh.positions[v * 3],
          mesh.positions[v * 3 + 1],
          mesh.positions[v * 3 + 2],
        );
        normals.push(
          mesh.normals[v * 3],
          mesh.normals[v * 3 + 1],
          mesh.normals[v * 3 + 2],
        );
        uvs.push(mesh.uvs[v * 2], mesh.uvs[v * 2 + 1]);
        for (let j = 0; j < 4; j += 1) {
          joints.push(mesh.joints[v * 4 + j]);
          weights.push(mesh.weights[v * 4 + j]);
        }
      }
      indices[slot * 3 + k] = at;
    }
  });
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: Float32Array.from(uvs),
    indices,
    joints: Uint16Array.from(joints),
    weights: Float32Array.from(weights),
  };
}

/**
 * Разделить сетку (в системе педа, с весами на кости педа) на части и куски.
 * Ответ: `{ head: [mesh…], uppr: [...], lowr: [...] }` — у каждой части от нуля до нескольких геометрий.
 */
export function splitParts(
  mesh,
  ped,
  { maxVertices = NPC_OUTPUT_LIMITS.geometryVertices } = {},
) {
  const partOfIndex = new Map(
    ped.joints.map((joint) => [joint.index, partOfBone(joint.name)]),
  );
  const count = mesh.positions.length / 3;
  const vertexPart = new Array(count);
  for (let v = 0; v < count; v += 1)
    vertexPart[v] = partOfIndex.get(dominantBone(mesh, v)) ?? "uppr";
  const groups = { head: [], uppr: [], lowr: [] };
  const triangles = mesh.indices.length / 3;
  for (let t = 0; t < triangles; t += 1) {
    const votes = { head: 0, uppr: 0, lowr: 0 };
    for (let k = 0; k < 3; k += 1)
      votes[vertexPart[mesh.indices[t * 3 + k]]] += 1;
    groups[
      votes.head >= 2
        ? "head"
        : votes.lowr >= 2
          ? "lowr"
          : votes.uppr >= 2
            ? "uppr"
            : vertexPart[mesh.indices[t * 3]]
    ].push(t);
  }
  const height = (t) =>
    (mesh.positions[mesh.indices[t * 3] * 3 + 1] +
      mesh.positions[mesh.indices[t * 3 + 1] * 3 + 1] +
      mesh.positions[mesh.indices[t * 3 + 2] * 3 + 1]) /
    3;
  const out = {};
  for (const name of PART_NAMES) {
    const list = groups[name].sort((a, b) => height(a) - height(b));
    const chunks = [];
    let current = [];
    let seen = new Set();
    for (const t of list) {
      const fresh = [0, 1, 2].filter(
        (k) => !seen.has(mesh.indices[t * 3 + k]),
      ).length;
      if (seen.size + fresh > maxVertices && current.length) {
        chunks.push(current);
        current = [];
        seen = new Set();
      }
      current.push(t);
      for (let k = 0; k < 3; k += 1) seen.add(mesh.indices[t * 3 + k]);
    }
    if (current.length) chunks.push(current);
    out[name] = chunks.map((chunk) => subMesh(mesh, chunk));
  }
  return out;
}
