/*
 * Маска альфы листа в потоке (п.2 ведущей 04.12, память «Снаружи»). Лист своего источника отпускает картинку после загрузки на видеокарту (`sheet-release.js`),
 * а выбор поверхности читал из неё пиксель — теперь читает маску. Её считают из тех же WebP-байтов в потоке (`sheet-mask-worker.js`): распаковка и чтение
 * пикселей не идут в главном потоке окна (CLAUDE.md: «пиксельные циклы и чтение холста — в потоке»).
 *
 * Ответ — маска или `null`: потока нет, он не умеет (`createImageBitmap`, `OffscreenCanvas`), не ответил вовремя (`READY_MS`) или упал. При `null` лист
 * держит картинку, как прежде, и выбор поверхности читает её: откат без потерь, только без выигрыша памяти. Простой `IDLE_MS` — поток закрывается.
 */

const READY_MS = 3000;
const IDLE_MS = 15000;

const link = {
  thread: undefined,
  ready: null,
  serial: 0,
  calls: new Map(),
  readyTimer: 0,
  idleTimer: 0,
};

const deferred = () => {
  const call = {};
  call.promise = new Promise((resolve) => (call.resolve = resolve));
  return call;
};

/* Поток пропал: ждущие получают `null` (лист держит картинку), до конца окна масок нет. */
function collapse(thread) {
  if (link.thread !== thread) return;
  for (const call of link.calls.values()) call.resolve(null);
  link.calls.clear();
  clearTimeout(link.readyTimer);
  clearTimeout(link.idleTimer);
  thread?.terminate?.();
  link.thread = null;
  link.ready = Promise.resolve(false);
}

/* Работ нет `IDLE_MS` — поток закрывается; следующая маска откроет новый. */
function restLater(thread) {
  clearTimeout(link.idleTimer);
  if (link.calls.size) return;
  link.idleTimer = setTimeout(() => {
    if (link.thread !== thread || link.calls.size) return;
    thread.terminate?.();
    link.thread = undefined;
    link.ready = null;
  }, IDLE_MS);
}

function openThread() {
  if (typeof Worker !== "function") return null;
  try {
    const thread = new Worker(
      new URL("./sheet-mask-worker.js", import.meta.url),
      { type: "module" },
    );
    let settle = () => undefined;
    link.ready = new Promise((resolve) => (settle = resolve));
    thread.onmessage = ({ data }) => {
      if (data?.ready) {
        clearTimeout(link.readyTimer);
        settle(Boolean(data.able));
        if (!data.able) collapse(thread);
        return;
      }
      const call = link.calls.get(data?.id);
      if (!call) return;
      link.calls.delete(data.id);
      call.resolve(
        data.error || !data.bits
          ? null
          : { width: data.width, height: data.height, bits: data.bits },
      );
      restLater(thread);
    };
    thread.onerror = () => {
      settle(false);
      collapse(thread);
    };
    link.readyTimer = setTimeout(() => {
      settle(false);
      collapse(thread);
    }, READY_MS);
    return thread;
  } catch {
    return null;
  }
}

/** Маска альфы листа из WebP-байтов (`{ width, height, bits }`, `sheet-release.js: alphaMaskOf`) или `null`. Байты уходят копией: кэш окна их держит. */
export async function maskInThread(webp) {
  if (link.thread === undefined) link.thread = openThread();
  const thread = link.thread;
  if (!thread) return null;
  clearTimeout(link.idleTimer);
  const able = await link.ready;
  if (!able || link.thread !== thread) return null;
  const id = ++link.serial;
  const call = deferred();
  link.calls.set(id, call);
  try {
    thread.postMessage({ id, webp });
  } catch {
    link.calls.delete(id);
    restLater(thread);
    return null;
  }
  return call.promise;
}

/** Закрыть поток и забыть связь: для тестов и выхода окна. */
export function closeMaskThread() {
  clearTimeout(link.readyTimer);
  clearTimeout(link.idleTimer);
  for (const call of link.calls.values()) call.resolve(null);
  link.calls.clear();
  link.thread?.terminate?.();
  link.thread = undefined;
  link.ready = null;
}
