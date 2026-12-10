/*
 * Проигрыватель петли (`docs/fx-loops.md`, §5): один на карточку каталога, «Полный предпросмотр» и редакторы мастерской. Он ведёт часы петли,
 * держит окно декодированных кадров вокруг места показа, отдаёт слоям эффектов кадр `f` и ничего не рисует сам: плиту ставит `renderer`
 * (общий рисовальщик окна), эффект рисуют слои поверх. Параметры слоя меняются без перезагрузки плиты (`setLayerParams`).
 *
 *   const player = createLoopPlayer({ host, loop, size: "card" | "full", renderer });
 *   player.addLayer({ id, needsDepth, draw(gl, f) });
 *   player.play(); player.pause(); player.seek(ms); player.setLayerParams(id, params); player.dispose();
 *
 * `loop` — разобранный `loop.json` с источником плит `loop.plates` (`loop-plates.js`; в тестах подставной). Без плиты: `loop: null, durationMs`
 * (небо rdx-dev): часы идут по `durationMs`, `f.color`, `f.depth` и `f.camera` равны `null`, слои рисуют весь кадр.
 *
 * Кадр `f`: `{ index, tMs, step, cycle, color, depth, camera, muzzle, shotsNow, shotsSince(ms), death, aim, player, weapon, size, dtMs, seeked, plate }`.
 *   • `tMs` — время кадра в плите (`frames[index].tMs`); время петли реальное, не масштабируется (шаг кадра 1000 / fps).
 *   • `shotsNow` — выстрелы, наступившие с прошлого нарисованного кадра по этот (при частоте 60 к/с — выстрелы самого кадра; при пропуске кадров ни один
 *     не теряется); после `seek` — выстрелы ровно этого кадра. `seeked` — слой сбрасывает своё состояние.
 *   • `shotsSince(ms)` — выстрелы за последние `ms`, через шов тоже: `[{ ...shot, ageMs, step }]`, свежие первыми.
 *   • `death` — `{ frame, since }` у килла, если смерть уже наступила в этом цикле (`since` — миллисекунды), иначе `null`.
 *
 * Кадры по требованию: пока петля стоит на паузе, рисуется только то, что изменилось (перемотка, параметры слоя, размер). Кадр ещё не декодирован —
 * часы стоят («буферизация»), а не прыгают.
 */
import { frameAtStep, shotsAtStep, shotsInWindow, stepAtTime } from "@modovik/fx-loops/timeline.js";
import { LOOP_SIZES } from "@modovik/fx-loops/format.js";

/* Самый длинный шаг часов: вкладку свернули — петля не «догоняет». */
const MAX_STEP_MS = 100;
/* Сколько кадров вперёд держим декодированными: большая плита тяжёлая (8 МБ на кадр), малая лёгкая. */
const LOOKAHEAD = Object.freeze({ card: 24, full: 10 });
const BEHIND = 2;
/* Кадров прогрева до первого показа. */
const WARM_FRAMES = Object.freeze({ card: 12, full: 6 });

const defaultRaf = (callback) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(callback) : setTimeout(() => callback(Date.now()), 16));
const defaultCaf = (handle) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(handle) : clearTimeout(handle));

/**
 * @param {object} options
 * @param {Element|null} [options.host]
 * @param {object|null} options.loop — разобранный `loop.json` с `plates`, или `null` (режим без плиты)
 * @param {number} [options.durationMs] — длительность цикла без плиты
 * @param {"card"|"full"} [options.size]
 * @param {{ gl?: object, setPlate?: Function, begin?: Function, end?: Function }} [options.renderer]
 * @param {(state: { status: string, done: number, total: number, stalled: boolean }) => void} [options.onState]
 * @param {(callback: (at: number) => void) => number} [options.raf] — `requestAnimationFrame` (в тестах подставной; время кадра приходит в `callback(at)`)
 */
