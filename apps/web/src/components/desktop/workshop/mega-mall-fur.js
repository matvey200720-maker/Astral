/*
 * Шерсть травы квартала (`grass_fur_mask`, `grass_fur`): как её рисует игра, а не карточкой с вырезом по альфе.
 *
 * Игра тянет ворс восемью проходами по одной сетке газона. Слой k сдвигает точку вдоль нормали на `k · шаг`, берёт цвет листа
 * и карты участка и отсеивает пиксели маской и картой высоты. Данные для этого конвертер кладёт в материал
 * (`extras.astralFur`, формат — шапка `rage-res/src/fur_material.rs`); бандлы без них (старые) рисуются прежним вырезом.
 *
 * Схема слоя (разбор шейдера игры; формулы здесь написаны заново):
 *   • вершина: `pos += N · k · layerParams.x`, нормаль — из вершины, до мира;
 *   • расстояние: F = sat((max² − d²) / (max² − min²)), [min, max] = `alphaDistance`, d — от камеры до точки. Дальше отсев:
 *     доля прошедших пикселей ≈ F. Игра отсеивает шаблоном `txstipple` (плитка 32×32); здесь — упорядоченный шум по пикселю
 *     экрана с той же долей (картинку шаблона не грузим);
 *   • m = маска(UV1).r · альфа цвета вершины;
 *   • h_k = карта высоты пары (k >> 1) в UV0 · uvScales.y, канал G у чётного слоя и A у нечётного;
 *   • порог T_k = 0,01 + sat(2m) · (clip_k − 0,01), clip_k = alphaClip03[k] при k < 4, иначе alphaClip47[k − 4]; пиксель
 *     отбрасывается, если m · h_k < T_k;
 *   • цвет: лист(UV0 · uvScales.x) · карта участка(UV2 · uvScales.w) · S, S = sf + m · F · (shadow_k − sf), sf = layerParams.w.
 *     Цвет вершины (R, G — затенение, B не читается) цвета не красит.
 * Свет, нормаль из `bump` (шкала uvScales.z, сила `bumpiness`) — стандартные у материала квартала.
 *
 * Неизвестное: сколько слоёв игра рисует вдали (рисуются все 8, пока F > 0) и читается ли маска как sRGB (здесь — линейная).
 */

export const FUR_LAYERS = 8;
/* Нижняя граница порога выреза (`0,01` в формуле слоя). */
export const FUR_FLOOR = 0.01;

const num = (value, fallback) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Number(value) : fallback);
const quad = (list, fallback) => {
  const source = Array.isArray(list) ? list : [];
  return fallback.map((value, index) => num(source[index], value));
};

/** Данные шерсти материала glTF (`extras.astralFur`, версия 1) или `null`, если материал — не шерсть. */
export function furParams(material) {
  const raw = material?.userData?.astralFur;
  if (!raw || typeof raw !== "object" || Number(raw.version) !== 1) return null;
  const textures = raw.textures && typeof raw.textures === "object" ? raw.textures : {};
  return {
    layerParams: quad(raw.layerParams, [0.004, 1, 1, 0.6]),
    uvScales: quad(raw.uvScales, [1, 1, 1, 1]),
    alphaDistance: quad(raw.alphaDistance, [20, 60, 0, 0]),
    alphaClip03: quad(raw.alphaClip03, [0.5, 0.5, 0.5, 0.5]),
    alphaClip47: quad(raw.alphaClip47, [0.5, 0.5, 0.5, 0.5]),
    shadow03: quad(raw.shadow03, [1, 1, 1, 1]),
    shadow47: quad(raw.shadow47, [1, 1, 1, 1]),
    bumpiness: num(raw.bumpiness, 1),
    textures,
  };
}

/** Номера картинок шерсти в массиве `textures` glTF: `[ключ, номер]`. */
export function furTextureIndices(params) {
  return Object.entries(params?.textures || {}).filter(([, index]) => Number.isInteger(index) && index >= 0);
}

/** Доля пикселей, что проходит отсев по расстоянию: 1 вблизи, 0 за `max`. */
export function furFade(distance, min, max) {
  const span = max * max - min * min;
  if (!(span > 1e-9)) return distance <= min ? 1 : 0;
  return Math.min(1, Math.max(0, (max * max - distance * distance) / span));
}

