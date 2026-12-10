/*
 * Снятие копий вложенных архивов паков под деревьями из update.rpf — одним проходом движка (09.12.2026, «Деревья», задача движка).
 *
 * Пакет деревьев кладёт в `update.rpf:dlc_patch/<пак>/….rpf` 11 копий вложенных архивов (`tree-dlcpatch-names.js`). Снятие пакета (`uninstallPackage`) вынимает
 * их слоем, но если основа сборки копию уже вобрала (нативная правка update.rpf — арены, небо, мини-карта — при установленных деревьях), слой снимать нечего:
 * копия остаётся «записью основы» и после снятия перекрывает штатный архив пака. Вложенный `.rpf` из update.rpf JS не удаляет, это умеет только Rust-движок
 * (`compose-rpf`, действие `delete` у записи-архива): одна сборка на все копии, точка отката движка с записью `replay.json` — как у остальных подмен update.rpf.
 *
 * После этого живой архив отличается от того, что собрал Astral: следующая установка перебазируется на него обычным путём внешней правки
 * (`direct-update-rebase.js`) и копий в основе уже нет. Откат — `restore-rpf-point` по точке, которую вернул движок.
 *
 * Модуль подключается по вызову (`import()` из `tree-package.js`): к старту главного процесса он ничего не добавляет.
 */

import path from "node:path";
import { TREE_DLCPATCH_COPIES } from "@modovik/install-engine/tree-dlcpatch-names.js";
import { installRpfPrebuilt } from "./rpf-composer.js";

/** Слово модуля в записи точки движка (`replay.json`). */
export const TREE_COPIES_REMOVAL_MODULE = "tree-dlcpatch-removal";

/** Все 11 копий пакета деревьев: записи update.rpf (`dlc_patch/<пак>/x64/levels/gta5/props/<архив>.rpf`). */
export const treeCopyEntries = () =>
  TREE_DLCPATCH_COPIES.map((copy) => copy.entry);

/**
 * Запрос движку: удалить копии (все, что названы; нет в архиве — пропуск) одной сборкой и подменить update.rpf с точкой отката. Основа запроса — сам живой
 * update.rpf: помощник без `baseArchive` собирал бы архив с нуля (`create`), а нужна правка на месте.
 */
export function treeCopiesRemovalRequest({
  gameRoot,
  entries = treeCopyEntries(),
}) {
  const root = path.resolve(String(gameRoot));
  const live = path.join(root, "update", "update.rpf");
  return {
    mode: "compose",
    gameRoot: root,
    outputArchive: live,
    baseArchive: live,
    archiveTarget: "update/update.rpf",
    edition: "Legacy",
    operations: entries.map((entry) => ({
      entry,
      action: "delete",
      allowDelete: true,
      allowMissing: true,
    })),
    allowDeletes: true,
    writer: "engine",
    install: {
      gameRoot: root,
      archive: "update/update.rpf",
      replay: {
        module: TREE_COPIES_REMOVAL_MODULE,
        workId: TREE_COPIES_REMOVAL_MODULE,
        version: 1,
      },
    },
  };
}

/**
 * Снять копии из живого update.rpf. Ответ — `{ pointId }` (точка отката движка, `null`, если движок точку не назвал). Отказ движка — исключение: вызывающий
 * записывает его в журнал, снятие пакета от этого не откатывается.
 */
export async function removeTreeDlcPatchCopies({
  gameRoot,
  entries,
  install = installRpfPrebuilt,
} = {}) {
  const answer = await install(treeCopiesRemovalRequest({ gameRoot, entries }));
  return { pointId: typeof answer?.id === "string" ? answer.id : null };
}
