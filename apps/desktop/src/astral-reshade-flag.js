/* Astral ReShade — только alpha; подробно — astral-reshade-ipc.js. */
export const ASTRAL_RESHADE_ARGUMENT = "--astral-reshade-panel=1";

export function astralReshadeEnabled({
  channel,
  env = process.env,
  packaged,
} = {}) {
  const word = packaged ? "" : `${env.ASTRAL_RESHADE_PANEL ?? ""}`.trim();
  if (/^(on|1|true|yes)$/i.test(word)) return true;
  return !/^(off|0|false|no)$/i.test(word) && channel === "alpha";
}

let decided = false;

export function astralReshadeArguments(options) {
  decided = astralReshadeEnabled(options);
  return decided ? [ASTRAL_RESHADE_ARGUMENT] : [];
}

export const astralReshadeAllowed = () => decided;
