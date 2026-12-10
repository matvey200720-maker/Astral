/*
 * Счёт листов вещи заранее, вне кадра щелчка (28.11.2026): обёртки — в потоке (где потока нет или он не поднялся — в окне между
 * кадрами), видимые доли — в окне порциями по 6 мс, каждая после своего кадра (одной очередью `setTimeout` порции шли подряд, и
 * кадр щелчка всё равно выходил долгим). Готовое кладётся в память сцены панели, и прежний `sceneItemElements` читает его даром.
 * Вещи считаются по одной: наведение на ряд вещей не заваливает окно.
 */
import {
  elementFactsPending,
  elementSharesInSteps,
  elementWrapJob,
  storeElementFacts,
} from "./item-elements.js";
import { wrapFacts } from "./item-wrap-facts.js";

const SLICE_MS = 6;
/* Окно без кадров (скрыто) не должно ждать вечно. */
const FRAME_WAIT_MS = 100;
/* После следующего кадра окна: порция не складывается с кадром щелчка и с прежней порцией. */
const breathe = () =>
  new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    if (typeof requestAnimationFrame === "function")
      requestAnimationFrame(() => setTimeout(finish, 0));
    setTimeout(finish, FRAME_WAIT_MS);
  });

/* Передышка, только когда с прошлой прошло больше порции. */
function sliced() {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE_MS) return;
    await breathe();
    since = performance.now();
  };
}

let worker;
let sequence = 0;
const waiting = new Map();

function startWorker() {
  if (typeof Worker !== "function") return null;
  try {
    const started = new Worker(
      new URL("./item-wrap-worker.js", import.meta.url),
      { type: "module" },
    );
    started.onmessage = ({ data }) => {
      const entry = waiting.get(data.id);
      if (!entry) return;
      waiting.delete(data.id);
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
    };
    /* Поток упал — ждавшие досчитываются в окне, дальше работа там же. */
    started.onerror = () => {
      started.terminate();
      worker = null;
      for (const entry of waiting.values())
        breathe().then(() => entry.resolve(wrapFacts(entry.job)));
      waiting.clear();
    };
    return started;
  } catch {
    return null;
  }
}

function wrapsOf(job) {
  if (worker === undefined) worker = startWorker();
  if (!worker) return breathe().then(() => wrapFacts(job));
  return new Promise((resolve, reject) => {
    sequence += 1;
    waiting.set(sequence, { resolve, reject, job });
    worker.postMessage({ id: sequence, job });
  });
}

async function prepare(scene, entity) {
  if (!elementFactsPending(scene, entity)) return;
  await breathe();
  const facts = await wrapsOf(elementWrapJob(scene, entity));
  const shares = await elementSharesInSteps(scene, entity, sliced());
  storeElementFacts(scene, entity, { ...facts, shares });
}

let queue = Promise.resolve();

/** Посчитать листы вещи `entity` сцены `scene`; обещание — когда `sceneItemElements` ответит без долгого счёта. */
export function prepareElementFacts(scene, entity) {
  const next = queue.then(() => prepare(scene, entity));
  queue = next.catch(() => {});
  return next;
}
