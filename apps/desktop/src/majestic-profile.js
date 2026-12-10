/*
 * Профиль игры у Majestic (слово владельца 04.12.2026).
 *
 * Клиент Majestic держит настройки GTA V не в «Документах», а у себя:
 * `%APPDATA%\majestic-launcher\Multiplayer\profile`, и `settings.xml` игра
 * читает оттуда. Всё, что Astral пишет в
 * `Документы\Rockstar Games\GTA V\settings.xml`, должно лечь и туда: иначе на
 * Majestic человек изменений не увидит.
 *
 * Пишем, только когда папку `profile` создал сам Majestic. У прежнего клиента
 * её нет — он читает «Документы», а своя папка там могла бы сбить перенос
 * профиля при его обновлении. Файла в папке ещё нет — кладём копию настроек
 * из «Документов» (то же железо), как человек положил бы руками.
 *
 * Заслон: в настоящую папку Majestic не пишет ни тест (`NODE_TEST_CONTEXT`),
 * ни запуск, у которого сам `settings.xml` лежит во временной папке или в
 * песочнице (`launcherPathBlock`) — как с путём лаунчера 13.11.2026. Стенд
 * подменяет папку через `ASTRAL_QA_LAUNCHERS`, тесты — через свой `APPDATA`.
 */

import fs from "node:fs/promises";
import path from "node:path";
import {
  launcherPathBlock,
  majesticFolder,
  majesticIsReal,
} from "./launcher-game-paths.js";

export const MAJESTIC_PROFILE_PATH = Object.freeze(["Multiplayer", "profile"]);

const isDirectory = (folder) =>
  fs.stat(folder).then(
    (stat) => stat.isDirectory(),
    () => false,
  );

const isFile = (file) =>
  fs.stat(file).then(
    (stat) => stat.isFile(),
    () => false,
  );

const samePath = (left, right) =>
  path.resolve(String(left)).toLowerCase() ===
  path.resolve(String(right)).toLowerCase();

/**
 * Папка профиля игры у Majestic или `null`: Majestic нет, клиент прежний
 * (папки `profile` нет), либо пишущий — тест или песочница.
 * `primaryFile` — `settings.xml` из «Документов», рядом с которым идёт запись.
 */
export async function majesticProfileFolder(primaryFile, env = process.env) {
  const folder = path.join(majesticFolder(env), ...MAJESTIC_PROFILE_PATH);
  if (!(await isDirectory(folder))) return null;
  if (majesticIsReal(env)) {
    if (process.env.NODE_TEST_CONTEXT) return null;
    if (!primaryFile) return null;
    const block = await launcherPathBlock(path.dirname(primaryFile), {
      requireGame: false,
      env,
    });
    if (block) return null;
  }
  return folder;
}

/** `settings.xml` профиля Majestic для записи рядом с файлом «Документов» — или `null`. */
export async function majesticSettingsFile(primaryFile, env = process.env) {
  const folder = await majesticProfileFolder(primaryFile, env);
  if (!folder) return null;
  const file = path.join(folder, "settings.xml");
  return primaryFile && samePath(file, primaryFile) ? null : file;
}

/**
 * Файла нет — кладём эти байты (настройки из второго места, того же
 * компьютера). Есть — не трогаем. Ответ: появился ли файл этой записью.
 */
export async function seedSettingsFile(file, bytes) {
  if (!file || !bytes?.length || (await isFile(file))) return false;
  await fs.mkdir(path.dirname(file), { recursive: true });
  try {
    await fs.writeFile(file, bytes, { flag: "wx" });
  } catch (error) {
    if (error?.code === "EEXIST") return false;
    throw error;
  }
  return true;
}
