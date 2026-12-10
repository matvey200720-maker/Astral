/*
 * Итог установки деревьев: что пропущено, потому что файла этого дерева нет в
 * паке игры у игрока (`tree-studio.js`: `skipped: [{ model }]`). Модель
 * называется своим именем из игры, а фраза — по словарю окна; перевод подаёт
 * вызывающий (`tr` окна или `trIn(язык, …)`), поэтому слова — на языке окна.
 */

const NOTE = "В паке игры нет этих деревьев, они пропущены: {models}";

/** Названия пропущенных моделей без повторов, по порядку. */
export function skippedTreeModels(skipped) {
  const seen = new Set();
  for (const item of Array.isArray(skipped) ? skipped : []) {
    const model = String(item?.model || "").trim();
    if (model) seen.add(model);
  }
  return [...seen];
}

/** Строка итога по-русски или на языке `translate`; пусто — пропусков нет. */
export function skippedTreesNote(skipped, translate = (text) => text) {
  const models = skippedTreeModels(skipped);
  if (!models.length) return "";
  return translate(NOTE).replace("{models}", models.join(", "));
}
