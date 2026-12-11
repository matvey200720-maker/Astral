/*
 * Запечка предпросмотра подложки большой карты в фоновом потоке плиток (10.12.2026).
 *
 * Замер в Electron, процессор ×4: после отпускания ползунка тона картинка подложки (Спутник 2731×4096, Графит
 * 2048×3072) ложилась через 1,7–2,3 с, и всё это время проходы кусками по 8 мс отнимали кадры у зума и ползунков.
 * Здесь окно только отдаёт копию пикселей (передачей владения, без второй копии на границе) и получает
 * готовый PNG (`bakeBaseCanvas` в `world-map-pixels.js`, те же функции пакета карты, что у окна).
 *
 * Поток — удобство, а не условие: где его нет (тесты, среда без `Worker`) или он упал, `bakeInWorker`
 * отвечает `null`, и окно считает само, как раньше (`runSliced`).
 */

let worker = null;
let retired = false;
let sequence = 0;
const waiting = new Map();

const settleAll = (value) => {
  const resolvers = [...waiting.values()];
  waiting.clear();
  resolvers.forEach((resolve) => resolve(value));
};

const retire = () => {
  worker?.terminate();
  worker = null;
  retired = true;
  settleAll(null);
};

const onAnswer = (event) => {
  const { id, result, error } = event.data || {};
  const resolve = waiting.get(id);
  if (!resolve) return;
  waiting.delete(id);
  resolve(error ? null : result || null);
};

function open() {
  if (worker || retired) return worker;
  if (typeof Worker !== "function" || typeof OffscreenCanvas !== "function") {
    retired = true;
    return null;
  }
  try {
    // Тот же поток, что у плиток установки: его кусок сборка закрывает лёгким уровнем (`obfuscate-app.mjs`).
    worker = new Worker(
      new URL("./world-map-tile-worker.js", import.meta.url),
      {
        type: "module",
      },
    );
    worker.onmessage = onAnswer;
    worker.onerror = (event) => {
      event.preventDefault?.();
      retire();
    };
  } catch {
    retired = true;
    worker = null;
  }
  return worker;
}

/** Есть ли поток для запечки: нет — окно считает само. */
export const bakeWorkerReady = () => Boolean(open());

/**
 * PNG предпросмотра из потока; `null` — потока нет или он не справился.
 * @param {object} job задание `bakeBaseCanvas`
 * @param {Transferable[]} transfer что уезжает насовсем (буферы пикселей кусков)
 * @returns {Promise<Blob|null>}
 */
export function bakeInWorker(job, transfer) {
  const target = open();
  if (!target) return Promise.resolve(null);
  return new Promise((resolve) => {
    sequence += 1;
    const id = sequence;
    waiting.set(id, resolve);
    try {
      target.postMessage({ id, type: "bake", job }, transfer);
    } catch {
      waiting.delete(id);
      resolve(null);
    }
  });
}
