/*
 * Загрузка облачного каталога в своём потоке (catalog-0812). Поток живёт одну
 * загрузку и завершается: 51 МБ страниц и их разбор не остаются в памяти
 * главного процесса после загрузки. Главный процесс только делает запросы
 * страниц от имени потока (`fetchImpl` — тот же, что раньше: вход, DPoP) и
 * отдаёт тело без копии.
 *
 * `run(input, { onChunk, account, log })` → ответ `runCatalogJob`. Поток не
 * поднялся или упал — ошибка с `workerFailed: true`: тогда `cloud-catalog.js`
 * выполняет ту же загрузку здесь же.
 */
import { trackedWorker } from "./worker-census.js";

const WORKER_URL = new URL("./cloud-catalog-worker.js", import.meta.url);

function failedWorker(error) {
  const failure = error instanceof Error ? error : new Error(String(error));
  failure.workerFailed = true;
  return failure;
}

function errorFrom(shape) {
  const error = new Error(shape?.message || "каталог не загрузился");
  if (shape?.name) error.name = shape.name;
  if (shape?.kind) error.kind = shape.kind;
  if (shape?.code) error.code = shape.code;
  return error;
}

const errorShape = (error) => ({
  message: error?.message || String(error),
  name: error?.name,
  kind: error?.kind,
  code: error?.code,
});

export function createCatalogThread({
  fetchImpl,
  workerUrl = WORKER_URL,
  spawn = (url, options) => trackedWorker("cloud-catalog", url, options),
}) {
  return function run(
    input,
    { onChunk = () => {}, account = async () => "", log = () => {} } = {},
  ) {
    let worker;
    try {
      worker = spawn(workerUrl, { workerData: input });
    } catch (error) {
      return Promise.reject(failedWorker(error));
    }
    const requests = new Map();
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (fn, value) => {
        if (settled) return;
        settled = true;
        for (const controller of requests.values()) controller.abort();
        requests.clear();
        void worker.terminate().catch(() => {});
        fn(value);
      };
      const post = (message, transfer) => {
        if (!settled) worker.postMessage(message, transfer);
      };

      async function proxy({ id, url, headers }) {
        const controller = new AbortController();
        requests.set(id, controller);
        try {
          const response = await fetchImpl(url, {
            method: "GET",
            redirect: "error",
            credentials: "omit",
            headers,
            signal: controller.signal,
          });
          const body = await response.arrayBuffer();
          if (!requests.has(id)) return;
          const kept = {};
          const type = response.headers?.get?.("content-type");
          if (type) kept["content-type"] = type;
          post({ id, status: response.status, headers: kept, body }, [body]);
        } catch (error) {
          if (requests.has(id)) post({ id, error: errorShape(error) });
        } finally {
          requests.delete(id);
        }
      }

      worker.on("message", (message) => {
        switch (message?.type) {
          case "fetch":
            void proxy(message);
            return;
          case "abort":
            requests.get(message.id)?.abort();
            requests.delete(message.id);
            return;
          case "chunk":
            onChunk(message.chunk);
            return;
          case "account":
            Promise.resolve()
              .then(account)
              .catch(() => "")
              .then((value) =>
                post({ id: message.id, value: String(value || "") }),
              );
            return;
          case "log":
            log(message.level, message.text);
            return;
          case "done":
            settle(resolve, message.result);
            return;
          case "fail":
            settle(reject, errorFrom(message.error));
            return;
          default:
        }
      });
      worker.on("error", (error) => settle(reject, failedWorker(error)));
      worker.on("exit", (code) =>
        settle(
          reject,
          failedWorker(new Error(`поток каталога вышел (${code})`)),
        ),
      );
    });
  };
}
