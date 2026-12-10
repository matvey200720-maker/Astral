/*
 * «Интерьеры серверов»: карточка падения (28.11.2026, этап 4). Игра вылетела, а в журнале клиента Majestic строка `Invalid asset <файл>` — файл, который положила наша
 * установка интерьера: окно называет интерьер и даёт «Снять».
 *
 * Связь «файл → установка» не наша: её делает разбор падений главного процесса (`apps/desktop/src/game-crash/`: журнал клиента → причина `invalid-asset` → файлы → запись
 * установки движка → подозреваемый со слотом, названием набора и номером). Здесь только последняя миля — те же записи падений, что уже получает оболочка
 * (`listGameCrashes`), и карточка над панелью редактора (`ServerInteriorCrashBanner.jsx`), как строка «арена собрана старой версией» у арены (`rebuilt-arena.js`).
 * Второго механизма нет: тот же журнал, те же подозреваемые, слот — `server-interiors`.
 */

import { useEffect, useSyncExternalStore } from "react";
import { desktopHost } from "../../../api.js";

/** Слот набора «Интерьеры серверов» в записи установки (`slots` подозреваемого). */
export const SERVER_INTERIORS_CRASH_SLOT = "server-interiors";
/** Падения старше этого срока карточку не показывают: интерьер переставляли, журнал клиента давно другой. */
export const SERVER_INTERIORS_CRASH_WINDOW_MS = 14 * 24 * 3600 * 1000;
const DISMISSED_KEY = "astral.serverinteriors.crash.dismissed.v1";

/**
 * Карточка по записям падений (`crashes` — `listGameCrashes().crashes`): самое свежее падение клиента Majestic по `Invalid asset`, где подозреваемый — набор «Интерьеры серверов»
 * и стоял до падения. Возвращает `{ id, modId, interior, files, count, t }` либо `null`. `dismissed` — номера падений, которые человек уже снял или закрыл.
 */
export function serverInteriorCrashCard(
  crashes,
  { now = Date.now(), dismissed = [] } = {},
) {
  const list = (Array.isArray(crashes) ? crashes : [])
    .filter(
      (crash) =>
        crash?.where === "majestic" &&
        crash?.reason?.code === "invalid-asset" &&
        !dismissed.includes(crash.id) &&
        now - Number(crash.t) <= SERVER_INTERIORS_CRASH_WINDOW_MS,
    )
    .sort((a, b) => Number(b.t) - Number(a.t));
  for (const crash of list) {
    const suspect = (crash.suspects || []).find(
      (item) =>
        item?.timing === "before" &&
        Array.isArray(item.slots) &&
        item.slots.includes(SERVER_INTERIORS_CRASH_SLOT),
    );
    if (!suspect) continue;
    return {
      id: String(crash.id),
      modId: String(suspect.modId || ""),
      interior: String(suspect.item || ""),
      files: (suspect.files || []).map(String).slice(0, 6),
      count: Number(crash.reason?.params?.count) || 1,
      t: Number(crash.t),
    };
  }
  return null;
}

/* Карточка — в памяти окна: одна на всех редакторов интерьеров. */
let card = null;
const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener());

const readDismissed = () => {
  try {
    const list = JSON.parse(window.localStorage.getItem(DISMISSED_KEY) || "[]");
    return Array.isArray(list) ? list.map(String).slice(-50) : [];
  } catch {
    return [];
  }
};

/** Запомнить, что падение разобрано («Снять» нажато или карточка закрыта): оно больше не покажется. */
export function dismissServerInteriorCrash(id) {
  if (id) {
    try {
      window.localStorage.setItem(
        DISMISSED_KEY,
        JSON.stringify(
          [...new Set([...readDismissed(), String(id)])].slice(-50),
        ),
      );
    } catch {
      /* без хранилища карточка вернётся при следующем заходе: терпимо */
    }
  }
  card = null;
  emit();
}

export const setServerInteriorCrash = (next) => {
  card = next;
  emit();
};

/** Спросить журнал падений главного процесса и показать карточку, если она есть. Нет моста или журнала — тихо ничего. */
export async function loadServerInteriorCrash() {
  const host = desktopHost();
  if (typeof host?.listGameCrashes !== "function") return null;
  try {
    const { crashes = [] } = await host.listGameCrashes();
    const found = serverInteriorCrashCard(crashes, {
      dismissed: readDismissed(),
    });
    setServerInteriorCrash(found);
    return found;
  } catch {
    return null;
  }
}

/** Карточка для редактора: при открытии спрашивает журнал, потом следит за памятью окна. */
export function useServerInteriorCrash() {
  useEffect(() => {
    void loadServerInteriorCrash();
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => card,
  );
}
