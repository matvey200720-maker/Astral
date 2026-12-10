/*
 * Точки отката «Снега на земле» (3.12.2026) и их уборка.
 *
 * Меняется только `update/update2.rpf`, а библиотека, цепочка откатов (`native-restore-chain.js`) и общая уборка точек
 * видят лишь точки с `update/update.rpf`: наши они не показывают и не чистят. Каждая такая точка — копия `update2.rpf`
 * целиком (с дорогами и растительностью RP это гигабайты). Поэтому правило своё.
 *
 * НУЖНА ОДНА ТОЧКА НА ИГРУ — та, что записана в состоянии снега, и только пока `update2.rpf` ровно такой, каким мы его
 * оставили: лишь тогда `restore-rpf-point` согласится вернуть файл. Всё прочее не пригодится никогда и удаляется:
 *
 *   • сразу после каждой установки и снятия (`snow-ground-customizer.js`): прежняя точка, если после нас писали другие
 *     и перемотать не вышло, и точка самого снятия — вернуть по ней можно только снег;
 *   • в фоновой уборке кэша (`cache-housekeeping.js`): после нас писали дороги, растительность, графический пак или
 *     обновление игры, или приложение закрыли между записью и уборкой.
 *
 * Чужие точки не трогаются: наша узнаётся по папке пакета (`snow-ground-patches`) и по тому, что кроме `update2.rpf` в
 * ней архивов нет.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  besideCopiesOfPoint,
  removeBesideBefore,
} from "./restore-point-beside.js";

export const SNOW_GROUND_ARCHIVE = "update/update2.rpf";
export const SNOW_GROUND_PATCH_FAMILY = "snow-ground-patches";
const STATE_VERSION = 1;
const POINT_ID = /^[A-Za-z0-9_-]{1,80}$/;

const lower = (value) => String(value || "").toLowerCase();
const archiveName = (value) =>
  lower(value).replaceAll("\\", "/").replace(/^\/+/, "");
const sameGame = (left, right) =>
  lower(path.resolve(String(left || ""))) ===
  lower(path.resolve(String(right || "")));

const readJson = async (file) => {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
};

export const snowGroundArchivePath = (gameRoot) =>
  path.join(String(gameRoot), ...SNOW_GROUND_ARCHIVE.split("/"));

/** Папка состояния снега этой игры: подлинные шейдеры и `state.json`. */
export function snowGroundDirectory(stateDir, gameRoot) {
  const key = createHash("sha256")
    .update(lower(path.resolve(gameRoot)))
    .digest("hex")
    .slice(0, 16);
  return path.join(path.resolve(stateDir || os.tmpdir()), "snow-ground", key);
}

export async function readSnowGroundState(directory) {
  const state = await readJson(path.join(directory, "state.json"));
  return state?.version === STATE_VERSION &&
    state.files &&
    typeof state.files === "object"
    ? state
    : null;
}

export async function writeSnowGroundState(directory, state) {
  const file = path.join(directory, "state.json");
  if (!state) return fs.rm(file, { force: true });
  await fs.mkdir(directory, { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.writeFile(
    temporary,
    `${JSON.stringify({ version: STATE_VERSION, ...state }, null, 2)}\n`,
  );
  await fs.rename(temporary, file);
}

/** Точка поставлена снегом на земле: пакет из своей папки и ни одного архива, кроме `update2.rpf`. */
export function isSnowGroundPoint(manifest) {
  const archives = Array.isArray(manifest?.archives) ? manifest.archives : [];
  return (
    lower(path.basename(path.dirname(String(manifest?.patch || "")))) ===
      SNOW_GROUND_PATCH_FAMILY &&
    archives.length > 0 &&
    archives.every(
      (item) => archiveName(item?.relativePath) === SNOW_GROUND_ARCHIVE,
    )
  );
}

/** Все наши точки в папке точек: `[{ id, directory, gameRoot, after, createdAt }]`. */
export async function listSnowGroundPoints(root) {
  const entries = await fs
    .readdir(String(root || ""), { withFileTypes: true })
    .catch(() => []);
  const points = [];
  for (const entry of entries) {
    if (
      !entry.isDirectory() ||
      entry.isSymbolicLink() ||
      !POINT_ID.test(entry.name)
    )
      continue;
    const directory = path.join(root, entry.name);
    const manifest = await readJson(path.join(directory, "restore.json"));
    if (
      !isSnowGroundPoint(manifest) ||
      !path.isAbsolute(String(manifest.gameRoot || ""))
    )
      continue;
    points.push({
      id: entry.name,
      directory,
      gameRoot: String(manifest.gameRoot),
      after: lower(manifest.archives[0]?.sha256After),
      createdAt: Date.parse(String(manifest.createdAt || "")) || 0,
    });
  }
  return points;
}

/**
 * Убрать одну нашу точку: «до» рядом с игрой и папку точки. Чужая — не трогается, ответ `false`.
 * `remove` — чем убирать папку (уборка кэша считает освобождённое сама).
 */
export async function dropSnowGroundPoint(
  point,
  {
    remove = (directory) => fs.rm(directory, { recursive: true, force: true }),
  } = {},
) {
  if (
    !isSnowGroundPoint(
      await readJson(path.join(point.directory, "restore.json")),
    )
  )
    return false;
  for (const file of await besideCopiesOfPoint(point.directory))
    await removeBesideBefore(file, point.id);
  await remove(point.directory);
  return true;
}

/** После своей записи: у этой игры остаётся только `keep` (пусто — ни одной). Возвращает убранные id. */
export async function keepOnlySnowGroundPoint({ root, gameRoot, keep = "" }) {
  const dropped = [];
  for (const point of await listSnowGroundPoints(root)) {
    if (point.id === keep || !sameGame(point.gameRoot, gameRoot)) continue;
    if (await dropSnowGroundPoint(point).catch(() => false))
      dropped.push(point.id);
  }
  return dropped;
}
