import { readRepairMarks } from "@modovik/install-engine/rockstar-mode/mode-files.js";
import { modeLogFile } from "@modovik/install-engine/rockstar-mode/log.js";
import { imageFolderSync } from "@modovik/install-engine/rockstar-mode/store.js";
import {
  inspectSwap,
  UPDATE_RPF,
} from "@modovik/install-engine/rockstar-swap.js";
import { readTail } from "./app-log-sources.js";
import { swapRelsOf } from "./rockstar-mode/originals.js";
import {
  enabledRoots,
  readDeliverySettings,
} from "./rockstar-mode/settings.js";

/*
 * Режим Rockstar Games Launcher в выгрузке «Настройки → Логи» (28.11.2026).
 *
 * Разбор жалобы упёрся в то, что в `astral-log-*.txt` не было ни состояния режима, ни его журнала. Два источника выгрузки:
 *
 * - «состояние» — включён ли режим, способ, кто следит (агент или окно), по каждому архиву под подменой — фаза (`parked` / `live` / `off`),
 *   метка «чужой» (игра обновилась, перекачка), размер и время файлов «оригинал», «моды» и живого файла в игре;
 * - «журнал» — последние записи `rockstar-mode.log` как есть, строками JSON: человеческие фразы делает словарь окна
 *   (`components/desktop/settings/rockstar-mode-copy.js`), в главный процесс он не переносится.
 *
 * Только чтение. Сбой чтения — строка «не удалось прочитать: причина», выгрузка не падает. Пути вычищает общий слой выгрузки.
 */

export const MODE_LOG_RECORDS = 200;
const MODE_LOG_BYTES = 192 * 1024;
const MAX_LINE = 2000;

const reasonOf = (failure) =>
  failure && failure.message ? failure.message : String(failure);
const unreadable = (failure) => `не удалось прочитать: ${reasonOf(failure)}`;

const stampOf = (ms) =>
  Number.isFinite(ms) ? new Date(ms).toISOString() : "время неизвестно";
const fileLine = (label, stat) =>
  stat
    ? `${label}: ${stat.size} байт, изменён ${stampOf(stat.mtimeMs)}`
    : `${label}: нет`;

/** Кто следит за игрой: фоновый агент (если способ его требует и он отвечает) или окно. */
function watcherOf(method, agent) {
  if (!/^agent/.test(String(method || ""))) return "окно (способ без агента)";
  if (!agent) return "агент (состояние неизвестно)";
  return agent.alive
    ? `агент (жив, pid ${agent.pid ?? "?"})`
    : "агент не отвечает — следит окно";
}

async function archiveLines(gameRoot, rel, folder, marks, inspect) {
  const lines = [];
  try {
    const state = await inspect(gameRoot, rel);
    const mark =
      marks?.files?.[rel] || marks?.files?.[String(rel).toLowerCase()] || null;
    lines.push(
      `  ${rel}: фаза ${state.phase}${mark ? `, метка «чужой»: ${mark.reason} (${mark.at || "время неизвестно"})` : ", метки «чужой» нет"}`,
    );
    lines.push(`    ${fileLine("в игре", state.live)}`);
    lines.push(`    ${fileLine("оригинал", state.original)}`);
    lines.push(`    ${fileLine("моды", state.mods)}`);
  } catch (failure) {
    lines.push(`  ${rel}: ${unreadable(failure)}`);
  }
  return lines;
}

/**
 * Текст состояния режима по всем играм, у которых он включён.
 *
 * @param {{ stateDir: () => Promise<string>, agentState?: () => Promise<object|null>, deps?: object }} options
 */
export async function describeRockstarMode({
  stateDir,
  agentState = async () => null,
  deps = {},
}) {
  const read = deps.readSettings || readDeliverySettings;
  const inspect = deps.inspectSwap || inspectSwap;
  const rels = deps.swapRels || swapRelsOf;
  const readMarks = deps.readMarks || readRepairMarks;
  const folderOf = deps.imageFolder || imageFolderSync;
  let dir;
  let roots;
  try {
    dir = await stateDir();
    roots = enabledRoots(await read(dir));
  } catch (failure) {
    return unreadable(failure);
  }
  if (!roots.length) return "Режим выключен: ни у одной игры он не включён.";
  const agent = await agentState().catch(() => null);
  const lines = [`Режим включён у игр: ${roots.length}.`];
  for (const root of roots) {
    lines.push(
      "",
      `Игра ${root.gameRoot} · способ ${root.method} · платформа ${root.platform}${root.since ? ` · с ${root.since}` : ""}`,
    );
    lines.push(`  следит: ${watcherOf(root.method, agent)}`);
    let folder = "";
    try {
      folder = folderOf(root.gameRoot);
      lines.push(`  образ: ${folder}`);
    } catch (failure) {
      lines.push(`  образ: ${unreadable(failure)}`);
    }
    let marks = null;
    try {
      marks = folder ? await readMarks(folder) : null;
    } catch (failure) {
      lines.push(`  метки «чужой»: ${unreadable(failure)}`);
    }
    let list = [UPDATE_RPF];
    try {
      list = await rels(dir, root.gameRoot);
    } catch (failure) {
      lines.push(`  список архивов: ${unreadable(failure)}`);
    }
    for (const rel of list)
      lines.push(
        ...(await archiveLines(root.gameRoot, rel, folder, marks, inspect)),
      );
  }
  return lines.join("\n");
}

/** Последние записи журнала режима, как они лежат в файле (JSON по строке; битая строка остаётся как есть). */
export async function readModeLogLines({
  file = modeLogFile(),
  records = MODE_LOG_RECORDS,
  read = readTail,
} = {}) {
  try {
    const text = await read(file, { bytes: MODE_LOG_BYTES });
    const lines = String(text || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(-records)
      .map((line) =>
        line.length > MAX_LINE ? `${line.slice(0, MAX_LINE)}…` : line,
      );
    return lines.length ? lines.join("\n") : "журнала режима нет или он пуст";
  } catch (failure) {
    return unreadable(failure);
  }
}

/** Источник выгрузки с журналом режима (не зависит от окна: файл общий у агента и окна). */
export const rockstarModeLogSource = (options = {}) => ({
  id: "rockstar-mode-log",
  label: "Режим Rockstar Games Launcher — журнал (последние записи, JSON)",
  read: () => readModeLogLines(options),
});

/** Источник выгрузки с состоянием режима: фазы подмены, метки «чужой», размеры файлов. */
export const rockstarModeStateSource = (options) => ({
  id: "rockstar-mode-state",
  label: "Режим Rockstar Games Launcher — состояние",
  read: () => describeRockstarMode(options),
});
