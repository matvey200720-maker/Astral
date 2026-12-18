/*
 * Выключатель редактора «NPC» (13.12.2026): сначала только Astral Alpha и dev; в тот же день слово владельца — «выпускай
 * NPC-шек, чтобы люди могли уже тестить»: alpha, beta, release и dev. Вне известного канала выключен. Решение принимается один раз при создании окна (`main.js`): от него зависят
 * и мост окна (`preload.cjs` по аргументу), и отказы каналов в главном процессе. `ASTRAL_NPC=on|off` решает сразу (проверки и
 * разработка); в собранном приложении слово среды не читается.
 */

const SWITCH_ON = new Set(["on", "1", "true", "yes"]);
const SWITCH_OFF = new Set(["off", "0", "false", "no"]);
const CHANNELS_ON = new Set(["alpha", "beta", "release", "dev"]);

/** Аргумент окна, по которому `preload.cjs` открывает мост. */
export const NPC_ARGUMENT = "--astral-npc=1";

export function npcEnabled({
  channel = null,
  env = process.env,
  packaged = false,
} = {}) {
  const word = packaged
    ? ""
    : String(env.ASTRAL_NPC ?? "")
        .trim()
        .toLowerCase();
  if (SWITCH_ON.has(word)) return true;
  if (SWITCH_OFF.has(word)) return false;
  return CHANNELS_ON.has(channel);
}

/**
 * «Своя модель» (14.12.2026): GLB игрока подгоняется под штатного педа и ставится в игру заплаткой. С 17.12.2026 (слово
 * владельца) — часть редактора NPC и включена на тех же каналах, что он: отдельного выключателя (`ASTRAL_NPC_OWN`) нет. Мост
 * окна по-прежнему открывается отдельным аргументом, чтобы окно без редактора не получало каналов «Своей модели».
 */
export const NPC_OWN_ARGUMENT = "--astral-npc-own=1";

export const npcOwnEnabled = (options) => npcEnabled(options);

let decided = false;

/** Аргументы окна этого запуска; заодно запоминает решение для главного процесса. */
export function npcArguments(options) {
  decided = npcEnabled(options);
  return decided ? [NPC_ARGUMENT, NPC_OWN_ARGUMENT] : [];
}

/** Что решил `npcArguments`; до окна — выключено. */
export const npcAllowed = () => decided;

/** «Своя модель» этого запуска — вместе с редактором; до окна — выключено. */
export const npcOwnAllowed = () => decided;
