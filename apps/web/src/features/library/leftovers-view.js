/*
 * Строка библиотеки «В игре остались изменения, которых нет в библиотеке» (20.12.2026): что писать в ней по ответу главного процесса (`pack-leftovers/pack-leftover-service.js`).
 * Здесь — без слов: словарь `locales/ui-text/zone-pack-leftovers-2012.js` берёт компонент.
 */

/** Сколько имён паков показывать в строке: остальные — многоточием. */
export const LEFTOVER_NAMES_SHOWN = 6;

/** Магазин для надписей: бренды в переводе не нуждаются. */
export const STORE_NAMES = Object.freeze({
  Steam: "Steam",
  Epic: "Epic Games",
  Rockstar: "Rockstar Games Launcher",
});
export const storeName = (store) => STORE_NAMES[store] || STORE_NAMES.Rockstar;

export function leftoverNames(packs = []) {
  const names = packs.map((pack) => pack.name);
  return names.length > LEFTOVER_NAMES_SHOWN
    ? `${names.slice(0, LEFTOVER_NAMES_SHOWN).join(", ")}…`
    : names.join(", ");
}

/**
 * Что показывает строка.
 *  - `restore`: есть что вернуть Astral'у (вторая папка) — кнопка «Вернуть штатные»;
 *  - `verify`: вернуть может только магазин — кнопка «Проверить файлы» (ссылка есть) или слова про шаги руками;
 *  - `done`: только что вернули, остатков нет — одна строка итога;
 *  - `null`: показывать нечего.
 */
export function leftoverMode(view, outcome = null) {
  const packs = view?.packs || [];
  if (packs.length) return view.restorable > 0 ? "restore" : "verify";
  return outcome?.restored?.length ? "done" : null;
}
