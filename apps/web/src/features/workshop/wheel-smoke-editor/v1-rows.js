/*
 * Строки нового вида «Настройки автомобиля» (V1, только альфа) и инструменты прежнего вида: открытая строка выбирает
 * инструмент, по нему кадр ставит машину и что показывать. Отдельным файлом, чтобы студия не тянула панель V1 сразу.
 */

/* Строка → прежний инструмент студии: по нему кадр выбирает машину и что показывать. */
export const WHEEL_ROW_TOOL = Object.freeze({
  all: "templates",
  smoke: "look",
  exhaust: "exhaust",
  tail: "tail",
  slip: "slipstream",
  sirens: "sirens",
});

const SMOKE_TOOLS = new Set(["look", "colour", "shape", "where"]);

/** Какая строка раскрыта у инструмента прежнего вида (первый показ V1 — там, где человек остановился). */
export function wheelRowOfTool(tool) {
  if (tool === "templates") return "all";
  if (tool === "slipstream") return "slip";
  if (tool === "exhaust" || tool === "tail" || tool === "sirens") return tool;
  return "smoke";
}

/** Инструмент для раскрытой строки: внутри дыма прежний «Цвет» или «Форма» остаются — кадр у них тот же. */
export function wheelToolOfRow(row, tool) {
  if (!row) return tool;
  if (row === "smoke" && SMOKE_TOOLS.has(tool)) return tool;
  return WHEEL_ROW_TOOL[row] || tool;
}
