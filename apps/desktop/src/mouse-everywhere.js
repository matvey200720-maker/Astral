import path from "node:path";
import { latestProfileFile } from "./game-screen.js";
import { majesticSettingsFile } from "./majestic-profile.js";
import { applyMouseSettings, readMouseSettings, restoreMouseSettings } from "./mouse-settings.js";

/*
 * Профиль Majestic (слово владельца 04.12.2026): клиент Majestic держит профиль игры в своей папке
 * (`majestic-profile.js`). Если там есть `Profiles\<профиль>\pc_settings.bin`, мышь пишется в оба профиля, и у
 * каждого своё «как было» (`<stateDir>/majestic`). Нет там профиля — всё идёт прежним путём, с прежними отказами.
 * Сбой второго профиля запись в «Документы» не отменяет: он в ответе (`majestic.applied === false`).
 */
const MAJESTIC_STATE = "majestic";
const failureText = (error) => String(error?.message || error);

async function majesticMouseTarget(settingsFile, stateDir) {
  if (!settingsFile || !stateDir) return null;
  const file = await majesticSettingsFile(settingsFile).catch(() => null);
  if (!file || !(await latestProfileFile(file))) return null;
  return { settingsFile: file, stateDir: path.join(path.resolve(stateDir), MAJESTIC_STATE) };
}

/** Чтение: профиль «Документов», а если его нет — профиль Majestic. */
export async function readMouseEverywhere(settingsFile, stateDir) {
  const read = await readMouseSettings(settingsFile, stateDir);
  if (read.found) return read;
  const majestic = await majesticMouseTarget(settingsFile, stateDir);
  return majestic ? readMouseSettings(majestic.settingsFile, majestic.stateDir) : read;
}

/** Запись: в профиль «Документов» и в профиль Majestic, какие есть. */
export async function applyMouseEverywhere(input, settingsFile, stateDir) {
  const majestic = await majesticMouseTarget(settingsFile, stateDir);
  if (!majestic) return applyMouseSettings(input, settingsFile, stateDir);
  if (!(await latestProfileFile(settingsFile)))
    return { ...(await applyMouseSettings(input, majestic.settingsFile, majestic.stateDir)), majestic: { applied: true } };
  const result = await applyMouseSettings(input, settingsFile, stateDir);
  try {
    await applyMouseSettings(input, majestic.settingsFile, majestic.stateDir);
    return { ...result, majestic: { applied: true } };
  } catch (error) {
    return { ...result, majestic: { applied: false, message: failureText(error) } };
  }
}

/** «Как было»: в каждом профиле, где Astral менял мышь. */
export async function restoreMouseEverywhere(settingsFile, stateDir) {
  const majestic = await majesticMouseTarget(settingsFile, stateDir);
  const majesticSaved = majestic ? (await readMouseSettings(majestic.settingsFile, majestic.stateDir)).canRestore : false;
  if (!majesticSaved) return restoreMouseSettings(settingsFile, stateDir);
  const primarySaved = (await readMouseSettings(settingsFile, stateDir)).canRestore;
  if (!primarySaved)
    return { ...(await restoreMouseSettings(majestic.settingsFile, majestic.stateDir)), majestic: { restored: true } };
  const result = await restoreMouseSettings(settingsFile, stateDir);
  try {
    await restoreMouseSettings(majestic.settingsFile, majestic.stateDir);
    return { ...result, majestic: { restored: true } };
  } catch (error) {
    return { ...result, majestic: { restored: false, message: failureText(error) } };
  }
}
