/*
 * Контур «спереди» для окна (14.12.2026): сетка низкой детализации — как есть, без рисования от руки. Окно ставит
 * рядом контур штатного педа и контур своей модели, чтобы человек видел рост и ширину до установки.
 *
 * `silhouetteOf(mesh)` — рабочие оси (Y вверх, лицом к +Z; вид спереди — по X и Y). Ответ мал: сотни вершин.
 * Треугольники приведены к одному обходу (площадь ≥ 0): окно рисует их одним путём с правилом «не ноль», и
 * передние и задние грани не сокращают друг друга.
 */

const MM = 1000;

/** @param {{ positions: Float32Array, indices: Uint16Array|Uint32Array|number[] }} mesh */
export function silhouetteOf(mesh) {
  const source = mesh.positions;
  const vertices = source.length / 3;
  const xy = new Array(vertices * 2);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < vertices; i += 1) {
    const x = Math.round(source[i * 3] * MM) / MM;
    const y = Math.round(source[i * 3 + 1] * MM) / MM;
    const z = source[i * 3 + 2];
    xy[i * 2] = x;
    xy[i * 2 + 1] = y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const indices = [];
  for (let at = 0; at + 2 < mesh.indices.length; at += 3) {
    let a = mesh.indices[at];
    let b = mesh.indices[at + 1];
    const c = mesh.indices[at + 2];
    const area =
      (xy[b * 2] - xy[a * 2]) * (xy[c * 2 + 1] - xy[a * 2 + 1]) -
      (xy[c * 2] - xy[a * 2]) * (xy[b * 2 + 1] - xy[a * 2 + 1]);
    if (Math.abs(area) < 1e-9) continue;
    if (area < 0) [a, b] = [b, a];
    indices.push(a, b, c);
  }
  return {
    xy,
    indices,
    width: Number.isFinite(minX) ? maxX - minX : 0,
    height: Number.isFinite(minY) ? maxY - minY : 0,
    depth: Number.isFinite(minZ) ? maxZ - minZ : 0,
    bottom: Number.isFinite(minY) ? minY : 0,
  };
}

/** Контур из нескольких сеток: склейка с общей нумерацией. */
export function silhouetteOfMeshes(meshes) {
  const positions = [];
  const indices = [];
  let base = 0;
  for (const mesh of meshes) {
    for (const value of mesh.positions) positions.push(value);
    for (const index of mesh.indices) indices.push(index + base);
    base += mesh.positions.length / 3;
  }
  return silhouetteOf({
    positions: Float32Array.from(positions),
    indices,
  });
}
