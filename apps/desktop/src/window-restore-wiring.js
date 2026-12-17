/*
 * Скрытое окно одной строкой для `main.js` (16.12.2026): ящик кадров хода и журнал «развернули → первый кадр»
 * (`hidden-window.js`). Всё, чего нет у `main.js` под рукой (контракт каналов, журнал, `app`), берётся здесь,
 * чтобы вызов в `main.js` остался одной короткой строкой. Сам журнал грузится по вызову (`import()`): потолок
 * исходников старта (`tests/main-startup-imports.test.js`) считает только то, что тянется статически.
 * Ящик (`hidden-mailbox.js`) нужен путям отправки статически; пока он не настроен, кадры идут окну как были.
 */
import { createRequire } from "node:module";
import ipcContract from "@modovik/contracts/ipc";
import { appLog } from "./app-log.js";

const { IPC_CHANNELS: IPC } = ipcContract;

/** `app` Electron; вне Electron (тесты в Node) — `null`: рабочий набор тогда просто не пишется в журнал. */
const electronApp = () => {
  try {
    return createRequire(import.meta.url)("electron")?.app ?? null;
  } catch {
    return null;
  }
};

/** Возвращает обещание ухода журнала; сбой подключения пишется в журнал приложения и старт не роняет. */
export const wireHiddenWindow = ({
  handleIpc,
  trusted,
  windowAttention,
  activeOperations,
}) =>
  import("./hidden-window.js")
    .then(({ startHiddenWindowCare }) =>
      startHiddenWindowCare({
        IPC,
        handleIpc,
        trusted,
        app: electronApp(),
        windowAttention,
        activeOperations,
        appLog,
      }),
    )
    .catch((error) =>
      appLog.record({
        level: "warn",
        source: "window-restore",
        message: `Журнал разворачивания окна не подключился: ${error?.message || error}`,
      }),
    );
