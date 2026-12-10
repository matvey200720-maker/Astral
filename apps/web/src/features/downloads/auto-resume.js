/*
 * Остановленная сетью загрузка продолжается сама (владелец 02.12.2026: «упал интернет или сервер — загрузка продолжается, а не начинается заново»).
 *
 * Строка «Загрузок» с `failed.kind === "network"` (обрыв, 5xx/429 источника, сетевой сбой при запросе гранта) повторяется:
 *   — сразу, когда окно получает событие `online`;
 *   — по таймеру 5 → 10 → 20 → 40 → 60 → 60… с, пока с первого отказа серии не прошло 30 минут; потом ждёт кнопки, как раньше.
 * Каждая попытка — тот же путь, что «Повторить» (свежий грант, докачка с `.part`): ход оболочки отдаёт его в `bind`.
 * Не повторяются: отменённые человеком (такой строки в очереди уже нет), повреждённый файл, нет места, запущена игра — у них другой `kind`.
 *
 * Серия ведётся по моду (`row.id`): «Повторить» убирает строку и ставит новую с другим `queueId`. Отказ, пришедший не позже
 * `SAME_SERIES_MS` после попытки, — продолжение той же серии; позже — новая серия с начала лестницы.
 */

export const AUTO_RESUME_STEPS_S = Object.freeze([5, 10, 20, 40, 60]);
export const AUTO_RESUME_WINDOW_MS = 30 * 60_000;
export const SAME_SERIES_MS = 5 * 60_000;
const ONLINE_STAGGER_MS = 300;
const FORGET_AFTER_MS = 60 * 60_000;

/** Строка, которую можно повторять сама: установка, остановленная сетью. */
export function isAutoResumable(row) {
  return (
    Boolean(row) &&
    row.operation === "install" &&
    row.failed?.kind === "network"
  );
}

/** Пауза перед попыткой номер `attempts` (с нуля), секунды. */
export function stepSeconds(attempts) {
  return AUTO_RESUME_STEPS_S[
    Math.min(Math.max(0, attempts), AUTO_RESUME_STEPS_S.length - 1)
  ];
}

/**
 * Расписание повторов. Время, таймеры и «есть ли сеть» подменяются в проверках; в приложении — один общий экземпляр (`autoResume`).
 * @param {{ now?: () => number, setTimer?: Function, clearTimer?: Function, isOnline?: () => boolean, retry?: (queueId: string) => void }} deps
 */
