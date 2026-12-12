/*
 * Загрузка петель для окна (`docs/fx-loops.md`, §4–§5): манифест набора, `loop.json` и плиты — через локальный API (`apps/api/src/fx-loops.js`). Окно ходит
 * только на свой origin; API качает с CDN и сверяет размер и sha256 по манифесту, адрес файла несёт хэш, кэш браузера вечный.
 *
 * Плита петли — три файла: `color-<размер>.ivf` (VP9 в IVF), `depth.bin` (глубина всех кадров, одна на карточку и полный предпросмотр) и `loop.json`. Файл
 * качается целиком одним запросом (карточка — до 3 МБ, полный предпросмотр — до 25 МБ вместе с глубиной), сжатые байты уходят в поток и лежат там; кадры
 * цвета (`ImageBitmap`, 8 МБ на кадр большой плиты) проигрыватель держит только вокруг места показа. Декод — в потоке (`loop-decode-worker.js`,
 * `frame-stream.js`). Набора нет — `list` пуст, и везде остаётся прежнее (кадры FX-сцен v1, прежние сцены).
 */
import { decodeDepthBin, u16ToMeters } from "@modovik/fx-loops/depth-codec.js";
import { DEPTH_FILE_NAME, POSTER_FILE_NAME, colorFileName, parseLoop, parseManifest, pickLoops } from "@modovik/fx-loops/format.js";
import { openPlateStream } from "./plate-env.js";

export const FX_LOOPS_API = "/api/fx-loops";
const MANIFEST_TTL_MS = 5 * 60 * 1000;
const MANIFEST_TIMEOUT_MS = 15_000;
/* Файл плиты — до десятков МБ: срок на «нет ответа», а не на всю загрузку (его продлевает каждый кусок). */
const FILE_TIMEOUT_MS = 60_000;

function within(promise, ms, what) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(what)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Адрес файла петли на локальном API; `name` — ключ `entry.files`, он идёт одним сегментом. */
export function loopFileUrl(entry, name, base = FX_LOOPS_API) {
  return `${base}/file/${entry.mode}/${entry.id}/${encodeURIComponent(name)}?sha=${entry.files[name].sha256}`;
}

/** Тот же файл заранее (`loop-warm.js`): API кладёт его на диск и отвечает 204 без тела. */
export function loopWarmUrl(entry, name, base = FX_LOOPS_API) {
  return `${base}/warm/${entry.mode}/${entry.id}/${encodeURIComponent(name)}?sha=${entry.files[name].sha256}`;
}

/** Постер петли (`docs/fx-loops.md`, §1.3) или `""`, если в наборе его нет. */
export const loopPosterUrl = (entry, base = FX_LOOPS_API) => (entry?.files?.[POSTER_FILE_NAME] ? loopFileUrl(entry, POSTER_FILE_NAME, base) : "");

/** Метры кадра `index` из u16 глубины (`{ width, height, data }`, строки сверху вниз). */
function depthFrameOf({ width, height, far, frames }, index) {
  const source = frames[index];
  if (!source) throw new RangeError(`глубины кадра ${index} нет`);
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i += 1) data[i] = u16ToMeters(source[i], far);
  return { width, height, data };
}

/**
 * Разбор плит: в потоке, а нет потока (тесты, старая среда) — на главном. `threads: false` — на главном потоке и при наличии `Worker`: окно-съёмщик печи собрано
 * одним файлом, поток из `import.meta.url` в нём не открыть.
 *   `video(bytes)` → `{ frameCount, width, height, frame(index): Promise<ImageBitmap>, close() }`
 *   `depth(bytes)` → `{ width, height, far, frameCount, frame(index): { width, height, data: Float32Array } }`
 */
