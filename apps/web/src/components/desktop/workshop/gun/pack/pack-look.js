/*
 * Материал и непрозрачность ствола на доске «Ганпак» (вариант 1, «Всё сразу»): тот же вид, что у сцены редактора ствола
 * (`gun-scene-shape.js`), — и те же поля черновика, что едут в игру установкой (`modelMaterial`, `modelOpacity`, `modelTint`,
 * `modelGlow`). Стекло — цвет стекла без листа и блеск стекла; рентген — лист фильтра игры (`materialPixels`) свечением цвета
 * рентгена, сложение цветов; непрозрачность — у всех трёх.
 */
import * as THREE from "three";
import { materialPixels } from "@modovik/rage-drawable/material-pixels";
import {
  normalizeModelGlow,
  normalizeModelMaterial,
  normalizeModelOpacity,
  normalizeModelTint,
  modelTintOf,
} from "@modovik/gun-studio";
import { GLASS_SURFACE, XRAY_GLOW_FACTOR } from "../gun-scene-shape.js";
import { XRAY_SIDE_LIMIT } from "../gun-scene-pure.js";

const GLOSS_KEYS = ["roughness", "metalness", "envMapIntensity"];
const LOOK_KEYS = ["material", "opacity", "tint", "glow"];
const WHITE = "#ffffff";

/** Вид ствола как в игре без правок. */
export const STANDARD_LOOK = Object.freeze({
  material: "standard",
  opacity: 1,
  tint: "",
  glow: normalizeModelGlow(undefined),
});

export const sameLook = (one, other) =>
  LOOK_KEYS.every((key) => one?.[key] === other?.[key]);

/** Поля черновика как они есть: `tint` — свой цвет (пусто — цвет материала по умолчанию). */
export function projectLook(project) {
  return {
    material: normalizeModelMaterial(project?.modelMaterial),
    opacity: normalizeModelOpacity(project?.modelOpacity),
    tint: normalizeModelTint(project?.modelTint),
    glow: normalizeModelGlow(project?.modelGlow),
  };
}

/** Вид для сцены: цвет — тот, с которым материал встанет в игре (`modelTintOf`, как у редактора). */
export function sceneLook(look) {
  return {
    ...look,
    tint: modelTintOf({ modelTint: look.tint, modelMaterial: look.material }),
  };
}

// Первый вид материала запоминается один раз: возврат к штатному возвращает его.
function baseOf(mat) {
  const store = mat.userData;
  store.astralPackLookBase ??= {
    transparent: mat.transparent,
    opacity: mat.opacity,
    depthWrite: mat.depthWrite,
    side: mat.side,
    blending: mat.blending,
    color: mat.color ? mat.color.clone() : null,
    emissive: mat.emissive ? mat.emissive.clone() : null,
    emissiveIntensity: mat.emissiveIntensity,
    emissiveMap: mat.emissiveMap || null,
    roughness: mat.roughness,
    metalness: mat.metalness,
    envMapIntensity: mat.envMapIntensity,
  };
  return store.astralPackLookBase;
}

/** Лист рентгена с картинки детали тем же фильтром и в том же размере, что у редактора; `null` — картинки нет. */
export function xraySheetOf(image) {
  const width = Number(image?.width) || 0;
  const height = Number(image?.height) || 0;
  if (!width || !height) return null;
  const shrink = Math.min(XRAY_SIDE_LIMIT / Math.max(width, height), 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * shrink));
  canvas.height = Math.max(1, Math.round(height * shrink));
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = pen.getImageData(0, 0, canvas.width, canvas.height);
  materialPixels(pixels.data, canvas.width, canvas.height, {
    material: "xray",
    tint: WHITE,
    opacity: 1,
  });
  pen.putImageData(pixels, 0, 0);
  return canvas;
}

const swap = (mat, slot, value) => {
  if (mat[slot] === value) return;
  mat[slot] = value;
  mat.needsUpdate = true;
};

/** Вид одного материала. `map` — его покраска (или лист игры), `sheet` — текстура рентгена (нужна только рентгену). */
export function dressMaterial(mat, look, { map = null, sheet = null } = {}) {
  const base = baseOf(mat);
  const kind = look.material;
  const clear = kind !== "standard" || look.opacity < 1;
  const transparent = clear || base.transparent;
  const blending = kind === "xray" ? THREE.AdditiveBlending : base.blending;
  // смена прозрачности или смешения перекомпилирует материал
  if (mat.transparent !== transparent || mat.blending !== blending)
    mat.needsUpdate = true;
  mat.transparent = transparent;
  mat.blending = blending;
  mat.opacity = base.opacity * look.opacity;
  mat.depthWrite = clear ? false : base.depthWrite;
  mat.side = clear ? THREE.FrontSide : base.side;
  swap(mat, "map", kind === "standard" ? map : kind === "xray" ? sheet : null);
  const tint = new THREE.Color(look.tint || WHITE);
  if (mat.color && base.color) {
    if (kind === "xray") mat.color.setRGB(0, 0, 0);
    else mat.color.copy(kind === "glass" ? tint : base.color);
  }
  if (mat.emissive) {
    swap(mat, "emissiveMap", kind === "xray" ? sheet : base.emissiveMap);
    if (kind === "xray") {
      mat.emissive.copy(tint);
      mat.emissiveIntensity = look.glow * XRAY_GLOW_FACTOR;
    } else {
      if (base.emissive) mat.emissive.copy(base.emissive);
      mat.emissiveIntensity = base.emissiveIntensity;
    }
  }
  const gloss = kind === "glass" ? GLASS_SURFACE : base;
  for (const key of GLOSS_KEYS) if (key in mat) mat[key] = gloss[key];
}
