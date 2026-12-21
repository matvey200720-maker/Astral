/*
 * Одна работа потока для паков с изменениями без записи: сверка папок цели с описью штатной игры и, по просьбе, возврат (`pack-leftover-scan.js`, `pack-leftover-restore.js`).
 */
import path from "node:path";
import { findManifest } from "../stock-reset/stock-manifest.js";
import { hashFile } from "../stock-reset/stock-scan.js";
import { restorePackLeftovers } from "./pack-leftover-restore.js";
import {
  FULL_CHECK_MAX_BYTES,
  scanPackLeftovers,
} from "./pack-leftover-scan.js";

const EXECUTABLES = Object.freeze({
  Legacy: "GTA5.exe",
  Enhanced: "GTA5_Enhanced.exe",
});

/**
 * Работа потока (`pack-leftover-worker.js`): sha256 GTA5.exe → опись → сверка каждой папки → (по просьбе) возврат паков второй папки из оригинала → сверка заново.
 * Опись берётся тем же путём, что у «Сбросить GTA до стандартной» (`findManifest`: своя папка, выкачанные раньше, сервер); нет описи — вторая папка сверяется с оригиналом.
 *
 * @param {object} input
 * @param {{ role: "game"|"copy", gameRoot: string, original?: string|null }[]} input.folders папки цели: сама игра и (если есть) вторая папка или её оригинал
 * @param {string[]} [input.recorded] архивы с записью в состоянии (`target.resources`)
 * @param {boolean} [input.restore] вернуть найденное во второй папке
 * @param {string[]} [input.only] вернуть только эти паки (пути от папки игры): остальные не трогать
 * @param {string|null} [input.backupRoot] куда класть копии прежних небольших паков
 * @param {Record<string, object>} [input.memo] отпечатки с прошлой сверки (по размеру и времени файла)
 */
export async function runPackLeftoverScan(
  input,
  { fetchImpl = globalThis.fetch, restore = restorePackLeftovers } = {},
) {
  const folders = Array.isArray(input.folders) ? input.folders : [];
  const memo = new Map(Object.entries(input.memo || {}));
  const exeName =
    input.executable || EXECUTABLES[input.edition] || EXECUTABLES.Legacy;
  let exeSha256 = null;
  for (const folder of [...folders].sort((a) => (a.role === "game" ? -1 : 1))) {
    try {
      exeSha256 = await hashFile(path.join(folder.gameRoot, exeName));
      break;
    } catch {
      /* без GTA5.exe описи не выбрать: останется оригинал */
    }
  }
  const found = exeSha256
    ? await findManifest({
        exeSha256,
        store: input.store,
        ...(input.sources || {}),
        fetchImpl,
      })
    : { status: "missing" };
  const manifest = found.manifest || null;
  const fullMax = input.fullMax || FULL_CHECK_MAX_BYTES;
  const common = { manifest, recorded: input.recorded || [], memo, fullMax };

  const out = [];
  for (const folder of folders) {
    const original = folder.role === "copy" ? folder.original || null : null;
    let result = await scanPackLeftovers({
      gameRoot: folder.gameRoot,
      original,
      ...common,
    });
    let moved = null;
    if (input.restore && folder.role === "copy") {
      const only = Array.isArray(input.only)
        ? new Set(input.only.map((item) => String(item).toLowerCase()))
        : null;
      const wanted = result.packs
        .filter(
          (pack) =>
            pack.restoreFrom === "original" &&
            (!only || only.has(pack.path.toLowerCase())),
        )
        .map((pack) => pack.path);
      if (wanted.length) {
        moved = await restore({
          gameRoot: folder.gameRoot,
          packs: wanted,
          manifest,
          backupRoot: input.backupRoot || null,
          fullMax,
          memo,
        });
        result = await scanPackLeftovers({
          gameRoot: folder.gameRoot,
          original,
          ...common,
          memo: new Map(),
        });
      }
    }
    out.push({ role: folder.role, ...result, ...(moved ? { moved } : {}) });
  }
  return {
    manifest: manifest
      ? { status: "matched", id: manifest.id }
      : { status: found.status || "missing" },
    folders: out,
    memo: Object.fromEntries(memo),
  };
}
