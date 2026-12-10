/*
 * Разница двух каталогов (catalog-0812): окну и главному процессу не нужно
 * гнать весь каталог (13 000 модов, десятки мегабайт через IPC) ради
 * десятка новых или изменённых модов.
 *
 *   { delta: true, base, revision, count, upserts, removed, order, fields, dropFields }
 *
 *   upserts — моды, которых в основе нет или которые изменились (целиком);
 *   removed — id модов основы, которых больше нет;
 *   order   — порядок нового списка: число — столько модов подряд из основы
 *             (без снятых), строка — id мода из `upserts`, которого в основе
 *             не было; так «добавлено сверху» — одна строка на мод и одно
 *             число на всё остальное;
 *   fields  — поля каталога кроме `mods`, которые изменились (`media` —
 *             набором: `{ add, drop }`), dropFields — поля, которых больше нет;
 *   count   — сколько модов в новом каталоге: проверка, что основа та же.
 *
 * Мод «тот же», если `same(старый, новый)` (по умолчанию — тот же объект:
 * главный процесс собирает новый каталог из старых объектов там, где мод не
 * менялся). Порядок модов основы, переживших обновление, должен остаться
 * прежним — иначе разницы нет (`null`), и уходит весь каталог.
 */

const SKIP = new Set(["mods", "revision", "delta"]);

function sameList(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
    return false;
  for (let index = 0; index < a.length; index += 1)
    if (a[index] !== b[index]) return false;
  return true;
}

function mediaChange(before, after) {
  const had = new Set(before);
  const has = new Set(after);
  const add = after.filter((hash) => !had.has(hash));
  const drop = before.filter((hash) => !has.has(hash));
  return add.length || drop.length ? { add, drop } : null;
}

/**
 * Разница `next` относительно `base` или `null`, если её не собрать (нет
 * основы, порядок старых модов переставлен). Пустая разница — `changed: false`.
 */
export function catalogDelta(base, next, { same = Object.is } = {}) {
  const baseMods = base?.mods;
  const nextMods = next?.mods;
  if (!Array.isArray(baseMods) || !Array.isArray(nextMods)) return null;
  const before = new Map();
  for (const mod of baseMods) before.set(mod.id, mod);
  const upserts = [];
  const order = [];
  const kept = new Set();
  let run = 0;
  for (const mod of nextMods) {
    const old = before.get(mod.id);
    if (old === undefined) {
      if (run) order.push(run);
      run = 0;
      order.push(mod.id);
      upserts.push(mod);
      continue;
    }
    kept.add(mod.id);
    run += 1;
    if (!same(old, mod)) upserts.push(mod);
  }
  if (run) order.push(run);
  /* Старые моды должны идти в прежнем порядке: проверяем, сверяя по порядку. */
  let at = 0;
  for (const mod of baseMods) {
    if (!kept.has(mod.id)) continue;
    while (at < nextMods.length && !before.has(nextMods[at].id)) at += 1;
    if (at >= nextMods.length || nextMods[at].id !== mod.id) return null;
    at += 1;
  }
  const removed = [];
  for (const mod of baseMods) if (!kept.has(mod.id)) removed.push(mod.id);

  const fields = {};
  const dropFields = [];
  for (const key of Object.keys(next)) {
    if (SKIP.has(key)) continue;
    const value = next[key];
    const old = base[key];
    if (key === "media" && Array.isArray(value) && Array.isArray(old)) {
      if (sameList(old, value)) continue;
      const change = mediaChange(old, value);
      if (change) fields.media = change;
      continue;
    }
    if (Object.is(old, value) || sameList(old, value)) continue;
    fields[key] = value;
  }
  for (const key of Object.keys(base))
    if (!SKIP.has(key) && !(key in next)) dropFields.push(key);

  const changed =
    upserts.length > 0 ||
    removed.length > 0 ||
    Object.keys(fields).length > 0 ||
    dropFields.length > 0;
  return {
    delta: true,
    changed,
    count: nextMods.length,
    upserts,
    removed,
    order,
    fields,
    dropFields,
  };
}

/**
 * Новый каталог из основы и разницы, или `null`, если разница не к этой основе
 * (не сошлось число модов, нет мода из порядка). Неизменившиеся моды и поля —
 * те же объекты, что в основе.
 */
export function applyCatalogDelta(base, delta) {
  if (!delta || delta.delta !== true || !Array.isArray(base?.mods)) return null;
  const removed = new Set(delta.removed || []);
  const fresh = new Map();
  for (const mod of delta.upserts || []) fresh.set(mod.id, mod);
  const kept = base.mods.filter((mod) => !removed.has(mod.id));
  const mods = [];
  let at = 0;
  for (const token of delta.order || []) {
    if (typeof token === "number") {
      if (!(token > 0) || at + token > kept.length) return null;
      for (let step = 0; step < token; step += 1) {
        const mod = kept[at];
        at += 1;
        mods.push(fresh.get(mod.id) ?? mod);
      }
      continue;
    }
    const mod = fresh.get(token);
    if (!mod) return null;
    mods.push(mod);
  }
  if (at !== kept.length || mods.length !== delta.count) return null;

  const result = { ...base };
  for (const key of delta.dropFields || []) delete result[key];
  for (const [key, value] of Object.entries(delta.fields || {})) {
    if (
      key === "media" &&
      value &&
      !Array.isArray(value) &&
      Array.isArray(base.media)
    ) {
      const drop = new Set(value.drop || []);
      result.media = [
        ...(value.add || []),
        ...base.media.filter((hash) => !drop.has(hash)),
      ];
      continue;
    }
    result[key] = value;
  }
  result.mods = mods;
  delete result.delta;
  return result;
}
