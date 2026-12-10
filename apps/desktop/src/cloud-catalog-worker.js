/*
 * Поток загрузки облачного каталога (`cloud-catalog-thread.js`): разбор,
 * проверка, запись файла и разница — здесь, а сам запрос страницы делает
 * главный процесс (там вход, DPoP и сетевые настройки), отдавая тело без
 * копии (`ArrayBuffer` с передачей).
 */
import { parentPort, workerData } from "node:worker_threads";
import {
  CATALOG_V2_DICTIONARIES,
  stringifyRemembered,
} from "./cloud-catalog.js";
import { runCatalogJob } from "./cloud-catalog-job.js";

const waiting = new Map();
let nextId = 0;

function errorFrom(shape) {
  const error = new Error(shape?.message || "запрос не удался");
  if (shape?.name) error.name = shape.name;
  if (shape?.kind) error.kind = shape.kind;
  if (shape?.code) error.code = shape.code;
  return error;
}

function ask(message, transfer) {
  const id = (nextId += 1);
  return {
    id,
    reply: new Promise((resolve) => waiting.set(id, resolve)),
    send: () => parentPort.postMessage({ ...message, id }, transfer),
  };
}

function proxiedFetch(url, init = {}) {
  const signal = init.signal;
  if (signal?.aborted) return Promise.reject(signal.reason);
  const request = ask({
    type: "fetch",
    url: String(url),
    headers: init.headers || {},
  });
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      waiting.delete(request.id);
      parentPort.postMessage({ type: "abort", id: request.id });
      reject(signal.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    request.reply.then((message) => {
      signal?.removeEventListener("abort", onAbort);
      if (message.error) {
        reject(errorFrom(message.error));
        return;
      }
      const empty =
        message.status === 204 ||
        message.status === 205 ||
        message.status === 304;
      resolve(
        new Response(empty ? null : message.body, {
          status: message.status,
          headers: message.headers,
        }),
      );
    });
    request.send();
  });
}

parentPort.on("message", (message) => {
  const resolve = waiting.get(message?.id);
  if (!resolve) return;
  waiting.delete(message.id);
  resolve(message);
});

runCatalogJob(workerData, {
  dictionaries: CATALOG_V2_DICTIONARIES,
  fetchImpl: proxiedFetch,
  emit: (chunk) => parentPort.postMessage({ type: "chunk", chunk }),
  account: async () => {
    const request = ask({ type: "account" });
    request.send();
    return (await request.reply).value || "";
  },
  log: (level, text) => parentPort.postMessage({ type: "log", level, text }),
  stringify: (head, pages) => stringifyRemembered(head, pages, Infinity),
})
  .then((result) => parentPort.postMessage({ type: "done", result }))
  .catch((error) =>
    parentPort.postMessage({
      type: "fail",
      error: {
        message: error?.message || String(error),
        name: error?.name,
        kind: error?.kind,
        code: error?.code,
        v2: error?.constructor?.name,
      },
    }),
  );
