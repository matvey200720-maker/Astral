/*
 * Каналы чтения «Дыма из-под колёс»: база дыма игры, дрифт-машина кадра и полицейская машина кадра маячков. В игру не пишут.
 *
 * Свой ленивый модуль, а не часть `wheel-smoke-ipc.js`: окно спрашивает базу при входе в редактор, и первый вопрос грузил на
 * главном потоке сборщик дыма с sharp (16 файлов и 0,3 МБ исходников сверх старта и нативная библиотека; счёт 03.12.2026) — в
 * отчётах игроков главный процесс в это время не отвечал секундами. Всё чтение идёт в потоках: главному процессу нужны кэш и
 * адреса модулей для потока.
 */
import { createWheelSmokeBaseCache } from "./wheel-smoke-base-cache.js";
import { createEffectsReader, createGameReader } from "./game-read-host.js";

/* Пересборку дыма (`patch-recompose.js`) сборщик регистрирует при загрузке, а грузился он с первым чтением базы. Теперь его
   догружает сама пересборка (`PATCH_RECOMPOSER_OWNERS`), от этого канала она не зависит. */

export function registerWheelSmokeReadIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  nativeContext,
  installOptions,
  /* Правила-доноры и их листы читаются из игры один раз на её состояние:
     повторный вход в редактор — без ожидания. Параметром — для теста. */
  baseCache = createWheelSmokeBaseCache(),
}) {
  /* База из игры — в своём потоке с пределом памяти: редукс роняет поток, а не Astral (18.10). */
  const readBaseOffThread = createEffectsReader(new URL("./wheel-smoke.js", import.meta.url).href, "readWheelSmokeBase", nativeContext);
  handleIpc(IPC.WORKSHOP_READ_WHEEL_SMOKE, (event, input) =>
    trusted(event, async () => {
      const storage = await installOptions();
      return baseCache.get(safeInput(input), storage.stateDir, (request) =>
        readBaseOffThread(request, storage.stateDir),
      );
    }),
  );

  /* Машина кадра — дрифт-версия из игры игрока, только чтение; разбор
     модели — в своём потоке (`readWheelSmokeCar(input, stateDir, tools)`). */
  const readCarOffThread = createGameReader(new URL("./wheel-smoke-car.js", import.meta.url).href, "readWheelSmokeCar", nativeContext, {
    argsOf: (request, context, stateDir) => [request, stateDir],
    toolsAt: 2,
  });
  if (IPC.WORKSHOP_READ_WHEEL_SMOKE_CAR)
    handleIpc(IPC.WORKSHOP_READ_WHEEL_SMOKE_CAR, (event, input) =>
      trusted(event, async () => {
        const storage = await installOptions();
        return readCarOffThread(safeInput(input), storage.stateDir);
      }),
    );

  /* Полицейская машина кадра маячков и её запись `SirenSettings` как в игре — тоже только чтение и в своём потоке. */
  const readSirensOffThread = createGameReader(new URL("./vehicle-sirens-car.js", import.meta.url).href, "readVehicleSirensCar", nativeContext, {
    argsOf: (request, context, stateDir) => [request, stateDir],
    toolsAt: 2,
  });
  if (IPC.WORKSHOP_READ_VEHICLE_SIRENS)
    handleIpc(IPC.WORKSHOP_READ_VEHICLE_SIRENS, (event, input) =>
      trusted(event, async () => {
        const storage = await installOptions();
        return readSirensOffThread(safeInput(input), storage.stateDir);
      }),
    );
}
