/*
 * Проигрыватель петли (`docs/fx-loops.md`, §5): один на карточку каталога, «Полный предпросмотр» и редакторы мастерской. Он ведёт часы петли,
 * держит окно декодированных кадров вокруг места показа, отдаёт слоям эффектов кадр `f` и ничего не рисует сам: плиту ставит `renderer`
 * (общий рисовальщик окна), эффект рисуют слои поверх. Параметры слоя меняются без перезагрузки плиты (`setLayerParams`).
 *
 *   const player = createLoopPlayer({ host, loop, size: "card" | "full", renderer });
 *   player.addLayer({ id, needsDepth, draw(gl, f) });
 *   player.play(); player.pause(); player.seek(ms); player.setLayerParams(id, params); player.dispose();
 *   player.upgrade("full"); // плиты почётче на ходу: часы и слои не сбрасываются, кадр не пустеет (карточка каталога, `plate-size.js`)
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
/* Кадр, который не вышел из декодера столько раз подряд, считается потерянным: петля показывает прежний кадр и идёт дальше, а не стоит «буферизацией» насовсем. */
const DECODE_ATTEMPTS = 3;
/* Потерянный кадр пробуем взять снова не раньше чем через столько мс часов петли: сбой мог быть разовым, но долбить сломанный декодер каждый кадр незачем. */
const LOST_RETRY_MS = 4000;
/* Декодер завис и молчит (ни кадра, ни ошибки): столько мс часы стоят, прежде чем кадр признан потерянным. Сразу после потери срок короче — декодер, скорее всего, мёртв. */
const STALL_GIVE_UP_MS = 5000;
const STALL_GIVE_UP_AFTER_LOSS_MS = 800;
/* Столько потерянных кадров подряд (ни один не декодировался) — плита мертва: петля сообщает «не вышла», хозяин показывает прежнюю сцену. */
const LOST_STREAK_FAILED = 8;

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
  let lookahead = LOOKAHEAD[size];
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
  /* Часы тиков (сумма шагов, как у `playMs`, но идут и пока кадр не готов) — по ним сроки потерянных кадров; сколько мс подряд часы ждут кадр; сбои по кадрам. */
  let clockMs = 0;
  let stalledMs = 0;
  let lostStreak = 0;
  const failures = new Map();
  /* Последний настоящий кадр, что был на экране: его показываем вместо потерянного. Он же лежит в `decoded`, а вышел из окна — живёт здесь, пока его не сменит другой. */
  let held = null;
  let heldIndex = -1;
  let heldSize = size;
  let sizeBox = { width: LOOP_SIZES[size].width, height: LOOP_SIZES[size].height };
  /* Декодированные кадры вокруг места показа: индекс → { color, depth } или обещание. */
  let decoded = new Map();
  const pending = new Map();
  let needsDepth = false;
  /*
   * Подмена плит на ходу (`upgrade`): кадры прежнего размера (`previous`) показываются, пока их место в окне не займут новые, — часы не встают и кадр
   * не пустеет. `generation` отсекает декоды, начатые до подмены. `staleShown` — на экране кадр прежнего размера: новый того же места перерисует его и на паузе.
   */
  let previous = null;
  let generation = 0;
  let upgrading = null;
  let staleShown = false;

  const emit = (error = "") => onState?.({ status, done: progress.done, total: progress.total, stalled, ...(error ? { error } : {}) });

  const wantsDepth = () => [...layers.values()].some((layer) => layer.needsDepth);

  /* ---- окно декодированных кадров ---- */

  function windowIndices(fromStep) {
    const list = [];
    for (let n = fromStep - BEHIND; n <= fromStep + lookahead; n += 1) if (n >= 0) list.push(frameAtStep(loop, n).index);
    return [...new Set(list)];
  }

  const isLost = (index) => (failures.get(index)?.count ?? 0) >= DECODE_ATTEMPTS;
  const lostCount = () => [...failures.values()].filter((miss) => miss.count >= DECODE_ATTEMPTS).length;

  /* Кадр не декодировался: попытка записана; последняя из `DECODE_ATTEMPTS` — кадр потерян. Плита, где потеряно много кадров подряд, мертва целиком. */
  function noteFailure(index) {
    const miss = failures.get(index) ?? { count: 0, at: 0 };
    miss.count += 1;
    miss.at = clockMs;
    failures.set(index, miss);
    if (miss.count !== DECODE_ATTEMPTS) return;
    lostStreak += 1;
    if (lostStreak >= LOST_STREAK_FAILED && status === "ready") abandon();
  }

  function ensure(index) {
    if (decoded.has(index) && (!needsDepth || decoded.get(index).depth) || pending.has(index)) return;
    const miss = failures.get(index);
    if (miss && miss.count >= DECODE_ATTEMPTS) {
      if (clockMs - miss.at < LOST_RETRY_MS) return;
      miss.count = DECODE_ATTEMPTS - 1;
    }
    const gen = generation;
    const asked = size;
    const task = Promise.resolve(loop.plates.decode(index, asked, { depth: needsDepth })).then(
      (frame) => {
        if (pending.get(index) === task) pending.delete(index);
        if (disposed || status === "failed" || gen !== generation) return loop.plates.release?.(index, asked, frame);
        failures.delete(index);
        lostStreak = 0;
        /* Опоздавший кадр, который уже сменили другим (потерянный по таймеру, потом пришедший): лишний отпускаем. */
        if (decoded.has(index) && (!needsDepth || decoded.get(index).depth)) return loop.plates.release?.(index, size, frame);
        const older = decoded.get(index);
        if (older && older !== held) loop.plates.release?.(index, size, older);
        decoded.set(index, frame);
        if (frame?.color?.width) sizeBox = { width: frame.color.width, height: frame.color.height };
        if (staleShown && shown?.index === index) dirty = true;
        schedule();
      },
      () => {
        if (pending.get(index) === task) pending.delete(index);
        if (disposed || gen !== generation) return;
        noteFailure(index);
        schedule();
      },
    );
    pending.set(index, task);
  }

  /* Часы ждут кадр `index`: пока декодер не ответил ни кадром, ни ошибкой, считаем мс; дольше срока — кадр потерян, петля идёт дальше. */
  function waitFor(index, elapsed) {
    stalledMs += elapsed;
    if (stalledMs < (lostStreak > 0 ? STALL_GIVE_UP_AFTER_LOSS_MS : STALL_GIVE_UP_MS)) return;
    pending.delete(index);
    failures.set(index, { count: DECODE_ATTEMPTS - 1, at: clockMs });
    noteFailure(index);
    stalledMs = 0;
  }

  /* Плита мертва (декодер падает на всех кадрах): всё отпущено, петля сообщает об этом, хозяин показывает прежнюю сцену. */
  function abandon() {
    status = "failed";
    if (handle) caf(handle);
    handle = 0;
    releaseAll();
    loop.plates.cancel?.(size);
    emit("плита не декодируется");
  }
  /* Все удержанные кадры отпускаются по разу: тот, что на экране, мог остаться и в окне, и в `held`. */
  function releaseAll() {
    const frames = [...decoded].map(([index, frame]) => [index, size, frame]);
    if (previous) frames.push(...[...previous.frames].map(([index, frame]) => [index, previous.size, frame]));
    if (held && !frames.some((item) => item[2] === held)) frames.push([heldIndex, heldSize, held]);
    decoded.clear();
    previous = null;
    held = null;
    heldIndex = -1;
    for (const [index, plateSize, frame] of frames) loop.plates.release?.(index, plateSize, frame);
  }
  /* Кадр прежнего размера держится, пока его место в окне не занял новый; вышедший из окна или сменённый отпускается (тот, что на экране, — позже, в `hold`). */
  function trimPrevious(keep) {
    if (!previous) return;
    for (const [index, frame] of [...previous.frames]) {
      const replaced = decoded.has(index) && (!needsDepth || decoded.get(index).depth);
      if (keep.has(index) && !replaced) continue;
      previous.frames.delete(index);
      if (frame !== held) loop.plates.release?.(index, previous.size, frame);
    }
    if (!previous.frames.size) previous = null;
  }
  const frameAt = (index) => {
    const have = decoded.get(index);
    if (have && (!needsDepth || have.depth)) return have;
    const old = previous?.frames.get(index);
    if (old && (!needsDepth || old.depth)) return old;
    return have;
  };
  function keepWindow(fromStep) {
    if (!plate) return;
    const keep = new Set(windowIndices(fromStep));
    for (const index of keep) ensure(index);
    for (const index of [...decoded.keys()]) {
      if (keep.has(index)) continue;
      const frame = decoded.get(index);
      decoded.delete(index);
      if (frame !== held) loop.plates.release?.(index, size, frame);
    }
    trimPrevious(keep);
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
    /* Кадр потерян (декодер его не отдал) — на экране прежний настоящий кадр, часы идут дальше. */
    const here = frameAt(index) || (isLost(index) ? held : null) || {};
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
      size: here.color?.width ? { width: here.color.width, height: here.color.height } : sizeBox,
      dtMs,
      seeked,
      plate: true,
      durationMs: loop.durationMs,
    };
  }

  /* Настоящий кадр на экране становится «прежним»: прежний, что уже вышел из окна, отпускается. */
  function hold(f) {
    const frame = frameAt(f.index);
    staleShown = Boolean(frame && previous && frame !== decoded.get(f.index));
    if (!frame || frame === held) return;
    const kept = [...decoded.values(), ...(previous ? previous.frames.values() : [])];
    if (held && !kept.includes(held)) loop.plates.release?.(heldIndex, heldSize, held);
    held = frame;
    heldIndex = f.index;
    heldSize = staleShown ? previous.size : size;
  }

  function drawFrame(f) {
    if (f.plate) hold(f);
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
    const have = frameAt(index);
    return Boolean(have && (!needsDepth || have.depth)) || isLost(index);
  };

  function tick(at) {
    handle = 0;
    if (disposed) return;
    const elapsed = lastTick ? Math.min(at - lastTick, MAX_STEP_MS) : 0;
    lastTick = at;
    clockMs += elapsed;
    needsDepth = wantsDepth();
    if (status === "ready" && wantPlay) {
      const next = Math.max(0, stepAtTime(plate ? loop : { fps: 60 }, playMs + elapsed));
      keepWindow(next);
      if (ready(next)) {
        stalledMs = 0;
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
        waitFor(frameAtStep(loop, next).index, elapsed);
      }
    } else if (dirty && status === "ready") {
      keepWindow(step);
      if (ready(step)) {
        stalledMs = 0;
        drawFrame(buildFrame(step, null));
      } else waitFor(frameAtStep(loop, step).index, elapsed);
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
      return { status, ...progress, stalled, lost: lostCount() };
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
    /**
     * Перейти на плиты размера `next` на ходу: плита качается и открывается, пока играет прежняя; потом окно кадров собирается заново в новом размере,
     * а до прихода каждого нового кадра на экране его прежний. Часы, параметры и состояние слоёв не сбрасываются. Обещание — перешла ли (`false`:
     * тот же размер, нет плиты, петля закрыта или не вышла; отказ сети — прежний размер остаётся, отказа нет).
     */
    upgrade(next) {
      if (!plate || !LOOKAHEAD[next] || next === size) return Promise.resolve(false);
      if (upgrading?.size === next) return upgrading.task;
      const task = loaded
        .then(() => {
          if (disposed || status !== "ready") return false;
          return Promise.resolve(loop.plates.prefetch(next, { depth: needsDepth }).warm).then(() => {
            if (disposed || status !== "ready" || size === next) return false;
            /* Кадры, что ещё старше прежних (вторая подмена), отпускаются сразу; прежние держат кадр, пока их не сменят. */
            if (previous) for (const [index, frame] of previous.frames) if (frame !== held) loop.plates.release?.(index, previous.size, frame);
            previous = { size, frames: decoded };
            decoded = new Map();
            pending.clear();
            failures.clear();
            lostStreak = 0;
            generation += 1;
            size = next;
            lookahead = LOOKAHEAD[next];
            /* Что сейчас на экране — уже прежнего размера: новый кадр того же места перерисует его и на паузе (мини-карта стоит на одном кадре). */
            staleShown = Boolean(shown);
            keepWindow(step);
            schedule();
            return true;
          });
        })
        .catch(() => false)
        .finally(() => {
          if (upgrading?.task === task) upgrading = null;
        });
      upgrading = { size: next, task };
      return task;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (handle) caf(handle);
      handle = 0;
      for (const layer of layers.values()) layer.dispose?.();
      layers.clear();
      if (plate) releaseAll();
      decoded.clear();
      loop?.plates?.cancel?.(size);
    },
  };
}
