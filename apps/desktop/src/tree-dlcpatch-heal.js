/*
 * Страж копий архивов паков под деревьями (`tree-dlcpatch.js`, 04.12.2026):
 * обновление игры меняет архив пака, а старая копия в `update.rpf:dlc_patch/`
 * перекрыла бы новый. Отпечаток исходного архива считается заново: не совпал —
 * копия пересобирается из нового архива, не вышло — снимается, и деревья
 * называются окну.
 *
 * Пока ничего не менялось, это два `stat`: архив пака вынимается и читается,
 * только когда у `dlc.rpf` другие размер или время. Пишет в игру теми же
 * правилами, что страж паков одежды: не при игре и не при лаунчере сервера, не
 * во время другой установки. Ходит вместе с ним (`clothing-registration-heal.js`:
 * старт, возврат окна, запуск игры из Astral).
 *
 * Файлы стоящего пакета берутся из слоёв движка, поэтому пересборка меняет
 * только копии (и описание в своём пакете, если паковое описание изменилось), а
 * модели деревьев остаются теми же.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { inspectProfile } from "@modovik/install-engine";
import { isTreePackageFileName } from "@modovik/install-engine/tree-package-manifest-trust.js";
import { TREE_LEAVES_PREFIX } from "@modovik/tree-fx/leaves.js";
import { SERVER_LAUNCHERS } from "./clothing-pack-heal.js";
import { runningProcessesMatching } from "./game-processes.js";
import { legacyRuntimeGuard } from "./legacy-runtime-guard.js";
import { archiveKeysDirectory } from "./loader-provisioner.js";
import { patchLampArchetypes } from "./rpf-composer.js";
import {
  buildOneCopy,
  defaultDlcPatchTools,
  extractEntry,
  readTreeDlcPatchRecord,
  treePackArchive,
  writeTreeDlcPatchRecord,
} from "./tree-dlcpatch.js";
import { setTreePackage } from "./tree-package.js";

const defaultTools = () => ({
  ...defaultDlcPatchTools(),
  readState: inspectProfile,
  setPackage: setTreePackage,
  patchYtyp: patchLampArchetypes,
  launchersRunning: async () =>
    (await runningProcessesMatching(SERVER_LAUNCHERS)).map((row) => row.name),
  assertRuntimeSafety: legacyRuntimeGuard("деревьев", "Деревья")
    .assertRuntimeSafety,
});

/** Файлы стоящего пакета по слоям движка: имя → файл в его хранилище. */
function installedFiles(target, modId) {
  const files = new Map();
  for (const archive of Object.values(target?.archives || {}))
    for (const [entry, state] of Object.entries(archive?.entries || {})) {
      const name = entry.slice(entry.lastIndexOf("/") + 1);
      const layer = (state?.layers || []).find((item) => item.modId === modId);
      if (layer?.cachePath && isTreePackageFileName(name))
        files.set(name, layer.cachePath);
    }
  return files;
}

/* Отпечаток вложенного архива пака сейчас; пака или архива нет — пустая строка. */
async function baseNow(io, copy, temp) {
  const base = await extractEntry(
    io,
    treePackArchive(io.gameRoot, copy.pack),
    copy.archive,
    path.join(temp, "now", copy.pack, copy.name),
  );
  return base ? io.tools.sha256(base) : "";
}

/* Копии, чей исходный архив изменился. Тем, у кого изменились только размер или время `dlc.rpf`, запись освежается. */
async function staleCopies(io, record, temp) {
  const stale = [];
  let touched = false;
  for (const copy of record.copies) {
    const stat = await fs
      .stat(treePackArchive(io.gameRoot, copy.pack))
      .catch(() => null);
    if (
      stat &&
      stat.size === copy.packSize &&
      stat.mtimeMs === copy.packMtimeMs
    )
      continue;
    if (stat && (await baseNow(io, copy, temp)) === copy.baseSha256) {
      copy.packSize = stat.size;
      copy.packMtimeMs = stat.mtimeMs;
      touched = true;
      continue;
    }
    stale.push(copy);
  }
  return { stale, touched };
}

/*
 * Новое описание под изменившийся пак: паковое то же — берётся наше из стоящего
 * пакета; изменилось — правится заново теми же расширениями.
 */