/** Пиксель переживает отсев по расстоянию: `noise` — равномерное число [0, 1) по пикселю экрана. */
export function furStipplePass(fade, noise) {
  return noise < fade;
}

/** Какая карта высоты и какой канал у слоя: слои 0–1 — первая пара, 2–3 — вторая…; чётный слой — G, нечётный — A. */
export function furHeightSlot(layer) {
  const pair = layer >> 1;
  return { pair, key: ["height01", "height23", "height45", "height67"][pair], channel: layer & 1 ? "a" : "g" };
}

/** Порог слоя из таблиц материала: `alphaClip03[k]` до четвёртого слоя, дальше `alphaClip47[k − 4]`. */
export function furClip(params, layer) {
  return layer < 4 ? params.alphaClip03[layer] : params.alphaClip47[layer - 4];
}

/** Тень слоя: `shadow03[k]` или `shadow47[k − 4]`. */
export function furShadow(params, layer) {
  return layer < 4 ? params.shadow03[layer] : params.shadow47[layer - 4];
}

/** Сдвиг слоя вдоль нормали, в метрах. */
export function furShift(params, layer) {
  return layer * params.layerParams[0];
}

/** Порог выреза слоя при маске `m`. */
export function furThreshold(mask, clip) {
  return FUR_FLOOR + Math.min(1, Math.max(0, 2 * mask)) * (clip - FUR_FLOOR);
}

/** Пиксель слоя остаётся: маска на высоту не меньше порога. */
export function furKeeps(mask, height, clip) {
  return mask * height >= furThreshold(mask, clip);
}

/** Множитель цвета слоя: основа `sf` к тени слоя по маске и расстоянию. */
export function furShade(base, mask, fade, shadow) {
  return base + mask * fade * (shadow - base);
}

/** Цвет пикселя: лист · карта участка · S (поканально). */
export function furColor(diffuse, area, shade) {
  return diffuse.map((value, index) => value * area[index] * shade);
}

/* ---------- шейдер ---------- */

const VERTEX_ATTRIBUTES = `
attribute vec2 furUv1;
attribute vec2 furUv2;
varying vec2 vFurUv0;
varying vec2 vFurUv1;
varying vec2 vFurUv2;
varying float vFurAlpha;
uniform float uFurShift;
`;

const VERTEX_SHIFT = `
#include <begin_vertex>
transformed += objectNormal * uFurShift;
vFurUv0 = uv;
vFurUv1 = furUv1;
vFurUv2 = furUv2;
#ifdef USE_COLOR_ALPHA
vFurAlpha = vColor.a;
#else
vFurAlpha = 1.0;
#endif
`;

const FRAGMENT_DECLARATIONS = `
varying vec2 vFurUv0;
varying vec2 vFurUv1;
varying vec2 vFurUv2;
varying float vFurAlpha;
uniform sampler2D uFurMask;
uniform sampler2D uFurArea;
uniform sampler2D uFurDiffuse;
uniform sampler2D uFurHeight;
uniform vec4 uFurScales;
uniform vec2 uFurDist;
uniform float uFurClip;
uniform float uFurShadow;
uniform float uFurBase;
uniform float uFurOdd;
void main() {`;

const FRAGMENT_LAYER = `
float furDistance = length( vViewPosition );
float furSpan = uFurDist.y * uFurDist.y - uFurDist.x * uFurDist.x;
float furFade = furSpan > 1e-9 ? clamp( ( uFurDist.y * uFurDist.y - furDistance * furDistance ) / furSpan, 0.0, 1.0 ) : ( furDistance <= uFurDist.x ? 1.0 : 0.0 );
float furNoise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
if ( furNoise >= furFade ) discard;
float furMask = texture2D( uFurMask, vFurUv1 ).r * vFurAlpha;
vec4 furHeightPair = texture2D( uFurHeight, vFurUv0 * uFurScales.y );
float furHeight = uFurOdd > 0.5 ? furHeightPair.a : furHeightPair.g;
float furThreshold = ${FUR_FLOOR.toFixed(2)} + clamp( 2.0 * furMask, 0.0, 1.0 ) * ( uFurClip - ${FUR_FLOOR.toFixed(2)} );
if ( furMask * furHeight < furThreshold ) discard;
float furShade = uFurBase + furMask * furFade * ( uFurShadow - uFurBase );
diffuseColor.rgb *= texture2D( uFurDiffuse, vFurUv0 * uFurScales.x ).rgb * texture2D( uFurArea, vFurUv2 * uFurScales.w ).rgb * furShade;
`;

