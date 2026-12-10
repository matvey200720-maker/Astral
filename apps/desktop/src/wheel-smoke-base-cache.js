/*
 * Кэш базы дыма из-под колёс — без самого редактора дыма.
 *
 * База читается из игры один раз на её состояние — тем же кэшем, что база эффектов и фонарей (`ptfx-base-cache.js`), в своей
 * папке. Отдельный модуль (03.12.2026): канал чтения базы (`wheel-smoke-read-ipc.js`) берёт кэш отсюда и не грузит на главном
 * потоке сборщик дыма (`wheel-smoke.js`) с его sharp. Чтение идёт в потоке, и поток грузит `wheel-smoke.js` сам.
 */
import { resolveRpfHelperExecutable } from "./rpf-composer.js";
import { createPtfxBaseCache, sourceStampOf } from "./ptfx-base-cache.js";

/* Что читает базу дыма: поменялся код — база читается заново. */
const READER_MODULES = Object.freeze(["./wheel-smoke.js", "./ptfx-clip-regions.js", "./ptfx-base-cache.js"]);
const READER_PACKAGES = Object.freeze(["@modovik/ptfx-studio/wheel-smoke.js", "@modovik/ypt", "@modovik/dds"]);

/**
 * База дыма читается из игры один раз на её состояние — тем же кэшем, что
 * база эффектов и фонарей (`ptfx-base-cache.js`), в своей папке. Один на
 * главный процесс и на запекание песочницы (`scripts/bake-wheel-smoke-base.mjs`):
 * отпечаток у них обязан совпадать.
 */
export function createWheelSmokeBaseCache(options = {}) {
  return createPtfxBaseCache({
    helperExecutable: () => resolveRpfHelperExecutable(),
    sourceStamp: () => sourceStampOf(READER_MODULES, READER_PACKAGES),
    folder: "wheel-smoke-base",
    ...options,
  });
}
