/*
 * Выключатель нового вида мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026: «вынеси его в код, вынеси в альфу… я потещу
 * и дам кол, что мы делаем с релизом»). Один на всю мастерскую. С выпуска 1.0.32 вид идёт во все каналы (слово владельца 11.12.2026:
 * «по дизайну… выкатываю его тоже в релиз», склейка вещей — вместе с ним).
 *
 * Включён на каналах `alpha`, `beta` и `release` (и `dev`, когда `readOwnBranch` научится его отдавать). Вне канала (main, окно без
 * ветки) — прежняя мастерская. Решение принимается один раз при создании окна (`main.js`): мост окна (`preload.cjs`) открывается по аргументу.
 * `ASTRAL_WORKSHOP_V1=on|off` решает сразу, но только в несобранном приложении (проверки и разработка).
 */

const SWITCH_ON = new Set(["on", "1", "true", "yes"]);
const SWITCH_OFF = new Set(["off", "0", "false", "no"]);
const CHANNELS_ON = new Set(["alpha", "beta", "release", "dev"]);

/** Аргумент окна, по которому `preload.cjs` открывает мост. */
export const WORKSHOP_V1_ARGUMENT = "--astral-workshop-v1=1";

export function workshopV1Enabled({
  channel = null,
  env = process.env,
  packaged = false,
} = {}) {
  /* В собранном приложении слово среды не читается: новый вид включает только канал. */
  const word = packaged
    ? ""
    : String(env.ASTRAL_WORKSHOP_V1 ?? "")
        .trim()
        .toLowerCase();
  if (SWITCH_ON.has(word)) return true;
  if (SWITCH_OFF.has(word)) return false;
  return CHANNELS_ON.has(channel);
}

let decided = false;

/** Аргументы окна этого запуска; заодно запоминает решение для главного процесса. */
export function workshopV1Arguments(options) {
  decided = workshopV1Enabled(options);
  return decided ? [WORKSHOP_V1_ARGUMENT] : [];
}

/** Что решил `workshopV1Arguments`: каналы, открытые только мастерской V1 (склейка вещей), без него отказывают. До окна — выключено. */
export const workshopV1Allowed = () => decided;
