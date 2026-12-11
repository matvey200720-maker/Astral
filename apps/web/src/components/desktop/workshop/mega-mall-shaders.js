/*
 * Шейдеры игры в квартале из игры (`mega-mall-scene.js`): как их рисует игра, если конвертер секции знает их только хешем или даёт
 * им не тот режим прозрачности.
 *
 * Конвертер (`convert-scene`, таблица `rage-res/src/shader_tables.rs`) называет материал `шейдер|лист`, а шейдер, которого нет в
 * его таблице, — `<unknown:хеш>`. Таких в квартале Davis 20.11.2026 было три десятка, и два рода из них кадр рисовал не так, как игра:
 *
 *   • ТОЛЬКО ТЕНЬ. `cpv_only` (цвет по вершинам, без листа) и `trees_shadow_proxy` — упрощённые копии, которые игра кладёт только в
 *     карту теней: у пальмы `cpv_only` — копия ствола (203 вершины против 986), `trees_shadow_proxy` — копия кроны без нормалей; у
 *     щитов Self Storage — `sc1_21_shadowmesh` (архетип с флагом `0x800`, без словаря листов). Кадр рисовал их обычной геометрией:
 *     белой (цвета вершин в квартале выключены) и ровно в плоскости настоящей — плакат щита и его тень дрались за глубину, и любое
 *     движение камеры, даже поворот на месте, перекидывало кадр «плакат / белое / полосы» (разбор — `docs/mega-mall/billboard-flicker-2026-11-20.md`).
 *   • ВЫРЕЗ ПО АЛЬФЕ. Листва деревьев и кустов (`trees*`), трава-мех (`grass*`), сетка заборов (`cutout_fence*`) — карточки с дырами
 *     по альфе листа. Без выреза листья и сетка ложились сплошными карточками. Альфа в листе есть: конвертер пишет PNG всякому
 *     листу с прозрачностью (`run_job`), JPEG — только непрозрачным.
 *   • ДЕКАЛЬ. Заплаты асфальта, разметка, грязь, подтёки (`decal`, `normal_spec_decal`, …) — слой поверх поверхности: игра кладёт
 *     его смешением, без записи глубины, непрозрачность — альфа листа × альфа цвета вершин. Конвертер даёт декалям вырез `MASK`
 *     0,5, а лист у заплат асфальта непрозрачный (JPEG), и кадр рисовал их сплошь: у камеры B «Таймциклов» заплата `IM_Road_017`
 *     с альфой вершин 0,05–0,40 лежала тёмным пятном (разведка 11.12.2026). Альфа вершин берётся и тогда, когда цвет вершин в кадре
 *     выключен (квартал «Таймциклов»: у зданий цвет вершин — маски). Декаль тени не отбрасывает и рисуется в порядке модели.
 *     Декали `*_normal_only`, `*_spec_only`, `*_shadow_only` цвета не кладут — в кадр не идут; `*_emissive_only` кладут только
 *     свечение (сложением). Двух шейдеров декалей нет в таблице конвертера — `normal_spec_decal_detail` и `decal_glue` приходили
 *     хешем и рисовались непрозрачными.
 *
 * Имена — по `joaat(имя)` (тест сверяет с `joaat` из `@modovik/rage-drawable`); хеш в ресурсе бывает и от имени файла `имя.sps`.
 * Когда конвертер выучит эти имена, материал придёт с именем — правило то же.
 */
import { AdditiveBlending, Material } from "three";

/* Шейдеры, которые игра рисует только в карте теней. */
const SHADOW_ONLY = Object.freeze(["cpv_only", "trees_shadow_proxy"]);

/* Шейдеры листвы, травы и сетки: вырез по альфе листа. Список — шейдеры игры этих родов (`common:/shaders`). */
const CUTOUT = Object.freeze([
  "trees",
  "trees_tnt",
  "trees_lod",
  "trees_lod_tnt",
  "trees_lod2",
  "trees_lod2d",
  "trees_normal",
  "trees_normal_spec",
  "trees_normal_spec_tnt",
  "trees_normal_spec_wind",
  "trees_normal_diffspec",
  "trees_normal_diffspec_tnt",
  "trees_camera_aligned",
  "trees_camera_facing",
  "trees_normal_spec_camera_aligned",
  "trees_normal_spec_camera_aligned_tnt",
  "trees_normal_spec_camera_facing",
  "trees_normal_spec_camera_facing_tnt",
  "grass",
  "grass_batch",
  "grass_camera_aligned",
  "grass_fur",
  "grass_fur_mask",
  "cutout_fence",
  "cutout_fence_normal",
]);