export function createAutoResume({
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  isOnline = () => true,
  retry = () => {},
} = {}) {
  const series = new Map(); // id мода → { since, attempts, lastAttemptAt }
  const planned = new Map(); // queueId → { id, dueAt, timer }
  const exhausted = new Set(); // queueId строк, у которых вышло окно в 30 минут
  const known = new Map(); // queueId → строка, остановленная сетью (последний снимок очереди)
  const fired = new Set(); // queueId строк, которые расписание само отправило на «Повторить»: `manual` их не считает нажатием человека
  const listeners = new Set();
  let handler = retry;
  let version = 0;

  const changed = () => {
    version += 1;
    for (const listener of [...listeners]) listener();
  };

  function seriesOf(id, create = true) {
    let record = series.get(id);
    if (
      record &&
      record.attempts > 0 &&
      now() - record.lastAttemptAt > SAME_SERIES_MS
    )
      record = undefined;
    if (!record && create) {
      record = { since: now(), attempts: 0, lastAttemptAt: 0 };
      series.set(id, record);
    }
    if (!record) series.delete(id);
    return record;
  }

  function cancel(queueId) {
    const entry = planned.get(queueId);
    if (!entry) return false;
    clearTimer(entry.timer);
    planned.delete(queueId);
    return true;
  }

  function fire(queueId) {
    const entry = planned.get(queueId);
    if (!entry) return;
    planned.delete(queueId);
    const record = series.get(entry.id);
    /* Сети нет — попытка бы только сожгла ступень: ждём ту же паузу ещё раз, а `online` разбудит раньше. */
    if (!isOnline()) {
      arm(
        queueId,
        entry.id,
        record ? stepSeconds(record.attempts) : stepSeconds(0),
      );
      changed();
      return;
    }
    if (record) {
      record.attempts += 1;
      record.lastAttemptAt = now();
    }
    changed();
    fired.add(queueId);
    handler(queueId);
  }

  function arm(queueId, id, seconds) {
    const delay = seconds * 1000;
    planned.set(queueId, {
      id,
      dueAt: now() + delay,
      timer: setTimer(() => fire(queueId), delay),
    });
  }

  return {
    /** Ход оболочки отдаёт сюда «Повторить» без сброса серии. */
    bind(fn) {
      handler = typeof fn === "function" ? fn : () => {};
    },

    /** Очередь изменилась: ждущим строкам — таймер, ушедшим — отмена. */
    sync(queue) {
      const rows = Array.isArray(queue) ? queue : [];
      known.clear();
      for (const row of rows)
        if (isAutoResumable(row)) known.set(row.queueId, row);
      let touched = false;
      for (const queueId of [...planned.keys()]) {
        if (!known.has(queueId)) touched = cancel(queueId) || touched;
      }
      for (const queueId of [...exhausted]) {
        if (!known.has(queueId)) {
          exhausted.delete(queueId);
          touched = true;
        }
      }
      for (const [queueId, row] of known) {
        if (planned.has(queueId) || exhausted.has(queueId)) continue;
        const record = seriesOf(row.id);
        if (now() - record.since >= AUTO_RESUME_WINDOW_MS) {
          exhausted.add(queueId);
        } else {
          arm(queueId, row.id, stepSeconds(record.attempts));
        }
        touched = true;
      }
      for (const [id, record] of series) {
        if (
          ![...known.values()].some((row) => row.id === id) &&
          now() - Math.max(record.lastAttemptAt, record.since) > FORGET_AFTER_MS
        )
          series.delete(id);
      }
      if (touched) changed();
    },

    /** Связь вернулась: все ждущие строки, и те, у кого окно вышло, повторяются сразу (с разбегом, чтобы не просить грант пачкой). */
    online() {
      let delay = 0;
      for (const [queueId, row] of known) {
        cancel(queueId);
        if (exhausted.delete(queueId)) series.delete(row.id);
        seriesOf(row.id);
        planned.set(queueId, {
          id: row.id,
          dueAt: now() + delay,
          timer: setTimer(() => fire(queueId), delay),
        });
        delay += ONLINE_STAGGER_MS;
      }
      changed();
    },

    /** Человек нажал «Повторить» сам: серия начинается заново (у неё снова 30 минут). Попытку самого расписания (`fired`) оболочка тоже проводит через неё — та не в счёт. */
    manual(row) {
      if (!row || fired.delete(row.queueId)) return;
      cancel(row.queueId);
      exhausted.delete(row.queueId);
      series.set(row.id, { since: now(), attempts: 0, lastAttemptAt: now() });
      changed();
    },

    /** Отказ только что случился и это не первая попытка серии — повторное уведомление человеку не нужно. */
    inSeries(id) {
      const record = seriesOf(id, false);
      return Boolean(record && record.attempts > 0);
    },

    /** Когда следующая попытка (мс с эпохи), если строка ждёт; иначе `null`. */
    dueAt(queueId) {
      return planned.get(queueId)?.dueAt ?? null;
    },

    /** У строки вышло окно в 30 минут: дальше только кнопка. */
    isExhausted: (queueId) => exhausted.has(queueId),

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,

    /** Остановить все таймеры (выход из оболочки, проверки); подписчики остаются. */
    dispose() {
      for (const queueId of [...planned.keys()]) cancel(queueId);
    },
  };
}

export const autoResume = createAutoResume({
  isOnline: () =>
    typeof navigator === "undefined" ? true : navigator.onLine !== false,
});
