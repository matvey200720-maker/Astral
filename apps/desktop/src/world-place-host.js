/*
 * Сборка места мира вне главного процесса (ТЗ 01.11.2026: зоны на настоящих зданиях): чтение сотен файлов игры и склейка миллионов вершин — в потоке со
 * своим пределом кучи, как у «Интерьеров» (`shop-scene-host.js`). Кончилась память — падает поток, а кадр отвечает «не собралось» словами.
 *
 * Поток один на всё приложение: ноутбук владельца греется, а человек листает зоны быстрее, чем они собираются. Очередь короткая: пролистанное отменяется
 * (`skipped`), и собирается то, на чём человек остановился; идущая сборка доводится до конца — её сцена ляжет в кэш и пригодится при возврате. Кроме фоновой
 * (места соседних зон заранее, 07.12): её прерывает первая же просьба человека.
 */
import fs from "node:fs/promises";
import { trackedWorker } from "./worker-census.js";
import { resourceEnvironment } from "./recolor-build-host.js";
import { workerRuntimeEnvironment } from "./runtime-paths.js";
import { defaultWorldPlaceEngine } from "./world-place-engine.js";
import { placePlanOn } from "./world-place-scene.js";

const WORKER_URL = new URL("./world-place-worker.js", import.meta.url);
const HEAP_LIMIT_MB = 3072;
/* Сколько просьб ждёт за идущей: прежние, что не дождались, отменяются. */
const QUEUE_LIMIT = 1;

function runWorker(task, { workerUrl, heapLimitMb, signal = null }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let worker;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      fn(value);
      void worker?.terminate().catch(() => {});
    };
    /* Фоновую сборку прервала просьба человека: поток гасится, ответ — «пролистано»; окно спросит это место снова. */
    const onAbort = () => settle(resolve, { skipped: true });
    if (signal?.aborted) {
      resolve({ skipped: true });
      return;
    }
    signal?.addEventListener("abort", onAbort);
    /* Замер (07.12, `report.ms`): `spawn` — пока поток поднялся и загрузил свои модули, `worker` — весь поток до ответа. */
    const began = Date.now();
    try {
      worker = trackedWorker("world-place", workerUrl, {
        workerData: { origin: task.origin, reach: task.reach, outline: task.outline || "", zonesRoot: task.zonesRoot || "", gameRoot: task.gameRoot, keys: task.keys || "", indexFile: task.indexFile || "", ...(task.indexOnly ? { indexOnly: true } : {}), ...(task.plan && placePlanOn() ? { plan: task.plan, ...(Number.isFinite(task.top) ? { top: task.top } : {}) } : {}), ...(task.overrides ? { own: task.own, noFacadeCopies: task.noFacadeCopies, overrides: task.overrides, packMaps: task.packMaps || [], packTypes: task.packTypes || [] } : {}) },
        env: { ...process.env, ...resourceEnvironment(), ...workerRuntimeEnvironment() },
        resourceLimits: { maxOldGenerationSizeMb: heapLimitMb },
      });
    } catch (error) {
      settle(reject, error);
      return;
    }
    worker.on("message", (message) => {
      if (message?.error) settle(reject, new Error(message.error));
      else if (message?.result?.indexed) settle(resolve, { indexed: true });
      else if (message?.result?.buffer) {
        const report = message.result.report;
        if (report?.ms) {
          const { loaded, ...ms } = report.ms;
          report.ms = { ...ms, spawn: loaded ? loaded - began : null, worker: Date.now() - began };
        }
        settle(resolve, { bytes: new Uint8Array(message.result.buffer), report });
      }
      else if (message?.result) settle(resolve, { reason: message.result.reason });
    });
    worker.on("error", (error) => {
      if (error?.code === "ERR_WORKER_OUT_OF_MEMORY") settle(resolve, { outOfMemory: true });
      else settle(reject, error);
    });
    worker.on("exit", (code) => settle(reject, new Error(`Сборка места остановилась (код ${code}).`)));
  });
}

