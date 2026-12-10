/*
 * Поставка кадров цвета петли из IVF (`docs/fx-loops.md`, §5): `frame(index)` отдаёт `ImageBitmap` кадра с этим номером. Работает в потоке
 * (`loop-decode-worker.js`), логика отдельно от браузера: декодер, чанк и превращение кадра в картинку приходят снаружи, поэтому её проверяют тесты с
 * поддельным декодером.
 *
 * Как идёт декод. VP9 без перестановки кадров: кадры выходят в порядке подачи, у кадра `timestamp` = его номер. Кадр `index` показывается, когда декодер
 * получил все кадры от ближайшего ключевого до него. Проигрыватель просит кадры по возрастанию, поэтому декодер идёт вперёд без остановок; назад (шов
 * петли, перемотка шкалы) и далеко вперёд — перезапуск с ключевого кадра: ключевой есть каждые 30 кадров и на кадре `loopFrom`, так что шов петли
 * начинается без прогонки лишних кадров. `flush()` не зовётся при каждом кадре: после него декодер ждёт ключевой. Только если кадр не вышел за `idleMs`
 * (аппаратный декодер держит последние кадры) — один `flush()` и перезапуск при следующей просьбе.
 */
import { FOURCC_PNG, FOURCC_VP9, vp9Codec } from "@modovik/fx-loops/ivf.js";

const QUEUE_LIMIT = 6;
const IDLE_MS = 400;

/**
 * @param {object} options
 * @param {ReturnType<import("@modovik/fx-loops/ivf.js").readIvf>} options.ivf
 * @param {(handlers: { output(frame: object): void, error(error: Error): void }) => object} [options.createDecoder] — как `VideoDecoder`: `configure`, `decode`, `reset`, `flush`, `close`, `decodeQueueSize`, `ondequeue`
 * @param {(init: { type: "key" | "delta", timestamp: number, data: Uint8Array }) => object} [options.makeChunk] — `EncodedVideoChunk`
 * @param {(frame: object) => Promise<ImageBitmap>} options.toBitmap — картинка из кадра декодера; кадр закрывает она
 * @param {(bytes: Uint8Array) => Promise<ImageBitmap>} [options.pngBitmap] — кадры `PNG ` (тесты и песочница)
 * @param {number} [options.idleMs]
 * @returns {{ frame(index: number): Promise<ImageBitmap>, frameCount: number, width: number, height: number, close(): void, stats: { restarts: number, decoded: number } }}
 */
