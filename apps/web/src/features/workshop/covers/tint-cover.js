import { workSignature } from "../install-queue/signature.js";
import { readCoverFrame, writeCoverFrame } from "./cover-frames.js";
import { STOCK_COVER_SIZE } from "./stock-covers.js";
import { TINT_VERSION, TINT_WORKERS, tintableKind } from "./tint-kinds.js";

/*
 * Штатная картинка вида, перекрашенная по работе (10.12.2026, слово владельца: «превьюшки — как мод будет выглядеть … не стандартное, а то,
 * как ты сделал»; и: «делай это оптимизированно, не дай бог у людей будет сильно лагать»). Окно разбирает штатную картинку (`img.decode` и
 * `createImageBitmap`) и отдаёт её потоку подкраски своего вида (`tint-worker*.js`) без копии; разбор работы, счёт по пикселям и WebP — там. Ответ —
 * `data:`-адрес или `null` (красить нечего, нет потока: тесты, старое окно).
 *
 * Одна работа — одна картинка, один раз: ключ — версия подкраски, вид, адрес штатной картинки и подпись работы (`workSignature`). Готовая
 * картинка лежит в памяти окна и в хранилище обложек (`cover-frames.js`, IndexedDB): при следующем запуске она читается, а не считается
 * заново. Две плитки одной работы (сборка и библиотека) ждут один счёт. Поток живёт, пока есть работа, и закрывается после простоя; живёт
 * один поток за раз: другой вид — прежний закрывается (очередь `drawn-queue.js` и так рисует по одному).
 */

const MEMORY_LIMIT = 60;
const TINT_LIMIT_MS = 6000;
/* Сколько поток подкраски ждёт следующую работу, прежде чем закрыться и отдать память. */
const WORKER_IDLE_MS = 20000;

/*
 * «Красить нечего» (работа во всём «как в игре») тоже ложится в хранилище — меткой вместо картинки: при следующем запуске плитка такой
 * работы сразу ставит штатную картинку, а не ждёт поток ради ответа «нечего».
 */
export const NOTHING_TO_TINT = "data:image/none,";

const memory = new Map();
const running = new Map();

/* Потоки по видам (`TINT_WORKERS`): `new URL(…)` — буквально, иначе сборка не найдёт файл потока. */
const SPAWN = Object.freeze({
  streets: () =>
    new Worker(new URL("./tint-worker.js", import.meta.url), {
      type: "module",
    }),
  sky: () =>
    new Worker(new URL("./tint-worker-sky.js", import.meta.url), {
      type: "module",
    }),
  arenas: () =>
    new Worker(new URL("./tint-worker-arenas.js", import.meta.url), {
      type: "module",
    }),
  billboards: () =>
    new Worker(new URL("./tint-worker-billboards.js", import.meta.url), {
      type: "module",
    }),
});

/* Живой поток: { group, thread }. Упавший поток запускается ещё раз, второе падение — в этом окне его больше нет (плитки берут штатную). */
let live = null;
const CRASH_LIMIT = 2;
const crashes = new Map();
const crashed = (group) => (crashes.get(group) || 0) >= CRASH_LIMIT;

function noteCrash(group, why) {
  crashes.set(group, (crashes.get(group) || 0) + 1);
  import("./cover-journal.js")
    .then(({ noteCoverFailure }) =>
      noteCoverFailure({
        kind: group,
        stage: "поток подкраски упал",
        why: String(why || "без слов").slice(0, 200),
      }),
    )
    .catch(() => {});
}
let jobId = 0;
let idleTimer = 0;
const waiting = new Map();

function closeWorker() {
  clearTimeout(idleTimer);
  idleTimer = 0;
  live?.thread.terminate?.();
  live = null;
  for (const done of waiting.values()) done(undefined);
  waiting.clear();
}

function restLater() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!waiting.size) closeWorker();
  }, WORKER_IDLE_MS);
}

const threadsAvailable = () =>
  typeof Worker === "function" &&
  typeof OffscreenCanvas === "function" &&
  typeof createImageBitmap === "function" &&
  !/jsdom/i.test(globalThis.navigator?.userAgent || "");

