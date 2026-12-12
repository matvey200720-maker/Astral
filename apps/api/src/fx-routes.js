import { createCdnPool } from "./cdn-parts.js";
import { fxHitKitsFromEnv } from "./fx-hit-kits.js";
import { fxLoopsFromEnv } from "./fx-loops.js";
import { fxScenesFromEnv } from "./fx-scenes.js";

/*
 * Маршруты предпросмотра эффектов. Кадры GTA V с глубиной (docs/fx-scenes.md, fx-scenes.js) и живые петли эффектов (docs/fx-loops.md, fx-loops.js) — с CDN,
 * по манифесту и хэшу; пока SET петель пуст, их ответ 404 и всё остаётся по-прежнему. Сцены и петли качают с CDN через одни соединения (cdn-parts.js):
 * части в несколько соединений, просьба окна раньше прогрева. `warm` — петли редакторов заранее, пока человек на полке (loop-warm.js в окне): файл на диск,
 * ответ 204 без тела. `pool` — общий с другими походами API на CDN (`server.js`): у всех один потолок соединений, прогрев уступает всем.
 */
export function mountFxRoutes(
  app,
  runtimeRoot,
  { env = process.env, pool = createCdnPool() } = {},
) {
  const fxScenes = fxScenesFromEnv(runtimeRoot, env, { pool });
  app.get("/api/fx-scenes/manifest", fxScenes.manifest);
  app.get("/api/fx-scenes/file/:mode/:weaponClass/:id/:name", fxScenes.file);
  const fxLoops = fxLoopsFromEnv(runtimeRoot, env, { pool });
  app.get("/api/fx-loops/manifest", fxLoops.manifest);
  app.get("/api/fx-loops/file/:mode/:id/:name", fxLoops.file);
  app.get("/api/fx-loops/warm/:mode/:id/:name", fxLoops.warm);
  /* «Ядра попаданий» редуксов (`packages/fx-loops/hit-kit.js`): разбор ядра автора, что сделала сборка редукса. */
  const fxHitKits = fxHitKitsFromEnv(runtimeRoot, env, { pool });
  app.get("/api/fx-hit-kits/kit/:id", fxHitKits.kit);
  app.get("/api/fx-hit-kits/file/:id/:name", fxHitKits.file);
}
