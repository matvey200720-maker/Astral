/*
 * Общий потолок соединений Astral к CDN и серверу (08.12.2026, слово владельца: «чтобы всё быстро загружалось, а не грузилось подолгу»).
 *
 * Одно соединение с CDN даёт ~0,85 МБ/с, восемь — ~6 МБ/с, двенадцать — ~8 МБ/с (замер с ПК владельца 08.12, curl, пинг 64 мс). Поэтому файлы
 * качаются частями и по нескольку сразу, а чтобы закачки «Загрузок», редакторов и прогрева не открывали каждая своих десятков соединений, все
 * они берут место здесь. Шлюз один на процесс (`cdnGate()`, ключ в `globalThis`): в собранном Astral локальный API живёт в главном процессе
 * (`packaged-services.js`), так что окно, «Загрузки» и прогрев делят один потолок.
 *
 * Полосы:
 *   front   — человек ждёт: открыл редактор, нажал «Открыть», ролик по ▶, картинки каталога. Идёт первой; сверх потолка у неё есть запас
 *             `frontReserve`: картинки и редактор не стоят за частями «Загрузок».
 *   install — «Загрузки». Не начинает новый запрос, пока ждёт front.
 *   warm    — прогрев заранее: не больше `warmMax` соединений и только когда нет ни front, ни install, и `quietMs` после последнего похода front.
 * Уже идущие запросы не прерываются: полосы решают, кто начнёт следующим.
 *
 * Место занято от запроса до конца чтения тела (`gatedFetch`): дочитал, отменил, сбой — место свободно. Ответ-отказ (4xx/5xx) место не держит.
 * Тело молчит `idleReleaseMs` — место отпускается само (недочитанный ответ не съест потолок навсегда).
 *
 * `ASTRAL_CDN_PARTS=0` — по-старому: части выключены, шлюз не используется (замер A/B из одного коммита).
 */

export const GATE_CAPACITY = 8;
/* «Ускоренная загрузка». */
export const GATE_ACCELERATED = 12;
export const GATE_FRONT_RESERVE = 4;
export const GATE_WARM_MAX = 4;
export const GATE_QUIET_MS = 1500;
const IDLE_RELEASE_MS = 120_000;
const LANES = ["front", "install", "warm"];
const KEY = Symbol.for("astral.cdn-gate");

export const cdnPartsOn = (env = process.env) =>
  String(env?.ASTRAL_CDN_PARTS ?? "").trim() !== "0";

const laneOf = (lane) => (LANES.includes(lane) ? lane : "front");

function abortError(signal) {
  return Object.assign(new Error("The operation was aborted"), {
    name: "AbortError",
    code: "ABORT_ERR",
    cause: signal?.reason,
  });
}

/**
 * Ответ, чьё тело отпускает место шлюза, когда дочитано, отменено или сломалось. Заголовки, статус и адрес — прежние.
 * Ответ без тела и ответ-отказ отпускают место сразу.
 */
function holdUntilRead(response, release, idleMs) {
  const body = response?.body;
  if (!body || typeof body.getReader !== "function" || !response.ok) {
    release();
    return response;
  }
  const reader = body.getReader();
  let finished = false;
  let timer = null;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    release();
  };
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(finish, idleMs);
    timer.unref?.();
  };
  const stream = new ReadableStream(
    {
      start: arm,
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            finish();
            controller.close();
            return;
          }
          arm();
          controller.enqueue(value);
        } catch (error) {
          finish();
          controller.error(error);
        }
      },
      cancel(reason) {
        finish();
        return reader.cancel(reason);
      },
    },
    { highWaterMark: 0 },
  );
  if (response instanceof Response) {
    const wrapped = new Response(stream, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
    Object.defineProperty(wrapped, "url", { value: response.url });
    Object.defineProperty(wrapped, "redirected", {
      value: response.redirected,
    });
    return wrapped;
  }
  /* Подставной ответ (тесты): тот же объект, у которого тело — обёртка. */
  return Object.create(response, { body: { value: stream, enumerable: true } });
}

/**
 * @param {object} [options]
 * @param {number} [options.capacity] — потолок install и warm; front — до `capacity + frontReserve`
 * @param {number} [options.frontReserve]
 * @param {number} [options.warmMax]
 * @param {number} [options.quietMs] — прогрев ждёт столько после последнего похода front
 */
