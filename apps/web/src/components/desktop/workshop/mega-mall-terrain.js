/*
 * Земля квартала (`terrain_cb_w_4lyr_2tex_blend*`): четыре слоя, смешанные по весам, как в игре, а не один лист.
 *
 * Конвертер кладёт в материал `extras.astralTerrain` (формат — шапка `rage-res/src/terrain_material.rs`), в сетку — вторую
 * развёртку (`TEXCOORD_1`), цвет вершины с альфой (`COLOR_0`) и второй набор цвета (`COLOR_1`). Бандлы без этого (старые)
 * рисуются прежним путём — одним листом.
 *
 * Схема (разбор шейдера игры; формулы здесь написаны заново):
 *   • c = sat(смесь(lookup(UV1).rgb, COLOR_1.rgb, COLOR_0.a)) — веса из карты или из вершины, долю задаёт альфа COLOR_0;
 *     у простого `terrain_cb_w_4lyr` карты нет (в данных нет ключа `lookup`): c = sat(COLOR_1.rgb);
 *   • w0 = (1−r)(1−g)(1−b), w1 = (1−r)(1−g)b, w2 = (1−r)g(1−b), w3 = (1−r)gb (r, g, b — каналы c; сумма = 1 − r);
 *   • цвет = Σ wₖ · слойₖ(UV0).rgb; нормаль = Σ wₖ · рельефₖ(UV0).xy → ·2−1 → z = √|1 − x² − y²|, сила `bumpiness`.
 * Цвет вершины (R, G — затенение) цвета не красит, как и у прочих материалов квартала в кадре.
 *
 * Не повторено: параллакс `_pxm` (сдвиг UV0 по картам высоты вблизи камеры, до ~20 м) и блик `_spm` по каналам листов.
 */

import { forEachMaterialClone } from "./mega-mall-fur.js";

export const TERRAIN_LAYERS = 4;
const LAYER_KEYS = ["layer0", "layer1", "layer2", "layer3"];
const BUMP_KEYS = ["bump0", "bump1", "bump2", "bump3"];
const SRGB_KEYS = new Set(LAYER_KEYS);
/* Константы three (`SRGBColorSpace`, `NoColorSpace`, `RepeatWrapping`): разбор бандла идёт вне кадра, без своего `THREE`. */
const COLOR_SPACE_SRGB = "srgb";
const COLOR_SPACE_NONE = "";
const REPEAT_WRAPPING = 1000;

const num = (value, fallback) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Number(value) : fallback);
const sat = (value) => Math.min(1, Math.max(0, value));

/** Данные земли материала glTF (`extras.astralTerrain`, версия 1) или `null`, если материал — не смесь слоёв. */
export function terrainParams(material) {
  const raw = material?.userData?.astralTerrain;
  if (!raw || typeof raw !== "object" || Number(raw.version) !== 1) return null;
  const textures = raw.textures && typeof raw.textures === "object" ? raw.textures : {};
  return { bumpiness: num(raw.bumpiness, 1), textures };
}

/** Номера картинок земли в массиве `textures` glTF: `[ключ, номер]`. */
export function terrainTextureIndices(params) {
  return Object.entries(params?.textures || {}).filter(([, index]) => Number.isInteger(index) && index >= 0);
}

/** Веса четырёх слоёв: `lookup` — цвет карты, `second` — COLOR_1, `alpha` — альфа COLOR_0 (всё 0…1). */
export function terrainWeights(lookup, second, alpha) {
  const a = sat(alpha);
  const [r, g, b] = [0, 1, 2].map((index) => sat(lookup[index] + a * (second[index] - lookup[index])));
  return [(1 - r) * (1 - g) * (1 - b), (1 - r) * (1 - g) * b, (1 - r) * g * (1 - b), (1 - r) * g * b];
}

