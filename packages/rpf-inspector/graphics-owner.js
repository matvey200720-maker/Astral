/*
 * Чья часть — `x64/textures/graphics.ytd` автора (16.12.2026).
 *
 * В одном словаре игра держит всё подряд: маску радара (форма и плотность мини-карты), рамку урона, блики, фары, рябь воды, лужи. Разбор
 * отдавал файл переключателю «Без частиц» по одному имени. У panika v3 автор менял в нём маску радара, рамку урона и зерно теней, ни одной
 * частицы там нет, — и мини-карта из каталога вставала со штатной полупрозрачной маской, а маску автора получал тот, кто ставил «Без травы».
 *
 * Правило по содержимому: изменена маска радара, а кроме неё только листы экрана — файл едет с «Мини-картой». Есть другие листы (фары,
 * вода, блики, лужи) — файл остаётся прежней части: с мини-картой игрок получил бы чужой свет и воду.
 */

export const GRAPHICS_FILE = "x64/textures/graphics.ytd";

/** Маска радара: малая и развёрнутая мини-карта. */
export const RADAR_MASK_SHEETS = Object.freeze(["radarmasksm", "radarmasklg"]);

/** Листы, что едут вместе с маской: рамка урона и зерно теней — картинка поверх экрана, не свет и не вода. */
const SCREEN_SHEETS = Object.freeze(["dmg_overlay_fade", "shadowdither"]);

const MINIMAP_SHEETS = new Set([...RADAR_MASK_SHEETS, ...SCREEN_SHEETS]);

/**
 * Кому отдать `graphics.ytd` по именам изменённых листов: `"minimap"` — мини-карте, `"mixed"` — маска изменена вместе с чужими листами,
 * `null` — маску автор не трогал или содержимое не прочитано.
 */
export function graphicsOwner(changed) {
  if (!Array.isArray(changed)) return null;
  const names = changed.map((name) => String(name).toLowerCase());
  if (!names.some((name) => RADAR_MASK_SHEETS.includes(name))) return null;
  return names.every((name) => MINIMAP_SHEETS.has(name)) ? "minimap" : "mixed";
}