export function createPlateDecoder({ threads = typeof Worker !== "undefined" } = {}) {
  let worker = null;
  let counter = 0;
  /* Номер жизни потока: упал и пересоздан — плиты, открытые в прежнем, в новом не лежат. */
  let generation = 0;
  const waiting = new Map();
  /* Поток упал (нехватка памяти, сбой декодера, непрочитанный ответ): все ждущие получают ошибку, а не висят вечно, и петля идёт дальше (`loop-player.js`). */
  const crash = (reason) => {
    const dead = worker;
    worker = null;
    generation += 1;
    dead?.terminate();
    const error = restartError(reason);
    for (const job of waiting.values()) job.reject(error);
    waiting.clear();
  };
  const start = () => {
    if (worker || !threads) return worker;
    worker = new Worker(new URL("./loop-decode-worker.js", import.meta.url), { type: "module" });
    const mine = worker;
    worker.onmessage = (event) => {
      const { id, error, ...result } = event.data;
      const job = waiting.get(id);
      waiting.delete(id);
      if (error) job?.reject(new Error(error));
      else job?.resolve(result);
    };
    worker.onerror = (event) => {
      event?.preventDefault?.();
      if (worker === mine) crash(`поток разбора упал: ${event?.message || "без сообщения"}`);
    };
    worker.onmessageerror = () => {
      if (worker === mine) crash("поток разбора: ответ не прочитан");
    };
    return worker;
  };
  const send = (message, transfer = []) =>
    new Promise((resolve, reject) => {
      const thread = start();
      if (!thread) return reject(new Error("нет потока"));
      counter += 1;
      waiting.set(counter, { resolve, reject });
      thread.postMessage({ id: counter, ...message }, transfer);
    });
  let keys = 0;
  const local = new Set();
  return {
    async video(bytes) {
      if (!threads) {
        const stream = await openPlateStream(new Uint8Array(bytes));
        local.add(stream);
        return { frameCount: stream.frameCount, width: stream.width, height: stream.height, frame: (index) => stream.frame(index), close: () => (local.delete(stream), stream.close()) };
      }
      keys += 1;
      const key = keys;
      const info = await send({ kind: "open", key, bytes }, [bytes]);
      const opened = generation;
      /* Поток после открытия пересоздан: плиты в нём нет, просить кадр бесполезно — источник откроет плиту заново. */
      const alive = () => opened === generation;
      return {
        frameCount: info.frameCount,
        width: info.width,
        height: info.height,
        frame: async (index) => {
          if (!alive()) throw restartError("поток разбора перезапущен");
          return (await send({ kind: "frame", key, index })).bitmap;
        },
        close: () => (alive() ? send({ kind: "close", key }).catch(() => {}) : Promise.resolve()),
      };
    },
    async depth(bytes) {
      const depth =
        !threads
          ? (() => {
              const decoded = decodeDepthBin(new Uint8Array(bytes));
              return { width: decoded.width, height: decoded.height, far: decoded.far, frameCount: decoded.frameCount, frames: decoded.frames };
            })()
          : await send({ kind: "depth", bytes }, [bytes]);
      return { width: depth.width, height: depth.height, far: depth.far, frameCount: depth.frameCount, frame: (index) => depthFrameOf(depth, index) };
    },
    dispose() {
      worker?.terminate();
      worker = null;
      for (const job of waiting.values()) job.reject(new Error("поток закрыт"));
      waiting.clear();
      for (const stream of local) stream.close();
      local.clear();
    },
  };
}

/** Ошибка «плиту надо открыть заново»: поток разбора упал или пересоздан, байты плиты в нём пропали. */
const restartError = (message) => Object.assign(new Error(message), { restart: true });

