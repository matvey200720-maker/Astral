// Первый кадр после разворачивания (16.12.2026): окно, которое долго было свёрнуто, рисовалось секунд тридцать, и журнал об этом молчал.
// Здесь — окно меряет своё: от «страница снова видна» до второго кадра подряд (первый может быть старым, вытесненным видеочипом) и сколько
// долгих задач потока окно собрало за это время. Итог уходит главному процессу (`attention.frame`), он пишет строку «развернули → первый кадр».

const MIN_HIDDEN_MS = 1000;

/** Долгие задачи потока окна, пока идёт замер: сколько и самая долгая. Нет поддержки — нули. */
function watchLongTasks(PerformanceObserverClass) {
  const seen = { count: 0, longest: 0 };
  let observer = null;
  try {
    observer = new PerformanceObserverClass((list) => {
      for (const entry of list.getEntries()) {
        seen.count += 1;
        seen.longest = Math.max(seen.longest, entry.duration);
      }
    });
    observer.observe({ entryTypes: ["longtask"] });
  } catch {
    observer = null;
  }
  return () => {
    try {
      observer?.disconnect();
    } catch {
      // наблюдатель уже снят
    }
    return seen;
  };
}

/**
 * `report({ visibleToFrameMs, hiddenMs, longTasks, longestMs })` — итог замера; зовётся один раз на каждое скрытие дольше секунды.
 * Всё остальное — зависимости, которые подменяют тесты.
 */
export function createRestoreFrameProbe({
  report,
  doc = globalThis.document,
  now = () => (globalThis.performance?.now ? performance.now() : Date.now()),
  raf = (callback) => globalThis.requestAnimationFrame?.(callback),
  longTasks = watchLongTasks,
  PerformanceObserverClass = globalThis.PerformanceObserver,
  minHiddenMs = MIN_HIDDEN_MS,
} = {}) {
  let hiddenAt = null;
  let run = 0;

  function measure(hiddenMs) {
    run += 1;
    const mine = run;
    const startedAt = now();
    const stopWatching =
      typeof PerformanceObserverClass === "function"
        ? longTasks(PerformanceObserverClass)
        : () => ({ count: 0, longest: 0 });
    // Два кадра подряд: первый после показа бывает старым, из вытесненного видеочипом холста.
    raf(() =>
      raf(() => {
        const seen = stopWatching();
        if (mine !== run) return;
        report({
          visibleToFrameMs: Math.round(now() - startedAt),
          hiddenMs: Math.round(hiddenMs),
          longTasks: seen.count,
          longestMs: Math.round(seen.longest),
        });
      }),
    );
  }

  return {
    /** Зовётся на `visibilitychange` документа. */
    onVisibility() {
      if (!doc) return;
      if (doc.visibilityState === "hidden") {
        if (hiddenAt === null) hiddenAt = now();
        run += 1;
        return;
      }
      if (hiddenAt === null) return;
      const hiddenMs = now() - hiddenAt;
      hiddenAt = null;
      if (hiddenMs >= minHiddenMs) measure(hiddenMs);
    },
    stop() {
      run += 1;
      hiddenAt = null;
    },
  };
}