export function createFrameStream({ ivf, createDecoder, makeChunk, toBitmap, pngBitmap, idleMs = IDLE_MS, queueLimit = QUEUE_LIMIT }) {
  const count = ivf.frames.length;
  const stats = { restarts: 0, decoded: 0 };
  const base = { frameCount: count, width: ivf.width, height: ivf.height, stats };
  const outOfRange = (index) => !Number.isInteger(index) || index < 0 || index >= count;

  if (ivf.fourcc === FOURCC_PNG) {
    let closed = false;
    return {
      ...base,
      async frame(index) {
        if (closed) throw new Error("поток кадров закрыт");
        if (outOfRange(index)) throw new RangeError(`кадра ${index} нет в плите`);
        stats.decoded += 1;
        return pngBitmap(ivf.data(index));
      },
      close() {
        closed = true;
      },
    };
  }
  if (ivf.fourcc !== FOURCC_VP9) throw new Error(`IVF: кодек ${JSON.stringify(ivf.fourcc)} не поддерживается`);

  const config = { codec: vp9Codec(ivf.width, ivf.height), codedWidth: ivf.width, codedHeight: ivf.height, optimizeForLatency: true };
  /** index → [{ resolve, reject }] */
  const wanted = new Map();
  const inflight = new Set();
  let decoder = null;
  /** Следующий кадр на подачу; `null` — декодеру нужен ключевой (после перезапуска, сбоя, `flush`). */
  let next = null;
  let pumping = false;
  let closed = false;
  let wakeUp = null;

  const wake = () => {
    const fire = wakeUp;
    wakeUp = null;
    fire?.(false);
  };
  const sleep = (ms) =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        wakeUp = null;
        resolve(true);
      }, ms);
      wakeUp = (timedOut) => {
        clearTimeout(timer);
        resolve(timedOut);
      };
    });

  const settle = (index, bitmap, error) => {
    const waiting = wanted.get(index);
    wanted.delete(index);
    for (const job of waiting ?? []) (error ? job.reject(error) : job.resolve(bitmap));
  };
  const failAll = (error) => {
    for (const index of [...wanted.keys()]) settle(index, null, error);
  };

  function output(videoFrame) {
    const index = videoFrame.timestamp;
    inflight.delete(index);
    stats.decoded += 1;
    if (!wanted.has(index)) {
      videoFrame.close?.();
      wake();
      return;
    }
    const waiting = wanted.get(index);
    wanted.delete(index);
    Promise.resolve(toBitmap(videoFrame)).then(
      (bitmap) => {
        for (const job of waiting) job.resolve(bitmap);
        wake();
      },
      (error) => {
        for (const job of waiting) job.reject(error);
        wake();
      },
    );
  }

  function fail(error) {
    decoder = null;
    next = null;
    inflight.clear();
    failAll(error instanceof Error ? error : new Error(String(error?.message || error)));
    wake();
  }

  function startDecoder() {
    if (!decoder) decoder = createDecoder({ output, error: fail });
    else decoder.reset();
    decoder.configure(config);
    decoder.ondequeue = wake;
  }

  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      while (wanted.size && !closed) {
        const keys = [...wanted.keys()];
        const first = Math.min(...keys);
        const last = Math.max(...keys);
        const inRun = next !== null && (inflight.has(first) || first >= next);
        const jump = next !== null && first >= next && ivf.keyframeAtOrBefore(first) > next;
        if (!decoder || next === null || !inRun || jump) {
          startDecoder();
          next = ivf.keyframeAtOrBefore(first);
          inflight.clear();
          stats.restarts += 1;
        }
        let fedAny = false;
        while (next <= last && !closed && decoder) {
          if (decoder.decodeQueueSize > queueLimit) {
            await sleep(idleMs);
            continue;
          }
          const index = next;
          next += 1;
          inflight.add(index);
          fedAny = true;
          try {
            decoder.decode(makeChunk({ type: ivf.frames[index].key ? "key" : "delta", timestamp: index, data: ivf.data(index) }));
          } catch (error) {
            fail(error);
          }
        }
        if (!wanted.size || closed) break;
        if (!decoder) continue;
        const timedOut = await sleep(idleMs);
        if (timedOut && wanted.size && !fedAny) {
          /* декодер держит последние кадры: выпустить их и начать с ключевого при следующей просьбе */
          try {
            await decoder.flush();
          } catch (error) {
            fail(error);
            continue;
          }
          next = null;
          inflight.clear();
          await Promise.resolve();
          for (const index of [...wanted.keys()]) if (index <= last) settle(index, null, new Error(`кадр ${index}: декодер его не выдал`));
        }
      }
    } finally {
      pumping = false;
    }
  }

  return {
    ...base,
    frame(index) {
      if (closed) return Promise.reject(new Error("поток кадров закрыт"));
      if (outOfRange(index)) return Promise.reject(new RangeError(`кадра ${index} нет в плите`));
      return new Promise((resolve, reject) => {
        const jobs = wanted.get(index);
        if (jobs) jobs.push({ resolve, reject });
        else wanted.set(index, [{ resolve, reject }]);
        wake();
        pump();
      });
    },
    close() {
      closed = true;
      failAll(new Error("поток кадров закрыт"));
      wake();
      try {
        decoder?.close?.();
      } catch {
        /* уже закрыт */
      }
      decoder = null;
    },
  };
}
