/*
 * Деревья мастерской: правленые модели деревьев и описания их архетипов
 * своими архивами Astral — один заказ на оба раздела плитки («Гирлянды» и
 * «Листопад») и один пакет движка установки.
 *
 * Модели деревьев (`.ydr`, реже `.yft`) и описания архетипов (`.ytyp`) живут в
 * архивах игры, а Astral их не переписывает. Поэтому правленые копии ставятся
 * настоящим пакетом: резервная копия, контрольная точка, откат одним снятием.
 * Куда ложится каждый файл, решает его имя (`tree-package-manifest-trust.js`):
 *
 *   • все модели и описания из основных архивов — в контейнер
 *     `x64/astral/astral_trees.rpf` внутри update.rpf, строка в content.xml с
 *     `overlay` (так же ставятся фонари, `lamp-lights-package.js`);
 *   • описание из пака Rockstar (`patchday*`, `mp*`) — в свой пакет дополнения
 *     `astral_trees` (`trees-dlc.js`): типы из контейнера паку проигрывают.
 *     Паки игры не пересобираются: запись в пак означала бы переписать его
 *     целиком (разбор 28.11.2026).
 *
 * Вход: `{ models, ytyps }` — файлы гирлянд (`tree-garlands.js`,
 * `buildTreeFiles`) и описания листопада; обе стороны отдают `[{ name, source }]`.
 * Пакет детерминирован: те же файлы — тот же id, и повторное «Применить» с теми
 * же деревьями архив игры не пересобирает.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { discoverGames } from "@modovik/game-discovery";
import {
  inspectProfile,
  installLocalTreePackage,
  planPackage,
  sha256File,
  uninstallPackage,
} from "@modovik/install-engine";
import {
  buildTreePackageManifest,
  isLocalTreePackageManifest,
  isTreePackageFileName,
  isTreePackageModId,
} from "@modovik/install-engine/tree-package-manifest-trust.js";
import { TREE_DLCPATCH_COPIES } from "@modovik/install-engine/tree-dlcpatch-names.js";
import { TREES_DLC_TARGET } from "@modovik/install-engine/trees-dlc.js";
import { appLog } from "./app-log.js";
import { ownDlcVerifier } from "./dlc-archive-check.js";
import { assertWorkshopInstallRoom } from "./install-safety.js";
import {
  composeRpfArchive,
  probeRpfArchive,
  provideLegacyDlcList,
  provideUpdateContentXml,
} from "./rpf-composer.js";
import { prepareTreesDlcHost } from "./trees-dlc-host.js";

const defaultTools = () => ({
  discover: discoverGames,
  plan: planPackage,
  install: installLocalTreePackage,
  uninstall: uninstallPackage,
  readState: inspectProfile,
  composeRpf: composeRpfArchive,
  probeRpf: probeRpfArchive,
  provideContentXml: provideUpdateContentXml,
  provideDlcList: provideLegacyDlcList,
  /* Основа своего пакета `astral_trees` — только когда в заказе есть описания из паков игры. */
  packHost: prepareTreesDlcHost,
  /* Самопроверка своего пакета до подмены файлов в игре (`dlc-archive-check.js`). */
  verifyOwnDlc: ownDlcVerifier(),
  /* Место на дисках до записи: те же числа, что у наборов мастерской. */
  assertRoom: assertWorkshopInstallRoom,
  /* Строка в журнал приложения: что снятие убрало из update.rpf. */
  log: (entry) => appLog.record(entry),
  /* Остатки копий `dlc_patch` в update.rpf после снятия слоя: вложенный архив удаляет только движок, одним проходом (подключается по вызову). */
  removeCopies: async (args) =>
    (await import("./tree-dlcpatch-remove.js")).removeTreeDlcPatchCopies(args),
});

/*
 * Прежняя форма деревьев в паках игры (ветка 27–28.11.2026) больше не
 * ставится; если такой пакет числится за игрой, он снимается вместе с
 * остальными.
 */
