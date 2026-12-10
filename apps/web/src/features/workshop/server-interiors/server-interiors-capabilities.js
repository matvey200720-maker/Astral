/*
 * «Интерьеры серверов»: что окно предлагает для проекта. Орган, чью правку установка не ставит, окно не показывает. Таблица — из договора с
 * установкой (`recolor/server-interiors/capabilities.js`).
 */

import {
  SERVER_INTERIORS_NOT_YET,
  serverInteriorCapabilities as installCapabilities,
} from "@modovik/climb-contract/recolor/server-interiors/capabilities";
import { serverPlanPolicy } from "./server-interiors-install-plan.js";

/* Подпись выключенных «Спрятать» и слоя добавок у Majestic (русский ключ словаря; перевод — `tr` в месте отрисовки). */
export const MAJESTIC_NOT_YET = SERVER_INTERIORS_NOT_YET;

/*
 * Ответ сухого плана (`ytyp` — правки типов у Majestic, `models` — свои объекты): одно место, где он подставляется в таблицу. Пока план не ответил,
 * оба выключены (`serverPlanPolicy`).
 */

/** `project` — проект реестра (`majestic`, `gta5rp`, …); `answer` — разрешения вместо ответа плана. */
export function serverInteriorCapabilities(
  project,
  answer = serverPlanPolicy(project),
) {
  return installCapabilities(project, answer);
}
