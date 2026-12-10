/*
 * Кто зовёт движок и чего он от ответа ждёт (03.12.2026).
 *
 * Отчёт о срыве хоста уходит из `native-engine.js` раньше, чем отказ дойдёт до вызвавшего: по отчёту
 * «extract-many-rpf: RPF entry not found: …/minimap.gfx» не было видно, кто просил файл — «Групповые метки», «Иконки» карты
 * или «Мини-карта», — и нельзя было сказать, что вызвавший отсутствие записи разбирает сам.
 *
 * Вызвавший оборачивает своё чтение в `withHostCallScope`: метка `origin` попадает в журнал хоста и в отчёт, а
 * `absentEntryHandled: true` значит «отсутствие записи в партии — состояние, я его разбираю» (`rpf-batch-tolerant.js`):
 * такой ответ остаётся следом в журнале хоста и не идёт отчётом. Через слои вызова ничего не передаётся — область
 * живёт в `AsyncLocalStorage`, как у повтора ArchiveFix там же.
 */

import { AsyncLocalStorage } from "node:async_hooks";

const scopes = new AsyncLocalStorage();

/* Метка — короткое имя редактора латиницей: в отчёт не должно попасть ничего, кроме него. */
const ORIGIN = /^[a-z0-9][a-z0-9:_-]{0,39}$/;

/** Область вызова: `{ origin, absentEntryHandled }` или `null` вне области. */
export const hostCallScope = () => scopes.getStore() || null;

/** Метка вызвавшего для журнала и отчёта; негодная или пустая — `""`. */
export function hostCallOrigin(scope = hostCallScope()) {
  const origin = String(scope?.origin || "");
  return ORIGIN.test(origin) ? origin : "";
}

/** Выполнить `run` в области вызова; вложенная область дополняет внешнюю. */
export function withHostCallScope(scope, run) {
  const outer = scopes.getStore() || {};
  const next = { ...outer };
  if (scope?.origin) next.origin = String(scope.origin);
  if (scope?.absentEntryHandled === true) next.absentEntryHandled = true;
  return scopes.run(next, run);
}
