/*
 * Файловые вызовы мимо подмены asar в Electron.
 *
 * Electron подменяет `fs`: путь, который проходит через `*.asar`, читается как папка внутри архива, а сам архив
 * открывается и остаётся открытым до выхода процесса (без права на удаление). Для `app.old\resources\app.asar`
 * это значит: `fs.rm(app.old, { recursive: true })` спускается «внутрь» архива, не может стереть ни его, ни папку,
 * и лаунчер сам держит прежнюю версию до выхода (10.12.2026, обновление игрока упало на занятом app.old). Стирание
 * и обход прежних версий идут через `original-fs`; вне Electron (тесты) это обычный `node:fs`.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function pickFs() {
  if (process.versions?.electron) {
    try {
      return require("original-fs");
    } catch {
      // нет модуля (старый Electron) — обычный fs
    }
  }
  return require("node:fs");
}

/** `fs/promises` без подмены asar. */
export const plainFs = pickFs().promises;
