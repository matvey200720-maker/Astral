import { useSyncExternalStore } from "react";
import { getWeeklyState } from "./weekly-api.js";

/*
 * Состояние «Витрины недели» в окне: ответ главного процесса (`weekly-client.js`), какие карты уже перевёрнуты и кто их ждёт.
 *
 * Значок над корзиной стоит у всех, поэтому витрина спрашивается сама: через несколько секунд после старта (старт не ждёт её),
 * потом раз в 15 минут и сразу после смены недели (понедельник 00:00 по Москве — время смены даёт сервер). Страница при открытии
 * спрашивает ещё раз. Перевёрнутые карты помнит окно (`localStorage`): сервер для этого не нужен, а новая неделя начинает с чистого.
 */
export const WEEKLY_SIDES = Object.freeze(["boost", "support"]);
const FIRST_ASK_MS = 5_000;
const REFRESH_MS = 15 * 60_000;
const AFTER_CHANGE_MS = 5_000;
const FLIPPED_KEY = "astral-weekly-flipped";
/* Есть ли витрина в облаке — по последнему ответу: «1» ответило, «0» — облако без витрины (404). Значок до первого ответа. */
const KNOWN_KEY = "astral-weekly-known";

function readKnown() {
  try {
    return globalThis.localStorage?.getItem(KNOWN_KEY) === "1";
  } catch {
    return false;
  }
}

function writeKnown(known) {
  try {
    globalThis.localStorage?.setItem(KNOWN_KEY, known ? "1" : "0");
  } catch {
    /* хранилище недоступно — значок появится после ответа облака */
  }
}

function readFlipped() {
  try {
    const value = JSON.parse(
      globalThis.localStorage?.getItem(FLIPPED_KEY) || "null",
    );
    if (typeof value?.weekStart === "string" && Array.isArray(value.ids))
      return {
        weekStart: value.weekStart,
        ids: value.ids.filter((id) => typeof id === "string"),
      };
  } catch {
    /* битая запись — как пустая */
  }
  return { weekStart: "", ids: [] };
}

function writeFlipped(flipped) {
  try {
    globalThis.localStorage?.setItem(FLIPPED_KEY, JSON.stringify(flipped));
  } catch {
    /* хранилище недоступно — перевёрнутое помнится до перезапуска */
  }
}

// phase: idle (ещё не спрашивали), loading, ready, offline, signedout, absent (в облаке нет витрины).
// known — облако с витриной уже отвечало (помнится между запусками): значок стоит, пока ждём ответ или нет сети.
let snapshot = {
  phase: "idle",
  data: null,
  flipped: readFlipped(),
  known: readKnown(),
};
const listeners = new Set();
let timer = null;
let flight = null;
let started = false;

function publish(next) {
  snapshot = next;
  for (const listener of listeners) listener();
}

/* Плановый вопрос — только пока витрину кто-то смотрит. В окне подписчик (значок) есть всегда; без подписчиков таймер гаснет,
   и следующий подписчик запускает опрос заново (`start`). 13.12: в тестах таймер срабатывал после разборки среды — «window is not defined». */
function tick() {
  timer = null;
  if (!listeners.size) {
    started = false;
    return;
  }
  void refreshWeekly();
}

function plan() {
  clearTimeout(timer);
  const change = snapshot.data
    ? Date.parse(snapshot.data.nextChangeAt) - Date.now() + AFTER_CHANGE_MS
    : Infinity;
  timer = setTimeout(
    tick,
    Math.max(AFTER_CHANGE_MS, Math.min(REFRESH_MS, change)),
  );
}

/** Спросить витрину сейчас; идущий вопрос не дублируется. */
export function refreshWeekly() {
  if (flight) return flight;
  if (!snapshot.data) publish({ ...snapshot, phase: "loading" });
  flight = getWeeklyState()
    .then((answer) => {
      if (answer.ok) {
        const data = answer.data;
        // Новая неделя — перевёрнутое прошлой недели забывается.
        const flipped =
          snapshot.flipped.weekStart === data.weekStart
            ? snapshot.flipped
            : { weekStart: data.weekStart, ids: [] };
        if (flipped !== snapshot.flipped) writeFlipped(flipped);
        if (!snapshot.known) writeKnown(true);
        publish({ phase: "ready", data, flipped, known: true });
      } else if (answer.reason === "absent") {
        // Облако без витрины (сервер витрины не выложен): значка и витрины нет, спросим снова по расписанию.
        if (snapshot.known) writeKnown(false);
        publish({ ...snapshot, phase: "absent", data: null, known: false });
      } else {
        // Вышел человек — прежнего ответа на экране не остаётся; нет сети — прежний остаётся.
        publish({
          ...snapshot,
          phase: answer.reason,
          data: answer.reason === "signedout" ? null : snapshot.data,
        });
      }
    })
    .finally(() => {
      flight = null;
      plan();
    });
  return flight;
}

function start() {
  if (started) return;
  started = true;
  clearTimeout(timer);
  timer = setTimeout(tick, FIRST_ASK_MS);
}

function subscribe(listener) {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

const getSnapshot = () => snapshot;

/** Показывать ли значок витрины: облако её отдаёт или отдавало раньше; облако без витрины — значка нет. */
export const weeklyShown = ({ phase, data, known }) =>
  phase !== "absent" && (Boolean(data) || known);

/** Всё состояние витрины для значка и страницы. */
export const useWeekly = () =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

/** Перевернуть карту текущей недели (только открытую сторону — проверяет страница). */
export function flipWeeklyCard(modId) {
  const { data, flipped } = snapshot;
  if (!data || flipped.ids.includes(modId)) return;
  const next = { weekStart: data.weekStart, ids: [...flipped.ids, modId] };
  writeFlipped(next);
  publish({ ...snapshot, flipped: next });
}

/** Сколько открытых карт этой недели ещё не перевёрнуто: число на значке. */
export function unopenedCount(data, flipped, side = null) {
  if (!data) return 0;
  return WEEKLY_SIDES.filter(
    (key) => (side ? key === side : true) && data.status[key],
  ).reduce(
    (sum, key) =>
      sum +
      data.current[key].mods.filter((id) => !flipped.ids.includes(id)).length,
    0,
  );
}

/**
 * Что витрина знает о моде каталога: сторона, неделя, текущая ли неделя и ставится ли он сейчас (статус стороны активен).
 * Не мод витрины — `null`.
 */
export function weeklyInfoOf(data, modId) {
  if (!data || !modId) return null;
  for (const side of WEEKLY_SIDES)
    if (data.current[side].mods.includes(modId))
      return {
        side,
        week: data.week,
        current: true,
        available: data.status[side],
      };
  for (const item of data.history)
    if (item.mods.includes(modId))
      return {
        side: item.side,
        week: item.week,
        current: false,
        available: data.status[item.side],
      };
  return null;
}

/** То же для страницы мода: подписывается на витрину. */
export function useWeeklyInfo(modId) {
  const { data } = useWeekly();
  return weeklyInfoOf(data, modId);
}

/* Для тестов: начать с чистого листа. */
export function resetWeeklyStore() {
  clearTimeout(timer);
  timer = null;
  flight = null;
  started = false;
  snapshot = {
    phase: "idle",
    data: null,
    flipped: readFlipped(),
    known: readKnown(),
  };
}
