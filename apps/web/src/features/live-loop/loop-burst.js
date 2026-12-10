/*
 * Стрельба в предпросмотре — непрерывная петля, как ролик по кругу (владелец 09.12). Записанная петля трассера и попадания — одна очередь, а потом секунды
 * покоя, где стрелок не стреляет (`tracer_wall_02`: 14 выстрелов за 1,8 с из 7,4 с записи). Здесь из записи берётся окно «очередь + один шаг ствола»:
 * от кадра первого выстрела до шага ствола после последнего. Дальше проигрыватель крутит это окно по кругу, и следующая очередь начинается через обычный
 * шаг ствола после предыдущей — темп тот же, что внутри очереди.
 *
 * Окно — «виртуальная» петля: свои кадры с нуля, свои выстрелы, `loopFrom = 0`. Проигрыватель и его время (`timeline.js`) не меняются, плиты (цвет и глубина)
 * берутся с настоящих номеров кадров через смещение. Запись и её файлы не трогаются; килл, урон на экране и прицел остаются как записаны.
 */

/* Режимы, где предпросмотр — стрельба без перерыва. */
export const BURST_LOOP_MODES = Object.freeze(["tracer", "hit"]);
/* Меньше выстрелов окна не определить: петля остаётся как записана. */
const MIN_SHOTS = 3;
/* Покой короче полусекунды петлю не портит: она и так идёт без пауз, и окно только оставило бы шов без причины. */
const MIN_REST_SECONDS = 0.5;

/**
 * Окно очереди в кадрах записи: `{ start, end }` (`end` не входит) или `null`, если выстрелов мало или покоя в записи меньше полусекунды.
 * @param {{ loopFrom: number, loopTo: number, shots: { frame: number }[] }} loop
 */
export function burstWindow(loop) {
  const frames = (loop?.shots || [])
    .map((shot) => shot.frame)
    .filter(
      (frame) =>
        Number.isInteger(frame) &&
        frame >= loop.loopFrom &&
        frame < loop.loopTo,
    )
    .sort((left, right) => left - right);
  if (frames.length < MIN_SHOTS) return null;
  const first = frames[0];
  const last = frames[frames.length - 1];
  /* Шаг ствола — средний промежуток внутри очереди, кадров. */
  const interval = Math.max(
    1,
    Math.round((last - first) / (frames.length - 1)),
  );
  const end = Math.min(loop.loopTo, last + interval);
  const rest = loop.loopTo - loop.loopFrom - (end - first);
  if (rest < Math.round(MIN_REST_SECONDS * loop.fps)) return null;
  return { start: first, end };
}

/**
 * Петля для предпросмотра: у трассера и попадания — окно очереди (`burstWindow`), у остальных режимов и у петли без пауз — она же как есть.
 * @param {object} loop — результат `loopSource().open()` (плиты — несчётное свойство `plates`)
 * @param {string} [mode]
 */
export function burstLoop(loop, mode = loop?.mode) {
  if (!loop || !BURST_LOOP_MODES.includes(mode) || !loop.plates) return loop;
  const window = burstWindow(loop);
  if (!window) return loop;
  const { start, end } = window;
  const count = end - start;
  const fps = loop.fps;
  const tMs = (index) => Math.round((index * 1000) / fps);
  const frames = loop.frames
    .slice(start, end)
    .map((frame, index) => ({ ...frame, i: index, tMs: tMs(index) }));
  const shots = loop.shots
    .filter((shot) => shot.frame >= start && shot.frame < end)
    .map((shot) => ({
      ...shot,
      frame: shot.frame - start,
      tMs: tMs(shot.frame - start),
    }));
  const plates = loop.plates;
  const shifted = {
    prefetch: (size, options) => plates.prefetch(size, options),
    decode: (index, size, options) =>
      plates.decode(index + start, size, options),
    release: (index, size, frame) =>
      plates.release?.(index + start, size, frame),
    cancel: (size) => plates.cancel?.(size),
  };
  const view = {
    ...loop,
    frames,
    shots,
    frameCount: count,
    loopFrom: 0,
    loopTo: count,
    durationMs: (count * 1000) / fps,
    /* Окно взято из записи: откуда и сколько, для стенда и проверок. */
    burstOf: { start, end, frameCount: loop.frameCount },
  };
  return Object.defineProperty(view, "plates", {
    value: shifted,
    enumerable: false,
  });
}
