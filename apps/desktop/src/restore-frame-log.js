/*
 * «Развернули → первый кадр» (16.12.2026, жалоба: окно после долгого сворачивания рисовалось секунд тридцать, весь экран чёрный).
 *
 * До этого журнал о таком не знал: главный процесс видел `restore`, окно — `visibilitychange`, а время между ними нигде не писалось, и по журналу
 * нельзя было сказать, виснет окно или система долго возвращает ему память. Теперь на каждое разворачивание после сворачивания дольше `MIN_HIDDEN_MS`
 * пишется одна строка: сколько окно было скрыто, за сколько нарисовало первый кадр (по ответу самого окна), сколько кадров хода пропущено
 * ящиком (`hidden-mailbox.js`) и как менялся рабочий набор процессов Astral. Кадр дольше `SLOW_MS` — предупреждение; не пришёл за `GIVE_UP_MS` — ошибка
 * «окно не отвечает», и если кадр всё же пришёл, к ней добавляется итоговая строка.
 */

/** Короче этого скрытие не разбирается: щёлкнули на другое окно и вернулись. */
export const MIN_HIDDEN_MS = 30_000;
/** Дольше этого первый кадр считается медленным (цель владельца — меньше секунды). */
export const SLOW_MS = 1000;
/** Если кадра нет столько, пишется отдельное предупреждение. */
export const GIVE_UP_MS = 10_000;

const MEGABYTE = 1024;

const seconds = (ms) =>
  (Math.round(ms / 100) / 10).toFixed(1).replace(".", ",");
const minutesOf = (ms) => {
  if (ms < 90_000) return `${Math.round(ms / 1000)} с`;
  if (ms < 90 * 60_000) return `${Math.round(ms / 60_000)} мин`;
  return `${(ms / 3_600_000).toFixed(1).replace(".", ",")} ч`;
};
const finite = (value) =>
  Number.isFinite(Number(value)) && Number(value) >= 0
    ? Math.round(Number(value))
    : 0;

/** Рабочий набор процессов Astral по видам, МБ: окна, видеочипа, главного. Нет метрик — `null`. */
export function setOfProcesses(app) {
  try {
    const sizes = { window: 0, gpu: 0, main: 0 };
    for (const metric of app.getAppMetrics()) {
      const mb = Math.round((metric.memory?.workingSetSize || 0) / MEGABYTE);
      if (metric.type === "Tab") sizes.window += mb;
      else if (metric.type === "GPU") sizes.gpu += mb;
      else if (metric.type === "Browser") sizes.main += mb;
    }
    return sizes;
  } catch {
    return null;
  }
}

const setNote = (sizes) =>
  sizes ? `${sizes.window}/${sizes.gpu}/${sizes.main}` : "—";

/**
 * `windowAttention` — подписка на видимость окна; `mailbox` — ящик скрытого окна (отчёт выдачи); `sample()` — рабочий набор процессов;
 * `log(entry)` — журнал; `timers` и `now` подменяются в тестах.
 */
export function createRestoreFrameLog({
  IPC,
  handleIpc,
  trusted,
  windowAttention,
  mailbox = null,
  sample = () => null,
  log = () => {},
  now = () => Date.now(),
  timers = globalThis,
  minHiddenMs = MIN_HIDDEN_MS,
  slowMs = SLOW_MS,
  giveUpMs = GIVE_UP_MS,
}) {
  const hidden = new Map();
  const waiting = new Map();

  const note = (level, message) =>
    log({ level, source: "window-restore", message });

  function describe(entry, tookMs, reply) {
    const parts = [`свёрнуто ${minutesOf(entry.hiddenMs)}`];
    if (reply.windowMs !== null)
      parts.push(`окно нарисовало за ${reply.windowMs} мс после показа`);
    if (reply.longTasks)
      parts.push(
        `долгих задач окна: ${reply.longTasks}, самая — ${reply.longestMs} мс`,
      );
    const flushed = entry.flushed;
    if (flushed?.seen) {
      parts.push(
        `ход установки пока окно спало: ${flushed.seen} кадров, окну отдано ${flushed.sent}, склеено ${flushed.replaced + flushed.stale}`,
      );
    }
    const after = sample();
    parts.push(
      `рабочий набор окно/видеочип/главный, МБ: ${setNote(entry.before)} → ${setNote(entry.atShow)} → ${setNote(after)}`,
    );
    return `развернули → первый кадр за ${tookMs} мс (${parts.join("; ")})`;
  }

  function onShown(key, win) {
    const since = hidden.get(key);
    hidden.delete(key);
    if (since === undefined) return;
    const shownAt = now();
    const hiddenMs = shownAt - since.at;
    if (hiddenMs < minHiddenMs) return;
    const entry = {
      shownAt,
      hiddenMs,
      before: since.sizes,
      atShow: sample(),
      flushed: mailbox?.takeReport?.(win?.webContents) ?? null,
      late: false,
      timer: null,
    };
    waiting.set(key, entry);
    entry.timer = timers.setTimeout(() => {
      entry.late = true;
      note(
        "error",
        `развернули → первый кадр не пришёл за ${seconds(giveUpMs)} с: окно не отвечает (свёрнуто ${minutesOf(hiddenMs)}; рабочий набор окно/видеочип/главный, МБ: ${setNote(entry.before)} → ${setNote(entry.atShow)} → ${setNote(sample())})`,
      );
    }, giveUpMs);
    entry.timer?.unref?.();
  }

  function onHidden(key) {
    if (!hidden.has(key)) hidden.set(key, { at: now(), sizes: sample() });
    const old = waiting.get(key);
    if (old) {
      timers.clearTimeout(old.timer);
      waiting.delete(key);
    }
  }

  const unsubscribe = windowAttention.subscribe((snapshot, win) => {
    const key = win?.webContents ?? win ?? "window";
    const shown = snapshot?.visible !== false && !snapshot?.minimized;
    if (shown) onShown(key, win);
    else onHidden(key);
  });

  /** Ответ окна: «первый кадр после показа нарисован». */
  function frameShown(event, payload) {
    const key = event?.sender;
    const entry = waiting.get(key) ?? [...waiting.values()][0];
    const at = [...waiting.entries()].find(([, value]) => value === entry)?.[0];
    if (!entry) return false;
    timers.clearTimeout(entry.timer);
    waiting.delete(at);
    const tookMs = Math.max(0, now() - entry.shownAt);
    const reply = {
      windowMs: Number.isFinite(Number(payload?.visibleToFrameMs))
        ? finite(payload.visibleToFrameMs)
        : null,
      longTasks: finite(payload?.longTasks),
      longestMs: finite(payload?.longestMs),
    };
    if (entry.late)
      note(
        "info",
        `${describe(entry, tookMs, reply)}; кадр пришёл после предупреждения`,
      );
    else
      note(tookMs > slowMs ? "warn" : "info", describe(entry, tookMs, reply));
    return true;
  }

  if (IPC?.WINDOW_FIRST_FRAME && handleIpc) {
    handleIpc(IPC.WINDOW_FIRST_FRAME, (event, payload) =>
      trusted(event, () => frameShown(event, payload)),
    );
  }

  return {
    stop() {
      unsubscribe();
      for (const entry of waiting.values()) timers.clearTimeout(entry.timer);
      waiting.clear();
      hidden.clear();
    },
    frameShown,
    waitingCount: () => waiting.size,
  };
}