async function ytypFor(io, copy, files, temp) {
  const base = await extractEntry(
    io,
    treePackArchive(io.gameRoot, copy.pack),
    copy.archive,
    path.join(temp, "fresh", copy.pack, copy.name),
  );
  const stock = base
    ? await extractEntry(
        io,
        base,
        copy.ytyp,
        path.join(temp, "fresh-ytyp", copy.pack, copy.name),
      )
    : null;
  if (!stock)
    throw new Error(`в паке ${copy.pack} больше нет описания ${copy.ytyp}`);
  if ((await io.tools.sha256(stock)) === copy.stockYtypSha256)
    return files.get(copy.ytyp);
  if (!copy.extensions?.length)
    throw new Error(`описание ${copy.ytyp} изменилось, а править его нечем`);
  const output = path.join(temp, "patched", copy.pack, copy.ytyp);
  await fs.mkdir(path.dirname(output), { recursive: true });
  const report = await io.tools.patchYtyp({
    gameRoot: io.gameRoot,
    input: stock,
    output,
    extensions: copy.extensions,
    prefix: TREE_LEAVES_PREFIX,
  });
  const lost =
    (report?.missing?.length || 0) + (report?.unreplaced?.length || 0);
  if (lost >= copy.extensions.length)
    throw new Error(`в новом описании ${copy.ytyp} нет наших деревьев`);
  return output;
}

/**
 * Одна проверка одной игры. Ответ: `{ outcome }` — `none` (копий нет), `intact`,
 * `skipped` (`why`), `rebuilt`, `removed` (`models` — деревья, оставшиеся без
 * листьев на GTA 5 RP) или `failed` (`reason`, `models`).
 */
export async function healTreeDlcPatch(
  {
    game,
    stateDir,
    context = {},
    gameRunning = async () => false,
    installBusy = () => false,
  },
  tools = {},
) {
  const t = { ...defaultTools(), ...tools };
  const gameRoot = path.resolve(game.path);
  const record = await readTreeDlcPatchRecord(stateDir, gameRoot);
  if (!record) return { outcome: "none" };
  const state = await t.readState({ stateDir });
  const target = state?.targets?.[String(game.id)];
  if (!(target?.installed || []).some((item) => item.modId === record.modId)) {
    await writeTreeDlcPatchRecord(stateDir, gameRoot, {});
    return { outcome: "none" };
  }
  const io = {
    tools: t,
    gameRoot,
    context,
    stateDir: path.resolve(stateDir),
    keys: await archiveKeysDirectory({
      stateDir,
      provision: t.archiveSupport,
    }),
  };
  const temp = path.join(os.tmpdir(), `astral-tree-dlcheal-${randomUUID()}`);
  try {
    const { stale, touched } = await staleCopies(io, record, temp);
    if (!stale.length) {
      if (touched) await writeTreeDlcPatchRecord(stateDir, gameRoot, record);
      return { outcome: "intact" };
    }
    if (installBusy()) return { outcome: "skipped", why: "busy" };
    if (await gameRunning(game))
      return { outcome: "skipped", why: "game-running" };
    if ((await t.launchersRunning()).length)
      return { outcome: "skipped", why: "launcher-running" };

    const staleModels = [
      ...new Set(stale.flatMap((copy) => copy.models || [])),
    ];
    const files = installedFiles(target, record.modId);
    if (!(record.names || []).every((name) => files.has(name)))
      return {
        outcome: "failed",
        reason: "в хранилище Astral не все файлы пакета деревьев",
        models: staleModels,
      };
    const kept = record.copies.filter((copy) => !stale.includes(copy));
    const dropped = [];
    for (const copy of stale) {
      let ytyp = null;
      try {
        ytyp = await ytypFor(io, copy, files, temp);
        /* Своему пакету — это же описание, даже если копия потом не соберётся: старое перекрыло бы новое паковое. */
        files.set(copy.ytyp, ytyp);
        const built = await buildOneCopy(io, copy, ytyp, temp);
        files.set(copy.name, built.source);
        kept.push({
          ...built.record,
          models: copy.models,
          extensions: copy.extensions,
        });
      } catch (error) {
        console.warn(
          `[astral-trees] копия ${copy.pack}/${copy.name} снята: ${error?.message || error}`,
        );
        files.delete(copy.name);
        /* Паковое описание изменилось или пропало — старое в своём пакете перекрыло бы новое. */
        if (!ytyp) files.delete(copy.ytyp);
        dropped.push(copy);
      }
    }
    try {
      if (installBusy()) return { outcome: "skipped", why: "busy" };
      await t.assertRuntimeSafety(gameRoot);
      const list = [...files].map(([name, source]) => ({ name, source }));
      const done = await t.setPackage(
        { gameRoot, files: list },
        context,
        stateDir,
        { assertRuntimeSafety: t.assertRuntimeSafety },
      );
      await writeTreeDlcPatchRecord(stateDir, gameRoot, {
        modId: done.modId,
        copies: kept,
        names: list.map((file) => file.name),
      });
    } catch (error) {
      return {
        outcome: "failed",
        reason: String(error?.message || error),
        models: staleModels,
      };
    }
    return {
      outcome: dropped.length ? "removed" : "rebuilt",
      models: [...new Set(dropped.flatMap((copy) => copy.models || []))],
    };
  } finally {
    await fs.rm(temp, { recursive: true, force: true }).catch(() => {});
  }
}