/* Декали, которые кладут цвет: смешение по альфе листа и альфе вершин. Список — шейдеры декалей игры (`common:/shaders`). */
const DECAL = Object.freeze([
  "decal",
  "decal_tnt",
  "decal_dirt",
  "decal_glue",
  "decal_diff_only_um",
  "normal_decal",
  "normal_decal_pxm",
  "normal_decal_tnt",
  "normal_reflect_decal",
  "normal_spec_decal",
  "normal_spec_decal_detail",
  "normal_spec_decal_pxm",
  "normal_spec_decal_tnt",
  "normal_spec_reflect_decal",
  "spec_decal",
  "spec_decal_pxm",
]);

/* Декали без цвета: только нормаль, только блик, только тень. В кадр не идут. */
const UNSEEN = Object.freeze(["decal_normal_only", "decal_spec_only", "decal_shadow_only"]);

/* Декали, которые кладут только свечение. */
const GLOW = Object.freeze(["decal_emissive_only", "decal_emissivenight_only"]);

/* Сдвиг глубины декали к камере: лежит в плоскости поверхности и не должна с ней драться. */
export const DECAL_OFFSET = Object.freeze({ factor: -1, units: -4 });

/* Порог выреза — как у материалов `MASK` из того же конвертера (`alphaCutoff` glTF по умолчанию). */
export const CUTOUT_ALPHA = 0.5;

/** JOAAT игры: тот же, что `joaat` в `@modovik/rage-drawable` (тест сверяет), — свой, чтобы кадр не тянул весь читатель моделей. */
export function shaderHash(text) {
  const source = String(text).toLowerCase();
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash + (source.charCodeAt(index) & 0xff), 1025);
    hash ^= hash >>> 6;
  }
  hash = Math.imul(hash, 9);
  hash ^= hash >>> 11;
  return Math.imul(hash, 32769) >>> 0;
}

const LOOKS = new Map([
  ...SHADOW_ONLY.map((name) => [name, "shadow"]),
  ...CUTOUT.map((name) => [name, "cutout"]),
  ...DECAL.map((name) => [name, "decal"]),
  ...UNSEEN.map((name) => [name, "unseen"]),
  ...GLOW.map((name) => [name, "glow"]),
]);
const NAME_OF_HASH = new Map(
  [...LOOKS.keys()].flatMap((name) => [
    [shaderHash(name), name],
    [shaderHash(`${name}.sps`), name],
  ]),
);

/**
 * Шейдер материала секции по его имени `шейдер|лист`: имя как есть или расшифрованный `<unknown:хеш>`; хеш вне таблицы — `null`.
 */
export function gameShader(materialName) {
  const head = String(materialName || "").split("|")[0].trim();
  const hashed = /^<unknown:(\d+)>$/.exec(head);
  if (hashed) return NAME_OF_HASH.get(Number(hashed[1]) >>> 0) ?? null;
  return head ? head.toLowerCase().replace(/\.sps$/, "") : null;
}

/**
 * Как игра рисует шейдер: `"shadow"` — только в карте теней, `"cutout"` — с вырезом по альфе, `"decal"` — смешением по альфе листа и
 * вершин, `"unseen"` — в кадр не идёт, `"glow"` — только свечение, `null` — как материал из конвертера.
 */
export function shaderLook(materialName) {
  const shader = gameShader(materialName);
  return (shader && LOOKS.get(shader)) || null;
}

/* Виды, которые меняют сам материал; остальные решает сцена. */
const MATERIAL_LOOKS = new Set(["cutout", "decal", "glow"]);

/**
 * Материал по виду шейдера — один раз на материал (разобранные бандлы живут дольше окна, материал тот же). Листве, траве и сетке —
 * вырез по альфе с обеих сторон: карточку листа и сетку забора видно с любой стороны, а у части карточек игры второго слоя нет.
 * Декали и свечению — смешение без записи глубины со сдвигом к камере, свечению — сложением. Возвращает вид шейдера (`shaderLook`).
 */
