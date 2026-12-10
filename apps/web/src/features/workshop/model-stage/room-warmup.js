/*
 * Подготовка комнат общей сцены по кусочкам (замер 01.12.2026 при ×4: первый проход в дверь шёл кадрами до 150 мс против 93 у второго —
 * буферы, листы и программы зала уезжали на видеокарту разом). Комната за проёмом рисуется, когда вся подготовлена; пока нет — за проёмом то
 * же, что без неё. Комнату камеры кадр рисует сразу. Чистый модуль без three: что готовить, что рисовать и что отпустить.
 */

export function createRoomWarmup() {
  let byRoom = new Map();
  let homes = new Map();
  let warm = new Set();
  let cold = new Map();

  const shift = (item, by) => {
    for (const room of homes.get(item) || []) cold.set(room, (cold.get(room) || 0) + by);
  };
  const ready = (room) => byRoom.has(room) && !cold.get(room);

  return {
    /** `entries`: `[вещь, комнаты | null]`. Вещи, что были готовы и остались, готовы и дальше. */
    reset(entries) {
      const before = warm;
      byRoom = new Map();
      homes = new Map();
      warm = new Set();
      cold = new Map();
      for (const [item, rooms] of entries) {
        if (!rooms) continue;
        homes.set(item, rooms);
        for (const room of rooms) {
          if (!byRoom.has(room)) byRoom.set(room, []);
          byRoom.get(room).push(item);
        }
        if (before.has(item)) warm.add(item);
        else shift(item, 1);
      }
    },
    ready,
    /** Вещи комнаты. */
    items: (room) => byRoom.get(room) || [],
    /** Рисовать ли вещь, что попала в кадр: своя комната камеры — да, чужая — когда готова. */
    draws(item, here) {
      const rooms = homes.get(item);
      return !rooms || rooms.some((room) => here.has(room) || ready(room));
    },
    /** До `limit` неготовых вещей из комнат по порядку нужды (`order` — наборы комнат, первые нужнее). */
    next(order, limit) {
      const list = new Set();
      for (const rooms of order)
        for (const room of rooms) {
          if (!cold.get(room)) continue;
          for (const item of byRoom.get(room)) {
            if (warm.has(item)) continue;
            list.add(item);
            if (list.size >= limit) return [...list];
          }
        }
      return [...list];
    },
    mark(item) {
      if (!homes.has(item) || warm.has(item)) return;
      warm.add(item);
      shift(item, -1);
    },
    /** Вещи снова не готовы: их листы отпущены. */
    cool(items) {
      for (const item of items) if (warm.delete(item)) shift(item, 1);
    },
  };
}

/**
 * Кусок подготовки по мерке заливки: вещи по порядку, пока новые листы (не на видеокарте и не взятые этим куском) укладываются в `budget`
 * байт; кто не уложился, ждёт следующего кадра. Первая берётся всегда. `sheetsOf(вещь)` — пары `[лист, байты]`, `held(лист)` — уже залит.
 */
export function withinBytes({ items, sheetsOf, held, budget }) {
  const fresh = new Set();
  const out = [];
  let total = 0;
  for (const item of items) {
    const mine = sheetsOf(item).filter(([sheet]) => !held(sheet) && !fresh.has(sheet));
    const extra = mine.reduce((sum, [, bytes]) => sum + bytes, 0);
    if (out.length && total + extra > budget) continue;
    total += extra;
    for (const [sheet] of mine) fresh.add(sheet);
    out.push(item);
  }
  return out;
}

/**
 * Что отпустить с видеокарты, когда залитого больше `ceiling` байт: из ненужных сейчас (`keep` — нужные) самое давнее, пока не уложится.
 * `held`: `ключ → { bytes, used }`, `used` — номер кадра, где ключ был нужен в последний раз.
 */
export function releasePlan({ held, keep, ceiling }) {
  let total = 0;
  for (const { bytes } of held.values()) total += bytes;
  const out = [];
  if (total <= ceiling) return out;
  for (const [key, { bytes }] of [...held].filter(([name]) => !keep.has(name)).sort((a, b) => a[1].used - b[1].used)) {
    out.push(key);
    total -= bytes;
    if (total <= ceiling) break;
  }
  return out;
}
