/*
 * Шрифт цифр игры — один признак для обложки мини-карты и для установки (13.12.2026, квадратики «□□» вместо цифр HP и брони).
 *
 * Шрифт годится для цифр, если в нём есть все десять цифр и контуры у них разные. `$GTAVLeaderboard` игры — шрифт значков: в
 * `font_lib_efigs_pc.gfx` под «1»–«4» стрелки, под «0», «5», «7», «9» одна и та же пустая рамка, «6» и «8» нет (в `font_lib_efigs.gfx` — только
 * стрелки «1»–«4»). Поле HP и брони у части редуксов набрано им, и игра показывает «100» как «<□□». У настоящих шрифтов библиотек
 * (`$Font2`, `$Font2_cond`, `$FixedWidthNumbers`, `$gtaCash`…) десять разных цифр.
 */

import { listGfxFonts } from "./gfx-fonts.js";

const DIGITS = "0123456789";

/** Цифры, которыми игра заменяет шрифт без цифр в поле HP и брони: шрифт полос штатной мини-карты (ChaletComprime). */
export const DIGIT_STAND_IN_FACE = "$Font2_cond";

/** Шрифт (`readCompactedFont`) — шрифт цифр: все десять цифр есть, контуры разные. */
export function isDigitFont(font) {
  const outlines = [];
  for (const char of DIGITS) {
    const glyph = font?.glyphs?.find((one) => one.code === char.codePointAt(0));
    if (!glyph) return false;
    outlines.push(JSON.stringify(glyph.contours));
  }
  return new Set(outlines).size === DIGITS.length;
}

/** Имена шрифтов библиотеки (экспорт, иначе имя шрифта), у которых нет цифр (`isDigitFont`). */
export function digitlessFaces(libraryBytes) {
  const faces = new Set();
  for (const entry of listGfxFonts(libraryBytes)) {
    if (isDigitFont(entry.font)) continue;
    for (const face of entry.exports.length ? entry.exports : [entry.name]) faces.add(face);
  }
  return faces;
}
