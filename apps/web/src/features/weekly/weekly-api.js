import { desktopHost } from "../../api.js";

// Мост к «Витрине недели» в главном процессе (`apps/desktop/src/weekly-client.js`). Без моста и при любом сбое ответ один —
// «нет сети»; не вошёл человек — главный процесс отвечает словами «Sign in …»; в облаке витрины нет (`null`) — «absent».
const offline = { ok: false, reason: "offline" };

export async function getWeeklyState() {
  const host = desktopHost();
  if (!host?.getWeeklyState) return offline;
  try {
    const data = await host.getWeeklyState();
    return data === null ? { ok: false, reason: "absent" } : { ok: true, data };
  } catch (error) {
    return /sign in/i.test(String(error?.message))
      ? { ok: false, reason: "signedout" }
      : offline;
  }
}
