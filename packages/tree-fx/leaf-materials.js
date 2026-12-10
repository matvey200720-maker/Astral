/*
 * Что в модели дерева листва.
 *
 * Листву игра рисует древесными шейдерами `trees…` (вырез по прозрачности),
 * а старые кусты и ветки-карточки — обычными шейдерами с вырезом. Отдельно в
 * моделях лежит `trees_shadow_proxy` — невидимая сетка для теней: ни в кадр,
 * ни в расчёт кроны она не идёт. Читалка `@modovik/rage-drawable` древесные
 * имена, кроме `trees`, пока не знает и считает их непрозрачными, поэтому
 * кадру деревьев тоже нужно это правило.
 */

const joaat = (text) => {
  let hash = 0;
  for (const char of text) {
    hash = (hash + char.charCodeAt(0)) >>> 0;
    hash = (hash + (hash << 10)) >>> 0;
    hash = (hash ^ (hash >>> 6)) >>> 0;
  }
  hash = (hash + (hash << 3)) >>> 0;
  hash = (hash ^ (hash >>> 11)) >>> 0;
  return (hash + (hash << 15)) >>> 0;
};

/** Имена древесных шейдеров листвы. */
export const TREE_LEAF_SHADERS = Object.freeze([
  "trees",
  "trees_tnt",
  "trees_lod",
  "trees_lod_tnt",
  "trees_lod2",
  "trees_normal",
  "trees_normal_tnt",
  "trees_normal_spec",
  "trees_normal_spec_tnt",
  "trees_normal_diffspec",
  "trees_normal_diffspec_tnt",
  "trees_camera_facing",
  "trees_normal_camera_facing",
  "trees_normal_spec_camera_facing",
  "trees_normal_diffspec_camera_facing",
]);

const LEAF_HASHES = new Set(TREE_LEAF_SHADERS.map(joaat));
export const SHADOW_PROXY_HASH = joaat("trees_shadow_proxy");
/*
 * `cpv_only` — вторая теневая сетка: копии стволов у пальмы, дуба, куста без
 * листа и без света, игра рисует её только в карту теней (в кадре кустовая
 * «кора» без текстуры превращалась в бежевый купол, а у дуба второй ствол
 * мерцал поверх настоящего).
 */
export const SHADOW_ONLY_HASHES = Object.freeze([
  SHADOW_PROXY_HASH,
  joaat("cpv_only"),
]);

/* Кора и пни с вырезом — не листва. */
const BARK = /bark|trunk|_wood|stump/;

const diffuseOf = (material) =>
  String(
    material?.textures?.diffuse?.name ?? material?.textures?.diffuse ?? "",
  ).toLowerCase();

/** Теневая сетка дерева (`trees_shadow_proxy`) — не рисуется. */
export const isShadowProxyMaterial = (material) =>
  material?.shaderHash === SHADOW_PROXY_HASH;

/** Любая сетка только для карты теней: `trees_shadow_proxy` и `cpv_only` — в кадр не идёт. */
export const isShadowOnlyMaterial = (material) =>
  SHADOW_ONLY_HASHES.includes(material?.shaderHash);

/** Древесный шейдер листвы: в кадре — с вырезом по прозрачности. */
export const isTreeShaderMaterial = (material) =>
  LEAF_HASHES.has(material?.shaderHash);

/** Листва ли материал: древесный шейдер или вырез, кроме коры и теней. */
export function isLeafMaterial(material) {
  if (!material || isShadowOnlyMaterial(material)) return false;
  if (isTreeShaderMaterial(material)) return true;
  return material.alphaMode === "mask" && !BARK.test(diffuseOf(material));
}