function tintWorker(kind) {
  const group = TINT_WORKERS[String(kind || "")];
  if (!group || !SPAWN[group] || crashed(group) || !threadsAvailable())
    return null;
  if (live?.group === group) return live.thread;
  closeWorker();
  try {
    const thread = SPAWN[group]();
    thread.onmessage = (event) => {
      const { id, url, error } = event.data || {};
      /* Сбой счёта в потоке — не «красить нечего»: ни в память, ни в хранилище он не ложится (иначе штатная картинка осталась бы у работы навсегда). */
      waiting.get(id)?.(
        error
          ? undefined
          : typeof url === "string" && url.startsWith("data:image/")
            ? url
            : null,
      );
      waiting.delete(id);
      if (!waiting.size) restLater();
    };
    thread.onerror = (event) => {
      noteCrash(group, event?.message);
      closeWorker();
    };
    live = { group, thread };
    return thread;
  } catch (error) {
    noteCrash(group, error?.message);
    return null;
  }
}

/** Ключ подкраски работы `state` вида `kind` поверх штатной картинки `stockUrl` или `null`, если красить нечем. */
export function tintKey(kind, state, stockUrl) {
  if (!tintableKind(kind) || !stockUrl || typeof state !== "string" || !state)
    return null;
  return `tint:${TINT_VERSION}|${kind}|${stockUrl}|${workSignature(state)}`;
}

/** Готовая подкраска из памяти окна — синхронно, для первой отрисовки плитки. */
export const tintedInMemory = (key) => (key ? (memory.get(key) ?? null) : null);

/** Подкраска этой работы уже посчитана в этом окне (картинка или «красить нечего»). */
export const tintSettled = (key) => Boolean(key) && memory.has(key);

function remember(key, url) {
  memory.delete(key);
  memory.set(key, url);
  while (memory.size > MEMORY_LIMIT) memory.delete(memory.keys().next().value);
}

/**
 * Подкраска из хранилища обложек (прошлые запуски): `data:`-адрес, `NOTHING_TO_TINT` («красить нечего») или `null` (ещё не считали).
 * Чтение IndexedDB — мимо главного потока.
 */
export async function storedTint(key) {
  if (!key) return null;
  if (memory.has(key)) return memory.get(key) || NOTHING_TO_TINT;
  const url = await readCoverFrame(key).catch(() => null);
  if (url === NOTHING_TO_TINT) {
    remember(key, null);
    return NOTHING_TO_TINT;
  }
  if (url) remember(key, url);
  return url || null;
}

async function stockBitmap(url) {
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();
  return createImageBitmap(image);
}

/* Ответ потока: картинка, `null` — «красить нечего» (запоминается и хранится), `undefined` — нет потока, сбой или долго (не запоминается,
   плитка возьмёт штатную). */
async function tintOffThread(kind, state, stockUrl) {
  const thread = tintWorker(kind);
  if (!thread) return undefined;
  const bitmap = await stockBitmap(stockUrl).catch(() => null);
  if (!bitmap) return undefined;
  const id = ++jobId;
  clearTimeout(idleTimer);
  const { width, height } = STOCK_COVER_SIZE;
  return Promise.race([
    new Promise((resolve) => {
      waiting.set(id, resolve);
      thread.postMessage({ id, bitmap, kind, state, width, height }, [bitmap]);
    }),
    new Promise((resolve) =>
      setTimeout(() => {
        if (waiting.delete(id) && !waiting.size) restLater();
        resolve(undefined);
      }, TINT_LIMIT_MS),
    ),
  ]);
}

/**
 * Перекрасить штатную картинку `stockUrl` вида `kind` по работе `state` (строка JSON): `data:`-адрес или `null`. Готовая картинка и
 * «красить нечего» (всё «как в игре», меткой `NOTHING_TO_TINT`) ложатся в хранилище обложек.
 */
export function tintedCover(kind, state, stockUrl) {
  const key = tintKey(kind, state, stockUrl);
  if (!key) return Promise.resolve(null);
  if (memory.has(key)) return Promise.resolve(memory.get(key));
  if (running.has(key)) return running.get(key);
  const job = tintOffThread(kind, state, stockUrl)
    .catch(() => undefined)
    .then((url) => {
      running.delete(key);
      if (url === undefined) return null;
      remember(key, url);
      writeCoverFrame(key, url || NOTHING_TO_TINT).catch(() => false);
      return url;
    });
  running.set(key, job);
  return job;
}

/** Для тестов: забыть картинки и поток. */
export function forgetTintedCovers() {
  memory.clear();
  running.clear();
  closeWorker();
  crashes.clear();
}
