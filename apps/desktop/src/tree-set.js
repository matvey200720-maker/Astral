/*
 * Какие деревья описи есть в игре игрока: окно «Деревьев» показывает только
 * их. Опись (`@modovik/tree-fx/tree-set.js`) снята с одной сборки игры; у
 * другой сборки или после проверки файлов часть адресов может не найтись.
 * Только чтение: проверяются модель и описание архетипа по их адресам.
 */

import path from "node:path";
import { keysFromDirectory } from "@modovik/rpf7/node";
import TREE_SET from "@modovik/tree-fx/tree-set.js";
import { createGameReader } from "./optimization-layers.js";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";

const defaultTools = () => ({
  archiveSupport: provisionArchiveSupport,
  openGame: async (gameRoot, keys) =>
    createGameReader(gameRoot, await keysFromDirectory(keys || "")),
});

/**
 * Деревья описи, что есть в игре: `{ trees, missing }`. `missing` — имена
 * моделей, которых в этой сборке игры нет.
 */
export async function presentTrees(
  { gameRoot, keys } = {},
  stateDir,
  tools = {},
  set = TREE_SET,
) {
  const t = { ...defaultTools(), ...tools };
  const root = String(gameRoot || "").trim();
  if (!root || !path.isAbsolute(root))
    throw new Error("Выберите папку GTA V Legacy.");
  const keyDirectory = await archiveKeysDirectory({
    keys,
    stateDir,
    provision: t.archiveSupport,
  });
  const reader = await t.openGame(path.resolve(root), keyDirectory);
  try {
    const known = new Map();
    const has = async (address) => {
      if (!known.has(address)) known.set(address, await reader.has(address));
      return known.get(address);
    };
    const trees = [];
    const missing = [];
    for (const tree of set.trees)
      if ((await has(tree.file)) && (await has(tree.ytyp))) trees.push(tree);
      else missing.push(tree.model);
    return { trees, missing };
  } finally {
    await reader.close();
  }
}
