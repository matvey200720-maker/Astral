/*
 * Точка глаза зала общей сцены без работы в кадре щелчка: лучи `settleEye` идут в потоке (замер 01.12.2026 при ×4 — до 223 мс в обработчике
 * переключателя залов). Потоку уходят копии только тех сеток, что держат взгляд, без листов и имён. Ответ запоминается за выборкой помещения
 * (`roomAssetOf`), поэтому залы можно посчитать заранее, а щелчок получит готовое. Нет потока или он упал — считает окно.
 */

import { floorEye, settleEye, solid } from "./server-interiors-eye.js";

const defaultThread = () =>
  typeof Worker === "undefined"
    ? null
    : new Worker(new URL("./server-interiors-eye-worker.js", import.meta.url), { type: "module" });

let makeThread = defaultThread;
let thread = null;
let nextId = 1;
const waiting = new Map();
let answers = new WeakMap();
let floorAnswers = new WeakMap();

function drop(reason) {
  for (const entry of waiting.values()) entry.reject(new Error(reason));
  waiting.clear();
  thread?.terminate?.();
  thread = null;
}

/** Подмена потока (тест); `null` — вернуть настоящий и забыть посчитанное. */
export function useEyeThread(make) {
  drop("поток глаза заменён");
  makeThread = make || defaultThread;
  answers = new WeakMap();
  floorAnswers = new WeakMap();
}

function threadOf() {
  if (thread) return thread;
  const made = makeThread();
  if (!made) return null;
  made.onmessage = ({ data }) => {
    const entry = waiting.get(data.id);
    waiting.delete(data.id);
    if (!entry) return;
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.eye);
  };
  made.onerror = () => drop("поток глаза не ответил");
  thread = made;
  return thread;
}

/* Копии: буферы сцены окна нужны кадру и после расчёта. */
function payloadOf(asset) {
  const materials = (asset.materials || []).map(
    (material) => material && { alpha: material.alpha, decal: material.decal, dirt: material.dirt, doubleSided: material.doubleSided },
  );
  const meshes = [];
  const transfer = [];
  for (const mesh of asset.meshes || []) {
    if (!mesh.positions || !mesh.indices || !solid(materials[mesh.material])) continue;
    const positions = mesh.positions.slice();
    const indices = mesh.indices.slice();
    transfer.push(positions.buffer, indices.buffer);
    meshes.push({ material: mesh.material, part: mesh.part, entity: mesh.entity, positions, indices });
  }
  const parts = (asset.parts || []).map((part) => part && { group: part.group, room: part.room, bounds: part.bounds });
  return { asset: { meshes, materials, parts }, transfer };
}

/* `question` — `{ start, bounds }` (глаз помещения) или `{ floor }` (глаз этажа); `here` — тот же расчёт в окне, когда потока нет. */
function ask(asset, question, here) {
  const worker = threadOf();
  if (!worker) return Promise.resolve().then(here);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    const { asset: copy, transfer } = payloadOf(asset);
    worker.postMessage({ id, asset: copy, ...question }, transfer);
  });
}

/** Проверенный глаз помещения: `Promise` от того же ответа, что у `settleEye(asset, start, bounds)`. */
export function eyeOfRoom(asset, start, bounds) {
  if (!asset || !start) return Promise.resolve(start || null);
  const known = answers.get(asset);
  if (known && known.start === start) return known.promise;
  let promise;
  try {
    promise = ask(asset, { start, bounds }, () => settleEye(asset, start, bounds));
  } catch (error) {
    promise = Promise.reject(error);
  }
  promise = promise.catch(() => settleEye(asset, start, bounds));
  answers.set(asset, { start, promise });
  return promise;
}

/** Глаз этажа номер `floor` (`floorsOf` того же помещения): `Promise` от ответа `floorEye(asset, floor)`, посчитанного в потоке; ответ помнится. */
export function eyeOfFloor(asset, floor) {
  if (!asset || !Number.isInteger(floor)) return Promise.resolve(null);
  let known = floorAnswers.get(asset);
  if (!known) floorAnswers.set(asset, (known = new Map()));
  if (known.has(floor)) return known.get(floor);
  let promise;
  try {
    promise = ask(asset, { floor }, () => floorEye(asset, floor));
  } catch (error) {
    promise = Promise.reject(error);
  }
  promise = promise.catch(() => floorEye(asset, floor));
  known.set(floor, promise);
  return promise;
}
