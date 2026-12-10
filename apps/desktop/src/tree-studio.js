/*
 * «Применить» плитки «Деревья: гирлянды и листопад»: обе части одним ходом.
 *
 * У плитки две части, и пишутся они в игру по-разному:
 *   • модели деревьев с гирляндами (`.ydr`, `.yft`) и описания архетипов
 *     (`.ytyp`) со своим листопадом — ОДНИМ пакетом слоя Astral
 *     (`tree-package.js`: контейнер `x64/astral/astral_trees.rpf`, а для
 *     описаний из паков игры — свой пакет `astral_trees`);
 *     описаний из паков из списка подмен игры в том же пакете лежат и копии
 *     вложенных архивов в `update.rpf:dlc_patch/` для GTA 5 RP (`tree-dlcpatch.js`);
 *   • правила листопада — клоны в трёх ядрах, строки `entityfx.dat` и таблица
 *     замены штатных меток — нативным патчем `update.rpf` (`tree-leaves.js`)
 *     со своей точкой отката.
 * Порядок держит этот модуль: пакет первым, патч поверх — движок, меняя пакет,
 * перебазируется на живой архив, и патч должен лечь уже на него.
 *
 * Гирлянды собирает `buildGarlands` ниже: план по лесенке (`treeGarlandPlan`),
 * модели из игры и нативный хост `tree-garland` (`tree-garlands.js`).
 */

import fs from "node:fs/promises";
import path from "node:path";
import { normalizeTreeLeaves } from "@modovik/tree-fx/leaves.js";
import { provisionArchiveSupport } from "./loader-provisioner.js";
import { callNativeEngine } from "./native-engine.js";
import {
  boundedCrowns,
  disposeTreeLeaves,
  materializeTreeLeaves,
} from "./tree-leaves.js";
import { planTreePackage, setTreePackage } from "./tree-package.js";

const MAX_PROJECT_BYTES = 128 * 1024;

const plain = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/* Гирлянды включены: общим `on`, на группе или на дереве. */
function garlandsActive(garlands) {
  if (!plain(garlands)) return false;
  const parts = [
    garlands,
    ...Object.values(plain(garlands.groups) ? garlands.groups : {}),
    ...Object.values(plain(garlands.models) ? garlands.models : {}),
  ];
  return parts.some((part) => part?.on === true);
}

/*
 * Гирлянды собирает `tree-garlands-job.js`: план по лесенке (`treeGarlandPlan`,
 * patchday — пропуск с названием), модели из игры и нативный хост
 * `tree-garland`. Грузится, только когда гирлянды включены: читалка моделей и
 * DDS на запуск приложения не ложатся. Ответ — `{ modelFiles, summary, work }`:
 * файлы для пакета деревьев и временная папка (убирает `disposeTreeStudio`).
 */
export async function buildGarlands(
  { gameRoot, keys, garlands },
  context,
  stateDir,
  t,
) {
  const job = await import("./tree-garlands-job.js");
  return job.materializeTreeGarlands(
    { gameRoot, keys, garlands },
    context,
    stateDir,
    { native: t.native, archiveSupport: t.archiveSupport },
  );
}

/* Копии архивов паков для GTA 5 RP — только когда есть описания из паков: читалка и сборщик на запуск не ложатся. */
export async function buildDlcPatch(input, context) {
  if (!(input.ytypFiles || []).some((file) => file.place))
    return { files: [], copies: [], failed: [] };
  const job = await import("./tree-dlcpatch.js");
  return job.buildTreeDlcPatch(input, context);
}

/* Отпечатки копий — после того, как пакет встал или снят; сбой записи установку не отменяет. */
async function rememberDlcPatch(stateDir, gameRoot, values) {
  const job = await import("./tree-dlcpatch.js");
  await job.writeTreeDlcPatchRecord(stateDir, gameRoot, values);
}

const defaultTools = () => ({
  native: callNativeEngine,
  archiveSupport: provisionArchiveSupport,
  leaves: materializeTreeLeaves,
  disposeLeaves: disposeTreeLeaves,
  garlands: buildGarlands,
  dlcPatch: buildDlcPatch,
  rememberDlcPatch,
  packagePlan: planTreePackage,
  treePackage: setTreePackage,
});

