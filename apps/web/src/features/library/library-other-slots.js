/*
 * Полка «Прочее» в библиотеке: какие плитки раздела «other» показывать строками.
 *
 * Часть плиток «Прочего» давно стоит на полке графики (звуки, трейсеры, положение мини-карты, залазы), и такие
 * плитки из «Прочего» убраны: одна вещь — одна строка. Звуки и трейсеры из каталога свои строки получают в
 * другом месте (`sound-mods.js`, `effects-mods.js`), положение мини-карты лежит в разделе «redux».
 *
 * У залазов иначе: в `CATALOG_PLACEMENT` их раздел «other», слот `climbing`, а плитка на полке графики —
 * раздела «redux» (`REDUX_EDITOR_SLOTS`). Поставленные залазы графика не находит, а «Прочее» их отбрасывало, и в
 * «Загрузках» строки не было, хотя мод стоит в игре (13.12.2026, жалоба игрока: «Залазы не видны в Загрузках»).
 * Плитка залазов из «Прочего» остаётся, пока то же место не занято на полке графики.
 */

/** Плитки «Прочего», чей мод лежит в разделе «other», хотя плитка есть и на полке графики. */
export const FILED_UNDER_OTHER_SLOT_IDS = Object.freeze(["climbing"]);

/**
 * @param {object[]} slots плитки раздела «other» (`catalogLandingSlots.other`)
 * @param {{ onGraphicsShelf: Set<string>, standsInOther: (slot: object) => boolean, standsOnShelf: (slot: object) => boolean }} where
 *   `onGraphicsShelf` — id плиток, что есть и на полке графики; `standsInOther` — в плитке «Прочего» что-то
 *   стоит; `standsOnShelf` — то же место занято на полке графики (тогда строку рисует она)
 * @returns {object[]} плитки «Прочего», что стоят в игре и ещё не показаны полкой графики
 */
export function libraryOtherSlots(
  slots,
  { onGraphicsShelf, standsInOther, standsOnShelf },
) {
  return slots.filter((slot) => {
    if (!standsInOther(slot)) return false;
    if (!onGraphicsShelf.has(slot.id)) return true;
    return FILED_UNDER_OTHER_SLOT_IDS.includes(slot.id) && !standsOnShelf(slot);
  });
}