export function createLoopPlayer({ host = null, loop, durationMs = 2000, size = "card", renderer = {}, onState = null, raf = defaultRaf, caf = defaultCaf }) {
  if (size !== "card" && size !== "full") throw new RangeError(`size: card | full, а не ${size}`);
  const plate = Boolean(loop);
  const total = plate ? loop.frameCount : 0;
  const lookahead = LOOKAHEAD[size];
  const layers = new Map();
  let wantPlay = false;
  let status = plate ? "loading" : "ready";
  let progress = { done: 0, total: 0 };
  let stalled = false;
  let playMs = 0;
  let lastTick = 0;
  let step = 0;
  let drawnStep = null;
  let shown = null;
  let dirty = true;
  let seeked = true;
  let handle = 0;
  let disposed = false;
  let sizeBox = { width: LOOP_SIZES[size].width, height: LOOP_SIZES[size].height };
  /* Декодированные кадры вокруг места показа: индекс → { color, depth } или обещание. */
  const decoded = new Map();
  const pending = new Map();
  let needsDepth = false;

  const emit = () => onState?.({ status, done: progress.done, total: progress.total, stalled });

  const wantsDepth = () => [...layers.values()].some((layer) => layer.needsDepth);

  /* ---- окно декодированных кадров ---- */

  function windowIndices(fromStep) {
    const list = [];
    for (let n = fromStep - BEHIND; n <= fromStep + lookahead; n += 1) if (n >= 0) list.push(frameAtStep(loop, n).index);
    return [...new Set(list)];
  }

  function ensure(index) {
    if (decoded.has(index) && (!needsDepth || decoded.get(index).depth) || pending.has(index)) return;
    const task = Promise.resolve(loop.plates.decode(index, size, { depth: needsDepth })).then(
      (frame) => {
        pending.delete(index);
        if (disposed) return loop.plates.release?.(index, size, frame);
        decoded.set(index, frame);
        if (frame?.color?.width) sizeBox = { width: frame.color.width, height: frame.color.height };
        schedule();
      },
      () => {
        pending.delete(index);
        failed.add(index);
      },
    );
    pending.set(index, task);
  }
  const failed = new Set();

  function keepWindow(fromStep) {
    if (!plate) return;
    const keep = new Set(windowIndices(fromStep));
    for (const index of keep) ensure(index);
    for (const index of [...decoded.keys()]) {
      if (keep.has(index)) continue;
      const frame = decoded.get(index);
      decoded.delete(index);
      loop.plates.release?.(index, size, frame);
    }
  }

  /* ---- кадр ---- */

  function buildFrame(atStep, previous) {
    const dtMs = previous === null ? 0 : ((atStep - previous) * 1000) / (plate ? loop.fps : 60);
    if (!plate) {
      const length = Math.max(1, durationMs);
      const t = (atStep * 1000) / 60;
      return {
        index: atStep, tMs: t % length, step: atStep, cycle: Math.floor(t / length), color: null, depth: null, camera: null, muzzle: null, shotsNow: [], shotsSince: () => [],
        death: null, aim: null, player: null, weapon: null, size: sizeBox, dtMs, seeked, plate: false, durationMs: length,
      };
    }
    const { index, cycle } = frameAtStep(loop, atStep);
    const meta = loop.frames[index];
    const here = decoded.get(index) || {};
    const fresh = previous !== null && previous < atStep && !seeked ? shotsInWindow(loop, atStep, ((atStep - previous) * 1000) / loop.fps).map((item) => item.shot).reverse() : shotsAtStep(loop, atStep);
    const death = loop.death && index >= loop.death.frame && (cycle > 0 || atStep >= loop.death.frame) ? { frame: loop.death.frame, since: ((index - loop.death.frame) * 1000) / loop.fps } : null;
    return {
      index,
      tMs: meta.tMs,
      step: atStep,
      cycle,
      color: here.color ?? null,
      depth: here.depth ?? null,
      camera: meta.camera ?? loop.camera,
      muzzle: meta.muzzle ?? null,
      shotsNow: fresh,
      shotsSince: (ms) => shotsInWindow(loop, atStep, ms).map((item) => ({ ...item.shot, ageMs: item.ageMs, step: item.step })),
      death,
      aim: meta.aim ?? null,
      player: meta.player ?? null,
      weapon: loop.weapon,
      size: sizeBox,
      dtMs,
      seeked,
      plate: true,
      durationMs: loop.durationMs,
    };
  }

  function drawFrame(f) {
    renderer.begin?.(f);
    if (f.plate) renderer.setPlate?.(f);
    for (const layer of layers.values()) layer.draw(renderer.gl ?? null, f, layer.params);
    renderer.end?.(f);
    shown = f;
    drawnStep = f.step;
    dirty = false;
    seeked = false;
  }

  const ready = (atStep) => {
    if (!plate) return true;
    const index = frameAtStep(loop, atStep).index;
    const have = decoded.get(index);
    return Boolean(have && (!needsDepth || have.depth));
  };

  function tick(at) {
    handle = 0;
    if (disposed) return;
    const elapsed = lastTick ? Math.min(at - lastTick, MAX_STEP_MS) : 0;
    lastTick = at;
    needsDepth = wantsDepth();
    if (status === "ready" && wantPlay) {
      const next = Math.max(0, stepAtTime(plate ? loop : { fps: 60 }, playMs + elapsed));
      keepWindow(next);
      if (ready(next)) {
        playMs += elapsed;
        step = next;
        if (stalled) {
          stalled = false;
          emit();
        }
        if (step !== drawnStep || dirty) drawFrame(buildFrame(step, drawnStep));
      } else {
        if (!stalled) {
          stalled = true;
          emit();
        }
      }
    } else if (dirty && status === "ready") {
      keepWindow(step);
      if (ready(step)) drawFrame(buildFrame(step, null));
    }
    if (!disposed && status === "ready" && (wantPlay || (dirty && !ready(step)))) schedule();
    else lastTick = 0;
  }

  function schedule() {
    if (disposed || handle || status !== "ready") return;
    handle = raf(tick);
  }

  /* ---- загрузка ---- */

  async function load() {
    if (!plate) {
      emit();
      return;
    }
    try {
      needsDepth = wantsDepth();
      const warm = Math.min(total, WARM_FRAMES[size]);
      const job = loop.plates.prefetch(size, { warm, depth: needsDepth, onProgress: (done, count) => { progress = { done, total: count }; emit(); } });
      await job.warm;
      if (disposed) return;
      status = "ready";
      keepWindow(0);
      emit();
      schedule();
      job.all?.catch?.(() => {});
    } catch (error) {
      status = "failed";
      emit();
      throw error;
    }
  }
  const loaded = load();
  loaded.catch(() => {});

  return {
    host,
    /** Готова ли петля к показу (прогрев кадров прошёл) и сколько скачано. */
    get state() {
      return { status, ...progress, stalled };
    },
    /** Обещание прогрева; отказ — загрузка не вышла. */
    ready: loaded,
    get frame() {
      return shown;
    },
    get playing() {
      return wantPlay;
    },
    get timeMs() {
      return playMs;
    },
    /** Слой поверх плиты. `draw(gl, f, params)` зовётся на каждый нарисованный кадр; `params` — то, что поставил `setLayerParams`. */
    addLayer(layer) {
      if (!layer?.id || typeof layer.draw !== "function") throw new TypeError("addLayer: нужны id и draw(gl, f)");
      if (layers.has(layer.id)) throw new RangeError(`слой ${layer.id} уже есть`);
      layers.set(layer.id, { params: {}, needsDepth: false, ...layer });
      dirty = true;
      seeked = true;
      schedule();
      return () => this.removeLayer(layer.id);
    },
    removeLayer(id) {
      const layer = layers.get(id);
      if (!layer) return;
      layers.delete(id);
      layer.dispose?.();
      dirty = true;
      schedule();
    },
    /** Новые параметры слоя; плита не перезагружается, следующий кадр уже с ними. */
    setLayerParams(id, params) {
      const layer = layers.get(id);
      if (!layer) return false;
      layer.params = { ...layer.params, ...params };
      layer.setParams?.(layer.params);
      dirty = true;
      schedule();
      return true;
    },
    play() {
      wantPlay = true;
      lastTick = 0;
      schedule();
    },
    pause() {
      wantPlay = false;
      lastTick = 0;
    },
    /** Поставить петлю на `ms` от начала показа (слои сбрасывают состояние: `f.seeked`). */
    seek(ms) {
      playMs = Math.max(0, Number(ms) || 0);
      step = Math.max(0, stepAtTime(plate ? loop : { fps: 60 }, playMs));
      drawnStep = null;
      seeked = true;
      dirty = true;
      lastTick = 0;
      schedule();
    },
    /** Перерисовать сейчас же (размер окна другой, снимок). */
    invalidate() {
      dirty = true;
      schedule();
    },
    /** Нарисовать немедленно, если кадр готов; для тестов, снимков и стенда (в скрытой панели `requestAnimationFrame` стоит). */
    drawNow() {
      needsDepth = wantsDepth();
      keepWindow(step);
      if (status !== "ready" || !ready(step)) return false;
      drawFrame(buildFrame(step, drawnStep));
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (handle) caf(handle);
      handle = 0;
      for (const layer of layers.values()) layer.dispose?.();
      layers.clear();
      if (plate) for (const [index, frame] of decoded) loop.plates.release?.(index, size, frame);
      decoded.clear();
      loop?.plates?.cancel?.(size);
    },
  };
}
