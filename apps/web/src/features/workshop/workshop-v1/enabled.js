/*
 * Выключатель нового вида мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026: сначала только альфа; 11.12.2026 — «выкатываю его тоже в релиз», выпуск 1.0.32).
 * Один на всю мастерскую: каркас редактора (`EditorShell`), строки слоёв V1 (`components/ui/v1/`) и редакторы групп читают только его.
 *
 * Включён там, где так сказал мост настольного приложения: `window.modovik.workshopV1.enabled === true` — главный процесс ставит это
 * на каналах alpha, beta и release (`apps/desktop/src/workshop-v1-flag.js`). Мост есть, а слова нет — выключено (окно вне канала): прежняя
 * мастерская. Без моста (окно в браузере: песочница и проверки) решает адрес `?qa-workshop-v1=1`, и только в разработке и сборке замера.
 *
 * Модуль без зависимостей: его читают и каркас, и редакторы.
 */

/* Метка для тестов: true/false решают сразу, null отдаёт решение окружению. */
let forced = null;

export function setWorkshopV1Enabled(value) {
  forced = value === null ? null : Boolean(value);
}

function bridgeVerdict() {
  const bridge = globalThis.window?.modovik;
  if (!bridge) return undefined;
  return bridge.workshopV1?.enabled === true;
}

function addressFlag() {
  const env = import.meta.env;
  if (!(env?.DEV || env?.MODE === "perf")) return false;
  const search = globalThis.window?.location?.search || "";
  return new URLSearchParams(search).get("qa-workshop-v1") === "1";
}

/** Новый вид мастерской включён в этом окне. Решение не меняется за жизнь окна. */
export function workshopV1Enabled() {
  return forced ?? bridgeVerdict() ?? addressFlag();
}

/** То же для компонентов: решение постоянное, подписка не нужна. */
export const useWorkshopV1 = () => workshopV1Enabled();