export function applyShaderLook(material, doubleSide) {
  const look = shaderLook(material?.name);
  if (!MATERIAL_LOOKS.has(look) || material.userData?.gameLook === look) return look;
  if (look === "cutout") {
    material.alphaTest = CUTOUT_ALPHA;
    material.transparent = false;
    material.depthWrite = true;
    material.side = doubleSide;
  } else {
    material.alphaTest = 0;
    material.transparent = true;
    material.depthWrite = false;
    material.polygonOffset = true;
    material.polygonOffsetFactor = DECAL_OFFSET.factor;
    material.polygonOffsetUnits = DECAL_OFFSET.units;
    if (look === "glow") material.blending = AdditiveBlending;
  }
  material.userData = { ...(material.userData || {}), gameLook: look };
  material.needsUpdate = true;
  return look;
}

/**
 * Шейдер декали: непрозрачность умножается на альфу цвета вершин. Когда цвет вершин в кадре включён (`USE_COLOR_ALPHA`), три уже
 * множит на него весь цвет вместе с альфой; когда выключен — альфа берётся из того же атрибута отдельно, без RGB. У свечения в кадр
 * идёт только свечение.
 */
export function patchDecalShader(shader, look) {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <color_pars_vertex>",
      [
        "#include <color_pars_vertex>",
        "varying float vDecalAlpha;",
        "#if !defined( USE_COLOR_ALPHA ) && !defined( USE_COLOR )",
        "attribute vec4 color;",
        "#endif",
      ].join("\n"),
    )
    .replace(
      "#include <color_vertex>",
      [
        "#include <color_vertex>",
        "#if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )",
        "\tvDecalAlpha = 1.0;",
        "#else",
        "\tvDecalAlpha = color.a;",
        "#endif",
      ].join("\n"),
    );
  let fragment = shader.fragmentShader
    .replace("#include <color_pars_fragment>", ["#include <color_pars_fragment>", "varying float vDecalAlpha;"].join("\n"))
    .replace("#include <color_fragment>", ["#include <color_fragment>", "\tdiffuseColor.a *= vDecalAlpha;"].join("\n"));
  if (look === "glow") {
    fragment = fragment.replace(
      "#include <opaque_fragment>",
      ["\toutgoingLight = totalEmissiveRadiance;", "#include <opaque_fragment>"].join("\n"),
    );
  }
  shader.fragmentShader = fragment;
}

const DEFAULT_KEY = Material.prototype.customProgramCacheKey;
const decalShaders = new WeakSet();

/**
 * Шейдер декали поверх своего шейдера материала (массивы текстур, полоса света): свой `onBeforeCompile` идёт первым, ключ
 * программы — прежний с пометкой вида. Материал не декаль или уже переведён — ничего не делает.
 * @returns {boolean} материал переведён сейчас
 */
export function takeDecalShader(material) {
  const look = material?.userData?.gameLook;
  if ((look !== "decal" && look !== "glow") || decalShaders.has(material)) return false;
  decalShaders.add(material);
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  const ownKey = key === DEFAULT_KEY ? () => before.toString() : () => key.call(material);
  material.onBeforeCompile = function decalShader(shader, renderer) {
    before.call(this, shader, renderer);
    patchDecalShader(shader, look);
  };
  material.customProgramCacheKey = () => `${ownKey()}|${look}`;
  material.needsUpdate = true;
  return true;
}

/* Сущность, которую игра рисует только в тенях или только в отражениях (`fwEntityDef`, те же биты, что `entityDrawnInView` настольных сборщиков сцен). */
const ONLY_SHADOWS = 1 << 23;
const ONLY_REFLECTIONS = 1 << 25;
const ONLY_WATER_REFLECTIONS = 1 << 27;

/** Сущность видна в кадре (не «только тень» и не «только отражение»). */
export const entityDrawnInView = (flags) => !((Number(flags) >>> 0) & (ONLY_SHADOWS | ONLY_REFLECTIONS | ONLY_WATER_REFLECTIONS));