/** Свой код в шейдер стандартного материала three (вершинный и фрагментный). */
export function patchFurShader(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace("void main() {", `${VERTEX_ATTRIBUTES}\nvoid main() {`)
    .replace("#include <begin_vertex>", VERTEX_SHIFT);
  shader.fragmentShader = shader.fragmentShader
    .replace("void main() {", FRAGMENT_DECLARATIONS)
    .replace("#include <color_fragment>", "")
    .replace("#include <map_fragment>", FRAGMENT_LAYER);
}

/* ---------- картинки ---------- */

const SRGB_KEYS = new Set(["diffuse", "area"]);
/* Константы three (`SRGBColorSpace`, `NoColorSpace`, `RepeatWrapping`): разбор бандла идёт вне кадра, без своего `THREE`. */
const COLOR_SPACE_SRGB = "srgb";
const COLOR_SPACE_NONE = "";
const REPEAT_WRAPPING = 1000;

/**
 * Картинки шерсти материалов glTF, которых не касается стандартный разбор (маска, карты высоты, участок). Кладёт их в
 * `material.userData.astralFurTextures` по ключам формата; цветные — sRGB, остальные — линейные.
 */
export async function resolveFurTextures(gltf) {
  const parser = gltf?.parser;
  const defs = parser?.json?.materials;
  if (!parser || !Array.isArray(defs)) return;
  for (let index = 0; index < defs.length; index += 1) {
    const raw = defs[index]?.extras?.astralFur;
    if (!raw || Number(raw.version) !== 1) continue;
    let material = null;
    try {
      material = await parser.getDependency("material", index);
    } catch {
      continue;
    }
    if (!material) continue;
    const found = {};
    for (const [key, textureIndex] of furTextureIndices({ textures: raw.textures })) {
      try {
        const texture = await parser.getDependency("texture", textureIndex);
        if (!texture) continue;
        texture.colorSpace = SRGB_KEYS.has(key) ? COLOR_SPACE_SRGB : COLOR_SPACE_NONE;
        texture.wrapS = REPEAT_WRAPPING;
        texture.wrapT = REPEAT_WRAPPING;
        found[key] = texture;
      } catch {
        /* Картинки нет — слой без неё не соберётся (`furReady`). */
      }
    }
    material.userData = { ...(material.userData || {}), astralFurTextures: found };
    /* Загрузчик клонирует материал меша с вершинными цветами раньше этого места
       (assignFinalMaterial); клон помнит номер исходного материала в parser.associations.
       Без этого у клона нет картинок и furReady() всегда ложь. */
    forEachMaterialClone(gltf, parser, index, material, (clone) => {
      clone.userData = { ...(clone.userData || {}), astralFurTextures: found };
    });
  }
}

/** Клоны материала `index`, что загрузчик glTF сделал для мешей (кроме самого `material`); общий и для земли (`mega-mall-terrain.js`). */
export function forEachMaterialClone(gltf, parser, index, material, visit) {
  const associations = parser.associations;
  if (!associations || typeof associations.get !== "function") return;
  gltf.scene?.traverse?.((object) => {
    const list = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    for (const candidate of list) {
      if (candidate === material) continue;
      if (associations.get(candidate)?.materials === index) visit(candidate);
    }
  });
}

/** Все картинки, что шерсть положила в материал: для освобождения и заливки. */
export function furTextureList(material) {
  return Object.values(material?.userData?.astralFurTextures || {}).filter((texture) => texture?.isTexture);
}

/** Шерсть, у которой есть всё для рисунка: данные и картинки маски, листа, карты участка и высот. */
export function furReady(material) {
  const params = furParams(material);
  const found = material?.userData?.astralFurTextures;
  if (!params || !found) return false;
  return ["diffuse", "mask", "area", "height01", "height23", "height45", "height67"].every((key) => found[key]?.isTexture);
}

/* ---------- материалы и сетки ---------- */