const isOldTreeDlcModId = (value) =>
  /^local-legacy-tree-dlc-[a-f0-9]{12}$/.test(String(value || ""));

/*
 * Какие из 11 копий вложенных архивов паков (`update.rpf:dlc_patch/<пак>/….rpf`, `tree-dlcpatch-names.js`) лежат в живом update.rpf сейчас: чтение
 * движком без записи, все записи одним запросом (`upsert` не отказывает ни на есть, ни на нет). `null` — проверить не вышло (нет движка, нет архива):
 * снятие от этого не ломается, в журнал уходит строка «проверить не удалось».
 */
async function treeCopiesInUpdate(t, gameRoot) {
  if (typeof t.probeRpf !== "function") return null;
  try {
    const answer = await t.probeRpf({
      archivePath: path.join(gameRoot, "update", "update.rpf"),
      gameRoot,
      archiveTarget: "update:/update.rpf",
      operations: TREE_DLCPATCH_COPIES.map((copy) => ({
        entry: copy.entry,
        action: "upsert",
      })),
    });
    const present = new Set(
      (answer?.operations || [])
        .filter((row) => row?.exists === true)
        .map((row) => String(row.entry).toLowerCase()),
    );
    return TREE_DLCPATCH_COPIES.filter((copy) =>
      present.has(copy.entry.toLowerCase()),
    ).map((copy) => copy.entry);
  } catch {
    return null;
  }
}

/*
 * Снятие слоя пакета деревьев вложенные архивы из update.rpf убрать не умеет: копию, которую вобрала основа, оно оставляет. Что осталось — снимает движок
 * одним проходом (`tree-dlcpatch-remove.js`: одна сборка, точка отката). Отказ движка (старая сборка, архив занят) снятие пакета не откатывает: он уходит в
 * журнал, остаток назван в строке.
 */
async function sweepTreeCopies(t, gameRoot, guard, left) {
  if (!left?.length || typeof t.removeCopies !== "function")
    return { left, pointId: null, error: null };
  try {
    await guard();
    const done = await t.removeCopies({ gameRoot });
    return {
      left: await treeCopiesInUpdate(t, gameRoot),
      pointId: done?.pointId ?? null,
      error: null,
    };
  } catch (error) {
    return {
      left: (await treeCopiesInUpdate(t, gameRoot)) ?? left,
      pointId: null,
      error,
    };
  }
}

/*
 * Одна строка в журнал после снятия пакета деревьев: сколько вложенных архивов `dlc_patch` стояло в update.rpf и сколько осталось. Остаток — `warn`:
 * копия ещё перекрывает штатный архив пака.
 */
function logTreeCopies(log, before, swept, removedModIds) {
  if (typeof log !== "function") return;
  const packages = `пакеты: ${removedModIds.join(", ")}`;
  const { left, pointId, error } = swept;
  if (!Array.isArray(before) || !Array.isArray(left)) {
    log({
      level: "info",
      source: "trees",
      message:
        "Деревья сняты, а есть ли в update.rpf вложенные архивы dlc_patch, проверить не удалось.",
      detail: packages,
    });
    return;
  }
  const gone = before.filter((entry) => !left.includes(entry)).length;
  const notes = [packages];
  if (pointId)
    notes.push(`снято движком одним проходом, точка отката ${pointId}`);
  if (error) notes.push(`движок отказал: ${String(error?.message ?? error)}`);
  if (left.length) notes.push(`остались: ${left.join(", ")}`);
  log({
    level: left.length ? "warn" : "info",
    source: "trees",
    message: `Деревья сняты: из update.rpf убрано вложенных архивов dlc_patch ${gone} из ${before.length}, осталось ${left.length}.`,
    detail: notes.join("; "),
  });
}

/** Установка идёт только в копию игры, которую подтвердил поиск Astral. */
async function confirmedGame(gameRoot, discover) {
  const games = await discover();
  const game = (games || []).find(
    (item) =>
      item?.path &&
      path.resolve(item.path).toLowerCase() === gameRoot.toLowerCase(),
  );
  if (!game) throw new Error("Папка GTA V Legacy не подтверждена Astral.");
  if (String(game.edition || "Legacy").toLowerCase() !== "legacy")
    throw new Error("Деревья ставятся только в GTA V Legacy.");
  return game;
}

