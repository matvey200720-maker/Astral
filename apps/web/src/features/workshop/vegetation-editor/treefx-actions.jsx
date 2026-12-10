/*
 * Полоса действий «Растительности», когда в ней живут две работы: сама растительность и деревья (гирлянды и
 * листопад, `trees-editor/useTreesEditor.jsx`). У каждой своя история, свой черновик и своя запись установки — а
 * кнопка в игру и «⋯» у редактора одни (задача ведущей 06.12.2026, слово владельца).
 *
 *   «Применить»      — ставит то, что в окне не такое, как в игре: деревья, растительность или обе. Ничего не
 *                      изменено — ставит всё, что не «как в игре» (так «Применить» работало и раньше). Очередь
 *                      мастерской идёт по одной установке: деревья первыми, растительность поверх.
 *   «⋯ → Снять»      — снимает работу, на которой стоит человек (деревья или растительность); вторую называет
 *                      словами в соседнем пункте.
 *   отмена и «Как в игре» — работы, на которой стоит человек: у деревьев и у растительности история своя.
 */

import { ArrowCounterClockwise, Trash } from "../../../components/ui/icons.jsx";
import { tr } from "../../../locales/ui.js";

const rollbackItem = ({ label, trees }) => ({
  value: "rollback-trees",
  label: trees.installRecord.rollingBack ? tr("Снимаем из игры…") : label,
  icon: <Trash />,
  danger: true,
  disabled: trees.applyButton.pending || trees.installRecord.rollingBack,
});

/**
 * Свойства `EditorActions` без кнопки в игру.
 * @param {{ editor: object, trees: object, treeFx: boolean }} input `treeFx` — в руке раздел деревьев
 */
export function treeFxActionProps({ editor, trees, treeFx }) {
  const hasTrees = Boolean(trees.installRecord.record);
  if (!treeFx) {
    const props = editor.actionProps({
      onMore: (action) => {
        if (action === "rollback-trees") void trees.rollback();
      },
    });
    if (!hasTrees) return props;
    /* Деревья стоят в игре — снять их можно и отсюда, не заходя в их раздел; два «Снять» различаются словами. */
    return {
      ...props,
      more: [
        ...props.more,
        rollbackItem({
          label: tr("Снять гирлянды и листопад из игры"),
          trees,
        }),
      ],
    };
  }
  return {
    compare: null,
    onUndo: trees.history.undo,
    canUndo: trees.history.canUndo,
    onRedo: trees.history.redo,
    canRedo: trees.history.canRedo,
    more: [
      {
        value: "reset",
        label: tr("Как в игре"),
        icon: <ArrowCounterClockwise />,
      },
      ...(hasTrees
        ? [rollbackItem({ label: tr("Снять из игры"), trees })]
        : []),
    ],
    onMore: (action) => {
      if (action === "reset") trees.reset();
      else if (action === "rollback-trees") void trees.rollback();
    },
  };
}

/**
 * Кнопка «Применить» на две работы. `null` — нет окна Astral Desktop (кнопка в игру не нужна).
 * @param {{ editor: object, trees: object, treeFx: boolean, vegetationState: string }} input
 *   `vegetationState` — растительность в окне, сериализованная так же, как её записывает установка
 */
export function treeFxApply({ editor, trees, treeFx, vegetationState }) {
  const veg = editor.apply;
  if (!veg) return null;
  const vegCan = !veg.disabled;
  const vegDirty =
    vegCan && editor.installRecord.record?.installedState !== vegetationState;
  let runTrees = trees.dirty;
  let runVeg = vegDirty;
  /* Ничего не менялось — «Применить» ставит всё, что не «как в игре», как и до объединения. */
  if (!runTrees && !runVeg) {
    runTrees = trees.canApply;
    runVeg = vegCan;
  }
  const enabled = runTrees || runVeg;
  const title = !enabled
    ? treeFx
      ? trees.applyTitle
      : veg.title
    : runTrees && runVeg
      ? tr("Поставить растительность, гирлянды и листопад в GTA V Legacy")
      : runTrees
        ? trees.applyTitle
        : veg.title;
  return {
    label: tr("Применить"),
    title,
    disabled: !enabled,
    busy: veg.busy || trees.applyButton.busy,
    meter: trees.applyButton.pending ? trees.applyButton.meter : veg.meter,
    onClick: async () => {
      /* Растительность «как в игре» — это снятие: идёт первой, чтобы деревья ставились уже без неё. */
      if (runVeg && editor.stock) await editor.rollback();
      if (runTrees) await trees.install();
      if (runVeg && !editor.stock) editor.install();
    },
  };
}
