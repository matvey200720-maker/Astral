/*
 * Что человек уже решил про плашку лаунчеров: «Скрыть» и «Не показывать для этого пути» помнятся между запусками Astral по паре «лаунчер — его путь»
 * (`launcher-path-state.js: pairKey`), а спокойная строка про чужую третью папку показывается один раз на пару. Хранилище окна (`localStorage`):
 * его очистка просто вернёт плашку — страшного нет; недоступное хранилище (приватное окно, проверка) не роняет окно.
 */
const HIDDEN_KEY = "astral.launcher-path.hidden.v1";
const SEEN_KEY = "astral.launcher-path.seen.v1";
const LIMIT = 200;

function read(key) {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(key) || "[]");
    return new Set(
      Array.isArray(value)
        ? value.filter((item) => typeof item === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

function add(key, pairs) {
  try {
    const all = read(key);
    for (const pair of pairs) all.add(pair);
    globalThis.localStorage?.setItem(
      key,
      JSON.stringify([...all].slice(-LIMIT)),
    );
  } catch {
    /* хранилище недоступно — решение живёт до перезапуска окна */
  }
}

/** Пары, которые человек скрыл («Скрыть», «Не показывать для этого пути»). */
export const hiddenPairs = () => read(HIDDEN_KEY);
export const hidePairs = (pairs) => add(HIDDEN_KEY, pairs);

/** Пары, про которые спокойная строка уже была показана один раз. */
export const seenPairs = () => read(SEEN_KEY);
export const markSeen = (pairs) => add(SEEN_KEY, pairs);
