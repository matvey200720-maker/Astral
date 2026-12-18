/*
 * Деревья в игру.
 *
 * У плитки две части: модели с гирляндами и описания деревьев со своим
 * листопадом — пакетом слоя Astral (движок), правила листопада — нативным
 * патчем update.rpf со своей точкой отката (`tree-studio.js` в главном
 * процессе). Порядок записи держит главный процесс: пакет первым, патч
 * поверх, — а здесь решается одно: снять ли прежнюю точку деревьев ДО смены
 * пакета (как у фонарей: движок, меняя пакет, перебазируется на живой архив,
 * и прежняя точка запекла бы свои правила в основу).
 */

import { normalizeVariety } from "@modovik/climb-contract/recolor/vegetation-variety";
import {
  applyTreeStudio,
  onPlanProgress,
  planTreeStudio,
} from "../../../../api.js";
import { tr } from "../../../../locales/ui.js";
import { rollBackInstall } from "../../../library/retire-previous.js";
import { isRageMpCrashRefusal } from "../../../library/rage-crash-words.js";
import {
  forgetInstallRecord,
  readInstallRecord,
  rememberInstallRecord,
} from "../../useInstallRecord.js";
import { ALL_TREES } from "../../trees-editor/tree-list.js";
import { treesProjectIsEmpty } from "../../trees-editor/trees-project.js";
import { locateLegacyTarget } from "../game-root.js";
import { RECOLOR_INSTALL_KEYS, installRecolor } from "./recolor.js";
import { humanRouteMessage } from "./rp-update-notes.js";

export const TREES_INSTALL_KEY = "astral.trees.install.v1";

/**
 * Растительность игрока стоит поверх деревьев, если в её сохранённом проекте
 * включено «В разнобой» для деревьев: копии деревьев разнобоя собраны из
 * моделей и описаний, что есть в игре на момент сборки, — после смены или
 * снятия пакета деревьев они устаревают (слово владельца 27.11.2026). Без
 * записи растительности или без разнобоя на деревьях пересобирать нечего.
 */
export function vegetationOverTrees(
  saved = readInstallRecord(RECOLOR_INSTALL_KEYS.vegetation),
) {
  if (!saved?.installedState) return false;
  try {
    const variety = normalizeVariety(JSON.parse(saved.installedState)?.variety);
    return variety.enabled && variety.trees;
  } catch {
    return false;
  }
}

/**
 * Пересобрать растительность поверх деревьев (образец — `refreshVegetation`
 * из `recolor.js`): тот же сохранённый проект, тот же набор. Деревья к этому
 * часу уже в игре и остаются там, что бы ни вышло: сбой говорится словами и
 * не откатывает листопад. `null` — пересобирать нечего.
 * @param {{ report?: Function|null, removed?: boolean }} [options] `removed` — деревья сняты, а не поставлены
 */
export async function rebuildVegetationOverTrees({
  report = null,
  removed = false,
} = {}) {
  const saved = readInstallRecord(RECOLOR_INSTALL_KEYS.vegetation);
  if (!vegetationOverTrees(saved)) return null;
  const { recolorProject } =
    await import("@modovik/climb-contract/recolor/projects");
  const contract = recolorProject("vegetation");
  const project = contract.normalize(contract.parse(saved.installedState));
  try {
    const again = await installRecolor({
      set: "vegetation",
      project,
      state: contract.serialize(project),
      report,
    });
    return again?.result || {};
  } catch (error) {
    /* Растительность стоит на папке клиента RAGE MP: там она не собирается заново (запрет), остаётся как есть, а строка «Библиотеки» предупреждает о ней (17.12.2026). */
    if (isRageMpCrashRefusal(error)) return null;
    const reason = humanRouteMessage(error?.message || error);
    throw new Error(
      tr(
        removed
          ? "Деревья сняты, а «Растительность» не собралась заново без них: {0} Примените растительность ещё раз."
          : "Деревья встали, а «Растительность» не собралась заново поверх них: {0} Примените растительность ещё раз.",
      ).replace("{0}", reason),
    );
  }
}

