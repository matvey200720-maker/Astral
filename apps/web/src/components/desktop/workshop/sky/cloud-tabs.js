/*
 * Вкладки «Облаков» в редакторе неба (12.12.2026): «Как в игре», «Готовые», «Свои», «Нет».
 *
 * Какая вкладка открыта, решает вид проекта, а не отдельное состояние окна: готовое небо — «Готовые», небо, собранное
 * человеком, — «Свои», пустой выбор — «Нет», остальное (облака игры без отметок и с отметками видов) — «Как в игре».
 */

import { CLOUD_TEMPLATES } from "@modovik/timecycle";

export const CLOUD_TABS = Object.freeze(["game", "ready", "own", "none"]);

const READY_IDS = new Set(CLOUD_TEMPLATES.map((item) => item.id));

/**
 * @param {object} args
 * @param {string[]|null} args.types виды облаков игры, отмеченные в проекте (`null` — небо игры, `[]` — без облаков)
 * @param {string|null} args.template готовое или своё небо проекта
 * @param {boolean} [args.draft] открыт конструктор — он живёт во вкладке «Свои»
 * @param {boolean} [args.peeking] человек открыл «Свои» при пустом списке: вид проекта не менялся, вкладка — «Свои»
 * @returns {"game"|"ready"|"own"|"none"}
 */
export function cloudTabOf({
  types,
  template,
  draft = false,
  peeking = false,
}) {
  if (draft || peeking) return "own";
  if (template !== null && template !== undefined)
    return READY_IDS.has(template) ? "ready" : "own";
  if (Array.isArray(types) && types.length === 0) return "none";
  return "game";
}
