/*
 * Время петли (`docs/fx-loops.md`, «Шов»): кадры `[0, loopTo)` идут один раз, дальше по кругу `[loopFrom, loopTo)`. Шаг кадра равномерный — 1000 / fps:
 * на `loopTo → loopFrom` нет ни повтора, ни пропуска. Время кадров и выстрелов в `loop.json` уже реальное, здесь ничего не масштабируется.
 *
 * «Развёрнутая» позиция `n` — номер шага от начала показа (0, 1, 2 …): по ней считаются и кадр, и цикл, и выстрелы за последние миллисекунды
 * через шов (хвост прошлого цикла считается).
 */

/** Кадр и цикл по развёрнутой позиции `n`. */
export function frameAtStep(loop, n) {
  const step = Math.max(0, Math.floor(n));
  if (step < loop.loopTo) return { index: step, cycle: 0 };
  const length = loop.loopTo - loop.loopFrom;
  const past = step - loop.loopTo;
  return { index: loop.loopFrom + (past % length), cycle: 1 + Math.floor(past / length) };
}

/** Развёрнутая позиция по времени показа `tMs` (миллисекунды от начала). */
export const stepAtTime = (loop, tMs) => Math.max(0, Math.floor((tMs * loop.fps) / 1000 + 1e-6));

/** Длина цикла, мс. */
export const cycleMs = (loop) => ((loop.loopTo - loop.loopFrom) * 1000) / loop.fps;

/** Время развёрнутой позиции, мс. */
export const timeOfStep = (loop, n) => (n * 1000) / loop.fps;

/** Выстрелы ровно этого шага (`shotsNow`). */
export const shotsAtStep = (loop, n) => shotsInWindow(loop, n, 1000 / loop.fps).map((item) => item.shot);

/**
 * Выстрелы в развёрнутых позициях `(n - sinceMs·fps/1000, n]`: `[{ shot, step, ageMs }]`, свежие первыми. Выстрел кадра до `loopFrom` случается
 * один раз (цикл 0), остальные — в каждом цикле.
 */
export function shotsInWindow(loop, n, sinceMs) {
  const out = [];
  const length = loop.loopTo - loop.loopFrom;
  const from = n - (sinceMs * loop.fps) / 1000;
  for (const shot of loop.shots) {
    if (shot.frame >= loop.loopTo) continue;
    const steps = [shot.frame];
    if (shot.frame >= loop.loopFrom) {
      const first = Math.max(1, Math.floor((from - loop.loopTo - (shot.frame - loop.loopFrom)) / length));
      for (let k = first; ; k += 1) {
        const step = loop.loopTo + (k - 1) * length + (shot.frame - loop.loopFrom);
        if (step > n) break;
        steps.push(step);
      }
    }
    for (const step of steps) if (step <= n && step > from + 1e-9) out.push({ shot, step, ageMs: ((n - step) * 1000) / loop.fps });
  }
  return out.sort((a, b) => a.step - b.step || a.shot.frame - b.shot.frame).reverse();
}