/** Файл целиком с ходом загрузки: `onBytes(получено)` на каждый кусок, если ответ отдаёт поток. */
async function readAll(response, onBytes, timeout, what) {
  if (!response.body?.getReader) {
    const buffer = await within(response.arrayBuffer(), timeout, `${what}: файл не дочитан`);
    onBytes(buffer.byteLength);
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await within(reader.read(), timeout, `${what}: загрузка остановилась`);
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    onBytes(total);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out.buffer;
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {{ video(bytes: ArrayBuffer): Promise<object>, depth(bytes: ArrayBuffer): Promise<object>, dispose?(): void }} [options.decoder]
 * @param {() => number} [options.now]
 * @param {{ manifest?: number, file?: number }} [options.timeouts]
 */
export function createLoopSource({ fetchImpl = (...args) => fetch(...args), decoder = null, now = () => Date.now(), base = FX_LOOPS_API, timeouts = {} } = {}) {
  const manifestTimeout = timeouts.manifest ?? MANIFEST_TIMEOUT_MS;
  const fileTimeout = timeouts.file ?? FILE_TIMEOUT_MS;
  let manifest = null;
  let manifestAt = 0;
  let pending = null;
  let sharedDecoder = decoder;

  /** Манифест набора или `null`: петель нет (SET пуст, набор не выложен, CDN недоступен). Сбой не бросает. */
  async function readManifest() {
    if (manifest && now() - manifestAt < MANIFEST_TTL_MS) return manifest;
    pending ??= (async () => {
      try {
        const response = await within(fetchImpl(`${base}/manifest`, { cache: "no-store" }), manifestTimeout, "манифест не ответил");
        if (!response.ok) return null;
        manifest = parseManifest(await within(response.text(), manifestTimeout, "манифест не дочитан"));
        manifestAt = now();
      } catch {
        /* прежний манифест, если был */
      }
      return manifest;
    })().finally(() => {
      pending = null;
    });
    return pending;
  }

  /** Петли режима из набора: записи манифеста в порядке показа. */
  async function list(query) {
    const current = await readManifest();
    return current ? pickLoops(current, query) : [];
  }

  async function fetchFile(entry, name) {
    const response = await within(fetchImpl(loopFileUrl(entry, name, base)), fileTimeout, `${entry.id}/${name}: нет ответа`);
    if (!response.ok) throw new Error(`${entry.id}/${name}: ${response.status}`);
    return response;
  }

  /**
   * Открыть петлю: `loop.json` разобран, плиты (`plates`) готовы отдавать кадры. Бросает с названием файла, если что-то не так.
   * Ничего больше `loop.json` не качается, пока проигрыватель не позовёт `prefetch`.
   */
  async function open(entry) {
    const loop = parseLoop(await (await fetchFile(entry, "loop.json")).text());
    if (loop.id !== entry.id || loop.mode !== entry.mode || loop.frameCount !== entry.frameCount) throw new Error(`${entry.id}/loop.json: петля не та, что в манифесте`);
    const decode = (sharedDecoder ??= createPlateDecoder());
    /** файл → { received, listeners, bytes: Promise<ArrayBuffer> } — один запрос на файл, сколько бы ни просили */
    const downloads = new Map();
    /** файл → сколько байт получено (не стирается, когда байты ушли в поток: ход загрузки не откатывается) */
    const received = new Map();
    /** размер плиты → Promise<поток кадров>; глубина — отдельно */
    const streams = new Map();
    let depthStore = null;
    let cancelled = false;

    const download = (name) => {
      let job = downloads.get(name);
      if (!job) {
        job = { listeners: new Set(), bytes: null };
        received.set(name, 0);
        job.bytes = fetchFile(entry, name)
          .then((response) =>
            readAll(
              response,
              (count) => {
                received.set(name, count);
                for (const listener of job.listeners) listener();
              },
              fileTimeout,
              `${entry.id}/${name}`,
            ),
          )
          .then((buffer) => {
            if (buffer.byteLength !== entry.files[name].bytes) throw new Error(`${entry.id}/${name}: размер ${buffer.byteLength}, в манифесте ${entry.files[name].bytes}`);
            return buffer;
          });
        job.bytes.catch(() => {
          downloads.delete(name);
          received.delete(name);
        });
        downloads.set(name, job);
      }
      return job;
    };
    /* Байты уходят в поток без копии: повторная просьба качает файл заново (из кэша API, быстро). */
    const takeBytes = async (name) => {
      const buffer = await download(name).bytes;
      downloads.delete(name);
      return buffer;
    };

    const streamOf = (size) => {
      if (!streams.has(size)) {
        const task = takeBytes(colorFileName(size)).then(async (buffer) => {
          const stream = await decode.video(buffer);
          if (cancelled) {
            stream.close?.();
            throw new Error("петля закрыта");
          }
          if (stream.frameCount !== loop.frameCount) {
            stream.close?.();
            throw new Error(`${entry.id}/${colorFileName(size)}: кадров ${stream.frameCount}, в loop.json ${loop.frameCount}`);
          }
          return stream;
        });
        task.catch(() => streams.get(size) === task && streams.delete(size));
        streams.set(size, task);
      }
      return streams.get(size);
    };
    const depthOf = () => {
      depthStore ??= takeBytes(DEPTH_FILE_NAME).then(async (buffer) => {
        const store = await decode.depth(buffer);
        if (store.frameCount !== loop.frameCount) throw new Error(`${entry.id}/${DEPTH_FILE_NAME}: кадров ${store.frameCount}, в loop.json ${loop.frameCount}`);
        return store;
      });
      depthStore.catch(() => (depthStore = null));
      return depthStore;
    };

    const plates = {
      /**
       * Скачать и открыть плиту размера `size` (цвет) и глубину, если `depth`. `warm` — обещание «можно показывать»: файлы получены целиком и открыты в
       * потоке (VP9 декодируется по требованию). `onProgress(получено, всего)` — байты файлов по размерам из манифеста.
       */
      prefetch(size, { depth = true, onProgress = null } = {}) {
        const names = [colorFileName(size), ...(depth ? [DEPTH_FILE_NAME] : [])];
        const total = names.reduce((sum, name) => sum + entry.files[name].bytes, 0);
        const report = () => onProgress?.(Math.min(total, names.reduce((sum, name) => sum + (received.get(name) ?? 0), 0)), total);
        /* Что уже ушло в поток, повторно не качается. */
        if (!streams.has(size)) download(colorFileName(size)).listeners.add(report);
        if (depth && !depthStore) download(DEPTH_FILE_NAME).listeners.add(report);
        report();
        const warmed = Promise.all([streamOf(size), depth ? depthOf() : null]).then(() => {
          onProgress?.(total, total);
        });
        return { warm: warmed, all: warmed };
      },
      /** Кадр `index` размера `size`: `{ color: ImageBitmap, depth: { width, height, data } | undefined }`. */
      async decode(index, size, { depth = true } = {}) {
        for (let attempt = 0; ; attempt += 1) {
          const task = streamOf(size);
          const [stream, store] = await Promise.all([task, depth ? depthOf() : null]);
          let color;
          try {
            color = await stream.frame(index);
          } catch (error) {
            /* Поток разбора упал вместе с плитой: качаем и открываем её заново, один раз на кадр; другой сбой — выше, в проигрыватель. */
            if (!error?.restart || attempt > 0 || cancelled) throw error;
            if (streams.get(size) === task) streams.delete(size);
            stream.close?.();
            continue;
          }
          if (cancelled) {
            color.close?.();
            throw new Error("петля закрыта");
          }
          return { color, depth: store ? store.frame(index) : undefined };
        }
      },
      release(_index, _size, frame) {
        frame?.color?.close?.();
      },
      cancel() {
        cancelled = true;
        for (const task of streams.values()) task.then((stream) => stream.close?.(), () => {});
        streams.clear();
        downloads.clear();
      },
    };
    return Object.defineProperty({ ...loop }, "plates", { value: plates, enumerable: false });
  }

  return { list, open, readManifest, dispose: () => sharedDecoder?.dispose?.() };
}

/** Общий источник окна: манифест читается один раз на карточку, предпросмотр и редакторы. */
let shared = null;
export const loopSource = () => (shared ??= createLoopSource());
