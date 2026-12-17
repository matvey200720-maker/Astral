/*
 * Скрытое окно одной строкой для `main.js` (16.12.2026): ящик кадров хода (`hidden-mailbox.js`) и журнал «развернули → первый кадр»
 * (`restore-frame-log.js`). Порядок подписок важен: ящик отдаёт кадры окну раньше, чем журнал читает его отчёт.
 */
import { COALESCED_CHANNEL_NAMES, hiddenMailbox } from "./hidden-mailbox.js";
import { createRestoreFrameLog, setOfProcesses } from "./restore-frame-log.js";

/** Окно видно человеку: развёрнуто и не скрыто. Неизвестное окну считается видимым. */
export const shownInSnapshot = (snapshot) =>
  snapshot?.visible !== false && !snapshot?.minimized;

/** Кадр хода установки нужен, пока идёт его операция; остальные каналы операции не называют. */
export const operationIsLive = (IPC, activeOperations) => (channel, data) =>
  channel !== IPC.INSTALL_PROGRESS ||
  !data?.operationId ||
  activeOperations.has(String(data.operationId));

export function startHiddenWindowCare({
  IPC,
  handleIpc,
  trusted,
  app,
  windowAttention,
  activeOperations,
  appLog,
  env = process.env,
}) {
  hiddenMailbox.configure({
    channels: COALESCED_CHANNEL_NAMES.map((name) => IPC[name]).filter(Boolean),
    shown: (contents) => shownInSnapshot(windowAttention.snapshotFor(contents)),
    live: operationIsLive(IPC, activeOperations),
  });
  /* Не склеивать: ASTRAL_HIDDEN_MAILBOX=0 — сравнение «до / после» на одной сборке (стенд замера). */
  const off = String(env.ASTRAL_HIDDEN_MAILBOX ?? "").trim() === "0";
  if (off) hiddenMailbox.configure({ channels: [] });
  else hiddenMailbox.follow(windowAttention);
  globalThis.__astralHiddenMailbox =
    hiddenMailbox; /* стенд замера (`scripts/perf/baseline/minimized-restore.mjs`) шлёт кадры тем же путём, что установка */
  const minHiddenMs = Number(env.ASTRAL_RESTORE_LOG_MIN_MS);
  return createRestoreFrameLog({
    IPC,
    handleIpc,
    trusted,
    windowAttention,
    mailbox: hiddenMailbox,
    sample: () => setOfProcesses(app),
    log: (entry) => appLog.record(entry),
    ...(Number.isFinite(minHiddenMs) &&
    minHiddenMs >= 0 &&
    env.ASTRAL_RESTORE_LOG_MIN_MS
      ? { minHiddenMs }
      : {}),
  });
}
