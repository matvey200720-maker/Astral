import { useSyncExternalStore } from "react";
import { useEffect } from "react";
import { claimAdventDay, getAdventState } from "./advent-api.js";

// Состояние календаря на всё окно: кнопка в шапке, полоса на главной и окно календаря читают один и тот же снимок.
// `status`: idle (ещё не спрашивали), loading, ready, offline, signedout. Данные сервера не пропадают при повторной
// проверке: кнопка не мигает «нет сети» от одного неудачного запроса, пока прежний ответ ещё свежий.
const MSK_MS = 3 * 3600_000;
const DAY_MS = 86_400_000;
const STALE_MS = 5 * 60_000;

const listeners = new Set();
let snap = Object.freeze({
  status: "idle",
  data: null,
  claiming: false,
  open: false,
  loadedAt: 0,
});
let midnight = null;
let flight = null;

const set = (patch) => {
  snap = Object.freeze({ ...snap, ...patch });
  listeners.forEach((notify) => notify());
};
const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};
export const getAdvent = () => snap;
export const useAdvent = () =>
  useSyncExternalStore(subscribe, getAdvent, getAdvent);

// День меняется в 00:00 по Москве: в эту минуту календарь спрашиваем заново.
const armMidnight = () => {
  clearTimeout(midnight);
  const now = Date.now();
  const next = Math.floor((now + MSK_MS) / DAY_MS + 1) * DAY_MS - MSK_MS;
  midnight = setTimeout(
    () => void loadAdvent({ force: true }),
    Math.min(next - now + 2000, 2 ** 31 - 1),
  );
};

/** Спросить календарь. `signedIn: false` сразу даёт `signedout`; свежий ответ повторно не запрашивается. */
export function loadAdvent({ signedIn = true, force = false } = {}) {
  if (!signedIn) {
    set({ status: "signedout", data: null });
    return Promise.resolve(snap);
  }
  if (flight) return flight;
  const fresh =
    snap.status === "ready" && Date.now() - snap.loadedAt < STALE_MS;
  if (fresh && !force) return Promise.resolve(snap);
  set({ status: snap.data ? snap.status : "loading" });
  flight = getAdventState()
    .then((answer) => {
      if (answer.ok)
        set({ status: "ready", data: answer.data, loadedAt: Date.now() });
      else
        set({
          status: answer.reason === "signedout" ? "signedout" : "offline",
          data: answer.reason === "signedout" ? null : snap.data,
        });
      armMidnight();
      return snap;
    })
    .finally(() => {
      flight = null;
    });
  return flight;
}

/**
 * Свежее задание сегодняшнего дня из ответа на событие зачёта: открытка обновляется сама, без перезахода в окно. Чужой день
 * (сутки сменились между событием и ответом) и пустой ответ ничего не меняют.
 */
export function applyEventResult(answer) {
  const { data } = snap;
  if (!data || !answer?.task || answer.today !== data.today) return;
  const days = data.days.map((day) =>
    day.day === answer.today && day.state === "today"
      ? { ...day, task: answer.task }
      : day,
  );
  set({ data: { ...data, days } });
}

/** Забрать подарок дня: `claimed` | `already` | `closed` | `pending` | `offline` | `signedout`. Свой день меняет сразу, чужой ответ — после проверки. */
export async function claimToday() {
  const today = snap.data?.today;
  if (!today || snap.claiming) return "offline";
  set({ claiming: true });
  const answer = await claimAdventDay(today);
  const verdict = answer.ok ? answer.result : answer.reason;
  if (verdict === "claimed") {
    const days = snap.data.days.map((day) =>
      day.day === today
        ? {
            ...day,
            state: "claimed",
            prize: answer.prize,
            ...(answer.task ? { task: answer.task } : {}),
          }
        : day,
    );
    set({ claiming: false, data: { ...snap.data, days } });
  } else {
    set({ claiming: false });
    if (verdict === "already" || verdict === "closed" || verdict === "pending")
      await loadAdvent({ force: true });
  }
  return verdict;
}

export const openCalendar = () => set({ open: true });
export const closeCalendar = () => set({ open: false });

// ── Что показывать по снимку ──

export const claimedCount = (data) =>
  data?.days.filter((day) => day.state === "claimed").length ?? 0;
export const todayDoor = (data) =>
  data?.today ? data.days[data.today - 1] : null;

/**
 * Опрос календаря, пока открытка открыта: зачёт дня 31 ставит бот Discord, окно узнаёт о нём только от сервера. Раз в 15 с и
 * когда окно снова в фокусе; пока окно скрыто — тихо.
 */
export function useAdventPolling(active, every = 15_000) {
  useEffect(() => {
    if (!active) return undefined;
    const ask = () => {
      if (document.visibilityState !== "hidden")
        void loadAdvent({ force: true });
    };
    const timer = window.setInterval(ask, every);
    window.addEventListener("focus", ask);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", ask);
    };
  }, [active, every]);
}

/** Кнопка в шапке: `waiting` (задание ждёт), `ready` (задание выполнено, подарок можно забрать), `claimed`, `offline`, `signedout`; `null` — пока рано что-то говорить. */
export function giftState({ status, data }) {
  if (status === "signedout") return "signedout";
  if (!data) return status === "offline" ? "offline" : null;
  if (status === "offline") return "offline";
  const door = todayDoor(data);
  if (door?.state === "today") return door.task?.done ? "ready" : "waiting";
  return door?.state === "claimed" ? "claimed" : null;
}
