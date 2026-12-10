/*
 * Деревья плитки: опись игры, разложенная по группам для списка окна.
 * Опись снята с одной сборки игры (`@modovik/tree-fx/tree-set.js`); какие из
 * деревьев есть у игрока, говорит главный процесс (`presentTrees`) — тогда
 * список режется до них, иначе показывается вся опись.
 */

import TREE_SET from "@modovik/tree-fx/tree-set.js";
import { TREE_GROUPS } from "@modovik/tree-fx/tree-overrides.js";
import { treeHasStockLeaf } from "@modovik/tree-fx/leaves.js";
import { treeYtypReachable } from "@modovik/tree-fx/ytyp-places.js";

export const ALL_TREES = TREE_SET.trees;

/** Дерево по имени модели (строчными) или `null`. */
export function treeByModel(model, trees = ALL_TREES) {
  const wanted = String(model || "").toLowerCase();
  return trees.find((tree) => tree.model === wanted) || null;
}

/**
 * Деревья списком по группам. Внутри группы — по числу на карте (чаще
 * встречающиеся выше), затем по имени. `query` — часть имени модели.
 */
export function groupedTrees(trees, query = "") {
  const needle = String(query || "")
    .trim()
    .toLowerCase();
  return TREE_GROUPS.map((group) => ({
    ...group,
    trees: trees
      .filter(
        (tree) =>
          tree.group === group.id && (!needle || tree.model.includes(needle)),
      )
      .sort(
        (left, right) =>
          (right.count || 0) - (left.count || 0) ||
          left.model.localeCompare(right.model),
      ),
  })).filter((group) => group.trees.length);
}

/**
 * Что у дерева особенного: листопад игры (метка общая, своего набора нет) и
 * описание в паке игры (`patchday`: правка из контейнера до игры не дойдёт).
 */
export const treeKind = (tree) => ({
  stock: treeHasStockLeaf(tree),
  packed: !treeHasStockLeaf(tree) && !treeYtypReachable(tree.ytyp),
});
