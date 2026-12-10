/*
 * «Гирлянды» и «Листопад» — разделы части «Деревья» в «Растительности»: что
 * висит на деревьях игры и что падает с них — для всех деревьев, для группы
 * (пальмы, лиственные, хвойные, кусты) и для каждого дерева отдельно.
 *
 * Раньше это была отдельная плитка «Деревья: гирлянды и листопад» с собственной
 * оболочкой (`TreesStudio`). Владелец, 06.12.2026: «перенеси это в деревья, чтобы
 * эта настройка была в растительности» — теперь оболочка одна, а здесь осталось
 * всё остальное: работа, черновик, отмена, игра, «Применить» и «Снять».
 *
 * Работа — один объект на оба раздела (`trees-project.js`); у каждого раздела
 * значение «общие поля + группы + деревья» (`@modovik/tree-fx/tree-overrides.js`).
 * Человек выбирает дерево в списке (оно же стоит в кадре) и ступень — «Для
 * всех», «Для группы», «Только это дерево», — и правит поля именно на ней.
 *
 * У работы своя история, свой черновик и своя запись установки
 * (`TREES_INSTALL_KEY`): у деревьев, поставленных ещё как плитка (1.0.23), она
 * та же, поэтому они видны и снимаются отсюда. Что из двух работ — деревья и
 * растительность — менять, решает оболочка («Растительность»): хук отдаёт
 * `install`, `rollback`, `dirty` и подписи, а кнопка в игру там одна.
 *
 * Хук отдаёт готовые куски: `inspector` (режим, ступень и раздел), `stage`
 * (кадр дерева из игры игрока, рой листьев и гирлянда), `guide` (подсказки
 * камеры).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  sanitizeDesktopErrorMessage,
  treeStudioSupported,
} from "../../../api.js";
import { useSkyHistory } from "../../../components/desktop/workshop/useSkyHistory.js";
import { useRememberedState } from "../../../section-memory.js";
import useHistoryKeys from "../../../hooks/useHistoryKeys.js";
import { cameraGuide } from "../model-stage/stage-camera.js";
import { useInstallRecord } from "../useInstallRecord.js";
import {
  REPLACING_INSTALL_STEPS,
  applyWorkshopWork,
  useWorkshopApplyButton,
  workSignature,
} from "../install-queue/index.js";
import {
  TREES_INSTALL_KEY,
  installTrees,
  rebuildVegetationOverTrees,
  vegetationOverTrees,
} from "../install-queue/tasks/trees.js";
import { tr } from "../../../locales/ui.js";
import {
  resetTreeOverride,
  treeGroupLabel,
  treeOverrideFields,
} from "@modovik/tree-fx/tree-overrides.js";
import GarlandsSection from "./garlands/GarlandsSection.jsx";
import { skippedTreesNote } from "./garlands/skipped-trees.js";
import LeavesSection from "./leaves/LeavesSection.jsx";
import TreesMode from "./TreesMode.jsx";
import TreesScope from "./TreesScope.jsx";
import TreesStage from "./TreesStage.jsx";
import { ALL_TREES, treeByModel } from "./tree-list.js";
import {
  createTreesProject,
  describeTreesProject,
  normalizeTreesProject,
  parseTreesProject,
  serializeTreesProject,
  treesProjectIsEmpty,
  treesProjectSignature,
} from "./trees-project.js";

const STORAGE_KEY = "astral.trees.project.v1";
/* Дерево, с которого начинают: дуб из описи — листва видна сразу. */
const DEFAULT_MODEL = "prop_tree_oak_01";

/* Растительность игрока: «Реалистичные деревья» и «В разнобой» ставят свои модели, на них наших гирлянд и листопада нет. */
function vegetationState(record) {
  try {
    const state = JSON.parse(record?.installedState || "null");
    return {
      realistic: state?.improved?.enabled === true,
      variety: state?.variety?.enabled === true,
      /* «В разнобой» на деревьях: растительность соберётся заново после «Применить» и «Снять». */
      rebuild: vegetationOverTrees(record),
    };
  } catch {
    return { realistic: false, variety: false, rebuild: false };
  }
}