const refuseName = (name) => {
  throw new Error(`Файл ${name} не относится к деревьям — в пакет он не идёт.`);
};

/**
 * Файлы заказа из входа `{ models, ytyps }`: каждый — `{ name, source }`, имя из
 * описи деревьев, без повторов. Лишнее имя — отказ словами (в пакет оно не
 * идёт). Ответ — плоский список для `setTreePackage` / `planTreePackage`.
 */
export function treePackageFiles({ models = [], ytyps = [] } = {}) {
  const files = [];
  const seen = new Set();
  for (const file of [...models, ...ytyps]) {
    const name = String(file?.name || "");
    if (!isTreePackageFileName(name)) refuseName(name);
    if (seen.has(name))
      throw new Error(`Файл ${name} попал в пакет деревьев дважды.`);
    seen.add(name);
    files.push({ name, source: file.source });
  }
  return files;
}

/** Пакеты деревьев, которые движок числит за этой игрой. */
export async function installedTreePackages(readState, stateDir, targetId) {
  const state = await readState({ stateDir });
  const target = state?.targets?.[targetId];
  return (target?.installed || []).filter(
    (item) => isTreePackageModId(item?.modId) || isOldTreeDlcModId(item?.modId),
  );
}

async function describeFiles(files) {
  const described = [];
  for (const file of files) {
    const name = String(file?.name || "");
    if (!isTreePackageFileName(name)) refuseName(name);
    const stat = await fs.stat(file.source);
    described.push({
      name,
      source: file.source,
      size: stat.size,
      sha256: await sha256File(file.source),
    });
  }
  const manifest = buildTreePackageManifest(described);
  if (!isLocalTreePackageManifest(manifest, "Legacy"))
    throw new Error("Собранные деревья не прошли строгую проверку доверия.");
  return { described, manifest };
}

/** Положить файлы пакета в кэш под хэшем и сверить копии. */
async function stagePackage(stateDir, digest, described) {
  const packageRoot = path.join(
    stateDir || os.tmpdir(),
    "tree-package",
    "packages",
    digest.slice("sha256:".length),
  );
  const payload = path.join(packageRoot, "payload");
  await fs.mkdir(payload, { recursive: true });
  for (const file of described) {
    const destination = path.join(payload, file.name);
    await fs.copyFile(file.source, destination);
    if ((await sha256File(destination)) !== file.sha256)
      throw new Error(`Файл деревьев ${file.name} изменился при копировании.`);
  }
  return packageRoot;
}

/** Собрать пакет деревьев и сложить его в кэш под хэшем. */
export async function buildTreePackage(stateDir, files) {
  const { described, manifest } = await describeFiles(files);
  const packageRoot = await stagePackage(
    stateDir,
    manifest.treePackage.sourceDigest,
    described,
  );
  return {
    manifest,
    packageRoot,
    files: described.map(({ name, size, sha256 }) => ({ name, size, sha256 })),
  };
}

/**
 * Что станет с пакетом при этих файлах — без записи в игру. `changes` — тронет
 * ли установка архив: от этого зависит порядок, в каком плитка ставит свои
 * части. `modId` — id пакета (`null`, если ставить нечего), `current` — пакеты
 * деревьев, что стоят в игре.
 */
export async function planTreePackage(input, stateDir, tools = {}) {
  const t = { ...defaultTools(), ...tools };
  const gameRoot = path.resolve(String(input?.gameRoot || ""));
  const files = Array.isArray(input?.files) ? input.files : [];
  const game = await confirmedGame(gameRoot, t.discover);
  const current = (
    await installedTreePackages(t.readState, stateDir, String(game.id))
  ).map((item) => item.modId);
  if (!files.length)
    return current.length
      ? { status: "remove", modId: null, current, changes: true }
      : { status: "absent", modId: null, current, changes: false };
  const { manifest } = await describeFiles(files);
  const same = current.length === 1 && current[0] === manifest.id;
  return {
    status: same ? "unchanged" : "install",
    modId: manifest.id,
    current,
    changes: !same,
  };
}

