/*
 * Клиент расчёта гирлянды: поток, а где его нет (проверки), — то же задание
 * прямо в окне. Один клиент — одно дерево: смена дерева — `dispose()` и новый.
 */

import { answer, createGarlandJob } from "./garland-job.js";

const makeThread = () =>
  typeof Worker === "function"
    ? new Worker(new URL("./garland-worker.js", import.meta.url), {
        type: "module",
      })
    : null;

/** `{ load(bark, leaves, hard), build(request), dispose() }`; `make` — подмена потока для проверок. */
export function createGarlandCompute({ make = makeThread } = {}) {
  const thread = make();
  const waiting = new Map();
  let serial = 0;
  let inline = null;
  if (thread) {
    thread.onmessage = (event) => {
      const found = waiting.get(event.data.id);
      if (!found) return;
      waiting.delete(event.data.id);
      if (event.data.ok) found.resolve(event.data.result);
      else found.reject(new Error(event.data.error));
    };
    thread.onerror = (event) => {
      for (const found of waiting.values())
        found.reject(new Error(String(event?.message || "поток расчёта упал")));
      waiting.clear();
    };
  } else inline = createGarlandJob();

  const send = (message, transfer = []) => {
    serial += 1;
    const full = { ...message, id: serial };
    if (inline) {
      const reply = answer(inline, full);
      return reply.ok
        ? Promise.resolve(reply.result)
        : Promise.reject(new Error(reply.error));
    }
    return new Promise((resolve, reject) => {
      waiting.set(serial, { resolve, reject });
      thread.postMessage(full, transfer);
    });
  };

  return {
    load: (bark, leaves, hard) =>
      send({ type: "load", bark, leaves, hard }, [
        bark.buffer,
        leaves.buffer,
        hard.buffer,
      ]),
    build: (request) => send({ type: "build", ...request }),
    dispose() {
      thread?.terminate?.();
      for (const found of waiting.values())
        found.reject(new Error("кадр закрыт"));
      waiting.clear();
    },
  };
}