function requireGameRoot(input) {
  const selected = String(input?.gameRoot || "").trim();
  if (!selected || !path.isAbsolute(selected))
    throw new Error("Выберите папку GTA V Legacy.");
  return path.resolve(selected);
}

function boundedProject(input) {
  if (!plain(input)) throw new TypeError("Работа деревьев обязательна.");
  if (Buffer.byteLength(JSON.stringify(input), "utf8") > MAX_PROJECT_BYTES)
    throw new RangeError("Работа деревьев превышает 128 КБ.");
  return {
    garlands: plain(input.garlands) ? input.garlands : {},
    leaves: normalizeTreeLeaves(input.leaves),
  };
}

/**
 * Собирает обе части, ничего в игру не пишет. `input` — `{ gameRoot, keys?,
 * project: { garlands, leaves }, crowns }` (`crowns` — кроны деревьев описи,
 * как у листопада). Возвращает `{ gameRoot, project, leaves, garlands, files,
 * summary }`; убрать временное — `disposeTreeStudio`.
 */
async function materialize(
  input,
  context,
  stateDir,
  t,
  { cores = true, onProgress = null } = {},
) {
  const gameRoot = requireGameRoot(input);
  const project = boundedProject(input?.project);
  const crowns = boundedCrowns(input?.crowns || []);
  const keys = input?.keys;
  const leaves = await t.leaves(
    { gameRoot, keys, project: project.leaves, crowns },
    context,
    stateDir,
    {},
    { ytyps: true, cores, onProgress },
  );
  let garlands = null;
  let dlcPatch = null;
  try {
    if (garlandsActive(project.garlands))
      garlands = await t.garlands(
        { gameRoot, keys, garlands: project.garlands, crowns },
        context,
        stateDir,
        t,
      );
    dlcPatch = await t.dlcPatch(
      { gameRoot, keys, ytypFiles: leaves.ytypFiles || [], stateDir },
      context,
    );
  } catch (error) {
    await t.disposeLeaves(leaves);
    await garlands?.dispose?.().catch(() => {});
    throw error;
  }
  const files = [
    ...(garlands?.modelFiles || []),
    ...(leaves.ytypFiles || []),
    ...(dlcPatch?.files || []),
  ].map(({ name, source }) => ({ name, source }));
  /* Деревья, копию для которых собрать не вышло: на GTA 5 RP своих листьев на них не будет — окно называет их. */
  const withoutRp = [
    ...new Set((dlcPatch?.failed || []).flatMap((item) => item.models)),
  ];
  const summary = {
    text: [leaves.summary?.text, garlands?.summary?.text]
      .filter(Boolean)
      .join(" · "),
    leaves: leaves.summary
      ? { ...leaves.summary, ...(withoutRp.length ? { withoutRp } : {}) }
      : null,
    garlands: garlands?.summary || null,
  };
  return { gameRoot, project, leaves, garlands, dlcPatch, files, summary };
}

/* Деревья, чьего файла в игре у игрока нет (другая сборка игры), пропущены — окно называет их в итоге. */
function skippedOf(generated) {
  const missing = [
    ...(generated.garlands?.summary?.missing || []),
    ...(generated.leaves?.summary?.missing || []),
  ];
  return [...new Set(missing)].map((model) => ({ model }));
}

async function disposeTreeStudio(generated, t, { keepPatch = false } = {}) {
  await t.disposeLeaves(generated.leaves, { keepPatch }).catch(() => {});
  await generated.garlands?.dispose?.().catch(() => {});
  if (generated.garlands?.work)
    await fs
      .rm(generated.garlands.work, { recursive: true, force: true })
      .catch(() => {});
}

/**
 * План: что станет с пакетом деревьев и будет ли патч `update.rpf`. Окно по
 * нему решает, снимать ли прежнюю точку отката до смены пакета.
 */
