/*
 * Выключатель раздела «Интерьеры серверов» (слово владельца 27.11.2026: только Astral Alpha и dev; слово владельца 05.12.2026: идёт и в release, в main-канал не идёт).
 *
 * Включён там, где так сказал мост настольного приложения: `window.modovik.serverInteriors.enabled === true` — главный процесс ставит это
 * на alpha, release и dev (`apps/desktop/src/server-interiors-flag.js`). Мост есть, а слова нет — выключено. Без моста (окно в браузере:
 * песочница и проверки) решает адрес `?qa-server-interiors=1`, и только в разработке и сборке замера.
 *
 * Выключено — плиток нет на полке и в поиске, `resolveEditor` не отдаёт редактор, `workshopEditorExists` говорит «нет».
 * Модуль без зависимостей (кроме списка готового `server-interiors-ready.js`, тоже без зависимостей): его читает `hidden-editors.js`, а тот — сайт.
 */

import { projectHasReady } from "./server-interiors-ready.js";

export const SERVER_INTERIORS_SLOT_IDS = Object.freeze([
  "server-interiors-majestic",
  "server-interiors-gta5rp",
  "server-interiors-novarp",
]);

/* Метка для тестов: true/false решают сразу, null отдаёт решение окружению. */
let forced = null;

export function setServerInteriorsEnabled(value) {
  forced = value === null ? null : Boolean(value);
}

function bridgeVerdict() {
  const bridge = globalThis.window?.modovik;
  if (!bridge) return undefined;
  return bridge.serverInteriors?.enabled === true;
}

function addressFlag() {
  const env = import.meta.env;
  if (!(env?.DEV || env?.MODE === "perf")) return false;
  const search = globalThis.window?.location?.search || "";
  return new URLSearchParams(search).get("qa-server-interiors") === "1";
}

export function serverInteriorsEnabled() {
  return forced ?? bridgeVerdict() ?? addressFlag();
}

/**
 * Показывать ли интерьеры с `display: "hide"` реестра (пока неизвестно, полны ли они): только в песочнице (`?qa-show-hidden=1`, только в
 * разработке и сборке замера) — человеку такие плитки не показываются.
 */
export function showHiddenInteriors() {
  const env = import.meta.env;
  if (!(env?.DEV || env?.MODE === "perf")) return false;
  const search = globalThis.window?.location?.search || "";
  return new URLSearchParams(search).get("qa-show-hidden") === "1";
}

/* Плитки проектов, что пока не показываются (слово владельца 27.11.2026: Nova RP — пока не скажем); в песочнице их видно (`?qa-show-hidden=1`). */
export const SERVER_INTERIORS_HIDDEN_SLOT_IDS = Object.freeze([
  "server-interiors-novarp",
]);

/** Это слот раздела «Интерьеры серверов», а раздел выключен или плитка проекта пока спрятана. */
export const isServerInteriorsSlotOff = (slotId) => {
  const id = String(slotId || "");
  if (!SERVER_INTERIORS_SLOT_IDS.includes(id)) return false;
  if (!serverInteriorsEnabled()) return true;
  if (showHiddenInteriors()) return false;
  /* Плитка проекта — только если в нём есть готовый интерьер (`server-interiors-ready.js`). */
  return (
    SERVER_INTERIORS_HIDDEN_SLOT_IDS.includes(id) ||
    !projectHasReady(id.replace(/^server-interiors-/, ""))
  );
};
