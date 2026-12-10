/*
 * Каналы «Дыма из-под колёс»: план и применение. Чтение (дым игры, дрифт-машина
 * и полицейская машина для кадра) — в `wheel-smoke-read-ipc.js`: ему сборщик не нужен.
 *
 * Отдельный модуль по той же причине, что у фонарей и эффектов: `main.js`
 * отвечает за жизненный цикл окна, а не за то, из чего собирается дым.
 * Применение идёт под предохранителем Legacy (игра
 * закрыта, папка подтверждена, копии update.rpf в mods нет) и в рамке замка
 * мастерской (`WORKSHOP_APPLY_WHEEL_SMOKE` в `workshop-operations.js`).
 */

import {
  applyWheelSmoke,
  planWheelSmoke,
} from "./wheel-smoke.js";
import { legacyRuntimeGuard } from "./legacy-runtime-guard.js";

export function registerWheelSmokeIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  nativeContext,
  installOptions,
  runtimeGuard = legacyRuntimeGuard("настройки автомобиля", "Настройка автомобиля"),
}) {
  handleIpc(IPC.WORKSHOP_PLAN_WHEEL_SMOKE, (event, input) =>
    trusted(event, async () => {
      const storage = await installOptions();
      return planWheelSmoke(safeInput(input), nativeContext(), storage.stateDir);
    }),
  );

  handleIpc(IPC.WORKSHOP_APPLY_WHEEL_SMOKE, (event, input) =>
    trusted(event, async () => {
      const value = safeInput(input);
      const storage = await installOptions();
      return applyWheelSmoke(value, nativeContext(), storage.stateDir, runtimeGuard);
    }),
  );
}
