/*
 * Цифры здоровья и брони на обложке мини-карты — глифами шрифта игры (28.11.2026).
 *
 * Фильм мини-карты ссылается на шрифт по имени (`$Font2_cond`, `$Font2`): сами контуры лежат в `font_lib_efigs_pc.gfx` игры. Системный шрифт окна на обложке давал другие
 * цифры (толще и шире игровых), поэтому окну кладётся библиотека из игры, а здесь из неё берутся контуры только десяти цифр. Файлов игры в проекте нет: библиотека
 * приезжает в заявке печи рядом с `minimap.gfx`, на выходе — пути SVG в единицах шрифта (ось Y вниз, базовая линия — ноль).
 */

import { DIGIT_STAND_IN_FACE, isDigitFont, listGfxFonts } from "@modovik/gfx/fonts";

/** Файл библиотеки шрифтов, которым печь сопровождает заявку мини-карты. */
export const DIGIT_FONT_FILE = "font_lib_efigs_pc.gfx";

const DIGITS = "0123456789";

/** Шрифт, которым обложка ставит цифры поля, набранного шрифтом без цифр (`isDigitFont`, общий признак с установкой): цифры HUD игры. */
export const DIGIT_STAND_IN = DIGIT_STAND_IN_FACE;

// Контуры глифа в путь SVG: единицы шрифта, без сдвига и масштаба.
function glyphPath(glyph) {
  const parts = [];
  for (const contour of glyph.contours) {
    parts.push(`M${contour.start.x} ${contour.start.y}`);
    for (const segment of contour.segments) {
      parts.push("cx" in segment ? `Q${segment.cx} ${segment.cy} ${segment.x} ${segment.y}` : `L${segment.x} ${segment.y}`);
    }
    parts.push("Z");
  }
  return parts.join("");
}

function digitsOf({ font }) {
  if (!isDigitFont(font)) return null;
  const glyphs = {};
  for (const char of DIGITS) {
    const glyph = font.glyphs.find((one) => one.code === char.codePointAt(0));
    glyphs[char] = { advance: glyph.advance, path: glyphPath(glyph) };
  }
  const kerning = {};
  for (const pair of font.kerning) {
    const [a, b] = [pair.a, pair.b].map((code) => String.fromCodePoint(code));
    if (DIGITS.includes(a) && DIGITS.includes(b) && pair.advance) kerning[`${a}${b}`] = pair.advance;
  }
  return { nominal: font.nominal, ascent: font.ascent, glyphs, kerning };
}

/**
 * Цифры шрифтов библиотеки: `{ "$Font2_cond": { nominal, ascent, glyphs: { "0": { advance, path } }, kerning } }`; библиотека не читается — `null`.
 * Шрифт библиотеки без цифр (значки, `isDigitFont`) получает цифры HUD игры (`DIGIT_STAND_IN`), а не свои рамки и стрелки; нет и их — `null`, цифры текстом окна.
 */
export function digitGlyphsOf(bytes) {
  if (!bytes?.length) return null;
  try {
    const table = {};
    for (const entry of listGfxFonts(bytes)) {
      const faces = entry.exports.length ? entry.exports : [entry.name];
      const one = digitsOf(entry);
      for (const face of faces) table[face] = one;
    }
    const standIn = table[DIGIT_STAND_IN] ?? null;
    for (const face of Object.keys(table)) if (!table[face]) table[face] = standIn;
    return table;
  } catch {
    return null;
  }
}
