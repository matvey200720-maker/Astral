/*
 * Что в модели дерева кора — по шейдеру и имени листа вместе.
 *
 * Одного шейдера мало: на `default` и `normal` у игры лежат и ветки-карточки,
 * и «юбки» пальм. Одного имени тоже: кора бывает и под decal-слоями. Поэтому
 * кора ближнего уровня — меш не листвы, не тени и не декали, чей лист цвета
 * зовётся как кора. На среднем и дальнем уровнях надёжнее другое: тот же лист,
 * что у коры ближнего, или дальний лист ствола `NXG_LODProp_*`: шейдер там
 * часто уже простой, а имя листа узнаётся не всегда.
 *
 * Сетки читалки (Y вверх) переводятся в оси игры общим `axes.js`.
 */

import { gamePositions } from "./axes.js";
import {
  isLeafMaterial,
  isShadowProxyMaterial,
  isTreeShaderMaterial,
} from "./leaf-materials.js";

const BARK_NAME =
  /trunk|bark|palm_dm|palm2_dm|palm10|eng_jad|maple_tile|eucalip_tile|wood/;
const NOT_BARK = /leaf|leaves|branch|plam_|frond|flwr|weed|skirt/;
const LOD_SHEET = /lodprop/;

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

/*
 * Шейдеры стволов: детальные, с вдавленной корой. На них в деревьях игры
 * лежат только стволы и крупные ветки, а имя листа бывает любым
 * (`…_oak_dm`, `…_eualipt_dm`, `…_rus_olive_dif`) — имя тут не спрашивается.
 */
const TRUNK_SHADERS = new Set(
  [
    "normal_diffspec",
    "normal_diffspec_tnt",
    "normal_diffspec_detail",
    "normal_diffspec_detail_dpm",
    "normal_diffspec_detail_tnt",
    "normal_diffspec_detail_dpm_tnt",
    "normal_spec_detail",
    "normal_spec_detail_dpm",
    "normal_spec_detail_tnt",
    "normal_spec_detail_dpm_tnt",
    "normal_spec_dpm",
  ].map(joaat),
);

const diffuseOf = (material) =>
  String(
    material?.textures?.diffuse?.name ?? material?.textures?.diffuse ?? "",
  ).toLowerCase();

const isDecal = (material) =>
  /decal/.test(String(material?.shader || "").toLowerCase()) ||
  /decal/.test(String(material?.shaderFile || "").toLowerCase());

/*
 * Вторая теневая сетка дерева: шейдер `cpv_only`, диффузной текстуры нет — у куста
 * купол, у дуба копия ствола. Игра рисует её только в карту теней, поэтому она
 * не кора и не препятствие для провода.
 */
const SHADOW_ONLY_HASH = joaat("cpv_only");
const isShadowOnly = (material) => material?.shaderHash === SHADOW_ONLY_HASH;

const solid = (material) =>
  Boolean(material) &&
  !isShadowProxyMaterial(material) &&
  !isShadowOnly(material) &&
  !isTreeShaderMaterial(material) &&
  !isDecal(material);

/*
 * Материал сетки в двух видах модели: полный разбор (`readDrawable` — `drawable.materials[mesh.shaderIndex]`, установщик) и плоский
 * (`mesh.material`, его окно получает по IPC и в потоке: `tree-frame.js: plainDrawable` оставляет сетке один материал без списка и
 * без номера). Кора, лист коры и твёрдое отбираются из любого вида одинаково: прежде `barkMeshes` и `barkSheets` читали только
 * полный (журнал приёмки 27.11.2026: в кадре плитки кора 0, ствол не находился и «По стволу» молча уходила в крону).
 */
export const materialOf = (drawable, mesh) =>
  drawable?.materials?.[mesh?.shaderIndex] || mesh?.material || null;

/** Кора ли материал ближнего уровня. */
export function isBarkMaterial(material) {
  if (!solid(material) || material.alphaMode === "blend") return false;
  const sheet = diffuseOf(material);
  if (NOT_BARK.test(sheet)) return false;
  return TRUNK_SHADERS.has(material.shaderHash) || BARK_NAME.test(sheet);
}

/*
 * Твёрдые сетки модели: кора, ветки-карточки без выреза, «юбки» пальм — всё,
 * что не листва, не тень и не декаль. Провод гирлянды их не пересекает: на
 * развилках и под «юбкой» он рвётся, как и у коры.
 */
export function hardMeshes(drawable) {
  return (drawable?.meshes || []).filter((mesh) => {
    const material = materialOf(drawable, mesh);
    return (
      solid(material) &&
      material.alphaMode !== "blend" &&
      !isLeafMaterial(material)
    );
  });
}

/** Листы коры ближнего уровня модели (`readDrawable` уровня high). */
export function barkSheets(drawable) {
  const sheets = new Set();
  for (const mesh of drawable?.meshes || []) {
    const material = materialOf(drawable, mesh);
    if (isBarkMaterial(material)) sheets.add(diffuseOf(material));
  }
  return sheets;
}

/**
 * Сетки коры модели одного уровня. `near` — листы коры ближнего уровня
 * (`barkSheets`): на дальних уровнях берётся тот же лист или дальний лист
 * ствола. Без `near` — отбор ближнего уровня.
 */
export function barkMeshes(drawable, near = null) {
  return (drawable?.meshes || []).filter((mesh) => {
    const material = materialOf(drawable, mesh);
    if (!near) return isBarkMaterial(material);
    if (!solid(material)) return false;
    const sheet = diffuseOf(material);
    return (
      near.has(sheet) ||
      (LOD_SHEET.test(sheet) && !NOT_BARK.test(sheet)) ||
      isBarkMaterial(material)
    );
  });
}

/** Треугольники сеток читалки в осях игры: `[[a, b, c], …]`. */
export function gameTriangles(meshes) {
  const triangles = [];
  for (const mesh of meshes || []) {
    const positions = gamePositions(mesh.positions);
    const point = (index) => [
      positions[index * 3],
      positions[index * 3 + 1],
      positions[index * 3 + 2],
    ];
    const indices = mesh.indices;
    for (let at = 0; at + 2 < indices.length; at += 3)
      triangles.push([
        point(indices[at]),
        point(indices[at + 1]),
        point(indices[at + 2]),
      ]);
  }
  return triangles;
}