/** Цвет пикселя: Σ wₖ · слойₖ (поканально). */
export function terrainColor(weights, layers) {
  return [0, 1, 2].map((channel) => weights.reduce((sum, weight, layer) => sum + weight * layers[layer][channel], 0));
}

/* ---------- шейдер ---------- */

const VERTEX_ATTRIBUTES = `
#ifdef TERRAIN_LOOKUP
attribute vec2 terrainUv1;
#endif
attribute vec4 terrainColor0;
attribute vec4 terrainColor1;
varying vec2 vTerrainUv0;
varying vec2 vTerrainUv1;
varying vec3 vTerrainSecond;
varying float vTerrainAlpha;
`;

const VERTEX_PASS = `
#include <begin_vertex>
vTerrainUv0 = uv;
#ifdef TERRAIN_LOOKUP
vTerrainUv1 = terrainUv1;
#else
vTerrainUv1 = vec2( 0.0 );
#endif
vTerrainSecond = terrainColor1.rgb;
vTerrainAlpha = terrainColor0.a;
`;

const FRAGMENT_DECLARATIONS = `
varying vec2 vTerrainUv0;
varying vec2 vTerrainUv1;
varying vec3 vTerrainSecond;
varying float vTerrainAlpha;
uniform sampler2D uTerrainLookup;
uniform sampler2D uTerrainLayer0;
uniform sampler2D uTerrainLayer1;
uniform sampler2D uTerrainLayer2;
uniform sampler2D uTerrainLayer3;
uniform sampler2D uTerrainBump0;
uniform sampler2D uTerrainBump1;
uniform sampler2D uTerrainBump2;
uniform sampler2D uTerrainBump3;
vec4 terrainWeights;
void main() {`;

const FRAGMENT_COLOR = `
#ifdef TERRAIN_LOOKUP
vec3 terrainMix = clamp( mix( texture2D( uTerrainLookup, vTerrainUv1 ).rgb, vTerrainSecond, vTerrainAlpha ), 0.0, 1.0 );
#else
vec3 terrainMix = clamp( vTerrainSecond, 0.0, 1.0 );
#endif
float terrainRest = 1.0 - terrainMix.r;
terrainWeights = vec4(
  terrainRest * ( 1.0 - terrainMix.g ) * ( 1.0 - terrainMix.b ),
  terrainRest * ( 1.0 - terrainMix.g ) * terrainMix.b,
  terrainRest * terrainMix.g * ( 1.0 - terrainMix.b ),
  terrainRest * terrainMix.g * terrainMix.b
);
diffuseColor.rgb *= terrainWeights.x * texture2D( uTerrainLayer0, vTerrainUv0 ).rgb
  + terrainWeights.y * texture2D( uTerrainLayer1, vTerrainUv0 ).rgb
  + terrainWeights.z * texture2D( uTerrainLayer2, vTerrainUv0 ).rgb
  + terrainWeights.w * texture2D( uTerrainLayer3, vTerrainUv0 ).rgb;
`;

/* Строка стандартного куска three `normal_fragment_maps` (касательное пространство), которую меняем на смесь рельефа. */
const NORMAL_LINE = "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;";
const NORMAL_MIX = `vec2 terrainBump = terrainWeights.x * texture2D( uTerrainBump0, vTerrainUv0 ).xy
  + terrainWeights.y * texture2D( uTerrainBump1, vTerrainUv0 ).xy
  + terrainWeights.z * texture2D( uTerrainBump2, vTerrainUv0 ).xy
  + terrainWeights.w * texture2D( uTerrainBump3, vTerrainUv0 ).xy;
terrainBump = terrainBump * 2.0 - 1.0;
vec3 mapN = vec3( terrainBump, sqrt( abs( 1.0 - dot( terrainBump, terrainBump ) ) ) );`;

/** Кусок нормали three со смесью рельефа вместо одной картинки; `null`, если в куске нет ожидаемой строки (другая версия three). */
export function terrainNormalChunk(chunks) {
  const chunk = chunks?.normal_fragment_maps;
  if (typeof chunk !== "string" || !chunk.includes(NORMAL_LINE)) return null;
  return chunk.replace(NORMAL_LINE, NORMAL_MIX);
}

