/*
 * Канал листопада: база кадра из игры игрока — правила-доноры всех форм и их
 * листы. Чтение в игру не пишет и идёт в своём потоке с пределом памяти (как
 * у фонарей и дыма колёс); прочитанное держится, пока не изменился update.rpf.
 *
 * Установку деревьев ведёт общий канал пакета деревьев. Модуль листопада
 * подключается здесь же: при импорте он регистрирует пересборку своего патча
 * (`patch-recompose.js`).
 */

import { createTreeLeavesBaseCache } from "./tree-leaves.js";
import { createEffectsReader } from "./game-read-host.js";
import { legacyRuntimeGuard } from "./legacy-runtime-guard.js";
import { applyTreeStudio, planTreeStudio } from "./tree-studio.js";

export function registerTreeLeavesIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  nativeContext,
  installOptions,
  /* Применение идёт под предохранителем Legacy: игра закрыта, папка подтверждена, копии update.rpf в mods нет. */
  runtimeGuard = legacyRuntimeGuard("деревьев", "Деревья"),
  /* Параметром — для теста. */
  baseCache = createTreeLeavesBaseCache(),
  /* Запрет деревьев на папке клиента RAGE MP (17.12.2026): по вызову, в стартовый граф не входит; `readRage` и `env` подменяют тесты. */
  rageGuard = (input) =>
    import("./rage-trees-veg-guard.js").then((guard) =>
      guard.assertTreesAllowed(input),
    ),
}) {
  /* План и «Применить» плитки: пакет моделей и патч листопада (`tree-studio.js`). Деревья на папке RAGE MP отказывают до сборки и до записи (`rage-trees-veg-guard.js`); снятие (пустая работа) проходит. */
  handleIpc(IPC.WORKSHOP_PLAN_TREES, (event, input) =>
    trusted(event, async () => {
      const value = safeInput(input);
      await rageGuard(value);
      const storage = await installOptions();
      return planTreeStudio(value, nativeContext(), storage.stateDir);
    }),
  );
  handleIpc(IPC.WORKSHOP_APPLY_TREES, (event, input) =>
    trusted(event, async () => {
      const value = safeInput(input);
      await rageGuard(value);
      const storage = await installOptions();
      /* Ход сборки ядер по пачкам помощника — в окно по номеру работы (тем же каналом, что ход плана перекраски): без него 120 наборов — минуты тишины. */
      const operationId = String(value?.operationId || "")
        .replace(/[^a-z0-9._-]/gi, "")
        .slice(0, 120);
      const onProgress = operationId
        ? ({ done, total }) => {
            if (event.sender.isDestroyed()) return;
            event.sender.send(IPC.WORKSHOP_PLAN_PROGRESS, {
              operationId,
              step: "leaves",
              phase: "build",
              stage: "leaves",
              done,
              total,
              fraction: total ? done / total : 0,
            });
          }
        : null;
      delete value?.operationId;
      return applyTreeStudio(value, nativeContext(), storage.stateDir, {
        ...runtimeGuard,
        onProgress,
      });
    }),
  );
  const readBaseOffThread = createEffectsReader(
    new URL("./tree-leaves.js", import.meta.url).href,
    "readTreeLeavesBase",
    nativeContext,
  );
  /* Дерево кадра — модель игры одним GLB; разбор и листы — в своём потоке. */
  const readFrameOffThread = createEffectsReader(
    new URL("./tree-frame.js", import.meta.url).href,
    "readTreeFrame",
    nativeContext,
  );
  handleIpc(IPC.WORKSHOP_READ_TREE_FRAME, (event, input) =>
    trusted(event, async () => {
      const storage = await installOptions();
      return readFrameOffThread(safeInput(input), storage.stateDir);
    }),
  );
  handleIpc(IPC.WORKSHOP_READ_TREE_LEAVES, (event, input) =>
    trusted(event, async () => {
      const storage = await installOptions();
      return baseCache.get(safeInput(input), storage.stateDir, (request) =>
        readBaseOffThread(request, storage.stateDir),
      );
    }),
  );
}
