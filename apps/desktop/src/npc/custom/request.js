/*
 * Запрос команде `build-ped-model` (14.12.2026): готовые части модели → JSON для C#-хоста.
 *
 * Части модели лежат в осях работы (Y вверх, лицом к +Z, `ped-frame.js`), а вершины в игре — в осях RAGE (Z вверх, лицом к −Y):
 * `(x, y, z)_работа → (x, −z, y)_RAGE` — поворот без отражения, порядок обхода граней и развёртка остаются теми же.
 * Числа едут base64: float32 подряд (позиции, нормали, развёртка), байты (кости, веса), индексы — числами uint16.
 */

import { Buffer } from "node:buffer";

const toBase64 = (typed) =>
  Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength).toString(
    "base64",
  );

/** Веса в байты: сумма ровно 255 (остаток — самой тяжёлой кости). */
function weightBytes(weights, joints) {
  const out = new Uint8Array(weights.length);
  const bones = new Uint8Array(joints.length);
  for (let v = 0; v < weights.length / 4; v += 1) {
    let sum = 0;
    let best = 0;
    for (let k = 0; k < 4; k += 1) {
      out[v * 4 + k] = Math.round(Math.max(0, weights[v * 4 + k]) * 255);
      sum += out[v * 4 + k];
      if (out[v * 4 + k] > out[v * 4 + best]) best = k;
      bones[v * 4 + k] = out[v * 4 + k] ? joints[v * 4 + k] : 0;
    }
    out[v * 4 + best] = Math.min(
      255,
      Math.max(0, out[v * 4 + best] + 255 - sum),
    );
  }
  return { weights: out, joints: bones };
}

/** Одна геометрия (сетка части): позиции и нормали — в RAGE. */
export function geometryRequest(mesh) {
  const count = mesh.positions.length / 3;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  for (let v = 0; v < count; v += 1) {
    positions.set(
      [
        mesh.positions[v * 3],
        -mesh.positions[v * 3 + 2],
        mesh.positions[v * 3 + 1],
      ],
      v * 3,
    );
    normals.set(
      [mesh.normals[v * 3], -mesh.normals[v * 3 + 2], mesh.normals[v * 3 + 1]],
      v * 3,
    );
  }
  const { weights, joints } = weightBytes(mesh.weights, mesh.joints);
  return {
    positions: toBase64(positions),
    normals: toBase64(normals),
    uvs: toBase64(Float32Array.from(mesh.uvs)),
    indices: Array.from(mesh.indices),
    joints: toBase64(joints),
    weights: toBase64(weights),
  };
}

/**
 * `parts` — `{ head|uppr|lowr: { high|medium|low: [mesh…] } }`; `hashes` — хэши вещей педа, которые заменяются: `{ head, uppr, lowr, hide: [хэши] }`.
 * Часть без геометрий (у модели нет, например, головы) получает заглушку «ничего не рисует».
 */
export function pedModelRequest({ source, parts, hashes }) {
  const drawables = [];
  for (const name of ["head", "uppr", "lowr"]) {
    const hash = hashes[name];
    if (hash === undefined) continue;
    const levels = parts[name];
    const empty =
      !levels ||
      ["high", "medium", "low"].every((level) => !levels[level]?.length);
    if (empty) {
      drawables.push({ hash, hide: true });
      continue;
    }
    drawables.push({
      hash,
      lods: Object.fromEntries(
        ["high", "medium", "low"].map((level) => [
          level,
          (levels[level]?.length ? levels[level] : levels.high).map(
            geometryRequest,
          ),
        ]),
      ),
    });
  }
  for (const hash of hashes.hide ?? []) drawables.push({ hash, hide: true });
  return { format: "astral.build-ped-model", version: 1, source, drawables };
}
