/*
 * Какие запущенные процессы GTA V мешают писать в эту игру (26.11.2026, слово владельца: «открытая Enhanced не должна мешать
 * ставить моды в Legacy»; журнал игрока 1.0.10: у него стоят обе, запущена только Enhanced, а «Подготовить GTA» и установка
 * из каталога отвечали «Закройте GTA V… GTA5_Enhanced.exe»).
 *
 * Проверка «закройте игру» с 10.08 искала любую GTA. Но Astral пишет в папку одного издания, и держит её файлы только процесс
 * того же издания: Legacy — `GTA5.exe` и заглушка BattlEye `GTA5_BE.exe`, Enhanced — `GTA5_Enhanced.exe` и `GTA5_Enhanced_BE.exe`.
 * Издание цели узнать нельзя (нет `game`, нет `edition` и `executable`, они спорят) — как прежде, мешает любая GTA: в сомнении
 * безопаснее отказать. Правило одно на все проверки записи (`install-safety.js`, `legacy-runtime-guard.js`).
 *
 * Путь процесса (`game-process-facts.js`) — только добавка: процесс из папки цели мешает, даже если имя неожиданное. Узнать
 * издание по пути нельзя: на RAGE MP игра запускается из `…\RageMP\GTA5.exe`, а держит файлы обычной папки, поэтому путь
 * вне папки цели ничего не разрешает — разрешает только имя другого издания.
 */

import path from "node:path";

import { runningProcesses } from "./game-processes.js";

export const LEGACY_GAME_PROCESSES = Object.freeze(["GTA5.exe", "GTA5_BE.exe"]);
export const ENHANCED_GAME_PROCESSES = Object.freeze(["GTA5_Enhanced.exe", "GTA5_Enhanced_BE.exe"]);
export const ANY_GAME_PROCESSES = Object.freeze([...LEGACY_GAME_PROCESSES, ...ENHANCED_GAME_PROCESSES]);

/** «Игра любого издания»: для записи, которая трогает файлы обоих изданий сразу (графика — `settings.xml` Legacy и Enhanced, `game-settings-ipc.js`). */
export const ANY_EDITION_GAME = Object.freeze({});

const lower = (value) => String(value ?? "").toLowerCase();
const leaf = (value) => lower(path.win32.basename(String(value ?? "")));

/* Издание по имени исполняемого файла игры (`game-discovery`: у Legacy это `GTA5.exe` или `PlayGTAV.exe`). */
function editionOfExecutable(executable) {
  const name = leaf(executable);
  if (name === "gta5_enhanced.exe") return "Enhanced";
  if (name === "gta5.exe" || name === "playgtav.exe") return "Legacy";
  return null;
}

/** Издание целевой игры: `"Legacy"`, `"Enhanced"` или `null` (неизвестно, или поле `edition` и `executable` спорят). */
export function gameEditionOf(game) {
  const declared = lower(game?.edition);
  const declaredEdition = declared === "legacy" ? "Legacy" : declared === "enhanced" ? "Enhanced" : null;
  const fromExecutable = editionOfExecutable(game?.executable);
  if (declaredEdition && fromExecutable && declaredEdition !== fromExecutable) return null;
  return declaredEdition || fromExecutable;
}

/** Имена процессов, которые держат файлы этой игры: её издания (с заглушкой BattlEye) и её `executable`; издание неизвестно — все. */
export function blockingProcessNames(game) {
  const edition = gameEditionOf(game);
  const own = edition === "Legacy" ? LEGACY_GAME_PROCESSES : edition === "Enhanced" ? ENHANCED_GAME_PROCESSES : ANY_GAME_PROCESSES;
  return [...new Set([...(game?.executable ? [String(game.executable)] : []), ...own])];
}

const insideFolder = (file, folder) => {
  if (!file || !folder) return false;
  const relative = path.win32.relative(path.win32.resolve(String(folder)), path.win32.resolve(String(file)));
  return relative !== "" && !relative.startsWith("..") && !path.win32.isAbsolute(relative);
};

/** Мешает ли найденный процесс `{ name, pid, path? }` записи в эту игру. */
export function blocksGame(game, row) {
  const name = lower(row?.name);
  if (blockingProcessNames(game).some((item) => lower(item) === name)) return true;
  return insideFolder(row?.path, game?.path) && ANY_GAME_PROCESSES.some((item) => lower(item) === name);
}

/**
 * Процессы игры, которые сейчас мешают писать в эту игру: `[{ name, pid }]`. Спрашивает все имена GTA (не только издания цели),
 * чтобы путь, если он есть у строки, мог добавить процесс; отказ спросить — исключение, решает вызывающий (`options.run` — подставной запуск).
 */
export async function blockingGameProcesses(game, options = {}) {
  const asked = [...new Set([...(game?.executable ? [String(game.executable)] : []), ...ANY_GAME_PROCESSES])];
  const rows = await runningProcesses(asked, options);
  return rows.filter((row) => blocksGame(game, row));
}
