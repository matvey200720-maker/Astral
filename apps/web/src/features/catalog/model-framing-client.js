/*
 * Кадр модели вне главного потока (`model-framing-worker.js`): границы и вписывание витрины считает поток, окно ждёт ответ обещанием.
 * Потока нет (тесты в jsdom, окружение без `Worker`), он упал или молчит дольше `ANSWER_MS` — то же считает окно (`model-framing-task.js`):
 * кадр выйдет тем же, только дороже. Поток один на окно и закрывается без работы через `IDLE_MS`.
 *
 * Точки уходят копией (`postMessage` без передачи владения): окну они нужны дальше — по ним же вписывается кадр при смене размера.
 */

import { framingBounds, framingFit } from "./model-framing-task.js";

const IDLE_MS = 30_000;
const ANSWER_MS = 5_000;

/* `undefined` — ещё не пробовали, `false` — потока нет или он отказал: дальше всё в окне. */
let worker;
let lastId = 0;
let idle = null;
const answers = new Map();

function local(message) {
  return message.type === "bounds"
    ? framingBounds(message.points)
    : framingFit(message.points, message.options);
}

function close(broken) {
  clearTimeout(idle);
  idle = null;
  const current = worker;
  worker = broken ? false : undefined;
  try {
    current?.terminate?.();
  } catch {
    /* уже закрыт */
  }
  for (const [, answer] of answers) answer.fallback();
  answers.clear();
}

function framingWorker() {
  if (worker !== undefined) return worker;
  worker = false;
  if (
    typeof Worker !== "function" ||
    /jsdom/i.test(globalThis.navigator?.userAgent || "")
  )
    return worker;
  try {
    const created = new Worker(
      new URL("./model-framing-worker.js", import.meta.url),
      { type: "module" },
    );
    created.onmessage = (event) => {
      const { id, error } = event.data || {};
      const answer = answers.get(id);
      if (!answer) return;
      answers.delete(id);
      if (error) answer.fallback();
      else answer.resolve(event.data);
    };
    created.onerror = () => close(true);
    worker = created;
  } catch {
    worker = false;
  }
  return worker;
}

function ask(message) {
  const current = framingWorker();
  if (!current) return Promise.resolve(local(message));
  clearTimeout(idle);
  idle = null;
  const id = ++lastId;
  return new Promise((resolve) => {
    let timer = null;
    const done = (value) => {
      clearTimeout(timer);
      answers.delete(id);
      if (!answers.size && worker)
        idle = setTimeout(() => close(false), IDLE_MS);
      resolve(value);
    };
    const answer = {
      resolve: (data) =>
        done(message.type === "bounds" ? data.bounds : data.fit),
      fallback: () => done(local(message)),
    };
    answers.set(id, answer);
    timer = setTimeout(() => close(true), ANSWER_MS);
    try {
      current.postMessage({ ...message, id });
    } catch {
      answer.fallback();
    }
  });
}

/** Робастные границы точек в потоке: `{ min, max, center }` (по три числа) или `null` у пустой модели. */
export function boundsOffThread(points) {
  return ask({ type: "bounds", points });
}

/** Камера вращающейся витрины в потоке: `{ distance, targetY }`. В `options` — только числа (`fov`, `aspect`, `pad`). */
export function fitOffThread(points, { fov, aspect, pad } = {}) {
  const options = {};
  if (fov !== undefined) options.fov = fov;
  if (aspect !== undefined) options.aspect = aspect;
  if (pad !== undefined) options.pad = pad;
  return ask({ type: "fit", points, options });
}
