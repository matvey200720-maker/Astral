/*
 * Слова отказов правки листов мода арены каталога (вердикт безопасности 03.12.2026): главный процесс отдаёт код `ARENA_MOD_*` (`packages/install-engine/arena-mod-trust.js`), окно переводит по
 * коду на язык интерфейса. Строки — в словаре `locales/ui-text/zone-arena-mod-trust-0312.js` (+ французский в `fr/`); русская строка — ключ.
 */
import { tr } from "../../../locales/ui.js";

/** Русские строки по коду; `tr()` зовётся только при показе (язык мог смениться). */
const WORDS = Object.freeze({
  ARENA_MOD_UNSIGNED: "Этот мод не подписан каталогом — правку его листов поставить нельзя",
  ARENA_MOD_SIGNATURE: "Подпись мода не сошлась с ключом каталога — правку его листов поставить нельзя",
  ARENA_MOD_VERSION: "В игре стоит другая версия мода — откройте мод арены заново",
  ARENA_MOD_NOT_INSTALLED: "Мод арены не поставлен — поставьте его и нажмите «Применить» ещё раз",
  ARENA_MOD_NAME: "В правке есть файл, которого нет в моде — правка не поставлена",
  ARENA_MOD_CONTAINER: "В правке есть файл не из контейнера мода — правка не поставлена",
  ARENA_MOD_EXTENSION: "У файла правки неподходящий тип — правка не поставлена",
  ARENA_MOD_DUPLICATE: "В правке файл повторяется — правка не поставлена",
  ARENA_MOD_TOO_LARGE: "Файл листа слишком большой для правки (не больше 16 МБ) — этот лист править нельзя",
  ARENA_MOD_NOT_RSC7: "Файл правки не похож на ресурс игры — правка не поставлена",
  ARENA_MOD_SOURCE: "Файл мода в игре отличается от каталожного — переустановите мод арены",
  ARENA_MOD_EMPTY: "Правок листов мода нет",
  ARENA_MOD_FORM: "Собранная правка не прошла проверку доверия — правка не поставлена",
  ARENA_MOD_CATALOG: "Каталог не отдал мод — проверьте вход и сеть и нажмите «Применить» ещё раз",
  ARENA_MOD_NOT_ARENA: "Этот мод не арена — правка листов доступна только для арен",
  ARENA_MOD_MANIFEST_SIZE: "Описание мода слишком большое — правку его листов поставить нельзя",
});

/** Коды, которые умеет переводить окно. */
export const ARENA_MOD_REFUSAL_CODES = Object.freeze(Object.keys(WORDS));

/** Слова отказа по коду на языке интерфейса; код не из списка — `""` (вызывающий покажет своё слово). */
export const arenaModRefusalText = (code) => (WORDS[code] ? tr(WORDS[code]) : "");

/** Слова отказа из ошибки главного процесса: код в `error.code` или в тексте («…: ARENA_MOD_NAME»). */
export function arenaModRefusalOf(error) {
  const code = ARENA_MOD_REFUSAL_CODES.find((item) => error?.code === item || String(error?.message || "").includes(item));
  return code ? arenaModRefusalText(code) : "";
}
