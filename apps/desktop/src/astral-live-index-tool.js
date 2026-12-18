/*
 * Инструмент установщика «построить указатель штатных текстур» (15.12.2026, Astral ReShade, только альфа): тот,
 * что подставляется в `tools.astralLiveIndex` (`reshade-installer.js`). Построение — задача рабочего пула
 * (`heavy-work-jobs.js`, «astral-live-index»): разбор оглавлений и словарей игры ~1 с и ~400 МБ, главный поток не
 * занимает. Поток не поднялся — пул считает задачу тем же кодом в главном процессе (`heavy-work.js`).
 *
 * Модуль грузится по требованию (`import()`): к старту приложения он ничего не добавляет.
 */

/* Пул не должен держать установку дольше: двухгигабайтный update.rpf читается по оглавлению, секунда-две. */
export const LIVE_INDEX_TIMEOUT_MS = 90_000;

/**
 * Инструмент для `applyReshade` и `refreshLiveIndex`.
 *
 * @param {object} [options]
 * @param {() => Promise<{ run: Function }>} [options.pool] пул тяжёлой работы
 * @param {(env: object) => Promise<string>|string} [options.keysDirectory] папка ключей архивов (`ArchiveFix`)
 * @param {number} [options.timeoutMs]
 * @returns {(request: { gameRoot: string, env?: object }) => Promise<object|null>}
 */
export function createLiveIndexTool({
  pool = async () => (await import("./heavy-work.js")).heavyWork,
  keysDirectory = async (env) =>
    (await import("./loader-provisioner.js")).archiveSupportDirectory({ env }),
  timeoutMs = LIVE_INDEX_TIMEOUT_MS,
} = {}) {
  return async ({ gameRoot, env = process.env }) => {
    if (!gameRoot) return null;
    const work = await pool();
    return work.run(
      "astral-live-index",
      { gameRoot, keysDirectory: await keysDirectory(env) },
      { signal: AbortSignal.timeout(timeoutMs) },
    );
  };
}
