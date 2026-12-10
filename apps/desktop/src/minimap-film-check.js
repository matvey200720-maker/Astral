/*
 * Проверка фильма мини-карты при запуске (подробно о порче и починке — `minimap-film-repair.js`).
 *
 * Отдельный модуль ради главного потока: окно спрашивает через 20 с после старта (`minimap-film-check.js` окна), и обычный ответ —
 * «исправен» из отметки, пока архив тот же. Этот путь не грузит ни починку, ни сборщик и редактор мини-карты: прежде первый вопрос
 * тянул их статически, ~190 модулей разом, и главный процесс стоял ~1 с у каждого с Legacy-игрой (замер 30.11.2026). Признак порчи
 * (`minimap-film-damage.js`) грузится, только когда фильм приходится читать (отметки нет или архив сменился).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { appLog } from "./app-log.js";
import { requireGameRoot, UPDATE_ARCHIVE } from "./game-scaleform-base.js";
import { trimmedGamePart } from "./game-trimmed.js";
import { MINIMAP_GFX_ENTRY, readLiveGameFile } from "./minimap-live-file.js";

const MARK_FILE = "minimap-film-check.json";
const MARK_SCHEMA = 1;
/* Сколько раз пробовать на одном и том же архиве: сбой может быть разовым (занятый файл, мало места), но чинить при каждом
   запуске то, что не чинится, нельзя. Архив сменился — считается заново. */
export const MINIMAP_FILM_MAX_ATTEMPTS = 2;

const sameRoot = (left, right) =>
  Boolean(left && right) && path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase();
export const liveArchive = (gameRoot) => path.join(gameRoot, "update", "update.rpf");

const defaultTools = () => ({
  readGameFile: readLiveGameFile,
  log: (entry) => appLog.record({ source: "install", ...entry }),
});

export async function stampOf(file) {
  const info = await fs.stat(file).catch(() => null);
  return info?.isFile() ? { size: info.size, mtimeMs: Math.round(info.mtimeMs) } : null;
}

export async function readMark(stateDir) {
  try {
    const mark = JSON.parse(await fs.readFile(path.join(stateDir, MARK_FILE), "utf8"));
    return mark?.schema === MARK_SCHEMA ? mark : null;
  } catch {
    return null;
  }
}

export async function writeMark(stateDir, mark) {
  const file = path.join(stateDir, MARK_FILE);
  const stage = `${file}.${process.pid}.stage`;
  await fs.mkdir(stateDir, { recursive: true });
  await fs.writeFile(stage, `${JSON.stringify({ schema: MARK_SCHEMA, ...mark }, null, 2)}\n`);
  await fs.rename(stage, file);
}

export const markFits = (mark, gameRoot, stamp) =>
  Boolean(mark && stamp) &&
  sameRoot(mark.gameRoot, gameRoot) &&
  mark.archive?.size === stamp.size &&
  mark.archive?.mtimeMs === stamp.mtimeMs;

export async function readLiveFilm({ gameRoot, stateDir, readGameFile }) {
  const directory = path.join(stateDir, "minimap-patches", `film-check-${randomUUID()}`);
  await fs.mkdir(directory, { recursive: true });
  try {
    return await readGameFile({
      gameRoot,
      archive: UPDATE_ARCHIVE,
      entry: MINIMAP_GFX_ENTRY,
      output: path.join(directory, "live.gfx"),
    });
  } finally {
    await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}

const sceneText = (damage) =>
  `сцена ${damage.scene.width}×${damage.scene.height}, сдвиг ${damage.shift.x}/${damage.shift.y}`;

/**
 * Что с фильмом мини-карты в живом архиве. Ничего не пишет в игру.
 *
 * @returns {Promise<{state: "sound"|"damaged"|"deferred"|"unknown"|"gave-up", damage?: object, reason?: string}>}
 *   `deferred` — фильм испорчен, но игра запущена: до следующего запуска; `unknown` — не прочитался, решать не о чем;
 *   `gave-up` — на этом архиве починка уже не вышла положенное число раз. `unknown` с причиной `trimmed` — в update.rpf нет
 *   мини-карты вовсе (урезанная сборка игры): чинить нечего, и пока архив тот же, проверка его не читает.
 */
export async function checkMinimapFilm(input, stateDir, { assertRuntimeSafety, ...overrides } = {}) {
  const gameRoot = requireGameRoot(input);
  const tools = { ...defaultTools(), ...overrides };
  const stamp = await stampOf(liveArchive(gameRoot));
  if (!stamp) return { state: "unknown", reason: "no-archive" };
  const mark = await readMark(stateDir);
  if (markFits(mark, gameRoot, stamp)) {
    if (mark.state === "sound") return { state: "sound", remembered: true };
    if (mark.state === "trimmed") return { state: "unknown", reason: "trimmed", remembered: true };
    if (mark.state === "failed" && mark.attempts >= MINIMAP_FILM_MAX_ATTEMPTS)
      return { state: "gave-up", reason: mark.reason || "" };
  }
  let film;
  try {
    film = await readLiveFilm({ gameRoot, stateDir, readGameFile: tools.readGameFile });
  } catch (error) {
    /* Урезанная сборка игры (журнал тестера 27.11.2026: `[error]` «RPF directory not found: scaleform_minimap.rpf» на каждом
       запуске): мини-карты в update.rpf нет — одно предупреждение и отметка на этот архив; вернут оригинал — архив сменится. */
    const part = trimmedGamePart(error);
    if (part) {
      await writeMark(stateDir, { gameRoot, archive: stamp, state: "trimmed", part, at: new Date().toISOString() });
      tools.log({
        level: "warn",
        message: `Фильм мини-карты: в update.rpf игры нет папки ${part} — файлы игры заменены урезанной сборкой; проверять нечего, пока архив тот же.`,
      });
      return { state: "unknown", reason: "trimmed" };
    }
    /* Нет ключей или помощника, чужой архив: ничего не утверждаем и в отметку не пишем. */
    return { state: "unknown", reason: String(error?.message || error).slice(0, 200) };
  }
  const { minimapFilmDamage } = await import("./minimap-film-damage.js");
  const damage = minimapFilmDamage(film);
  if (!damage) {
    await writeMark(stateDir, { gameRoot, archive: stamp, state: "sound", at: new Date().toISOString() });
    return { state: "sound" };
  }
  if (assertRuntimeSafety) {
    try {
      await assertRuntimeSafety(gameRoot);
    } catch (error) {
      tools.log({
        level: "info",
        message: `Фильм мини-карты испорчен (${sceneText(damage)}), починка отложена: ${String(error?.message || error).slice(0, 160)}`,
      });
      return { state: "deferred", damage };
    }
  }
  const { MINIMAP_SCENE } = await import("@modovik/minimap-contract");
  tools.log({ level: "warn", message: `Фильм мини-карты испорчен: ${sceneText(damage)}, штатная сцена ${MINIMAP_SCENE.width}×${MINIMAP_SCENE.height}. Чиним.` });
  return { state: "damaged", damage };
}
