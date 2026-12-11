/*
 * Очередь рисунков обложек из данных работы (`DrawnCover.jsx`, 10.12.2026; владелец: «делай это оптимизированно, не дай бог у людей будет
 * сильно лагать»). Сборки и библиотека — десятки плиток разом; рисунок каждой (разбор штатной картинки, подкраска в потоке, печь)
 * ставится сюда и идёт строго по одному, каждый — в простое окна (`requestIdleCallback`, но не позже `IDLE_TIMEOUT_MS`): прокрутка и
 * щелчки идут первыми. Плитка ушла с экрана до своей очереди — её рисунок снимается и места не занимает.
 */

const IDLE_TIMEOUT_MS = 1000;
/* Дольше рисунок очередь не держит: следующая плитка не ждёт зависший. */
const JOB_LIMIT_MS = 10000;

const queue = [];
let busy = false;

function whenIdle(callback) {
  if (typeof globalThis.requestIdleCallback === "function")
    globalThis.requestIdleCallback(callback, { timeout: IDLE_TIMEOUT_MS });
  else setTimeout(callback, 16);
}

function pump() {
  if (busy || !queue.length) return;
  busy = true;
  whenIdle(async () => {
    const job = queue.shift();
    try {
      await Promise.race([
        job?.run(),
        new Promise((resolve) => setTimeout(resolve, JOB_LIMIT_MS)),
      ]);
    } catch {
      // рисунок не вышел — плитка покажет штатную картинку
    }
    busy = false;
    pump();
  });
}

/** Поставить рисунок `run` (асинхронный) в очередь; ответ — «снять», пока он не начался. */
export function queueDraw(run) {
  const job = { run };
  queue.push(job);
  pump();
  return () => {
    const index = queue.indexOf(job);
    if (index >= 0) queue.splice(index, 1);
  };
}

/** Сколько рисунков ждёт и идёт (для замеров и тестов). */
export const drawQueueSize = () => queue.length + (busy ? 1 : 0);
