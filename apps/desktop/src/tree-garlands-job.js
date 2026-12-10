/*
 * Гирлянды деревьев «Применить»: из работы — файлы моделей для пакета деревьев.
 *
 * Работа (`work.garlands`, `@modovik/tree-fx/garland-section.js`) говорит, на
 * каких деревьях гирлянда и какая; здесь это становится правлеными моделями из
 * игры игрока:
 *
 *   1. `treeGarlandPlan` — какие деревья описи включены по лесенке «все →
 *      группа → дерево»; у дерева из пака игры (`patchday*`, `mp*`…) заказ
 *      несёт `place` — адрес модели в паке;
 *   2. модели читаются прямо из архивов игры (читалка, только чтение);
 *   3. `buildTreeFiles` собирает каждую командой `tree-garland` нативного хоста;
 *   4. файлы `[{ name, source, place? }]` уходят в общий пакет деревьев
 *      (`tree-package.js`, вход `{ models, ytyps }`) — его ставит
 *      `tree-studio.js` вместе с листопадом.
 *
 * Игру этот модуль не пишет: правленые модели лежат во временной папке
 * (`work`), убрать её — `disposeTreeGarlands`.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { keysFromDirectory } from "@modovik/rpf7/node";
import {
  garlandsAreOn,
  normalizeTreeGarlands,
  treeGarlandPlan,
} from "@modovik/tree-fx/garland-section.js";
import treeSet from "@modovik/tree-fx/tree-set.js";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";
import { callNativeEngine } from "./native-engine.js";
import { createGameReader } from "./optimization-layers.js";
import { buildTreeFiles } from "./tree-garlands.js";

const defaultTools = () => ({
  native: callNativeEngine,
  archiveSupport: provisionArchiveSupport,
  /* Модели деревьев — прямым чтением архивов игры. */
  openGame: async (gameRoot, keys) =>
    createGameReader(gameRoot, await keysFromDirectory(keys || "")),
});

function requireGameRoot(input) {
  const selected = String(input?.gameRoot || "").trim();
  if (!selected || !path.isAbsolute(selected))
    throw new Error("Выберите папку GTA V Legacy.");
  return path.resolve(selected);
}

/**
 * Сводка для окна: что собрано, что пропущено и почему. `missing` — моделей нет
 * в этой игре, `nothing` — вешать нечего (нет ни коры, ни годной кроны).
 */
function summaryOf(garlands, reports) {
  const built = reports.filter((report) => !report.skipped);
  const names = (reason) =>
    reports
      .filter((report) => report.skipped === reason)
      .map((report) => report.model);
  return {
    text: built.length ? `гирлянды на деревьях: ${built.length}` : "",
    built: built.length,
    missing: names("no-model"),
    nothing: names("nothing-to-hang"),
    reports,
    on: garlandsAreOn(garlands),
  };
}

/**
 * Собрать гирлянды работы: `input` — `{ gameRoot, keys, garlands, models? }`
 * (`models` — только эти модели описи, по умолчанию вся опись), `context` —
 * контекст нативного хоста, `stateDir` — папка данных. Возвращает
 * `{ gameRoot, garlands, modelFiles: [{ name, source, place? }], summary, work }`;
 * выключенные гирлянды дают пустой список файлов без чтения игры.
 */
export async function materializeTreeGarlands(
  input,
  context,
  stateDir,
  tools = {},
) {
  const t = { ...defaultTools(), ...tools };
  const gameRoot = requireGameRoot(input);
  const garlands = normalizeTreeGarlands(input?.garlands);
  const only = Array.isArray(input?.models)
    ? new Set(input.models.map((model) => String(model).toLowerCase()))
    : null;
  const trees = treeSet.trees.filter(
    (tree) => !only || only.has(tree.model.toLowerCase()),
  );
  const plan = garlandsAreOn(garlands)
    ? treeGarlandPlan(garlands, trees)
    : { jobs: [] };
  if (!plan.jobs.length)
    return {
      gameRoot,
      garlands,
      modelFiles: [],
      summary: summaryOf(garlands, []),
      work: null,
    };

  const keys = await archiveKeysDirectory({
    keys: input?.keys,
    stateDir,
    provision: t.archiveSupport,
  });
  const reader = await t.openGame(gameRoot, keys);
  const fileOf = new Map(trees.map((tree) => [tree.model, tree.file]));
  const work = path.join(
    path.resolve(stateDir || os.tmpdir()),
    "tree-garlands-work",
    randomUUID(),
  );
  await fs.mkdir(work, { recursive: true });
  try {
    const { files, reports } = await buildTreeFiles({
      jobs: plan.jobs,
      bytesOf: (job) => reader.read(fileOf.get(job.model)),
      directory: path.join(work, "out"),
      compile: (command, request) => t.native(command, request, context),
    });
    return {
      gameRoot,
      garlands,
      modelFiles: files,
      summary: summaryOf(garlands, reports),
      work,
    };
  } catch (error) {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

/** Убрать временную папку с правлеными моделями. */
export async function disposeTreeGarlands(result) {
  if (!result?.work) return;
  await fs.rm(result.work, { recursive: true, force: true }).catch(() => {});
}
