/*
 * Где стоит главный поток (фикс 1 ТЗ 07.10.2026).
 *
 * Сторож (`main-watchdog.js`) замечает замирание только после него — по
 * опоздавшему таймеру — и знает лишь каналы окна, что были в работе. Если
 * же Windows закрыла зависшее окно, записи нет вовсе: 07.10 в 13:42 журнал
 * владельца оборвался на полуслове. Здесь — поток-наблюдатель: главный поток
 * отмечается в общей памяти на каждом такте сторожа, а наблюдатель, увидев,
 * что отметок нет дольше `stallMs`, снимает через инспектор профиль главного
 * потока и сразу пишет в журнал самый тяжёлый стек — пока поток ещё стоит.
 *
 * Наблюдатель спит, пока сторож не взведён (нет работы), и снимает один
 * профиль на одно замирание. Разбор профиля — `main-stall-profile.js`.
 *
 * Выход (08.12.2026, «Главный поток стоит 11,5 с» при закрытии у владельца 03, 05, 06 и 08.12). После `quit` цикл
 * событий кончается, и Node, разбирая процесс, ждёт каждый поток и запросы пула libuv: поток посреди долгого
 * машинного вызова держит процесс, а наблюдатель видел в этом замирание. Стенд (разбор
 * `docs/beta/incident-2026-12-08-exit-stall-and-focus-repeats.md`): поток в машинном вызове 20 с — выход 21 с и та же
 * строка «11,5 с; поток в машинном коде». Теперь `quitting(allowKill)` переводит наблюдателя в режим выхода: профиль
 * не снимается, а простой дольше `exitGraceMs` пишется как есть — и, если записи на диск не идёт (`allowKill`), процесс
 * завершается сразу.
 */

import path from "node:path";
import { trackedWorker } from "./worker-census.js";
import { APP_LOG_FILE } from "./app-log.js";

const WORKER_URL = new URL("./main-stall-sampler-worker.js", import.meta.url);

/* Стек, который не забрал отчёт о стопе, уходит отдельным отчётом (`MainStallStack`) через это время. */
const STACK_ALONE_MS = 30_000;

/**
 * `{ arm(), beat(), disarm(), consumeStack(), close() }` — такты сторожа.
 * Порог стека — тот же, что у отчёта о стопе (2 с).
 *
 * Метка замирания — отметка, после которой поток замолчал: `beat()` возвращает
 * прежнюю, наблюдатель шлёт ту, при которой решил снимать. `consumeStack(ms, mark)`
 * отдаёт отчёту о стопе только стек с этой меткой (03.12.2026: отчёту доставался
 * стек прошлого замирания, короче порога отчёта): готовый — сразу, снимаемый —
 * когда снимется (не дольше `ms`), иначе `null`. Поток не поднялся — все вызовы
 * пустые. `spawn` и `clock` подменяются в тестах.
 */
export function createStallSampler({
  userData,
  stallMs = 2000,
  sampleMs = 1500,
  workerUrl = WORKER_URL,
  logFile = null,
  onStack = null,
  exitGraceMs = 3000,
  spawn = trackedWorker,
  clock = Date.now,
} = {}) {
  const shared = new SharedArrayBuffer(24);
  const flags = new Int32Array(shared, 0, 4);
  const times = new Float64Array(shared, 16, 1);
  let worker = null;
  /* Последний готовый стек и ожидающие отчёта о стопе (каждый — со своей меткой). */
  let latest = null;
  const waiters = [];
  const wakeWaiters = (mark, entry) => {
    for (let index = waiters.length - 1; index >= 0; index -= 1) {
      if (waiters[index].mark === mark) waiters.splice(index, 1)[0].wake(entry);
    }
  };
  try {
    worker = spawn("stall-sampler", workerUrl, {
      workerData: { shared, stallMs, sampleMs, exitGraceMs, userData, logFile: logFile || path.join(userData, APP_LOG_FILE) },
    });
    worker.unref();
    worker.on("error", () => {
      worker = null;
    });
    worker.on("message", (message) => {
      if (message?.type !== "stall") return;
      if (message.failed) {
        if (latest?.message.mark === message.mark) latest = null;
        wakeWaiters(message.mark, null);
        return;
      }
      const entry = { message, used: false };
      latest = entry;
      wakeWaiters(message.mark, entry);
      /* Стек не забрали за `STACK_ALONE_MS` — отчёт команде отдельно (20.10), как и раньше. */
      setTimeout(() => {
        if (entry.used) return;
        entry.used = true;
        try {
          onStack?.(message);
        } catch {
          /* Отчёт — дополнение к журналу. */
        }
      }, STACK_ALONE_MS).unref?.();
    });
  } catch {
    worker = null;
  }
  return {
    get alive() {
      return Boolean(worker);
    },
    /** Отметка такта; возвращает прежнюю — метку замирания, если этот такт опоздал. */
    beat() {
      const before = times[0];
      times[0] = clock();
      return before;
    },
    arm() {
      times[0] = clock();
      Atomics.store(flags, 0, 1);
      Atomics.notify(flags, 0);
    },
    disarm() {
      Atomics.store(flags, 0, 0);
      Atomics.notify(flags, 0);
    },
    /**
     * Приложение выходит (`quit`): тактов больше не будет. Простой дольше `exitGraceMs` — процесс ждёт чужую работу
     * (поток в машинном вызове, пул libuv); `allowKill` — записи на диск нет, процесс можно завершить сразу.
     */
    quitting(allowKill) {
      Atomics.store(flags, 2, allowKill ? 1 : 0);
      Atomics.store(flags, 1, 1);
    },
    /**
     * Стек замирания с меткой `mark` для отчёта о стопе: готовый — сразу, иначе
     * ждёт, пока рабочий поток его снимет (не дольше `ms`). `null` — стека не будет.
     * Ждёт и тогда, когда стек ещё не начат: отчёт о стопе идёт на первом
     * такте после разморозки, раньше сигнала рабочего потока. Без метки стека
     * нет: чей он, сказать нельзя.
     */
    consumeStack(ms = 4000, mark = undefined) {
      if (mark === undefined) return Promise.resolve(null);
      if (latest && !latest.used && latest.message.mark === mark) {
        latest.used = true;
        return Promise.resolve(latest.message);
      }
      if (!worker) return Promise.resolve(null);
      return new Promise((resolve) => {
        const waiter = {
          mark,
          wake(entry) {
            clearTimeout(timer);
            if (entry) entry.used = true;
            resolve(entry ? entry.message : null);
          },
        };
        const timer = setTimeout(() => {
          const at = waiters.indexOf(waiter);
          if (at >= 0) waiters.splice(at, 1);
          resolve(null);
        }, ms);
        waiters.push(waiter);
      });
    },
    async close() {
      await worker?.terminate().catch(() => {});
      worker = null;
    },
  };
}
