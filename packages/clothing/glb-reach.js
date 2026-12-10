/*
 * Размах рукава по началу GLB-модели вещи (09.12.2026). Границы вершин лежат в самом начале файла — в JSON-блоке (`accessors[].min/max` у `POSITION`), так что для размаха (`reach`,
 * `garmentShape`: наибольший |X|) хватает первых нескольких килобайт, тело модели не нужно. Перепись каталога качает их одним запросом с `Range` на карточку (`scripts/catalog-sleeve-reach.mjs`).
 */

const GLB_MAGIC = 0x46546c67;

/** Размах |X| (м, до мм) по первым байтам GLB; `null` — не GLB, JSON-блок не уместился или границ у вершин нет. */
export function reachOfGlbHead(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (view.length < 20) return null;
  const header = new DataView(view.buffer, view.byteOffset, view.byteLength);
  if (header.getUint32(0, true) !== GLB_MAGIC) return null;
  const length = header.getUint32(12, true);
  if (20 + length > view.length) return null;
  let json;
  try {
    json = JSON.parse(new TextDecoder().decode(view.subarray(20, 20 + length)));
  } catch {
    return null;
  }
  let reach = 0;
  let seen = 0;
  for (const mesh of json.meshes || [])
    for (const primitive of mesh.primitives || []) {
      const accessor = json.accessors?.[primitive.attributes?.POSITION];
      if (!accessor?.min || !accessor?.max) continue;
      seen += 1;
      reach = Math.max(
        reach,
        Math.abs(accessor.min[0]),
        Math.abs(accessor.max[0]),
      );
    }
  return seen ? Math.round(reach * 1000) / 1000 : null;
}
