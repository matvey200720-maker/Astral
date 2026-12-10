/*
 * Вспышка выстрела в окне: что правит панель «Вспышка» (`FlashInspector.jsx`) и
 * что видит кадр вспышек. Чистые функции над проектом — как `burst-model.js`,
 * без React и холстов.
 *
 * У человека ОДНИ настройки вспышки — форма, цвет, число и скорость частиц,
 * размер, свет — и список стволов, на которых они стоят. В проекте это запись на
 * ствол (`muzzle.flashes`); стволы с одинаковой вспышкой установщик собирает в
 * один клон. Пока стволов нет, настройки живут черновиком окна и показываются в
 * кадре как есть.
 */

import {
  MUZZLE_SHAPES,
  defaultMuzzleFlash,
  findMuzzleShape,
  serializeProject,
  withMuzzleFlash,
} from "@modovik/ptfx-studio";
import { BURST_PREVIEW_WEAPON } from "./burst-model.js";

/* Поля настроек вспышки — всё, кроме ствола. */
const CONFIG_KEYS = Object.freeze([
  "shape",
  "colour",
  "count",
  "speed",
  "size",
  "light",
  "lightColour",
  "lightPower",
  "lightRange",
]);

const configOf = (entry) =>
  Object.fromEntries(CONFIG_KEYS.map((key) => [key, entry[key]]));

/** Настройки вспышки по умолчанию (штатные множители, цвет по умолчанию). */
export const defaultFlashConfig = () =>
  configOf(defaultMuzzleFlash(BURST_PREVIEW_WEAPON));

/** Стволы, у которых в проекте есть своя вспышка. */
export const flashWeapons = (project) =>
  (project?.muzzle?.flashes || []).map((entry) => entry.weapon);

/**
 * Настройки, которые показывает панель: у первого ствола со своей вспышкой,
 * иначе — черновик окна (`draft`) или умолчания.
 */
export function flashConfig(project, draft = null) {
  const first = (project?.muzzle?.flashes || [])[0];
  if (first) return configOf(first);
  return draft ? { ...defaultFlashConfig(), ...draft } : defaultFlashConfig();
}

/** Настройки после правки (без проверки пределов — их держат ползунки и разбор проекта). */
export const mergeFlashConfig = (config, patch) => ({ ...config, ...patch });

/**
 * Запись для предпросмотра: у первого ствола со своей вспышкой — она, иначе,
 * когда панель открыта (`draft` задан), — настройки панели на предпросмотровом
 * стволе, иначе `null` (штатная вспышка).
 */
export function previewFlash(project, draft = null) {
  const first = (project?.muzzle?.flashes || [])[0];
  if (first) return first;
  return draft
    ? { weapon: BURST_PREVIEW_WEAPON, ...flashConfig(project, draft) }
    : null;
}

/** Правка настроек на всех отмеченных стволах. */
export function patchFlashes(project, patch) {
  let next = serializeProject(project);
  for (const weapon of flashWeapons(next))
    next = withMuzzleFlash(next, weapon, patch);
  return next;
}

/**
 * Отметить или снять стволы: отмеченный получает настройки панели, снятый —
 * штатную вспышку (запись снимается).
 */
export function setFlashWeapons(project, weapons, on, config) {
  let next = serializeProject(project);
  for (const weapon of weapons) {
    if (on) {
      const held = (next.muzzle?.flashes || []).some(
        (entry) => entry.weapon === weapon,
      );
      if (!held) next = withMuzzleFlash(next, weapon, { ...config });
    } else next = withMuzzleFlash(next, weapon, null);
  }
  return next;
}

/** Снять свою вспышку со всех стволов. */
export const clearFlashes = (project) =>
  setFlashWeapons(project, flashWeapons(project), false, {});

/**
 * Форма вспышки, которой нет в базе окна (звезда, лазер, разряд): установка
 * снимет её с ядра игры, а кадр показать не может.
 */
export const FLASH_SHAPES_OUTSIDE_PREVIEW = Object.freeze(
  MUZZLE_SHAPES.filter((item) =>
    ["star", "laser", "stungun"].includes(item.id),
  ).map((item) => item.id),
);

/** Покажет ли кадр окна эту форму (по списку правил базы окна). */
export const shapeInPreview = (shape, available = null) => {
  const rule = findMuzzleShape(shape).rule;
  if (!rule) return true;
  return available
    ? available.has(rule)
    : !FLASH_SHAPES_OUTSIDE_PREVIEW.includes(shape);
};
