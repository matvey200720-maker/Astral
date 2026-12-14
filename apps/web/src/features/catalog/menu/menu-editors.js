/*
 * Моды без редактора мастерской («Прочее» окна) ищут себе пункт меню по слоту: оптимизация — своя полка,
 * шрифт — к шрифтам. Части редуксов (`member`) остаются где были: отдельно их в колонке не показывают. Кроме шрифта: вне редуксов шрифтов в каталоге нет,
 * а «Шрифты» без них пустые (13.12.2026). Цвета интерфейса в каталоге не показываются (`hud-colour-hidden.js`).
 * Модуль без зависимостей: его читает разбор каталога (`catalog-page-mods.js`), он в ленивом куске каталога.
 */
const SLOT_EDITORS = Object.freeze({
  optimization: "optimization",
  "fast-entry": "optimization",
  font: "fonts",
});

/* Слоты частей редуксов, у которых есть своя полка и в составе сборки. */
const SHOWN_PART_SLOTS = new Set(["font"]);

export function menuEditorOf(mod, editor, member = false) {
  const slot = String(mod?.catalogSlot || mod?.slot || "");
  if (editor !== "other" || (member && !SHOWN_PART_SLOTS.has(slot)))
    return editor;
  return SLOT_EDITORS[slot] || editor;
}