export function createCdnGate({
  capacity = GATE_CAPACITY,
  frontReserve = GATE_FRONT_RESERVE,
  warmMax = GATE_WARM_MAX,
  quietMs = GATE_QUIET_MS,
  idleReleaseMs = IDLE_RELEASE_MS,
  now = Date.now,
} = {}) {
  const waiting = { front: [], install: [], warm: [] };
  const running = { front: 0, install: 0, warm: 0 };
  /* Поднятые потолки «Ускоренной загрузки» — пока идёт её файл. */
  const raised = new Set();
  let frontAt = -Infinity;
  let wake = null;

  const ceiling = () =>
    Math.max(capacity, ...[...raised].map((mark) => mark.to));
  const total = () => running.front + running.install + running.warm;

  function later(ms) {
    if (wake) return;
    wake = setTimeout(() => {
      wake = null;
      pump();
    }, ms);
    wake.unref?.();
  }

  function allowed(lane) {
    const busy = total();
    if (lane === "front") return busy < ceiling() + frontReserve;
    if (waiting.front.length) return false;
    if (lane === "install") return busy < ceiling();
    if (busy >= ceiling() || running.warm >= warmMax) return false;
    if (running.front || running.install || waiting.install.length)
      return false;
    const wait = frontAt + quietMs - now();
    if (wait > 0) {
      later(wait);
      return false;
    }
    return true;
  }

  /* Полоса-функция читается заново, пока запрос ждёт: прогрев, который окно попросило сейчас, переходит в front. */
  function regroup() {
    for (const lane of LANES)
      for (const entry of [...waiting[lane]]) {
        const name = laneOf(entry.lane());
        if (name === entry.name) continue;
        waiting[lane].splice(waiting[lane].indexOf(entry), 1);
        entry.name = name;
        waiting[name].push(entry);
      }
  }

  function pump() {
    regroup();
    for (const lane of LANES)
      while (waiting[lane].length && allowed(lane))
        waiting[lane].shift().start();
  }

  /**
   * Место в полосе `lane`: `Promise<release>`. `lane` — строка или функция: функция читается, пока запрос ждёт (`refresh()` — прочесть
   * сейчас); начатый запрос остаётся в своей полосе до конца. Отмена `signal` до начала — отказ AbortError, место не занимается.
   */
  function acquire(lane = "front", signal = null) {
    const read = typeof lane === "function" ? lane : () => lane;
    if (signal?.aborted) return Promise.reject(abortError(signal));
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        const at = waiting[entry.name].indexOf(entry);
        if (at < 0) return;
        waiting[entry.name].splice(at, 1);
        reject(abortError(signal));
        pump();
      };
      const entry = {
        lane: read,
        name: laneOf(read()),
        start() {
          signal?.removeEventListener?.("abort", onAbort);
          const name = entry.name;
          running[name] += 1;
          if (name === "front") frontAt = now();
          let released = false;
          resolve(() => {
            if (released) return;
            released = true;
            running[name] -= 1;
            if (name === "front") frontAt = now();
            pump();
          });
        },
      };
      signal?.addEventListener?.("abort", onAbort, { once: true });
      waiting[entry.name].push(entry);
      pump();
    });
  }

  /** `fetch` под шлюзом: место берётся до запроса и отпускается с концом тела. `lane` — строка или функция (см. `acquire`). */
  function gatedFetch(fetchImpl = globalThis.fetch, lane = "front") {
    return async (url, init = {}) => {
      const release = await acquire(lane, init?.signal);
      let response;
      try {
        response = await fetchImpl(url, init);
      } catch (error) {
        release();
        throw error;
      }
      return holdUntilRead(response, release, idleReleaseMs);
    };
  }

  /** «Ускоренная загрузка»: потолок `to`, пока не вызван ответ. */
  function raise(to = GATE_ACCELERATED) {
    const mark = { to: Math.max(capacity, Math.floor(Number(to) || capacity)) };
    raised.add(mark);
    pump();
    return () => {
      if (raised.delete(mark)) pump();
    };
  }

  return {
    acquire,
    fetch: gatedFetch,
    raise,
    /** Прочесть полосы-функции ждущих запросов сейчас (прогрев стал нужен окну). */
    refresh: pump,
    stats: () => ({
      ceiling: ceiling(),
      running: { ...running },
      waiting: {
        front: waiting.front.length,
        install: waiting.install.length,
        warm: waiting.warm.length,
      },
    }),
  };
}

/** Шлюз этого процесса: один на главный процесс и API в нём. */
export function cdnGate() {
  globalThis[KEY] ??= createCdnGate();
  return globalThis[KEY];
}
