import fs from "node:fs/promises";
import path from "node:path";
import { appLog } from "./app-log.js";
import { majesticSettingsFile, seedSettingsFile } from "./majestic-profile.js";
import {
  MAJESTIC_SETTINGS_REFUSED,
  atomicReplace,
  inspectSettingsXml,
  installOne,
  resetOne,
  stateFile,
  uninstallOne,
} from "./settings-package.js";

/*
 * Профиль Majestic (слово владельца 04.12.2026): клиент Majestic читает
 * `settings.xml` из своей папки (`majestic-profile.js`), поэтому пакет
 * настроек ложится в оба места — в «Документы» и туда. У второго места свои
 * слои и свой исходник (`<stateDir>/majestic`): снятие и сброс возвращают
 * каждому файлу его «как было».
 *
 * «Установлено» — правда в обоих местах или ни в одном: профиль Majestic не
 * принял запись — «Документы» и их слои возвращаются как были, человек видит
 * отказ. Файл, которого в одном из мест ещё нет, сначала получает копию
 * настроек из другого: компьютер и видеокарта те же.
 */
const MAJESTIC_STATE = "majestic";
export async function majesticMirror(settingsPath, stateDir) {
  if (!settingsPath || !stateDir) return null;
  const file = await majesticSettingsFile(settingsPath).catch(() => null);
  if (!file) return null;
  return {
    settingsPath: file,
    stateDir: path.join(path.resolve(stateDir), MAJESTIC_STATE),
  };
}

const readOrNull = (file, encoding) =>
  fs.readFile(file, encoding).catch(() => null);

export async function installSettingsPackage(input) {
  const mirror = await majesticMirror(input.settingsPath, input.stateDir);
  if (!mirror) return installOne(input);
  /* Играли только через Majestic — в «Документах» файла нет: первым туда идёт копия из профиля Majestic. */
  const mirrorBytes = await readOrNull(mirror.settingsPath);
  if (mirrorBytes) {
    let usable = true;
    try {
      inspectSettingsXml(mirrorBytes.toString("utf8"));
    } catch {
      usable = false;
    }
    if (usable) await seedSettingsFile(input.settingsPath, mirrorBytes);
  }
  const before = {
    bytes: await readOrNull(input.settingsPath),
    state: await readOrNull(stateFile(input.stateDir), "utf8"),
  };
  const result = await installOne(input);
  try {
    await seedSettingsFile(mirror.settingsPath, before.bytes);
    await installOne({
      ...input,
      ...mirror,
      assertRuntimeSafety: null,
      mirror: { fallbackXml: await fs.readFile(input.settingsPath, "utf8") },
    });
  } catch (cause) {
    if (before.bytes)
      await atomicReplace(input.settingsPath, before.bytes).catch(() => {});
    if (before.state === null)
      await fs.rm(stateFile(input.stateDir), { force: true }).catch(() => {});
    else
      await atomicReplace(stateFile(input.stateDir), before.state).catch(
        () => {},
      );
    /* Причина — в журнал приложения: в окне отказ один, словами, на языке человека. */
    try {
      appLog.record({
        level: "warn",
        source: "install",
        message: `Профиль Majestic не принял settings.xml: ${String(cause?.message || cause)}`,
      });
    } catch {
      /* журнал не обязателен для отказа */
    }
    throw new Error(MAJESTIC_SETTINGS_REFUSED, { cause });
  }
  return { ...result, alsoWritten: [MAJESTIC_STATE] };
}

/*
 * Снятие и сброс: сначала «Документы», затем профиль Majestic. Сбой второго
 * места после удачного первого — отказ словами: слой в «Документах» уже снят,
 * а повтор той же кнопкой доснимет профиль Majestic (ответ берётся от него).
 */
export async function uninstallSettingsPackage(input) {
  const result = await uninstallOne(input);
  const mirror = await majesticMirror(input.settingsPath, input.stateDir);
  if (!mirror) return result;
  const mirrored = await uninstallOne({ ...input, ...mirror, mirror: true });
  return result || mirrored;
}

export async function resetSettingsTarget(input) {
  const result = await resetOne(input);
  const mirror = await majesticMirror(input.settingsPath, input.stateDir);
  if (!mirror) return result;
  const mirrored = await resetOne({
    ...input,
    ...mirror,
    assertRuntimeSafety: null,
    mirror: true,
  });
  return result || mirrored;
}