/* Итог установки одной строкой: сколько моделей и файлов игры. */
export function treesDoneText(result, restoresStock) {
  if (restoresStock)
    return result?.vegetationRebuilt
      ? `${tr("Деревья возвращены к виду игры")} — ${tr("растительность собрана заново")}`
      : tr("Деревья возвращены к виду игры");
  const parts = [];
  const models = result?.models?.length || 0;
  const files = result?.files?.length || 0;
  if (models) parts.push(`${tr("моделей деревьев")}: ${models}`);
  if (files) parts.push(`${tr("файлов игры")}: ${files}`);
  if (result?.vegetationRebuilt)
    parts.push(tr("растительность собрана заново"));
  /* Штатной метки в описании модели не нашлось — её настройки не легли, листопад на ней остаётся как в игре: называем модели, а не теряем молча. */
  const lost = result?.summary?.leaves?.unreplaced || [];
  if (lost.length)
    parts.push(
      `${tr("без метки листопада игры (настройки не легли)")}: ${lost.slice(0, 3).join(", ")}${lost.length > 3 ? " …" : ""}`,
    );
  const done = parts.length
    ? `${tr("Деревья установлены")} — ${parts.join(", ")}`
    : tr("Деревья установлены");
  const notes = [done];
  /* Деревья, чьего места в паке у игрока нет, пропущены: модели называются, а не теряются молча. */
  const skipped = skippedTreesNote(result?.skipped, tr);
  if (skipped) notes.push(skipped);
  /* Копию архива пака для GTA 5 RP собрать не вышло (`tree-dlcpatch.js`): в сюжете листья есть, на GTA 5 RP их не будет — деревья называются. */
  const noRp = result?.summary?.leaves?.withoutRp || [];
  if (noRp.length)
    notes.push(
      tr(
        "На GTA 5 RP своих листьев не будет на этих деревьях: {models}",
      ).replace(
        "{models}",
        `${noRp.slice(0, 8).join(", ")}${noRp.length > 8 ? ` +${noRp.length - 8}` : ""}`,
      ),
    );
  /* Запасной выключатель GTA 5 RP (`tree-rp-safe.js`): ядерные описания деревьев не правились — честно называем деревья. */
  const noCore = result?.summary?.leaves?.skippedRpCore || [];
  if (noCore.length)
    notes.push(
      tr(
        "На GTA 5 RP своего листопада не будет на этих деревьях (описания ядра игры там не правятся): {models}",
      ).replace(
        "{models}",
        `${noCore.slice(0, 8).join(", ")}${noCore.length > 8 ? ` +${noCore.length - 8}` : ""}`,
      ),
    );
  return notes.join(". ");
}

function restoreProject() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? parseTreesProject(stored) : createTreesProject();
  } catch {
    return createTreesProject();
  }
}

/* Работа в записи установки и работа в окне — одна и та же (без имени и порядка полей)? */
function sameAsInstalled(record, project) {
  if (!record) return false;
  try {
    return (
      treesProjectSignature(parseTreesProject(record.installedState)) ===
      treesProjectSignature(project)
    );
  } catch {
    return false;
  }
}

/**
 * @param {{
 *   tool?: "leaves"|"garlands",       какой раздел открыт
 *   active?: boolean,                 хоткеи отмены — только когда раздел деревьев в руке
 *   gameRoot?: string,                папка GTA V Legacy, найденная оболочкой
 *   vegetationRecord?: object|null,   запись установки растительности: «Реалистичные деревья» и «В разнобой» стоят в игре
 *   onNotice?: Function|null,
 * }} options
 */
