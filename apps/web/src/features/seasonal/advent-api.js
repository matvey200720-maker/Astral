import { desktopHost } from "../../api.js";

// Мост к календарю в главном процессе (`apps/desktop/src/advent-client.js`). Живёт здесь, а не в `api.js`: файл в стартовом
// куске, а календарь грузится, только когда идёт сезон. Без моста и при любом сбое ответ один — «нет сети».
const offline = { ok: false, reason: "offline" };

// Не вошёл человек или нет связи: главный процесс отвечает на первое словами «Sign in …».
const failure = (error) =>
  /sign in/i.test(String(error?.message))
    ? { ok: false, reason: "signedout" }
    : offline;

export async function getAdventState() {
  const host = desktopHost();
  if (!host?.getAdventState) return offline;
  try {
    return { ok: true, data: await host.getAdventState() };
  } catch (error) {
    return failure(error);
  }
}

// Результат забора: `claimed` (с призом), `already` (уже забран) или `closed` (день сменился).
export async function claimAdventDay(day) {
  const host = desktopHost();
  if (!host?.claimAdventDay) return offline;
  try {
    return { ok: true, ...(await host.claimAdventDay({ day })) };
  } catch (error) {
    return failure(error);
  }
}

// Событие зачёта задания: установка мода каталога или «Применить» работы мастерской. `{ ok: false }` — связи нет или не
// вошли: событие остаётся в очереди окна (`season-events.js`) и уйдёт позже; `rejected` — сервер мусор не берёт, выбросить.
export async function reportAdventEvent(body) {
  const host = desktopHost();
  if (!host?.reportAdventEvent) return offline;
  try {
    return { ok: true, ...(await host.reportAdventEvent(body)) };
  } catch (error) {
    return failure(error);
  }
}
