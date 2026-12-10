import { useEffect } from "react";
import { cloudCatalogIDPattern } from "../../catalog-utils.js";
import { doneToday, readDoneLog, useDoneLog } from "../downloads/done-log.js";
import {
  subscribeWorkshopInstalls,
  workshopInstallsSnapshot,
} from "../workshop/install-queue/queue.js";
import { reportAdventEvent } from "./advent-api.js";
import { applyEventResult } from "./advent-store.js";
import { sectionOfCatalogMod, toolOfWork } from "./task-places.js";

// Зачёт заданий (ТЗ 19.11.2026, раздел 0): когда человек поставил мод каталога или применил работу мастерской, окно говорит об
// этом серверу. Событие уходит в момент действия, а не при открытии открытки: считается и то, что сделано сегодня раньше.
// Время ставит сервер; повтор того же действия за день он не считает. Не дошло (нет связи, сервер сбоит) — хранится и уходит
// позже, но не дольше конца того же дня по Москве.
// Тела событий: `{ type: "catalog_install", section, mod_id }` и `{ type: "workshop_apply", tool }`.

export const EVENTS_KEY = "astral.season.events.v1";
const MSK_MS = 3 * 3600_000;
const PENDING_LIMIT = 60;
const RETRY_MS = 60_000;

/** День по Москве, `2026-12-14`: по нему событие живёт, пока не наступил следующий. */
export const mskDay = (at = Date.now()) =>
  new Date(at + MSK_MS).toISOString().slice(0, 10);

const attempt = (job, otherwise) => {
  try {
    return job();
  } catch {
    return otherwise;
  }
};

function readStore(storage, at) {
  const saved = attempt(() => JSON.parse(storage?.getItem(EVENTS_KEY)), null);
  const day = mskDay(at);
  if (!saved || saved.day !== day) return { day, pending: [], seen: [] };
  return {
    day,
    pending: Array.isArray(saved.pending) ? saved.pending : [],
    seen: Array.isArray(saved.seen) ? saved.seen : [],
  };
}

const isEvent = (event) =>
  event &&
  typeof event.key === "string" &&
  event.body &&
  (event.body.type === "catalog_install" ||
    event.body.type === "workshop_apply");

/**
 * Очередь событий зачёта. `report(body)` — отправка (ответ главного процесса: `{ ok, result, … }` или `{ ok: false }`),
 * `apply(answer)` — свежее задание в хранилище окна. Чистая логика без React: её гоняют тесты.
 */
export function createEventReporter({
  report,
  apply,
  storage = globalThis.localStorage,
  now = Date.now,
  later = (fn, ms) => globalThis.setTimeout(fn, ms),
}) {
  let state = readStore(storage, now());
  let sending = null;
  let retry = null;

  const save = () =>
    attempt(
      () =>
        storage?.setItem(
          EVENTS_KEY,
          JSON.stringify({
            day: state.day,
            pending: state.pending.slice(-PENDING_LIMIT),
            seen: state.seen.slice(-200),
          }),
        ),
      null,
    );
  // Сутки сменились: вчерашнее не добиваем (день прошёл, забрать подарок уже нельзя).
  const fresh = () => {
    const day = mskDay(now());
    if (state.day !== day) {
      state = { day, pending: [], seen: [] };
      save();
    }
  };

  async function flush() {
    if (sending) return sending;
    sending = (async () => {
      for (;;) {
        fresh();
        const event = state.pending.find(isEvent);
        if (!event) break;
        let answer;
        try {
          answer = await report(event.body);
        } catch {
          answer = { ok: false };
        }
        if (answer?.ok === false) {
          // Связи нет, не вошли или сервер сбоит: событие остаётся, пробуем снова позже.
          clearTimeout(retry);
          retry = later(() => void flush(), RETRY_MS);
          break;
        }
        state.pending = state.pending.filter((item) => item !== event);
        save();
        if (answer?.result === "counted") apply(answer);
      }
    })().finally(() => {
      sending = null;
    });
    return sending;
  }

  return {
    /**
     * Поставить событие в очередь; уже учтённое (`key`) не берётся. `again` — отправить ещё раз то, что уже учтено окном:
     * при открытии открытки сегодняшние установки досылаются (сервер повтор не считает, а потерянное засчитывается).
     */
    add(event, { again = false } = {}) {
      fresh();
      if (!isEvent(event)) return false;
      if (state.seen.includes(event.key)) {
        if (!again || state.pending.some((item) => item.key === event.key))
          return false;
      } else state.seen.push(event.key);
      state.pending.push({ key: event.key, body: event.body });
      save();
      void flush();
      return true;
    },
    flush,
    pending: () => state.pending.length,
    stop: () => clearTimeout(retry),
  };
}

// ── что считается событием ──

/** Запись журнала «Готово сегодня» → событие каталога; снятие и сброс не считаются, как и мод без UUID (сервер его не примет). */
export function eventOfDone(entry) {
  if (
    !entry ||
    entry.operation !== "install" ||
    !cloudCatalogIDPattern.test(String(entry.id ?? ""))
  )
    return null;
  return {
    key: `done:${entry.id}:${entry.at}`,
    body: {
      type: "catalog_install",
      section: sectionOfCatalogMod(entry.meta),
      mod_id: String(entry.id),
    },
  };
}

// Служебные работы оптимизации (синхронизация дальности прорисовки, текстур) человек не применял — не засчитываются.
const MAINTENANCE = /optimi[sz]/i;

/** Работа очереди мастерской → событие, когда она встала в игру; снятие, отказ и служебное — нет. */
export function eventOfWork(job) {
  if (!job || job.status !== "done" || job.operation === "remove") return null;
  if (MAINTENANCE.test(`${job.key} ${job.editor}`)) return null;
  return {
    key: `work:${job.id}:${job.attempt ?? 1}`,
    body: { type: "workshop_apply", tool: toolOfWork(job) },
  };
}

// ── подключение к окну ──

let reporter = null;
const shared = () =>
  (reporter ||= createEventReporter({
    report: reportAdventEvent,
    apply: applyEventResult,
  }));

/**
 * Слушает поставленные моды каталога и применённые работы мастерской и сообщает о них серверу. Монтируется вместе со слоем
 * сезона (в декабре). При появлении подбирает то, что сделано сегодня раньше: журнал «Готово сегодня» хранится в `localStorage`.
 */
export function useSeasonEvents(active) {
  const log = useDoneLog();
  useEffect(() => {
    if (!active) return;
    const queue = shared();
    for (const entry of doneToday(log)) {
      const event = eventOfDone(entry);
      if (event) queue.add(event);
    }
  }, [active, log]);
  useEffect(() => {
    if (!active) return undefined;
    const queue = shared();
    const look = (snapshot) => {
      for (const job of snapshot?.jobs ?? []) {
        const event = eventOfWork(job);
        if (event) queue.add(event);
      }
    };
    look(workshopInstallsSnapshot());
    const stop = subscribeWorkshopInstalls(look);
    // Вернулась связь или окно в фокусе — недошедшее уходит сразу, не ждёт минуты.
    const wake = () => void queue.flush();
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);
    return () => {
      stop();
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
    };
  }, [active]);
}

/** Открытка открыта: сегодняшние установки из журнала досылаются ещё раз («сделано до открытия» тоже считается). */
export function resendToday() {
  const queue = shared();
  for (const entry of doneToday(readDoneLog())) {
    const event = eventOfDone(entry);
    if (event) queue.add(event, { again: true });
  }
}

/** Для тестов: общая очередь событий заводится заново. */
export function resetSeasonEvents() {
  reporter?.stop();
  reporter = null;
}