export async function planTreeStudio(input, context, stateDir, tools = {}) {
  const t = { ...defaultTools(), ...tools };
  /* План ядра частиц не собирает: это минуты помощника, и «Применить» сделает их сам (иначе работа шла бы дважды). */
  const generated = await materialize(input, context, stateDir, t, {
    cores: false,
  });
  try {
    const packagePlan = await t.packagePlan(
      { gameRoot: generated.gameRoot, files: generated.files },
      stateDir,
    );
    return {
      summary: generated.summary,
      files: generated.leaves.files,
      models: generated.files.map((file) => file.name),
      skipped: skippedOf(generated),
      native: Boolean(generated.leaves.patch || generated.leaves.planned),
      restoresOnly: generated.leaves.restoresOnly,
      engine: {
        status: packagePlan.status,
        modId: packagePlan.modId,
        changes: packagePlan.changes,
      },
    };
  } finally {
    await disposeTreeStudio(generated, t);
  }
}

/**
 * «Применить»: пакет деревьев (если меняется), затем патч листопада поверх.
 * Отказ патча после того, как пакет встал, не теряет пакет: ответ несёт его
 * `layerModId` и `nativeError`, и окно запоминает то, что в игре на самом деле.
 */
export async function applyTreeStudio(
  input,
  context,
  stateDir,
  { assertRuntimeSafety, onProgress = null, ...tools } = {},
) {
  const t = { ...defaultTools(), ...tools };
  /* `onProgress({ done, total })` — ход сборки ядер по пачкам помощника; окно показывает его строкой очереди. */
  const generated = await materialize(input, context, stateDir, t, {
    onProgress,
  });
  let patchInstalled = false;
  try {
    const { gameRoot } = generated;
    const packagePlan = await t.packagePlan(
      { gameRoot, files: generated.files },
      stateDir,
    );
    const writeNative =
      Boolean(generated.leaves.patch) &&
      !(input?.previousRemoved === true && generated.leaves.restoresOnly);
    if (!writeNative && !packagePlan.changes)
      throw new Error("Деревья в игре уже такие — ставить нечего.");
    await assertRuntimeSafety?.(gameRoot);

    let treePackage = { status: packagePlan.status, modId: packagePlan.modId };
    let packageDone = false;
    if (packagePlan.changes) {
      treePackage = await t.treePackage(
        { gameRoot, files: generated.files },
        context,
        stateDir,
        { assertRuntimeSafety },
      );
      packageDone = true;
    }
    await t
      .rememberDlcPatch(stateDir, gameRoot, {
        modId: treePackage?.modId || null,
        copies: generated.dlcPatch?.copies || [],
        names: generated.files.map((file) => file.name),
      })
      .catch((error) =>
        console.warn(
          `[astral-trees] запись о копиях архивов паков не сохранена: ${error?.message || error}`,
        ),
      );

    let installed = {};
    let nativeError = null;
    if (writeNative) {
      try {
        await assertRuntimeSafety?.(gameRoot);
        const support = await t.archiveSupport({ stateDir });
        installed = await t.native(
          "install-rpf-patch",
          {
            patch: generated.leaves.patch,
            gameRoot,
            archiveFix: path.join(support.directory, "ArchiveFix.exe"),
            keys: support.directory,
          },
          context,
        );
        patchInstalled = true;
        /* Память основы ядер — после того, как патч встал: точка отката уже
           есть, и сбой записи памяти не делает установку отказом. */
        await generated.leaves.commitBases?.().catch(() => {});
      } catch (error) {
        if (!packageDone || patchInstalled) throw error;
        nativeError = String(error?.message || error);
        installed = {};
      }
    }
    return {
      ...installed,
      patch: patchInstalled ? generated.leaves.patch : null,
      gameRoot,
      layerModId: treePackage?.modId || null,
      treePackage,
      nativeError,
      summary: generated.summary,
      files: generated.leaves.files,
      models: generated.files.map((file) => file.name),
      skipped: skippedOf(generated),
      platform: "Majestic / GTA5RP",
      edition: "Legacy",
    };
  } finally {
    /* Патч, который так и не встал, не нужен никому: точки отката на него нет. */
    await disposeTreeStudio(generated, t, { keepPatch: patchInstalled });
  }
}
