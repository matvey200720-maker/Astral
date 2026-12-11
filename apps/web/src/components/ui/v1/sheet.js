/*
 * Лист нового вида мастерской (`v1.css`) для каркаса и каркаса загрузки: едет отдельным куском и только при включённом выключателе —
 * release его не грузит. Блоки V1 берут лист сами (`import "./v1.css"`).
 */
import { workshopV1Enabled } from "../../../features/workshop/workshop-v1/enabled.js";

let sheet = null;

/** Включён ли новый вид; если да — лист начинает грузиться (один раз за жизнь окна). */
export function useV1Sheet() {
  const v1 = workshopV1Enabled();
  if (v1) sheet ??= import("./v1.css").catch(() => (sheet = null));
  return v1;
}
