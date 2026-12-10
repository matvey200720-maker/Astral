/*
 * Предпросмотр мест части в окне каталога (WP5, 26.11.2026): общий конверт канала — `place-preview.js` (подпись и хост пакета,
 * отбор файлов, нить, кэш, отказы кодом). Ответ — `{ … }` либо `{ refused: { code, message } }`.
 *
 * Свой ленивый модуль, а не часть `arena-ipc.js`: первая заявка предпросмотра грузила весь модуль арены (~70 файлов, 3,3 МБ) на
 * главном потоке, хотя самому предпросмотру нужны пять (замер 30.11.2026). `place-preview.js` грузится по первой заявке, статического
 * `import` в графе старта нет (`tests/main-startup-imports.test.js`).
 */
import { provisionArchiveSupport } from "./loader-provisioner.js";

export function registerPlacePreviewIpc({ IPC, handleIpc, trusted, safeInput, installOptions, catalogPackages = null, nativeContext }) {
  handleIpc(IPC.WORKSHOP_PLACE_PREVIEW, (event, input) =>
    trusted(event, async () => {
      const { readPlacePreview } = await import("./place-preview.js");
      /* Ход скачивания идёт только окну, что просило (не всем окнам, как `WORKSHOP_PROGRESS`: тот читает плитка установки). */
      const progress = (payload) => {
        if (!event.sender.isDestroyed()) event.sender.send(IPC.WORKSHOP_PLACE_PREVIEW_PROGRESS, payload);
      };
      return readPlacePreview(safeInput(input), { installOptions, catalogPackages, provisionArchiveSupport, context: nativeContext(), progress });
    }),
  );
}
