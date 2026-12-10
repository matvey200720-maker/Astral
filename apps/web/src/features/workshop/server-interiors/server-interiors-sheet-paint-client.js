/*
 * Очередь потока покраски листов. `paint(ключ, взять картинку листа, задание, взять свою картинку)` — готовая картинка листа или `null` (нет потока,
 * картинки или поток упал: лист остаётся как был). Картинки читают, только пока поток не знает их ключей.
 */

const startWorker = () =>
  new Worker(
    new URL("./server-interiors-sheet-paint-worker.js", import.meta.url),
    { type: "module" },
  );

export function createSheetPainter({ makeWorker = startWorker } = {}) {
  let worker = null;
  let serial = 0;
  const waiting = new Map();
  const known = new Set();
  const knownPictures = new Set();

  const drop = () => {
    worker?.terminate?.();
    worker = null;
    known.clear();
    knownPictures.clear();
    for (const resolve of waiting.values()) resolve({ error: "lost" });
    waiting.clear();
  };
  const thread = () => {
    if (worker) return worker;
    if (makeWorker === startWorker && typeof Worker !== "function") return null;
    try {
      worker = makeWorker();
    } catch {
      return null;
    }
    worker.onmessage = ({ data }) => {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    };
    worker.onerror = drop;
    return worker;
  };
  const ask = (message, transfer) =>
    new Promise((resolve) => {
      const target = thread();
      if (!target) {
        resolve({ error: "no worker" });
        return;
      }
      serial += 1;
      waiting.set(serial, resolve);
      target.postMessage({ id: serial, ...message }, transfer);
    });

  return {
    async paint(key, load, job, loadPicture) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const bitmap = known.has(key) ? null : await load();
        if (!bitmap && !known.has(key)) return null;
        const wantsPicture =
          job.kind === "places" && !knownPictures.has(job.picture);
        const picture = wantsPicture ? await loadPicture() : null;
        if (wantsPicture && !picture) return null;
        const answer = await ask(
          { key, bitmap, job, picture },
          [bitmap, picture].filter(Boolean),
        );
        if (answer.image) {
          known.add(key);
          if (job.kind === "places") knownPictures.add(job.picture);
          return answer.image;
        }
        known.delete(key);
        knownPictures.delete(job.picture);
        if (!answer.missing) return null;
      }
      return null;
    },
    close: drop,
  };
}
