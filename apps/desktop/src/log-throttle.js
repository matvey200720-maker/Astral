/* Одна и та же строка пачкой (игрок 15.12.2026): первая с ключом в окне пишется, повторы считаются и называются числом в следующей записанной. Без чужих импортов. */

export const THROTTLE_WINDOW_MS = 60_000;

/** `write` — писать ли строку; `skipped` — сколько таких же пропущено с прошлой записанной. `keep` — сколько ключей помнить. */
export function createLogThrottle({
  windowMs = THROTTLE_WINDOW_MS,
  keep = 64,
} = {}) {
  const seen = new Map();
  return (key, at = Date.now()) => {
    const before = seen.get(key);
    if (before !== undefined && at >= before.at && at - before.at < windowMs) {
      before.skipped += 1;
      return { write: false, skipped: before.skipped };
    }
    seen.delete(key);
    seen.set(key, { at, skipped: 0 });
    if (seen.size > keep) seen.delete(seen.keys().next().value);
    return { write: true, skipped: before?.skipped || 0 };
  };
}

export const repeatsNote = (skipped) =>
  skipped > 0 ? ` · ещё ${skipped} таких же за последнюю минуту` : "";
