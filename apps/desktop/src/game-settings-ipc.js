/*
 * Каналы настроек графики и оптимизации Windows: шаблоны settings.xml
 * (чтение, запись, возврат «как было») и полный цикл оптимизации
 * анализ → план → применение → откат → история.
 *
 * Отдельный модуль по той же причине, что у установщика и хранилища:
 * `main.js` отвечает за жизненный цикл окна, а не за то, из чего состоит
 * сервис оптимизации. Сервис создаётся здесь же и лениво — как раньше в
 * `main.js`, — а всё, что привязано к окну и путям профиля, приходит
 * параметрами, поэтому регистрация проверяется тестом без Electron.
 */

import path from "node:path";
import {
  analyzeGameSettingsPreset,
  applyGraphicsEverywhere,
  configureGraphicsOriginalStore,
  readGraphicsEverywhere,
  restoreGraphicsEverywhere,
} from "./game-settings.js";
import {
  applyMouseEverywhere,
  readMouseEverywhere,
  restoreMouseEverywhere,
} from "./mouse-settings.js";
import { ANY_EDITION_GAME } from "./game-edition-processes.js";
import { appLog } from "./app-log.js";
import { configureSettingsFileLog } from "./settings-file-guard.js";

export function registerGameSettingsIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  installOptions,
  gtaSettingsPath,
  gtaSettingsStateDir,
  findGame,
  gameProcessRunning,
  emitOptimizationProgress,
}) {
  /* Исходник «до Astral» снимается перед любой записью в settings.xml —
     кем бы она ни была (ТЗ 08.10, задача 1). */
  configureGraphicsOriginalStore(gtaSettingsStateDir);
  /* Файл настроек стоял «Только чтение» — Astral снял атрибут, записал и вернул: одна строка в журнал (`settings-file-guard.js`). */
  configureSettingsFileLog((message) =>
    appLog.record({ level: "info", source: "game-settings", message }),
  );
  /*
   * Сервис оптимизации (`optimization.js` и три его модуля, ~90 КБ) грузится по первой заявке, а не со стартом: при запуске его
   * никто не зовёт (`tests/main-startup-imports.test.js`, 03.12.2026). Один сервис на всех: одновременные заявки ждут одну загрузку.
   */
  let optimizationService = null;
  function getOptimizationService() {
    optimizationService ||= import("./optimization.js")
      .then(({ createOptimizationService }) =>
        createOptimizationService({
          stateDir: async () => {
            const { stateDir } = await installOptions();
            return path.join(stateDir, "optimization");
          },
          settingsFile: gtaSettingsPath,
          resolveGame: findGame,
          gameProcessRunning,
          emitProgress: emitOptimizationProgress,
        }),
      )
      .catch((error) => {
        /* Не загрузился или не создался — следующая заявка пробует снова, как раньше. */
        optimizationService = null;
        throw error;
      });
    return optimizationService;
  }

  /*
   * Настройки графики (ТЗ 05.10, задача 15). Пока игра запущена, файл не
   * пишется: при выходе GTA V перепишет `settings.xml` своими значениями, и
   * «применено» оказалось бы неправдой.
   */
  async function ensureGameClosed() {
    /* Графика пишется в `settings.xml` обоих изданий, поэтому здесь мешает GTA любого издания (`game-edition-processes.js`): открытая Enhanced перепишет свой файл при выходе. */
    if (await gameProcessRunning(ANY_EDITION_GAME))
      throw new Error(
        "Закройте GTA V: при выходе игра перепишет settings.xml своими настройками.",
      );
  }

  handleIpc(IPC.READ_GAME_SETTINGS, (event) =>
    trusted(event, async () =>
      readGraphicsEverywhere(gtaSettingsPath(), await gtaSettingsStateDir()),
    ),
  );

  handleIpc(IPC.APPLY_GAME_SETTINGS, (event, input) =>
    trusted(event, async () => {
      await ensureGameClosed();
      /* Legacy и Enhanced — в оба файла, какие есть (ТЗ 08.10, задача 5). */
      return applyGraphicsEverywhere(
        safeInput(input),
        gtaSettingsPath(),
        await gtaSettingsStateDir(),
      );
    }),
  );

  handleIpc(IPC.RESTORE_GAME_SETTINGS, (event) =>
    trusted(event, async () => {
      await ensureGameClosed();
      return restoreGraphicsEverywhere(
        gtaSettingsPath(),
        await gtaSettingsStateDir(),
      );
    }),
  );

  /*
   * Чувствительность мыши (круг 6, 29.10.2026): числа в профиле игры
   * (`Profiles/<id>/pc_settings.bin`), а не в settings.xml; запись — только при
   * закрытой игре, по той же причине: при выходе GTA V перепишет профиль.
   */
  async function ensureProfileClosed() {
    if (await gameProcessRunning({ executable: "GTA5.exe" }))
      throw new Error(
        "Закройте GTA V: при выходе игра перепишет профиль со своими настройками мыши.",
      );
  }

  handleIpc(IPC.READ_MOUSE_SETTINGS, (event) =>
    trusted(event, async () =>
      readMouseEverywhere(gtaSettingsPath(), await gtaSettingsStateDir()),
    ),
  );

  handleIpc(IPC.APPLY_MOUSE_SETTINGS, (event, input) =>
    trusted(event, async () => {
      await ensureProfileClosed();
      return applyMouseEverywhere(
        safeInput(input),
        gtaSettingsPath(),
        await gtaSettingsStateDir(),
      );
    }),
  );

  handleIpc(IPC.RESTORE_MOUSE_SETTINGS, (event) =>
    trusted(event, async () => {
      await ensureProfileClosed();
      return restoreMouseEverywhere(gtaSettingsPath(), await gtaSettingsStateDir());
    }),
  );

  handleIpc(IPC.ANALYZE_GAME_SETTINGS, (event, input) =>
    trusted(event, () =>
      analyzeGameSettingsPreset(safeInput(input), gtaSettingsPath()),
    ),
  );

  /* Железо для рекомендации пресета на странице «Графика»: видеокарты, ОЗУ,
     потоки. Без разбора оптимизации — раздел «Оптимизация» скрыт, и полный
     разбор ради трёх чисел был бы тяжёлым. */
  handleIpc(IPC.READ_HARDWARE, (event) =>
    trusted(event, async () => (await getOptimizationService()).hardware()),
  );

  handleIpc(IPC.ANALYZE_OPTIMIZATION, (event, input) =>
    trusted(event, async () => (await getOptimizationService()).analyze(safeInput(input))),
  );

  handleIpc(IPC.PLAN_OPTIMIZATION, (event, input) =>
    trusted(event, async () => (await getOptimizationService()).plan(safeInput(input))),
  );

  handleIpc(IPC.APPLY_OPTIMIZATION, (event, input) =>
    trusted(event, async () => (await getOptimizationService()).apply(safeInput(input))),
  );

  handleIpc(IPC.ROLLBACK_OPTIMIZATION, (event, input) =>
    trusted(event, async () => (await getOptimizationService()).rollback(safeInput(input))),
  );

  handleIpc(IPC.OPTIMIZATION_HISTORY, (event) =>
    trusted(event, async () => (await getOptimizationService()).history()),
  );
}
