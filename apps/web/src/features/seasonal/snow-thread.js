// Снег в своём потоке (08.12.2026). Жалоба владельца: окно лагает и курсор ходит рывками даже в простое. Замер стенда: на каждом
// экране главный поток окна будил цикл снега и рисовал два холста во всё окно. Теперь холст отдаётся потоку `snow-worker.js`
// (`transferControlToOffscreen`), и главный поток снегом не занят: кадры и отрисовка идут там, сюда — только размер и пауза.
// Нет потока или OffscreenCanvas (тесты, старый движок) — снег рисуется в окне, как раньше (`createSnowfall`). Управление одно и то
// же: `resize`, `play`, `still`, `destroy`.
import { createSnowfall } from "./snow-engine.js";

let thread = null;
let broken = false;
let nextId = 1;
// Холст отдаётся потоку один раз и навсегда: повторный эффект React (StrictMode, смена настроек) на том же <canvas> берёт тот же
// номер, а поток рисует на уже переданном ему холсте заново.
const handed = new WeakMap();
const forget =
  typeof FinalizationRegistry === "function"
    ? new FinalizationRegistry((id) =>
        thread?.postMessage({ id, type: "forget" }),
      )
    : null;

function snowThread() {
  if (broken || typeof Worker !== "function") return null;
  if (thread) return thread;
  try {
    thread = new Worker(new URL("./snow-worker.js", import.meta.url), {
      type: "module",
    });
    thread.onerror = (event) => {
      // поток не поднялся: новые холсты рисуются в окне, уже отданные остаются без снега — это украшение, окно живёт
      event?.preventDefault?.();
      broken = true;
      thread?.terminate?.();
      thread = null;
    };
  } catch {
    broken = true;
    thread = null;
  }
  return thread;
}

function handOver(canvas, worker) {
  if (handed.has(canvas)) return handed.get(canvas);
  let offscreen = null;
  try {
    offscreen = canvas.transferControlToOffscreen();
  } catch {
    return 0;
  }
  const id = nextId++;
  handed.set(canvas, id);
  forget?.register(canvas, id);
  worker.postMessage({ id, type: "adopt", canvas: offscreen }, [offscreen]);
  return id;
}

/** Снегопад на холсте: в своём потоке, если можно, иначе в окне. `null` — снега на этом холсте не будет. */
export function openSnowfall(canvas, options = {}) {
  const movable =
    handed.has(canvas) ||
    typeof canvas?.transferControlToOffscreen === "function";
  const worker = movable ? snowThread() : null;
  const id = worker ? handOver(canvas, worker) : 0;
  if (id) {
    const send = (message) => {
      if (thread === worker) worker.postMessage({ id, ...message });
    };
    send({ type: "create", options });
    return {
      resize: (width, height) =>
        send({
          type: "resize",
          width,
          height,
          ratio: globalThis.devicePixelRatio || 1,
        }),
      play: (on) => send({ type: "play", on: Boolean(on) }),
      still: (on) => send({ type: "still", on: Boolean(on) }),
      destroy: () => send({ type: "destroy" }),
    };
  }
  // холст уже отдан потоку, а поток упал: рисовать на нём из окна нельзя
  if (handed.has(canvas)) return null;
  return createSnowfall(canvas, options);
}