/** Свой код в шейдер стандартного материала three (вершинный и фрагментный); `chunks` — `THREE.ShaderChunk`. */
export function patchTerrainShader(shader, uniforms, chunks) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace("void main() {", `${VERTEX_ATTRIBUTES}\nvoid main() {`)
    .replace("#include <begin_vertex>", VERTEX_PASS);
  let fragment = shader.fragmentShader
    .replace("void main() {", FRAGMENT_DECLARATIONS)
    .replace("#include <color_fragment>", "")
    .replace("#include <map_fragment>", FRAGMENT_COLOR);
  const normal = terrainNormalChunk(chunks);
  if (normal) fragment = fragment.replace("#include <normal_fragment_maps>", normal);
  shader.fragmentShader = fragment;
}

/* ---------- картинки ---------- */

/**
 * Картинки земли из `extras.astralTerrain` — в `material.userData.astralTerrainTextures` по ключам формата, и в клоны материала,
 * что загрузчик сделал для мешей с цветом вершин. Листы — sRGB, рельеф и карта весов — линейные.
 */
export async function resolveTerrainTextures(gltf) {
  const parser = gltf?.parser;
  const defs = parser?.json?.materials;
  if (!parser || !Array.isArray(defs)) return;
  for (let index = 0; index < defs.length; index += 1) {
    const raw = defs[index]?.extras?.astralTerrain;
    if (!raw || Number(raw.version) !== 1) continue;
    let material = null;
    try {
      material = await parser.getDependency("material", index);
    } catch {
      continue;
    }
    if (!material) continue;
    const found = {};
    for (const [key, textureIndex] of terrainTextureIndices({ textures: raw.textures })) {
      try {
        const texture = await parser.getDependency("texture", textureIndex);
        if (!texture) continue;
        texture.colorSpace = SRGB_KEYS.has(key) ? COLOR_SPACE_SRGB : COLOR_SPACE_NONE;
        texture.wrapS = REPEAT_WRAPPING;
        texture.wrapT = REPEAT_WRAPPING;
        found[key] = texture;
      } catch {
        /* Картинки нет — смесь без неё не соберётся (`terrainReady`). */
      }
    }
    material.userData = { ...(material.userData || {}), astralTerrainTextures: found };
    forEachMaterialClone(gltf, parser, index, material, (clone) => {
      clone.userData = { ...(clone.userData || {}), astralTerrainTextures: found };
    });
  }
}

/** Все картинки земли в материале: для освобождения и заливки. */
export function terrainTextureList(material) {
  return Object.values(material?.userData?.astralTerrainTextures || {}).filter((texture) => texture?.isTexture);
}

/** Веса из карты `lookup` (смесь `2tex_blend`) или только из вершины (простой `terrain_cb_w_4lyr`, ключа `lookup` в данных нет). */
export function terrainUsesLookup(material) {
  return Number.isInteger(terrainParams(material)?.textures?.lookup);
}

/** Земля, у которой есть всё для смеси: данные, четыре листа и карта весов, если она в данных (рельеф необязателен). */
export function terrainReady(material) {
  const found = material?.userData?.astralTerrainTextures;
  if (!terrainParams(material) || !found) return false;
  const keys = terrainUsesLookup(material) ? ["lookup", ...LAYER_KEYS] : LAYER_KEYS;
  return keys.every((key) => found[key]?.isTexture);
}

/* ---------- материал и сетка ---------- */