/** Восемь материалов слоёв (по одному на слой): общие картинки, свои числа слоя. */
export function createFurLayerMaterials(THREE, source) {
  const params = furParams(source);
  const found = source.userData.astralFurTextures;
  const materials = [];
  for (let layer = 0; layer < FUR_LAYERS; layer += 1) {
    const slot = furHeightSlot(layer);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      depthTest: true,
    });
    if (found.bump?.isTexture) {
      material.normalMap = found.bump;
      material.normalScale.set(params.bumpiness, params.bumpiness);
      found.bump.repeat?.set?.(params.uvScales[2], params.uvScales[2]);
      found.bump.updateMatrix?.();
    }
    const uniforms = {
      uFurShift: { value: furShift(params, layer) },
      uFurClip: { value: furClip(params, layer) },
      uFurShadow: { value: furShadow(params, layer) },
      uFurBase: { value: params.layerParams[3] },
      uFurOdd: { value: layer & 1 },
      uFurScales: { value: new THREE.Vector4(params.uvScales[0], params.uvScales[1], params.uvScales[2], params.uvScales[3]) },
      uFurDist: { value: new THREE.Vector2(params.alphaDistance[0], params.alphaDistance[1]) },
      uFurMask: { value: found.mask },
      uFurArea: { value: found.area },
      uFurDiffuse: { value: found.diffuse },
      uFurHeight: { value: found[slot.key] },
    };
    material.userData = { ...(material.userData || {}), furLayer: layer, furUniforms: uniforms, hasColors: true };
    material.onBeforeCompile = (shader) => patchFurShader(shader, uniforms);
    material.customProgramCacheKey = () => "mega-mall-fur";
    materials.push(material);
  }
  return materials;
}

/**
 * Геометрия шерсти: общие буферы кэша, вторая и третья развёртки — под своими именами, чтобы стандартный разбор three не
 * подключал к ним картинки материала. Нет второй развёртки (старый бандл) — слой рисовать нечем, вернётся `null`.
 */
export function furGeometry(THREE, source) {
  const attributes = source?.attributes || {};
  if (!attributes.position || !attributes.uv1 || !attributes.uv2) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", attributes.position);
  if (attributes.normal) geometry.setAttribute("normal", attributes.normal);
  geometry.setAttribute("uv", attributes.uv || attributes.uv1);
  geometry.setAttribute("furUv1", attributes.uv1);
  geometry.setAttribute("furUv2", attributes.uv2);
  if (attributes.tangent) geometry.setAttribute("tangent", attributes.tangent);
  if (attributes.color) geometry.setAttribute("color", attributes.color);
  if (source.index) geometry.setIndex(source.index);
  geometry.boundingSphere = source.boundingSphere || null;
  geometry.boundingBox = source.boundingBox || null;
  return geometry;
}

/**
 * Восемь сеток слоёв по расстановке: у всех одни матрицы экземпляров, так что скрытие уровнем детализации
 * (`setMatrixAt` + `instanceMatrix`) достаточно сделать у первой. Возвращает `null`, если шерсть рисовать нечем.
 *
 * @param {object} options — `bases` (матрицы расстановки), `local` (матрица меша в детали), `materials` (готовые восемь
 *   материалов, чтобы их делили меши одного материала)
 */
export function buildFurLayers(THREE, { geometry, bases, local, materials, shadows = {} }) {
  const shell = furGeometry(THREE, geometry);
  if (!shell || materials?.length !== FUR_LAYERS) return null;
  const compose = new THREE.Matrix4();
  const meshes = [];
  for (let layer = 0; layer < FUR_LAYERS; layer += 1) {
    const mesh = new THREE.InstancedMesh(shell, materials[layer], bases.length);
    mesh.name = `fur#${layer}`;
    if (layer === 0) {
      for (let index = 0; index < bases.length; index += 1) {
        mesh.setMatrixAt(index, compose.multiplyMatrices(bases[index], local));
      }
      mesh.instanceMatrix.needsUpdate = true;
    } else {
      mesh.instanceMatrix = meshes[0].instanceMatrix;
    }
    mesh.castShadow = false;
    mesh.receiveShadow = Boolean(shadows.receiveShadow);
    if (typeof mesh.computeBoundingSphere === "function") mesh.computeBoundingSphere();
    else mesh.frustumCulled = false;
    meshes.push(mesh);
  }
  return { shell, meshes, draw: { instanced: meshes[0], local } };
}
