import { useEffect, useSyncExternalStore } from "react";
import { desktopHost } from "../../../api.js";

/*
 * Сводка «Хранилища», одна на всё окно (разбор 16.12.2026: «Хранилище очень долго грузит»).
 *
 * Что было: левое меню, плитка «Место Astral» в «Общих» и страница «Хранилище» спрашивали приложение каждый своим вопросом
 * и держали каждый свой ответ. Пока ответ шёл (на большом кэше — секунды), страница рисовала «0 Б», а боковое меню уже
 * показывало прошлые 9,8 ГБ: два числа про одно и то же, и ни одно не настоящее.
 *
 * Что стало: ответ приложения лежит здесь один. Читают его все три места. Прошлый ответ запомнен в `localStorage`
 * и показывается с первого кадра, а пока приложение уточняет цифры (`usage.refining`), рядом стоит «уточняется».
 * Свежую сводку приложение присылает само (`onStorageUsage`, когда фоновый обход описи закончился или учёт поправили),
 * окну не нужно спрашивать её по кругу. Если приложение ещё не знает размера (первый запуск, учёта нет),
 * оно отвечает без цифр (`usage.known === false`): на месте чисел стоит скелет, а не нуль.
 *
 * Значение: `null` — спросить некого (нет моста) или ответа и прошлого нет; иначе ответ приложения как есть
 * (прошлый ответ из памяти приходит с `usage.refining`).
 */

const MIRROR_KEY = "astral-storage-status-1";
// Цифры, которые приложение считает обходом описи: без учёта их в ответе нет.
const CENSUS_FIELDS = [
  "usedBytes",
  "fileCount",
  "backupBytes",
  "backupFileCount",
  "gameBackups",
  "budget",
];

const listeners = new Set();
let held = null;
let flight = null;
let unwatch = null;

const emit = () => {
  for (const listener of listeners) listener();
};

/** Известны ли приложению цифры места. Старый ответ без `usage` (песочница, прежняя сборка) — известны. */
export function usageKnown(status) {
  return Boolean(status) && status.usage?.known !== false;
}

/** Приложение ещё уточняет цифры: показаны последние известные. */
export function usageRefining(status) {
  return Boolean(status) && status.usage?.refining === true;
}

function pick(from, names) {
  const part = {};
  for (const name of names) {
    if (from[name] !== undefined) part[name] = from[name];
  }
  return part;
}

function recall() {
  try {
    const found = JSON.parse(globalThis.localStorage?.getItem(MIRROR_KEY));
    if (!found || typeof found !== "object") return null;
    if (typeof found.usedBytes !== "number") return null;
    return {
      ...found,
      moving: null,
      usage: { ...found.usage, known: true, refining: true },
    };
  } catch {
    return null;
  }
}

function remember(status) {
  if (!usageKnown(status)) return;
  try {
    const { moving: _moving, ...kept } = status;
    globalThis.localStorage?.setItem(MIRROR_KEY, JSON.stringify(kept));
  } catch {
    /* хранилище закрыто или полно — цифры просто не запомнятся */
  }
}

/* Новый ответ поверх прежнего: ответ без цифр не стирает последние известные. */
function combine(previous, next) {
  if (usageKnown(next) || !usageKnown(previous)) return next;
  return {
    ...next,
    ...pick(previous, CENSUS_FIELDS),
    usage: { ...next.usage, known: true, refining: true },
  };
}

function accept(next) {
  if (!next || typeof next !== "object") return;
  held = combine(held, next);
  remember(held);
  emit();
}

/** Принять ответ, который принесло действие («очистить», «перенести», «бюджет»): он свежее всего, что было. Ответ может быть неполным — он ложится поверх прежнего. */
export function putStorageStatus(next) {
  if (!next || typeof next !== "object") return;
  const usage = next.usage || held?.usage || { known: true, refining: false };
  accept({ ...held, ...next, usage });
}

/** Спросить приложение ещё раз; два вопроса разом не плодятся. Ответ — то, что пришло; отказ приложения — отказ вопроса. */
export function askStorageStatus() {
  const host = desktopHost();
  if (host == null || host.getStorageStatus == null)
    return Promise.resolve(null);
  if (flight) return flight;
  // Вопрос уходит сразу, а не со следующим тактом: сбой в самом вызове — тоже отказ вопроса.
  let asked;
  try {
    asked = Promise.resolve(host.getStorageStatus());
  } catch (error) {
    asked = Promise.reject(error);
  }
  const mine = asked
    .then((reply) => {
      accept(reply);
      return reply || null;
    })
    .finally(() => {
      if (flight === mine) flight = null;
    });
  flight = mine;
  return mine;
}

function watch() {
  const host = desktopHost();
  // Прошлый ответ показываем только там, где есть у кого спросить свежий (в приложении), а не на странице вне него.
  if (!held && host?.getStorageStatus) held = recall();
  if (!unwatch && host?.onStorageUsage) {
    const stop = host.onStorageUsage((status) => accept(status));
    unwatch = typeof stop === "function" ? stop : () => {};
  }
}

function subscribe(listener) {
  listeners.add(listener);
  watch();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && unwatch) {
      unwatch();
      unwatch = null;
    }
  };
}

const snapshot = () => held;

/** То, что окно знает о месте сейчас (последний ответ или прошлый из памяти); сам ничего не спрашивает. */
export function useStoredStorageStatus() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Сводка «Хранилища» из общего места. `refresh` меняется — спрашиваем заново; `skip` — читать нечего (принесли сверху). */
export function useStorageStatus(refresh = 0, skip = false) {
  const status = useStoredStorageStatus();
  useEffect(() => {
    if (skip) return;
    askStorageStatus().catch(() => {});
  }, [refresh, skip]);
  return skip ? null : status;
}

/** Забыть всё, что помнит окно (смена учётной записи, тесты). */
export function forgetStorageStatus() {
  held = null;
  flight = null;
  try {
    globalThis.localStorage?.removeItem(MIRROR_KEY);
  } catch {
    /* нечего забывать */
  }
  emit();
}