export default function useTreesEditor({
  tool = "leaves",
  active = true,
  gameRoot = "",
  vegetationRecord = null,
  onNotice = null,
} = {}) {
  const [level, setLevel] = useRememberedState("trees:level", "all");
  /* Режим настройки: пусто — по проекту (есть настройки по группам и деревьям — «Подробная»). */
  const [pickedMode, setPickedMode] = useRememberedState("trees:mode", "");
  const [model, setModel] = useRememberedState("trees:tree", DEFAULT_MODEL);
  const [cameraMode, setCameraMode] = useState("orbit");
  const history = useSkyHistory(restoreProject);
  const project = history.state;
  const tree = useMemo(
    () => treeByModel(model) || treeByModel(DEFAULT_MODEL) || ALL_TREES[0],
    [model],
  );
  const vegetation = useMemo(
    () => vegetationState(vegetationRecord),
    [vegetationRecord],
  );

  const commit = useCallback(
    (update, label = null) =>
      history.commit(
        (current) => normalizeTreesProject(update(current)),
        label,
      ),
    [history],
  );

  /* --- Черновик --- */

  const projectRef = useRef(project);
  projectRef.current = project;
  const saveDraft = useCallback(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        serializeTreesProject(projectRef.current),
      );
    } catch {
      /* приватный режим браузера — сохранять некуда, редактор работает дальше */
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(saveDraft, 500);
    return () => window.clearTimeout(timer);
  }, [project, saveDraft]);
  useEffect(() => {
    window.addEventListener("beforeunload", saveDraft);
    return () => {
      window.removeEventListener("beforeunload", saveDraft);
      saveDraft();
    };
  }, [saveDraft]);
  /* Ctrl+Z / Ctrl+Y — у той работы, которую человек правит сейчас: у растительности свои. */
  useHistoryKeys(history, { enabled: active });

  /* --- Правка --- */

  const onLeaves = useCallback(
    (leaves) => commit((current) => ({ ...current, leaves }), "Листопад"),
    [commit],
  );
  const onGarlands = useCallback(
    (garlands) => commit((current) => ({ ...current, garlands }), "Гирлянды"),
    [commit],
  );
  /* Чего не нашлось на дереве кадра: `"trunk"` | `"crown"` | `null` (статус превью гирлянды, `garland-preview.js`: `lost`) — раздел называет это словами, а не молча подменяет место. */
  const [placeLost, setPlaceLost] = useState(null);
  const onGarlandStatus = useCallback(
    (status) => setPlaceLost(status?.lost || null),
    [],
  );

  /* «Сбросить к общим» на выбранной ступени — в листопаде (у гирлянд своя кнопка в разделе). */
  const resetLevel = useCallback(() => {
    commit((current) => ({
      ...current,
      leaves: resetTreeOverride(
        current.leaves,
        level,
        level === "group" ? tree.group : tree.model,
      ),
    }));
    onNotice?.(
      level === "group"
        ? `${tr("Группа")} «${tr(treeGroupLabel(tree.group))}»: ${tr("настройки сброшены к общим")}`
        : `${tr("Дерево")} ${tree.model}: ${tr("настройки сброшены к общим")}`,
    );
  }, [commit, level, onNotice, tree]);

  /* «Как в игре»: деревья без гирлянд и со штатным листопадом игры. */
  const reset = useCallback(() => {
    history.commit(() => createTreesProject(), null);
    onNotice?.(tr("Деревья возвращены к началу: как в игре"));
  }, [history, onNotice]);

  /* --- В игру --- */

  const installRecord = useInstallRecord(TREES_INSTALL_KEY);
  const installSignature = useMemo(
    () => workSignature({ trees: treesProjectSignature(project) }),
    [project],
  );
  const applyButton = useWorkshopApplyButton(
    TREES_INSTALL_KEY,
    installSignature,
  );
  const busy = applyButton.pending;
  const installable = treeStudioSupported();
  const empty = treesProjectIsEmpty(project);
  /* «Как в игре» при стоящих в игре деревьях Astral — это «вернуть игре её
     деревья»: «Применить» его ставит, а не гаснет. */
  const restoresStock = empty && Boolean(installRecord.record);
  /* Есть что ставить или что вернуть, и есть куда. */
  const canApply =
    installable && Boolean(gameRoot) && (!empty || restoresStock);
  /* Работа в окне не та, что стоит в игре: «Применить» растительности подхватывает и её. */
  const dirty = canApply && !sameAsInstalled(installRecord.record, project);

  /** Ставит деревья в очередь; ответ — встала ли работа. */
  const install = useCallback(async () => {
    if (!gameRoot || (empty && !installRecord.record)) return false;
    const state = serializeTreesProject(project);
    return applyWorkshopWork({
      key: TREES_INSTALL_KEY,
      signature: installSignature,
      title: project.name || tr("Мои деревья"),
      editor: tr("Деревья"),
      frame: false,
      steps: REPLACING_INSTALL_STEPS,
      notify: (text, tone) => onNotice?.(text, tone),
      savedText: restoresStock
        ? tr("Возвращаем деревья игры")
        : tr("Ставим деревья в игру"),
      run: ({ report }) =>
        installTrees({
          project: normalizeTreesProject(project),
          state,
          report,
        }),
      doneText: ({ result }) => treesDoneText(result, restoresStock),
    });
  }, [
    empty,
    gameRoot,
    installRecord.record,
    installSignature,
    onNotice,
    project,
    restoresStock,
  ]);

  const rollback = useCallback(async () => {
    if (busy || installRecord.rollingBack) return;
    try {
      const removed = await installRecord.rollback();
      onNotice?.(tr("Деревья возвращены к состоянию до установки"));
      /* Растительность с «В разнобой» на деревьях собрана из прежних деревьев — без них собирается заново. */
      if (removed && (await rebuildVegetationOverTrees({ removed: true })))
        onNotice?.(tr("Растительность собрана заново без деревьев Astral"));
    } catch (error) {
      onNotice?.(sanitizeDesktopErrorMessage(error), "error");
    }
  }, [busy, installRecord, onNotice]);

  const applyTitle = !installable
    ? tr("Деревья ставятся только в Astral Desktop")
    : !gameRoot
      ? tr("GTA V Legacy пока не подключена")
      : empty
        ? installRecord.record
          ? tr(
              "Вернуть игре её деревья: модели, гирлянды и листопад Astral уйдут из игры",
            )
          : tr("Это настройки игры — ставить нечего")
        : applyButton.hint || tr("Поставить деревья в GTA V Legacy");

  /* --- Что видно --- */

  const summary = describeTreesProject(project)
    .split(" · ")
    .map((part) =>
      part.startsWith("со своими настройками: ")
        ? `${tr("со своими настройками")}: ${part.split(": ")[1]}`
        : tr(part),
    )
    .join(" · ");
  const sections = useMemo(
    () => [project.leaves, project.garlands],
    [project.leaves, project.garlands],
  );
  /* У скольких групп и деревьев свои настройки хоть в одном разделе. */
  const customCount = useMemo(() => {
    const targets = new Set();
    for (const section of sections) {
      for (const group of Object.keys(section?.groups || {}))
        if (treeOverrideFields(section, "group", group).length)
          targets.add(`group:${group}`);
      for (const modelId of Object.keys(section?.models || {}))
        if (treeOverrideFields(section, "model", modelId).length)
          targets.add(`model:${modelId}`);
    }
    return targets.size;
  }, [sections]);
  const mode =
    pickedMode === "simple" || pickedMode === "detailed"
      ? pickedMode
      : customCount > 0
        ? "detailed"
        : "simple";
  /* «Простая» правит только общие настройки: ступень «для всех». */
  const levelNow = mode === "simple" ? "all" : level;
  /* «Как у всех» у одного дерева: его свои настройки уходят из листопада и гирлянд, группа и общие остаются. */
  const resetTree = useCallback(
    (item) => {
      commit((current) => ({
        ...current,
        leaves: resetTreeOverride(current.leaves, "model", item.model),
        garlands: resetTreeOverride(current.garlands, "model", item.model),
      }));
      onNotice?.(
        tr("Дерево {0}: настройки сброшены к общим.").replace(
          "{0}",
          item.model,
        ),
      );
    },
    [commit, onNotice],
  );

  const inspector = (
    <>
      <TreesMode
        tool={tool}
        mode={mode}
        onMode={setPickedMode}
        customCount={customCount}
        vegetationRebuild={vegetation.rebuild && (!empty || restoresStock)}
      />
      {mode === "detailed" && (
        <TreesScope
          sections={sections}
          trees={ALL_TREES}
          tree={tree}
          level={level}
          onLevel={setLevel}
          onSelect={(next) => setModel(next.model)}
          onReset={resetLevel}
          onResetTree={resetTree}
          canReset={tool === "leaves"}
        />
      )}
      {tool === "garlands" ? (
        <GarlandsSection
          value={project.garlands}
          onChange={onGarlands}
          tree={tree}
          level={levelNow}
          vegetation={vegetation}
          placeLost={placeLost}
        />
      ) : (
        <LeavesSection
          value={project.leaves}
          onChange={onLeaves}
          trees={ALL_TREES}
          scope={{ level: levelNow, tree }}
          varietyInstalled={vegetation.variety}
          realisticInstalled={vegetation.realistic}
        />
      )}
    </>
  );

  const stage = (
    <TreesStage
      tree={tree}
      leaves={project.leaves}
      garlands={project.garlands}
      gameRoot={gameRoot}
      tool={tool}
      onCamera={setCameraMode}
      onGarlandStatus={onGarlandStatus}
    />
  );

  return {
    project,
    history,
    empty,
    summary: empty ? tr("Как в игре") : summary || tr("Есть изменения"),
    installRecord,
    restoresStock,
    canApply,
    dirty,
    applyButton,
    applyTitle,
    install,
    rollback,
    reset,
    inspector,
    stage,
    guide: cameraGuide(cameraMode, { fly: true }),
  };
}