/** Кроны деревьев описи в форме, что берёт главный процесс (`boundedCrowns`). */
export const treeCrowns = (trees = ALL_TREES) =>
  trees.map((tree) => ({
    model: tree.model,
    group: tree.group,
    ytyp: tree.ytyp,
    points: tree.crown?.points || [],
    spread: tree.crown?.spread ?? 0,
    stockLeaf: tree.stockLeaf || [],
    stockPoints: tree.stockPoints || [],
    leaves: tree.leaves || [],
  }));

/**
 * @param {{ project: object, state: string, report?: Function, rollBackPrevious?: boolean }} input
 * @returns {Promise<{ result: object, record: object|null }>}
 */
export async function installTrees({
  project,
  state,
  report = null,
  rollBackPrevious = true,
}) {
  const game = await locateLegacyTarget();
  report?.({ step: "prepare" });
  const request = { gameRoot: game.path, project, crowns: treeCrowns() };
  const plan = await planTreeStudio(request);

  const previous = readInstallRecord(TREES_INSTALL_KEY);
  let previousRemoved = false;
  if (rollBackPrevious && plan?.engine?.changes && previous?.restorePointId) {
    try {
      await rollBackInstall({
        gameRoot: game.path,
        install: {
          restorePointId: previous.restorePointId,
          patch: previous.patch || "",
        },
      });
      previousRemoved = true;
    } catch {
      /* Точку накрыл другой мод движка — снять её отдельно нельзя. Новая
         версия встанет поверх и перекроет те же файлы. */
    }
  }

  /* Ядра листопада собираются минуты (по вызову помощника на ≤16 клонов): ход — в строку очереди, а не тишина. */
  const operationId = `trees-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const stopProgress = report
    ? onPlanProgress((progress) => {
        if (progress?.operationId !== operationId) return;
        const done = Number(progress.done) || 0;
        const total = Number(progress.total) || 0;
        report({
          step: "prepare",
          note: tr("Собираем листопад для ядер игры: {0} из {1}")
            .replace("{0}", String(done))
            .replace("{1}", String(total)),
          progress: {
            phase: "build",
            stage: "leaves",
            done,
            total,
            stages: { leaves: { done, total } },
            bytes: null,
            ...(Number.isFinite(progress.fraction)
              ? { fraction: progress.fraction }
              : {}),
            lastName: "",
          },
        });
      })
    : () => {};
  let result;
  try {
    result = await applyTreeStudio({
      ...request,
      previousRemoved,
      operationId,
    });
  } finally {
    stopProgress();
  }
  /* Всё «как в игре»: от деревьев Astral в игре ничего не осталось, откатывать
     нечего — запись уходит. */
  if (treesProjectIsEmpty(project)) {
    if (result?.nativeError)
      throw new Error(
        `Пакет деревьев снят, а правила листопада вернуть не удалось: ${result.nativeError}`,
      );
    forgetInstallRecord(TREES_INSTALL_KEY);
    const vegetation = await rebuildVegetationOverTrees({
      report,
      removed: true,
    });
    return {
      result: vegetation ? { ...result, vegetationRebuilt: true } : result,
      record: null,
    };
  }
  const record = await rememberInstallRecord(
    TREES_INSTALL_KEY,
    { id: result?.id, patch: result?.patch, layerModId: result?.layerModId },
    {
      editor: "trees",
      gameRoot: game.path,
      installedState: state,
      files: result?.files?.length || 0,
      models: result?.models?.length || 0,
    },
    { report },
  );
  if (!record) forgetInstallRecord(TREES_INSTALL_KEY);
  if (result?.nativeError)
    throw new Error(
      `Модели деревьев встали в игру, а правила листопада — нет: ${result.nativeError}`,
    );
  /* Деревья в игре и записаны: растительность поверх них (если она с разнобоем на деревьях) собирается заново. */
  const vegetation = await rebuildVegetationOverTrees({ report });
  return {
    result: vegetation ? { ...result, vegetationRebuilt: true } : result,
    record,
  };
}
