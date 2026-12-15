/*
 * Размер штатного `update/update.rpf` по описи игры — для признака «игра изменена другой сборкой» (`install-engine/foreign-base.js`, 14.12.2026).
 *
 * Подготовка спрашивает размер только на событии с новой основой (первая основа, подмена снаружи) — функцией, а не на каждом запуске: хеш
 * GTA5.exe и чтение описи нужны только тогда. Опись берётся из папок рядом с приложением и из кэша сверки «Сбросить GTA до стандартной»
 * (`stock-manifests` в данных приложения); в сеть подготовка ради этого не ходит. Описи нет — `null`, и признак решается одним мёртвым местом.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { findManifest } from "./stock-manifest.js";
import { hashFile } from "./stock-scan.js";

const UPDATE_ENTRY = "update/update.rpf";
const EXECUTABLES = { Legacy: "GTA5.exe", Enhanced: "GTA5_Enhanced.exe" };

/**
 * @param {{ gameRoot: string, edition?: string, store?: string, executable?: string }} game
 * @param {{ cacheDir?: string|null, localDirs?: string[], find?: Function, hash?: Function }} [deps]
 * @returns {Promise<number | null>} размер штатного update.rpf в байтах или `null`
 */
export async function stockUpdateBytes(
  game,
  {
    cacheDir = null,
    localDirs = [],
    find = findManifest,
    hash = hashFile,
  } = {},
) {
  const exeName =
    game.executable || EXECUTABLES[game.edition] || EXECUTABLES.Legacy;
  const exePath = path.join(game.gameRoot, exeName);
  if (
    !(await fs.stat(exePath).then(
      (stat) => stat.isFile(),
      () => false,
    ))
  )
    return null;
  const exeSha256 = await hash(exePath);
  const found = await find({
    exeSha256,
    store: game.store,
    localDirs: localDirs.filter(Boolean),
    cacheDir,
    origin: null,
  });
  if (found?.status !== "matched") return null;
  const entry = found.manifest.files.find(
    (file) => file.path.toLowerCase() === UPDATE_ENTRY,
  );
  return Number.isSafeInteger(entry?.size) && entry.size > 0
    ? entry.size
    : null;
}
