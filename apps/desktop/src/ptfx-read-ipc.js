/*
 * Канал базы эффектов из игры (`WORKSHOP_READ_PTFX`): база читается один раз на состояние игры (`ptfx-base-cache.js`),
 * само чтение — в своём потоке.
 *
 * Свой ленивый модуль, а не часть `ptfx-ipc.js`: окно спрашивает базу при входе в редактор, и первый вопрос грузил на главном
 * потоке сборщики эффектов попадания, килл-эффекта и следа на экране (92 файла и 1,7 МБ исходников сверх старта, с sharp; счёт
 * 03.12.2026) — в отчётах игроков главный процесс в это время не отвечал секундами. Ответу нужны отпечаток, кэш и поток чтения:
 * сборщик (`ptfx-customizer.js`) грузит поток, а не главный процесс.
 */
import { createPtfxBaseCache } from "./ptfx-base-cache.js";
import { createEffectsReader } from "./game-read-host.js";
import { resolveRpfHelperExecutable } from "./rpf-composer.js";
import { readerEngine } from "./rust-readers/engine-run.js";

const READER_MODULE = new URL("./ptfx-customizer.js", import.meta.url).href;

/* Пересборки килл-эффекта и следа на экране (`patch-recompose.js`) раньше появлялись с первым чтением базы — с загрузкой
   `ptfx-ipc.js`. Теперь редактор вида догружает сама пересборка (`PATCH_RECOMPOSER_OWNERS`), от этого канала она не зависит. */

export function registerPtfxReadIpc({
  IPC,
  handleIpc,
  trusted,
  safeInput,
  nativeContext,
  installOptions,
  /* Кэш базы — параметром, чтобы тест регистрации не поднимал помощника. */
  ptfxBaseCache = createPtfxBaseCache({
    helperExecutable: () => resolveRpfHelperExecutable(),
    /* Базу читает движок (`ASTRAL_RUST_READERS`) — отпечаток зависит и от его сборки. */
    engineExecutable: () => readerEngine(READER_MODULE, "readPtfxBase", nativeContext),
  }),
}) {
  /* База из игры — в своём потоке с пределом памяти: редукс роняет поток, а не Astral (18.10). */
  const readBaseOffThread = createEffectsReader(READER_MODULE, "readPtfxBase", nativeContext);
  /* База эффектов читается из игры один раз на её состояние
     (`ptfx-base-cache.js`): повторный вход в редактор — без ожидания. */
  handleIpc(IPC.WORKSHOP_READ_PTFX, (event, input) =>
    trusted(event, async () => {
      const storage = await installOptions();
      return ptfxBaseCache.get(safeInput(input), storage.stateDir, (request) =>
        readBaseOffThread(request, storage.stateDir),
      );
    }),
  );
}
