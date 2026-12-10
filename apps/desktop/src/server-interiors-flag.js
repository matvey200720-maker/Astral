/*
 * Выключатель раздела «Интерьеры серверов» (мастерская: три плитки проектов → полка интерьеров → редактор).
 * Слово владельца 27.11.2026: функция жила только в «Astral Alpha» и в программе команды (dev). Слово владельца 05.12.2026: интерьеры серверов
 * идут в release — канал `release` включён; в beta и вне канала (main) её по-прежнему нет.
 *
 * Решение принимается один раз при создании окна (`main.js`): от него зависят и мост окна (`preload.cjs` по аргументу), и ответы главного
 * процесса. `ASTRAL_SERVER_INTERIORS=on|off` решает сразу (проверки и разработка); любое другое значение ничего не меняет.
 * Сборка программы команды (dev) сейчас называется в коде `alpha` — отдельное имя `dev` здесь запас на случай, когда
 * `readOwnBranch` научится его отдавать.
 */

const SWITCH_ON = new Set(["on", "1", "true", "yes"]);
const SWITCH_OFF = new Set(["off", "0", "false", "no"]);
const CHANNELS_ON = new Set(["alpha", "dev", "release"]);

/** Аргумент окна, по которому `preload.cjs` открывает мост. */
export const SERVER_INTERIORS_ARGUMENT = "--astral-server-interiors=1";

export function serverInteriorsEnabled({
  channel = null,
  env = process.env,
  packaged = false,
} = {}) {
  /* В собранном приложении слово среды не читается: раздел включает только канал (alpha, dev и release). */
  const word = packaged
    ? ""
    : String(env.ASTRAL_SERVER_INTERIORS ?? "")
        .trim()
        .toLowerCase();
  if (SWITCH_ON.has(word)) return true;
  if (SWITCH_OFF.has(word)) return false;
  return CHANNELS_ON.has(channel);
}

let decided = false;

/** Аргументы окна этого запуска; заодно запоминает решение для главного процесса. */
export function serverInteriorsArguments(options) {
  decided = serverInteriorsEnabled(options);
  return decided ? [SERVER_INTERIORS_ARGUMENT] : [];
}

/** Что решил `serverInteriorsArguments`; до окна — выключено. */
export const serverInteriorsAllowed = () => decided;
