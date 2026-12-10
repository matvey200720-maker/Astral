/*
 * Улица за проёмами интерьера (прототип 02.12.2026, редакция Weazel News `majestic/int_qnxwn`): у входных дверей и окон помещения кадр рисовал за проёмом
 * только небо и тёмную подложку (`portal-backdrop.js`), а ниже горизонта — «заглушку»; решение лида: за проёмом должна стоять настоящая улица. Её берём у
 * «Снаружи» (`world-place-scene.js`: круг мира вокруг здания, оси сцены — от точки здания `exterior.anchor`) и кладём в сцену интерьера: вершины — в оси
 * помещения (точка улицы + разница точки здания и места помещения, обратный поворот экземпляра), индексы частей, материалов и листов — за интерьерными.
 *
 * Улица стоит в конце списков сцены, поэтому панели интерьера (вещи, листы) берут сцену без неё (`withoutStreet`): те же массивы, обрезанные до интерьерных.
 * Чистый модуль: сцены — разобранные (`decodeSceneAsset`), ничего не читает и не рисует; когда и как рисовать улицу — `street-gate.js` и кадр (`orbit-stage.js`).
 */

/** Круг улицы вокруг точки здания, м: как у «Снаружи» образцов (`exterior.reach`). */
export const STREET_REACH = 80;

/* Поворот `q` (x, y, z, w) как матрица 3 × 3 по строкам: v' = M · v. */
function matrixOf(q) {
  const length = Math.hypot(...q) || 1;
  const [x, y, z, w] = q.map((value) => value / length);
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - z * w),
    2 * (x * z + y * w),
    2 * (x * y + z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z - x * w),
    2 * (x * z - y * w),
    2 * (y * z + x * w),
    1 - 2 * (x * x + y * y),
  ];
}

/* Расстояние от начала осей до коробки `[минимум, максимум]` (0, когда начало внутри). */
function gapToOrigin(box) {
  let sum = 0;
  for (let k = 0; k < 3; k += 1) {
    const gap = Math.max(box[k], 0, -box[k + 3]);
    sum += gap * gap;
  }
  return Math.sqrt(sum);
}

const textureKeyOf = (entry) => `${entry.game || ""}|${entry.texture || entry.name || ""}|${entry.normal ? 1 : 0}`;

/**
 * Сцена интерьера `base` с улицей `street` в конце списков: `{ ...base, parts, materials, textures, meshes, street: { meshes, parts, materials, textures } }` —
 * числа в `street` — сколько было интерьерного (по ним `withoutStreet` обрезает). Нет улицы, места помещения или точки здания — `base` как был.
 * `anchor` — `{ x, y, z }` точка здания (начало осей улицы), `place` — `{ position, rotation }` экземпляра помещения; сетки дальше `reach` метров от точки
 * здания отбрасываются. Рамка кадра (`bounds`) остаётся рамкой интерьера: улица обзор не меняет.
 */
export function mergeStreet(base, street, { anchor, place, reach = STREET_REACH } = {}) {
  if (!base || !street?.meshes?.length || !place?.position || !place?.rotation || !anchor) return base;
  const [px, py, pz] = place.position;
  const shift = [anchor.x - px, anchor.y - py, anchor.z - pz];
  const [qx, qy, qz, qw] = place.rotation;
  const turn = matrixOf([-qx, -qy, -qz, qw]);

  const textures = base.textures.slice();
  const known = new Map();
  textures.forEach((entry, at) => known.set(textureKeyOf(entry), at));
  const mapped = (street.textures || []).map((entry) => {
    const key = textureKeyOf(entry);
    if (known.has(key)) return known.get(key);
    textures.push({ ...entry, street: true });
    known.set(key, textures.length - 1);
    return textures.length - 1;
  });
  const slot = (index) => (Number.isInteger(index) && index >= 0 && index < mapped.length ? mapped[index] : index);

  const materialBase = base.materials.length;
  const materials = base.materials.concat(
    (street.materials || []).map((info) => {
      const out = { ...info, id: `street:${info.id}`, street: true };
      for (const key of ["texture", "normal", "specular", "vanilla"]) if (info[key] != null) out[key] = slot(info[key]);
      if (info.terrain) out.terrain = { ...info.terrain, ...(Array.isArray(info.terrain.layers) ? { layers: info.terrain.layers.map(slot) } : {}), ...(info.terrain.mask != null ? { mask: slot(info.terrain.mask) } : {}) };
      return out;
    }),
  );
  const partBase = base.parts.length;
  const parts = base.parts.concat((street.parts || []).map((part) => ({ id: `street:${part.id}`, street: true })));

  const meshes = base.meshes.slice();
  for (const mesh of street.meshes) {
    if (mesh.bounds && gapToOrigin(mesh.bounds) > reach) continue;
    const count = mesh.positions.length / 3;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let at = 0; at < count * 3; at += 3) {
      const x = mesh.positions[at] + shift[0];
      const y = mesh.positions[at + 1] + shift[1];
      const z = mesh.positions[at + 2] + shift[2];
      const nx = mesh.normals[at];
      const ny = mesh.normals[at + 1];
      const nz = mesh.normals[at + 2];
      for (let row = 0; row < 3; row += 1) {
        const value = turn[row * 3] * x + turn[row * 3 + 1] * y + turn[row * 3 + 2] * z;
        positions[at + row] = value;
        normals[at + row] = turn[row * 3] * nx + turn[row * 3 + 1] * ny + turn[row * 3 + 2] * nz;
      }
      for (let k = 0; k < 3; k += 1) {
        const value = positions[at + k];
        if (value < low[k]) low[k] = value;
        if (value > high[k]) high[k] = value;
      }
    }
    const bounds = count ? [...low, ...high] : null;
    meshes.push({
      material: mesh.material + materialBase,
      part: mesh.part + partBase,
      positions,
      normals,
      uvs: mesh.uvs,
      indices: mesh.indices,
      ...(bounds ? { bounds, radius: Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2 } : {}),
      ...(mesh.colours ? { colours: mesh.colours } : {}),
      ...(mesh.uvs1 ? { uvs1: mesh.uvs1 } : {}),
      street: true,
    });
  }
  if (meshes.length === base.meshes.length) return base;
  return {
    ...base,
    parts,
    materials,
    textures,
    meshes,
    street: { meshes: base.meshes.length, parts: base.parts.length, materials: base.materials.length, textures: base.textures.length },
  };
}

/** Сцена без улицы: интерьерные части списков (улица стоит в их конце). Нет улицы — сама сцена. */
export function withoutStreet(asset) {
  const count = asset?.street;
  if (!count) return asset;
  const { street: _street, ...rest } = asset;
  return {
    ...rest,
    meshes: asset.meshes.slice(0, count.meshes),
    parts: asset.parts.slice(0, count.parts),
    materials: asset.materials.slice(0, count.materials),
    textures: asset.textures.slice(0, count.textures),
  };
}
