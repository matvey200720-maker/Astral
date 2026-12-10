/*
 * Каналы фильма мини-карты от прежней опции «HP по всему экрану»: проверка при запуске, штатный файл, запись итога.
 *
 * Свой ленивый модуль, а не часть `hud-surface-ipc.js`: окно спрашивает проверку через 20 с после старта у каждого с Legacy-игрой,
 * и первый вопрос грузил весь модуль прицела и мини-карты (~190 файлов) на главном потоке — остановка ~1 с (замер 30.11.2026).
 * Здесь статически только проверка (`minimap-film-check.js`); починка и итог грузятся по своей заявке, когда фильм испорчен.
 */
import { checkMinimapFilm } from "./minimap-film-check.js";

const repair = () => import("./minimap-film-repair.js");

export function registerMinimapFilmIpc({ IPC, handleIpc, trusted, safeInput, installOptions, nativeContext, minimapGuard }) {
  handleIpc(IPC.WORKSHOP_CHECK_MINIMAP_FILM, (event, input) =>
    trusted(event, async () => {
      const storage = await installOptions();
      return checkMinimapFilm(safeInput(input), storage.stateDir, minimapGuard);
    }),
  );

  handleIpc(IPC.WORKSHOP_APPLY_MINIMAP_FILM_REPAIR, (event, input) =>
    trusted(event, async () => {
      const value = safeInput(input);
      const storage = await installOptions();
      const { healMinimapFilm } = await repair();
      return healMinimapFilm(value, nativeContext(), storage.stateDir, minimapGuard);
    }),
  );

  handleIpc(IPC.WORKSHOP_REPORT_MINIMAP_FILM, (event, input) =>
    trusted(event, async () => {
      const storage = await installOptions();
      const { reportMinimapFilm } = await repair();
      return reportMinimapFilm(safeInput(input), storage.stateDir);
    }),
  );
}
