/*
 * Значки левого меню каталога — итоговый набор владельца (15.12.2026): залитые силуэты, 20 px, без плашки. `id пункта → компонент`;
 * подпункты знаков не имеют. Рисунки — `menu-glyph-specs.jsx`, рисовалка — `mass.jsx`, размер — `../catalog-menu.css`.
 */
import { massSet } from "./mass.jsx";
import { MENU_GLYPH_SPECS } from "./menu-glyph-specs.jsx";

export const MENU_GLYPHS = massSet(MENU_GLYPH_SPECS);
