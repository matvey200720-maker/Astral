/*
 * База листопада из игры для кадра: правила-доноры всех форм из ядра игрока и
 * их листы. Разбор и память по состоянию update.rpf — на стороне приложения,
 * поэтому окно не держит свою копию (после установки мода она бы устарела).
 * Пока запрос идёт, все ждут его: игра не читается дважды разом.
 */

import { readTreeLeaves } from "../../../../api.js";

const inFlight = new Map();

/** `{ model, sheets }` из игры в `gameRoot`; без игры или без рабочего стола — `null`. */
export function loadTreeLeafBase(gameRoot) {
  const key = String(gameRoot || "");
  if (!key) return Promise.resolve(null);
  if (!inFlight.has(key)) {
    const read = Promise.resolve().then(() =>
      readTreeLeaves({ gameRoot: key }),
    );
    inFlight.set(key, read);
    read.finally(() => inFlight.delete(key)).catch(() => {});
  }
  return inFlight.get(key);
}