/*
 * Что нужно движку для своего пакета дополнения: его основа и самопроверка.
 * Пакет без описаний из паков игры своего `dlc.rpf` не заводит.
 */
async function ownPackOptions(t, manifest, { stateDir, gameRoot }) {
  if (!manifest.files.some((file) => file.target === TREES_DLC_TARGET))
    return {};
  return {
    treesDlcHost: await t.packHost({ stateDir, gameRoot, edition: "Legacy" }),
    ...(typeof t.verifyOwnDlc === "function"
      ? { dlcVerifier: t.verifyOwnDlc }
      : {}),
  };
}

/**
 * Привести деревья в игре к заказу: `files` — поставить ровно эти файлы (или
 * оставить уже стоящий такой же пакет), пусто — снять. Возвращает `installed` /
 * `unchanged` / `removed` / `absent` и `modId` пакета.
 */
export async function setTreePackage(
  input,
  context,
  stateDir,
  { assertRuntimeSafety, ...tools } = {},
) {
  const t = { ...defaultTools(), ...tools };
  const gameRoot = path.resolve(String(input?.gameRoot || ""));
  const files = Array.isArray(input?.files) ? input.files : [];
  const game = await confirmedGame(gameRoot, t.discover);
  const targetId = String(game.id);
  const installed = await installedTreePackages(
    t.readState,
    stateDir,
    targetId,
  );
  const guard = async () => assertRuntimeSafety?.(gameRoot);
  const engine = {
    rpfComposer: t.composeRpf,
    contentXmlProvider: t.provideContentXml,
    dlcListProvider: t.provideDlcList,
    assertRuntimeSafety: guard,
  };
  const remove = async (items) => {
    await guard();
    for (const item of items)
      await t.uninstall({ modId: item.modId, targetId, stateDir, ...engine });
  };

  if (!files.length) {
    if (!installed.length) return { status: "absent", modId: null };
    const before = await treeCopiesInUpdate(t, gameRoot);
    await remove(installed);
    const swept = await sweepTreeCopies(
      t,
      gameRoot,
      guard,
      await treeCopiesInUpdate(t, gameRoot),
    );
    logTreeCopies(
      t.log,
      before,
      swept,
      installed.map((item) => item.modId),
    );
    return {
      status: "removed",
      modId: null,
      removed: installed.map((item) => item.modId),
    };
  }

  const built = await buildTreePackage(stateDir, files);
  const others = installed.filter((item) => item.modId !== built.manifest.id);
  if (others.length < installed.length) {
    if (others.length) await remove(others);
    return { status: "unchanged", modId: built.manifest.id };
  }

  await guard();
  const options = {
    manifest: built.manifest,
    packageRoot: built.packageRoot,
    gameRoot,
    targetId,
    edition: "Legacy",
    stateDir,
    allowGameRootWrites: true,
    requireSignature: false,
    ...(typeof t.probeRpf === "function" ? { rpfProbe: t.probeRpf } : {}),
    ...(await ownPackOptions(t, built.manifest, { stateDir, gameRoot })),
  };
  const planned = await t.plan(options);
  /* Места не хватит — отказ здесь, до записи в игру, а не посреди неё. */
  await t.assertRoom?.({
    manifest: built.manifest,
    plan: planned,
    gameRoot,
    stateDir,
  });
  /* Деревья в игре одни: прежний пакет сменяется новым в своём слоте. */
  const replaceModIds = [
    ...new Set([
      ...(planned?.conflicts || []).map((item) => item.modId),
      ...installed.map((item) => item.modId),
    ]),
  ].sort();
  await t.install({ ...options, ...engine, replaceModIds });
  return { status: "installed", modId: built.manifest.id };
}