/** Материал смеси: стандартный свет квартала, свой цвет и своя нормаль. */
export function createTerrainMaterial(THREE, source) {
  const params = terrainParams(source);
  const found = source.userData.astralTerrainTextures;
  const bumps = BUMP_KEYS.every((key) => found[key]?.isTexture) && Boolean(terrainNormalChunk(THREE.ShaderChunk));
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: num(source.roughness, 1),
    metalness: 0,
    vertexColors: false,
    side: source.side ?? THREE.FrontSide,
  });
  if (bumps) {
    /* Гнездо нормали включает в шейдере касательное пространство; сама картинка заменяется смесью четырёх (`NORMAL_MIX`). */
    material.normalMap = found.bump0;
    material.normalScale.set(Math.max(params.bumpiness, 0.001), Math.max(params.bumpiness, 0.001));
  }
  const lookup = terrainUsesLookup(source);
  if (lookup) material.defines = { ...(material.defines || {}), TERRAIN_LOOKUP: "" };
  const uniforms = {
    uTerrainLookup: { value: found.lookup || null },
    uTerrainLayer0: { value: found.layer0 },
    uTerrainLayer1: { value: found.layer1 },
    uTerrainLayer2: { value: found.layer2 },
    uTerrainLayer3: { value: found.layer3 },
    uTerrainBump0: { value: found.bump0 || null },
    uTerrainBump1: { value: found.bump1 || null },
    uTerrainBump2: { value: found.bump2 || null },
    uTerrainBump3: { value: found.bump3 || null },
  };
  material.userData = { ...(material.userData || {}), terrainUniforms: uniforms, terrainLookup: lookup, hasColors: false };
  material.onBeforeCompile = (shader) => patchTerrainShader(shader, uniforms, bumps ? THREE.ShaderChunk : null);
  material.customProgramCacheKey = () => `mega-mall-terrain${bumps ? "-bump" : ""}${lookup ? "-lookup" : ""}`;
  return material;
}

/**
 * Геометрия смеси: общие буферы кэша, вторая развёртка и оба цвета — под своими именами, чтобы стандартный разбор three не
 * красил ими цвет. Нет второго цвета (или второй развёртки у смеси с картой `lookup`) — старый бандл, смешивать нечем:
 * вернётся `null`.
 */
export function terrainGeometry(THREE, source, { lookup = true } = {}) {
  const attributes = source?.attributes || {};
  if (!attributes.position || !attributes.uv || !attributes.color || !attributes.color_1) return null;
  if (lookup && !attributes.uv1) return null;
  if (attributes.color.itemSize !== 4) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", attributes.position);
  if (attributes.normal) geometry.setAttribute("normal", attributes.normal);
  geometry.setAttribute("uv", attributes.uv);
  if (lookup) geometry.setAttribute("terrainUv1", attributes.uv1);
  geometry.setAttribute("terrainColor0", attributes.color);
  geometry.setAttribute("terrainColor1", attributes.color_1);
  if (attributes.tangent) geometry.setAttribute("tangent", attributes.tangent);
  if (source.index) geometry.setIndex(source.index);
  geometry.boundingSphere = source.boundingSphere || null;
  geometry.boundingBox = source.boundingBox || null;
  return geometry;
}

/** Сетка смеси по расстановке (`bases` — матрицы расстановки, `local` — матрица меша в детали) или `null`, если смешивать нечем. */
export function buildTerrainMesh(THREE, { geometry, bases, local, material, shadows = {} }) {
  if (!material) return null;
  const shell = terrainGeometry(THREE, geometry, { lookup: material.userData?.terrainLookup !== false });
  if (!shell) return null;
  const mesh = new THREE.InstancedMesh(shell, material, bases.length);
  mesh.name = "terrain";
  const compose = new THREE.Matrix4();
  for (let index = 0; index < bases.length; index += 1) {
    mesh.setMatrixAt(index, compose.multiplyMatrices(bases[index], local));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = Boolean(shadows.castShadow);
  mesh.receiveShadow = Boolean(shadows.receiveShadow);
  if (typeof mesh.computeBoundingSphere === "function") mesh.computeBoundingSphere();
  else mesh.frustumCulled = false;
  return { shell, mesh, draw: { instanced: mesh, local } };
}
