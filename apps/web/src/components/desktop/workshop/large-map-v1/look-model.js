/*
 * «Вид карты» в виде V1: какие поля проекта правит каждая строка, что у неё «правлено» и как «вернуть как было». Чистый модуль без React:
 * один и тот же список служит строке, «⋯» и «Вернуть всё». «Как было» — заводской проект «как в игре» (`createDefaultWorldMap`).
 *
 * Слои поверх карты — «есть / нет»: у каждого есть ключ «включён» (рельеф, здания, сетка, наклон радара). Выключить слой = «Удалить» в «⋯»
 * (значения остаются в проекте и вернутся, когда слой добавят снова); «Вернуть как было» возвращает значения слоя, но слой не выключает.
 */
import { normalizeRadarTilt } from "@modovik/vector-map";
import { radarIsVector } from "../world-map/tilt-gate.js";
import { baseDefaults, baseDiffers, factoryMap } from "./base-utils.js";

/** Включение сетки: прозрачность, с которой она появляется (как в прежней панели). */
export const GRID_ON = 34;

/** Поля тона и общего цвета («Всё сразу», «Тон и общий цвет»). */
export const TONE_KEYS = Object.freeze([
  "brightness",
  "contrast",
  "saturation",
  "tintColor",
  "tintBlend",
  "tintOpacity",
]);

/** Поля текстуры поверх карты. */
export const TEXTURE_KEYS = Object.freeze([
  "textureId",
  "textureAssetId",
  "textureBlend",
  "textureOpacity",
  "textureScale",
  "textureColor",
]);

const RELIEF_VALUES = Object.freeze([
  "reliefShade",
  "reliefLight",
  "reliefHeight",
  "reliefTint",
  "reliefLow",
  "reliefHigh",
  "reliefContours",
  "reliefStep",
  "reliefContourColor",
  "reliefContourOpacity",
]);
const GRID_VALUES = Object.freeze([
  "gridStep",
  "gridColor",
  "gridLabels",
  "gridLabelColor",
  "gridLabelSize",
]);

/** Слои «Поверх карты»: порядок строк, включён ли слой, поля, их заводские значения и как слой выключается. */
export const OVERLAYS = Object.freeze(["relief", "volume", "grid", "tilt"]);

export const overlayOn = {
  relief: (config) => Boolean(config.base.reliefOn),
  volume: (config) => Boolean(config.base.volumeBuildings),
  grid: (config) => config.base.gridOpacity > 0,
  tilt: (config) => Boolean(normalizeRadarTilt(config.radar?.tilt).on),
};

/** Можно ли слой добавить на эту карту (рельеф — у векторных карт; здания и наклон — по их правилам). */
export function overlayAvailable(id, config, vector) {
  if (id === "relief") return Boolean(vector);
  if (id === "volume") return radarIsVector(config);
  return true;
}

/** Поля слоя, которые правит «Вернуть как было» (без ключа «включён»). */
const OVERLAY_VALUE_KEYS = {
  relief: RELIEF_VALUES,
  volume: ["volumeHeight"],
  grid: GRID_VALUES,
};

/** Слой отличается от заводского: у слоя «включён» это и есть правка, плюс значения. */
export function overlayChanged(id, config) {
  if (!overlayOn[id](config)) return false;
  if (id === "tilt")
    return normalizeRadarTilt(config.radar?.tilt).strength !== 100;
  if (id === "grid" && config.base.gridOpacity !== GRID_ON) return true;
  return baseDiffers(config.base, OVERLAY_VALUE_KEYS[id]);
}

/** Часть проекта, которая выключает слой: значения остаются. */
export function overlayOffPatch(id, config) {
  if (id === "relief") return { base: { ...config.base, reliefOn: false } };
  if (id === "volume")
    return { base: { ...config.base, volumeBuildings: false } };
  if (id === "grid") return { base: { ...config.base, gridOpacity: 0 } };
  const tilt = normalizeRadarTilt(config.radar?.tilt);
  return { radar: { ...config.radar, tilt: { ...tilt, on: false } } };
}

/** Часть проекта, которая возвращает значения слоя «как было», не выключая его. */
export function overlayResetPatch(id, config) {
  if (id === "tilt") {
    const tilt = normalizeRadarTilt(config.radar?.tilt);
    return { radar: { ...config.radar, tilt: { ...tilt, strength: 100 } } };
  }
  const patch = baseDefaults(OVERLAY_VALUE_KEYS[id]);
  if (id === "grid") patch.gridOpacity = GRID_ON;
  return { base: { ...config.base, ...patch } };
}

/** Часть проекта, которая включает слой. Здания включают и наклон радара (как в прежней панели): одной записью. */
export function overlayOnPatch(id, config) {
  if (id === "relief") return { base: { ...config.base, reliefOn: true } };
  if (id === "grid") return { base: { ...config.base, gridOpacity: GRID_ON } };
  if (id === "volume") {
    const tilt = normalizeRadarTilt(config.radar?.tilt);
    const base = { ...config.base, volumeBuildings: true };
    if (!tilt.on) {
      return { base, radar: { ...config.radar, tilt: { ...tilt, on: true } } };
    }
    return { base };
  }
  const tilt = normalizeRadarTilt(config.radar?.tilt);
  return { radar: { ...config.radar, tilt: { ...tilt, on: true } } };
}

/** «Общий тон» правлен? */
export const toneChanged = (base) => baseDiffers(base, TONE_KEYS);
export const toneResetPatch = () => baseDefaults(TONE_KEYS);

/** Текстура правлена? (кроме загруженной картинки: её удаляет сама текстура «Нет»). */
export const textureChanged = (base) => baseDiffers(base, TEXTURE_KEYS);

/** Чёткость правлена? */
export const detailChanged = (config) =>
  config.export?.detail !== factoryMap().export.detail;

/**
 * Сколько строк вкладки правлено (низ списка: «Изменено: N»). `model` — `mapColorModel`; цвета считаются каждый.
 */
export function lookChangedCount(config, model) {
  let count = model.changed;
  if (toneChanged(config.base)) count += 1;
  for (const id of OVERLAYS) if (overlayChanged(id, config)) count += 1;
  if (textureChanged(config.base)) count += 1;
  if (detailChanged(config)) count += 1;
  return count;
}

/**
 * Проект после «Вернуть всё» вкладки: цвета (`resetColors`), тон, текстура, чёткость и слои поверх карты — как в игре. Основу карты
 * (вид) не трогает: её выбирают галереей. `resetColors` — готовая функция вкладки (`resetMapColors` с контекстом).
 */
export function lookResetAll(config, resetColors) {
  const colored = resetColors(config);
  const base = {
    ...colored.base,
    ...toneResetPatch(),
    ...baseDefaults(TEXTURE_KEYS),
    ...baseDefaults(RELIEF_VALUES),
    reliefOn: false,
    ...baseDefaults(GRID_VALUES),
    gridOpacity: 0,
    volumeBuildings: false,
    volumeHeight: factoryMap().base.volumeHeight,
  };
  const tilt = normalizeRadarTilt(colored.radar?.tilt);
  return {
    ...colored,
    base,
    radar: { ...colored.radar, tilt: { ...tilt, on: false, strength: 100 } },
    export: { ...colored.export, detail: factoryMap().export.detail },
  };
}
