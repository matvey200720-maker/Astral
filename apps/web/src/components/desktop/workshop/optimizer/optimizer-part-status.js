/*
 * Что с частью карточки оптимизации сейчас: ставится, ждёт или не встала.
 *
 * Части одной карточки уходят в игру её работой очереди (`optimizer-sync.js`):
 * идущая — то, что пишется сейчас, ждущая — то, что человек накрутил поверх.
 * Плитка части говорит о себе по ним: «Идёт установка» с заливкой у частей
 * идущей, «В очереди» у частей ждущей.
 *
 * Отказ работы помнится по частям, а не строкой очереди: следующее нажатие той
 * же карточки заменяет неудавшуюся строку новой, и отказ «Мусора» не должен
 * пропасть, оттого что включили «Камешки». Отказ части держится, пока её не
 * нажали снова или она не встала чужой работой.
 */

import { useSyncExternalStore } from "react";

/** Ключ части: тумблеры и слои живут в разных списках, id у них могут совпасть. */
export const partKey = (part) => `${part.kind}:${part.id}`;

let failures = new Map();
const listeners = new Set();

function publish(next) {
  failures = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const current = () => failures;

/** Отказы частей: часть → слова отказа. */
export function usePartFailures() {
  return useSyncExternalStore(subscribe, current, current);
}

/** Запомнить отказ у частей, которые так и не встали как просили. */
export function notePartFailures(parts, message) {
  if (!parts.length) return;
  const next = new Map(failures);
  for (const part of parts) next.set(partKey(part), String(message || ""));
  publish(next);
}

/** Забыть отказ частей: нажали снова или встали. */
export function clearPartFailures(parts) {
  if (!parts.some((part) => failures.has(partKey(part)))) return;
  const next = new Map(failures);
  for (const part of parts) next.delete(partKey(part));
  publish(next);
}

/** Для тестов: отказов нет. */
export function resetPartFailures() {
  publish(new Map());
}

/* Часть в цели работы: `true`/`false` — куда её ведут, `undefined` — работа её не трогает. */
const wantedIn = (job, part) =>
  (part.kind === "tweak" ? job?.saved?.tweaks : job?.saved?.layers)?.[part.id];

/**
 * Что с частью: `phase` — `running` (её пишет идущая работа карточки),
 * `queued` (ждёт своей очереди) или `""`; `on` — ставится или снимается;
 * `job` — та работа; `failure` — слова последнего отказа.
 *
 * @param {{ running: object|null, queued: object|null }} jobs работы карточки (`cardJobs`)
 */
export function partStatus(jobs, part, failed = failures) {
  for (const phase of ["running", "queued"]) {
    const job = jobs[phase];
    const on = wantedIn(job, part);
    if (typeof on === "boolean") return { phase, on, job, failure: "" };
  }
  return {
    phase: "",
    on: null,
    job: null,
    failure: failed.get(partKey(part)) || "",
  };
}
