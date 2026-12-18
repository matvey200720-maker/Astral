/*
 * Редакторы мастерской, которые пока убраны с глаз (владелец, 17.10.2026).
 *
 * «Интерьеры проектов» доделываются (раздача файлов с CDN Astral) и до тех
 * пор пользователям не показываются: плитки нет на полке «Редакторы» и в
 * поиске мастерской, подраздела — в «Для редуксов» каталога и на сайте.
 * Код, студия, установка и тесты на месте. Вернуть редактор — убрать его id
 * отсюда.
 *
 * «Интерьеры магазинов» (`shops`) — так же, до доработки (владелец,
 * 18.10.2026: «визуально спрячь, дорабатывать будем потом»): их части
 * редуксов в каталоге стоят в «Прочем».
 *
 * «Интерьеры Majestic RP» (`majestic-interiors`) — так же (владелец, 31.10.2026: «спрячь вообще эту вкладку, она пока что не нужна»).
 *
 * «Полоска HP» (`target-hp`) — спрятана целиком (владелец, 09.12.2026: что
 * не работает на серверах — убрать). На GTA 5 RP и Majestic ник и полосу над
 * игроком рисует сервер — ники RAGE MP или интерфейс сервера на CEF, — а не
 * метка игры `mp_gamer_info.gfx`, которую правит редактор: ни цифры, ни «Две
 * полоски», ни цвет файлом игры там не меняются (проверено 11–17.10 и
 * 09.12.2026). Она ещё и закрыта (`CLOSED_WORKSHOP_EDITORS`): не открывается
 * ни из «Моих работ», ни кодом работы, ни из корзины или сборки. Поставленную
 * раньше снимает «Библиотека» (`features/library/library-work-slots.js`).
 *
 * Модуль без зависимостей: его читает `features/catalog/redux-editors.js`,
 * а тот — сайт.
 */

export const HIDDEN_WORKSHOP_EDITORS = Object.freeze(["project-interiors", "shops", "majestic-interiors", "target-hp"]);

/*
 * Спрятанные редакторы, которые на канале alpha открыты (слово владельца 15.12.2026: «Интерьеры магазинов» —
 * только альфа): главный процесс на этом канале ставит мосту окна признак (`window.modovik.<признак>`,
 * `apps/desktop/src/shops-tab-flag.js`). Без моста (сайт, песочница, beta, release) редактор спрятан, как и был.
 * В разработке и сборке замера окно в браузере открывает его адресом `?qa-shops-tab=1`.
 */
const OPENED_BY_BRIDGE = Object.freeze({ shops: { flag: "shopsTabEnabled", address: "qa-shops-tab" } });

function openedForThisWindow(id) {
  const rule = OPENED_BY_BRIDGE[id];
  if (!rule) return false;
  const bridge = globalThis.window?.modovik;
  if (bridge) return bridge[rule.flag] === true;
  const env = import.meta.env;
  if (!(env?.DEV || env?.MODE === "perf")) return false;
  return new URLSearchParams(globalThis.window?.location?.search || "").get(rule.address) === "1";
}

export const isWorkshopEditorHidden = (id) => {
  const key = String(id || "");
  return HIDDEN_WORKSHOP_EDITORS.includes(key) && !openedForThisWindow(key);
};

/* Спрятанные насовсем: редактор не открывается ниоткуда, его работы не показываются в «Моих работах», а коды работ не принимаются. Вернуть — убрать id отсюда и из списка выше. */
export const CLOSED_WORKSHOP_EDITORS = Object.freeze(["target-hp"]);

export const isWorkshopEditorClosed = (id) =>
  CLOSED_WORKSHOP_EDITORS.includes(String(id || ""));

/* Почему закрытого редактора нет — русская строка, ключ словаря окна: переводит её тот, кто показывает (`tr`), здесь модуль без зависимостей. */
const CLOSED_EDITOR_NOTES = Object.freeze({
  "target-hp":
    "«Полоска HP» убрана из мастерской: на серверах ник и полосу над игроком рисует сам сервер, файлом игры их не поменять. Поставленную раньше снимает «Библиотека».",
});

export const closedEditorNote = (id) => CLOSED_EDITOR_NOTES[String(id || "")] || "";
