import { useSyncExternalStore } from "react";

// Новый год: когда идёт сезон и что человек выключил. Файл в стартовом куске, поэтому маленький:
// гирлянда, кнопка, календарь и снег лежат в ленивых кусках и грузятся, только если `on`.
//
// Сезон считается по Москве (UTC+3, летнего времени нет): оформление с 1 декабря 00:00 по 14 января
// 23:59:59, календарь с 1 по 31 декабря. «Сегодня» календаря определяет сервер, часам ПК он не верит.

const MSK_MS = 3 * 3600_000;
const attempt = (f, otherwise) => {
  try {
    return f();
  } catch {
    return otherwise;
  }
};

export const SEASON_KEY = "astral.season.v1";
export const DEFAULT_SEASON = Object.freeze({
  enabled: true,
  snow: true,
  garland: true,
});

// Негодное значение поля заменяется умолчанием поля; лишние поля отбрасываются.
export const sanitizeSeason = (raw) =>
  Object.freeze(
    Object.fromEntries(
      Object.keys(DEFAULT_SEASON).map((field) => [
        field,
        typeof raw?.[field] === "boolean" ? raw[field] : DEFAULT_SEASON[field],
      ]),
    ),
  );

// Оформление и календарь на момент `date`. Месяц и число — по московскому времени.
export function seasonNow(date = new Date()) {
  const msk = new Date(date.getTime() + MSK_MS);
  const [month, day] = [msk.getUTCMonth(), msk.getUTCDate()];
  return {
    decor: month === 11 || (month === 0 && day <= 14),
    calendar: month === 11,
  };
}

// QA: `?xmas=<день>` включает сезон и подставляет «сегодня» (песочница без сервера), `?xmas=off` выключает его и в сезон.
const mark = () =>
  attempt(
    () => new URLSearchParams(globalThis.location?.search).get("xmas"),
    null,
  );
export const qaDay = () => {
  const day = Number(mark());
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
};

const readSaved = () => {
  const saved = attempt(
    () => JSON.parse(localStorage.getItem(SEASON_KEY)),
    null,
  );
  return sanitizeSeason(saved && typeof saved === "object" ? saved : {});
};

const listeners = new Set();
let timer = null;
let prefs = readSaved();
const forced = qaDay() !== null || mark() === "off";
let clock =
  mark() === "off"
    ? { decor: false, calendar: false }
    : forced
      ? { decor: true, calendar: true }
      : seasonNow();

const compose = () =>
  Object.freeze({
    ...prefs,
    ...clock,
    on: clock.decor && prefs.enabled,
    calendarOn: clock.calendar && clock.decor && prefs.enabled,
  });
let view = compose();

export const getSeason = () => view;

// Атрибуты на <html>: весь CSS оформления висит на них. Вне сезона или при выключателе их нет совсем.
export function applySeason() {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  const marks = {
    "data-season": "xmas",
    "data-xmas-snow": prefs.snow ? "on" : "off",
    "data-xmas-garland": prefs.garland ? "on" : "off",
  };
  for (const [name, value] of Object.entries(marks)) {
    if (view.on) root.setAttribute(name, value);
    else root.removeAttribute(name);
  }
}

const publish = () => {
  view = compose();
  applySeason();
  listeners.forEach((notify) => notify());
};

export function setSeason(patch) {
  prefs = sanitizeSeason({ ...prefs, ...patch });
  attempt(() => localStorage.setItem(SEASON_KEY, JSON.stringify(prefs)), null);
  publish();
  return view;
}

// Окно может проработать через границу сезона: таймер будит его в ближайшую московскую полночь.
const arm = () => {
  if (forced || timer !== null) return;
  const now = Date.now();
  const nextMidnight =
    Math.floor((now + MSK_MS) / 86_400_000 + 1) * 86_400_000 - MSK_MS;
  timer = setTimeout(
    () => {
      timer = null;
      const fresh = seasonNow();
      if (fresh.decor !== clock.decor || fresh.calendar !== clock.calendar) {
        clock = fresh;
        publish();
      }
      if (listeners.size) arm();
    },
    Math.min(nextMidnight - now + 1000, 2 ** 31 - 1),
  );
};

const subscribe = (notify) => {
  listeners.add(notify);
  arm();
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      clearTimeout(timer);
      timer = null;
    }
  };
};

export const useSeason = () =>
  useSyncExternalStore(subscribe, getSeason, getSeason);

applySeason();