/**
 * Очередь сборок: `build(task)` → `{ bytes, report }`, `{ reason }`, `{ outOfMemory: true }` или `{ skipped: true }` (пролистано, собирается другое).
 * `run(task, { signal })` — сама сборка: подменяют тесты.
 *
 * Фон (`task.background`, 07.12): места соседних зон заранее. Фоновая сборка идёт, только когда просьб человека нет, и ждёт не больше одной (окно просит
 * следующую, получив ответ). Просьба человека прерывает идущую фоновую (`signal`: поток гасится, ответ `{ skipped: true }`). `build.promote(task)` — человек
 * присоединился к фоновой (`readWorldPlaceScene`): она больше не фон, идёт первой и не прерывается.
 */
export function createWorldPlaceQueue({ run }) {
  let current = null;
  const waiting = [];
  let ahead = null;
  const next = () => {
    if (current) return;
    const job = waiting.shift() || ahead;
    if (!job) return;
    if (job === ahead) ahead = null;
    const controller = new AbortController();
    current = { job, controller };
    /* Замер (07.12, `report.ms.queue`): сколько просьба ждала идущую сборку. */
    const queued = Date.now() - (job.asked ?? Date.now());
    Promise.resolve()
      .then(() => run(job.task, { signal: controller.signal }))
      .then((result) => {
        if (result?.report?.ms) result.report.ms.queue = queued;
        return result;
      })
      .then(job.resolve, job.reject)
      .finally(() => {
        current = null;
        next();
      });
  };
  /* Человек ждёт — идущая фоновая сборка уступает. */
  const yieldAhead = () => {
    if (current?.job.task?.background) current.controller.abort();
  };
  const build = (task) =>
    new Promise((resolve, reject) => {
      const job = { task, resolve, reject, asked: Date.now() };
      if (task?.background) {
        ahead?.resolve({ skipped: true });
        ahead = job;
      } else {
        waiting.push(job);
        while (waiting.length > QUEUE_LIMIT) waiting.shift().resolve({ skipped: true });
        yieldAhead();
      }
      next();
    });
  build.promote = (task) => {
    if (!task?.background) return;
    task.background = false;
    if (ahead?.task !== task) return;
    const job = ahead;
    ahead = null;
    waiting.unshift(job);
    while (waiting.length > QUEUE_LIMIT) waiting.pop().resolve({ skipped: true });
    yieldAhead();
    next();
  };
  return build;
}

const fileBytes = async (file) => (await fs.stat(file).catch(() => null))?.size ?? -1;

/**
 * Одна сборка: движок (`world-place-engine.js`, за выключателем `ASTRAL_RUST_PLACE_SCENE=1`), а при любом его отказе — поток JS. `engine` — оболочка движка, `worker(task)` — поток
 * JS (`{ bytes, report }`, `{ reason }`, `{ outOfMemory }`, а с `indexOnly` — `{ indexed }`), `size(файл)` — размер файла или −1. Ответ движка — `{ file, bytes, report, timings }`
 * (сцена уже лежит в `task.cacheFile`) или `{ empty: true }`; `{ fallback }`, отказ и пропавший файл — путь JS.
 */
export function createPlaceRunner({ engine, worker, size = fileBytes }) {
  return async function run(task, { signal = null } = {}) {
    /* Подмены пака движок не умеет: такая сцена собирается только потоком JS. Фоновую сборку движок не прерывает — она доходит до конца. */
    if (task.cacheFile && !task.overrides && engine.available()) {
      try {
        const answer = await engine.build(task, { buildIndex: (indexTask) => worker({ ...indexTask, indexOnly: true }) });
        if (answer.empty) return { empty: true };
        if (answer.file && (await size(answer.file)) === answer.bytes) return answer;
      } catch (error) {
        engine.noteFailure(error);
      }
    }
    return worker(task, { signal });
  };
}

const queue = createWorldPlaceQueue({
  run: createPlaceRunner({ engine: defaultWorldPlaceEngine(), worker: (task, { signal = null } = {}) => runWorker(task, { workerUrl: WORKER_URL, heapLimitMb: HEAP_LIMIT_MB, signal }) }),
});

/** Сборка места в потоке: одна за раз, фон уступает человеку, см. `createWorldPlaceQueue`. */
export const buildWorldPlaceOffThread = (task) => queue(task);
buildWorldPlaceOffThread.promote = (task) => queue.promote(task);
