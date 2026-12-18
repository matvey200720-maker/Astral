/*
 * Выключатель вкладки «Интерьеры магазинов» (мастерская, редактор `shops`): плитка и редактор есть только на
 * канале `alpha` (слово владельца 15.12.2026: «только альфа»; в beta и release вкладка остаётся спрятанной,
 * `apps/web/src/features/workshop/hidden-editors.js`). `ASTRAL_SHOPS_TAB=1` включает её на любом канале
 * (для разработки), `off` выключает; в собранном приложении слово среды не читается. Решение — один раз при
 * создании окна (`main.js`): по нему открывается мост окна (`preload.cjs`, `window.modovik.shopsTabEnabled`).
 */

const ON = new Set(["1", "on", "true", "yes"]);
const OFF = new Set(["0", "off", "false", "no"]);
const CHANNELS_ON = new Set(["alpha"]);

/** Аргумент окна, по которому `preload.cjs` открывает мост. */
export const SHOPS_TAB_ARGUMENT = "--astral-shops-tab=1";

export function shopsTabShown({
  channel = null,
  env = process.env,
  packaged = false,
} = {}) {
  const word = packaged
    ? ""
    : String(env?.ASTRAL_SHOPS_TAB ?? "")
        .trim()
        .toLowerCase();
  if (ON.has(word)) return true;
  if (OFF.has(word)) return false;
  return CHANNELS_ON.has(channel);
}

let decision = { allowed: false, channel: null };

/** Аргументы окна этого запуска; заодно запоминает решение для главного процесса. */
export function shopsTabArguments({
  channel = null,
  env = process.env,
  packaged = false,
} = {}) {
  decision = { allowed: shopsTabShown({ channel, env, packaged }), channel };
  return decision.allowed ? [SHOPS_TAB_ARGUMENT] : [];
}

/** Что решил `shopsTabArguments`; до окна — выключено. */
export const shopsTabDecision = () => decision;
