/*
 * Выключатель «Astral ReShade» (15.12.2026, слово владельца: только альфа). Под ключом раздела `reshade` на альфе стоит страница
 * «Astral ReShade», на остальных каналах — прежняя «ReShade · DLSS 5».
 *
 * Включён там, где так сказал мост настольного приложения: `window.modovik.astralReshade.enabled === true` — главный процесс отдаёт это
 * только на канале alpha (`apps/desktop/src/astral-reshade-flag.js`). Мост есть, а слова нет — выключено. Без моста (окно в браузере,
 * песочница и проверки) решает адрес `?qa-astral-reshade=1`, и только в разработке и сборке замера.
 *
 * Модуль лежит в стартовом куске окна (рейка, роутер): только выключатель и имя раздела, без зависимостей.
 *
 * Для тестов: какая страница стоит под ключом `reshade`, `desktop-lazy-pages.js` решает ОДИН раз — при загрузке своего модуля. Поэтому
 * `setAstralReshadeEnabled(true)` после импорта страницу уже не сменит: тест, которому нужна «Astral ReShade» в рейке или роутере, ставит
 * признак ДО импорта (`vi.resetModules()` и динамический `import()` модулей; либо `window.modovik = { astralReshade: { enabled: true } }`
 * в подготовке файла). Метку рейки (`reshadeNavName()`) признак меняет и позже — она читается при каждой отрисовке.
 */

/* Метка для тестов: true/false решают сразу, null отдаёт решение окружению. */
let forced = null;

export function setAstralReshadeEnabled(value) {
  forced = value === null ? null : Boolean(value);
}

function bridgeVerdict() {
  const bridge = globalThis.window?.modovik;
  if (!bridge) return undefined;
  return bridge.astralReshade?.enabled === true;
}

function addressFlag() {
  const env = import.meta.env;
  if (!(env?.DEV || env?.MODE === "perf")) return false;
  const search = globalThis.window?.location?.search || "";
  return new URLSearchParams(search).get("qa-astral-reshade") === "1";
}

export function astralReshadeEnabled() {
  return forced ?? bridgeVerdict() ?? addressFlag();
}

/* Имя раздела `reshade` на рейке: собственное имя, у всех языков одинаковое. Прежняя вкладка — «ReShade» (в подсказке рейки — длинное «ReShade и DLSS 5»,
   его переводит `tr`), на альфе — «Astral ReShade» и в рейке, и в подсказке. */
export function reshadeNavName(long = false) {
  if (astralReshadeEnabled()) return "Astral ReShade";
  return long ? "ReShade и DLSS 5" : "ReShade";
}
