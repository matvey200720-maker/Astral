/*
 * Ход живой петли в окне печи (`fx-loop-cover.js`, `reticle-game-cover.js`): часы проигрывателя крутит не браузер, а печь — по 1/60 с за тик, поэтому момент кадра один и тот же у каждой карточки.
 * Вынесено из `fx-loop-cover.js` без изменений, чтобы кадр прицела шёл тем же ходом (14.12.2026).
 */

import { createLoopSource, createPlateDecoder } from "../../live-loop/loop-source.js";

export const STEP_MS = 1000 / 60;
const WAIT_LIMIT_MS = 60_000;

let source = null;
/* Источник петель окна печи: плиты разбираются на главном потоке — страница собрана одним файлом, поток из `import.meta.url` в ней не открыть. Один на окно: манифест читается один раз. */
export const windowLoopSource = () => (source ??= createLoopSource({ decoder: createPlateDecoder({ threads: false }) }));

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* Ждём, пока условие не выполнится (часы тикает печь, а не окно): декод кадров идёт сам, мы лишь не уходим дальше. */
export async function until(check, what, limit = WAIT_LIMIT_MS) {
  const started = Date.now();
  for (;;) {
    const value = check();
    if (value) return value;
    if (Date.now() - started > limit) throw new Error(`${what}: не дождались за ${Math.round(limit / 1000)} с`);
    await sleep(8);
  }
}

/* Подставные часы проигрывателя: кадр запрашивает следующий тик, а печь отвечает ему временем по своему счёту. */
export function manualClock() {
  let pending = null;
  let at = 1000;
  return {
    raf(callback) {
      pending = callback;
      return 1;
    },
    caf() {
      pending = null;
    },
    /* Один тик: время идёт вперёд на кадр (`advance`) или стоит (`false`). */
    tick(advance = true) {
      if (!pending) return false;
      const run = pending;
      pending = null;
      if (advance) at += STEP_MS;
      run(at);
      return true;
    },
    get pending() {
      return pending !== null;
    },
  };
}

/* Играем `frames` кадров вперёд: часы идут по 1/60 с, пока декодер не успевает — стоят. `each(index)` — после каждого целого кадра (разведка). */
export async function playFrames(clock, player, frames, each = null) {
  const target = frames * STEP_MS;
  let shown = 0;
  player.play();
  await until(() => {
    clock.tick(true);
    const index = Math.floor(player.timeMs / STEP_MS + 1e-6);
    if (each && index > shown) {
      shown = index;
      each(index);
    }
    return player.timeMs >= target - 1e-6;
  }, "петля не доиграла");
  player.pause();
}
