/*
 * Есть ли живая петля у режима (`docs/fx-loops.md`) — для условий показа, которые считаются синхронно: кнопка «Предпросмотр» части-эффекта и живой кадр карточки.
 *
 * Манифест набора читается один раз (`loop-source.js`, он же держит срок годности), здесь — только ответ «в наборе есть петля режима X». Пока манифест не прочитан, ответ «нет»:
 * человек видит прежнюю карточку, и пустых плашек нет. Набор не выложен, `FX_LOOPS_SET` пуст, CDN недоступен — ответ «нет» навсегда, всё как было.
 */
import { loopSource } from "./loop-source.js";

export const LOOP_PREVIEW_MODES = Object.freeze(["tracer", "hit", "kill"]);
/* Что спрашивается у манифеста: виды эффектов и петли под HUD автора — стрельба под прицел и фон мини-карты (`aim`), 06.12.2026. */
const KNOWN_MODES = Object.freeze([...LOOP_PREVIEW_MODES, "aim"]);

let known = new Set();
let answered = false;
let started = null;
const listeners = new Set();

const publish = (next) => {
  known = next;
  answered = true;
  for (const listener of [...listeners]) listener();
};

/**
 * Прочитать, какие режимы записаны; один раз за окно: все хозяева делят один промис, повторный вызов к `/api/fx-loops` не ходит. Зовут только виды с петлёй
 * (`useLoopAvailability(wanted)`). `source` — подставляют тесты.
 */
export function primeLoopAvailability(source = null) {
  if (started && !source) return started;
  const loops = source || loopSource();
  const job = Promise.all(
    KNOWN_MODES.map((mode) =>
      loops
        .list({ mode })
        .then((all) => (all.length > 0 ? mode : ""))
        .catch(() => ""),
    ),
  ).then((modes) => {
    const found = new Set(modes.filter(Boolean));
    /* Фон мини-карты — кадр записи `aim`: есть `aim`, значит есть и `minimap`. */
    if (found.has("aim")) found.add("minimap");
    publish(found);
    return known;
  });
  started = job;
  return job;
}

/** Есть ли петля режима (синхронно, по последнему прочитанному манифесту). */
export const loopModeAvailable = (mode) => known.has(mode);

/** Манифест уже ответил. Пока нет — «петли нет» ещё не значит, что её не будет. */
export const loopAvailabilityKnown = () => answered;

export const subscribeLoopAvailability = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const loopAvailabilitySnapshot = () => known;

/** Только для тестов. */
export function resetLoopAvailability() {
  known = new Set();
  answered = false;
  started = null;
  listeners.clear();
}
