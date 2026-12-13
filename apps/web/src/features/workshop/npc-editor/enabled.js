/*
 * Выключатель редактора «NPC» (13.12.2026: по слову владельца — alpha, beta, release и dev).
 *
 * Включён там, где так сказал мост настольного приложения: `window.modovik.npc.enabled === true` — главный процесс отдаёт это
 * на alpha, beta, release и dev (`apps/desktop/src/npc/npc-flag.js`). Мост есть, а слова нет — выключено. Без моста (окно в браузере,
 * песочница и проверки) решает адрес `?qa-npc=1` (`?qa-npc=demo` — с пробными списками, `qa-demo.js`), и только в разработке и сборке замера.
 *
 * Выключено — плитки нет на полке и в поиске, `resolveEditor` не отдаёт редактор. Модуль без зависимостей: его читают и список
 * плиток, и мастерская.
 */

export const NPC_SLOT_ID = "npc";

/* Метка для тестов: true/false решают сразу, null отдаёт решение окружению. */
let forced = null;

export function setNpcEnabled(value) {
  forced = value === null ? null : Boolean(value);
}

function bridgeVerdict() {
  const bridge = globalThis.window?.modovik;
  if (!bridge) return undefined;
  return bridge.npc?.enabled === true;
}

function addressFlag() {
  const env = import.meta.env;
  if (!(env?.DEV || env?.MODE === "perf")) return false;
  const search = globalThis.window?.location?.search || "";
  const flag = new URLSearchParams(search).get("qa-npc");
  return flag === "1" || flag === "demo";
}

export function npcEditorEnabled() {
  return forced ?? bridgeVerdict() ?? addressFlag();
}

/** Это слот «NPC», а редактор выключен: плитки нет, редактор не открывается. */
export const isNpcSlotOff = (slotId) =>
  String(slotId || "") === NPC_SLOT_ID && !npcEditorEnabled();
