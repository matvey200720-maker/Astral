/*
 * Сверка указателя штатных текстур с тем, что игра создала на самом деле (15.12.2026, Astral ReShade, только альфа).
 *
 * Дополнение пишет журнал `created-textures.jsonl`: по строке на каждую созданную текстуру Direct3D (размер, формат,
 * число мипов, отпечаток). Указатель (`astral-live-index.js`) хранит отпечатки текстур игры по ФАЙЛАМ. Здесь они
 * сводятся: какие текстуры указателя игра действительно создала и каким мипом.
 *
 * Первый заход в игру (15.12, 14 230 строк журнала) показал: при текущем качестве текстур игра создаёт их БЕЗ верхних
 * мипов — из 32 найденных текстур указателя по верхнему мипу нашлись 2, по мипу 1 — 30. Поэтому текстура указателя
 * считается встреченной, если в журнале есть отпечаток ЛЮБОГО из её мипов — верхнего (`top`), первого (`drop1`) или
 * второго (`drop2`).
 *
 * Чистый модуль: без файлов и без игры; читают журнал и печатают итог `live-index/check-record.mjs` и тест.
 */

export const MIP_KEYS = Object.freeze(["top", "drop1", "drop2"]);

const hasHash = (value) =>
  typeof value === "string" && /^[0-9a-f]{16}$/.test(value);

/** Журнал дополнения (текст JSON Lines) → события создания текстур с отпечатком; битые строки пропускаются. */
export function parseCreatedLog(text) {
  const events = [];
  for (const line of String(text).split("\n")) {
    if (!line.trim()) continue;
    let event = null;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (
      event?.ev === "create" &&
      event.type === "texture_2d" &&
      hasHash(event.hash)
    ) {
      events.push(event);
    }
  }
  return events;
}

const levelOf = (texture, key) => (key === "top" ? texture : texture[key]);

/** Указатель → таблицы поиска: по отпечатку и по форме (ширина, высота, число мипов). */
export function indexLookup(doc) {
  const byHash = new Map();
  const byShape = new Map();
  const textures = [];
  for (const group of doc.groups) {
    for (const texture of group.textures) {
      const ref = { group: group.id, id: texture.id };
      textures.push(ref);
      for (const key of MIP_KEYS) {
        const level = levelOf(texture, key);
        if (!level) continue;
        const entry = {
          ...ref,
          mip: key,
          w: level.w,
          h: level.h,
          mips: level.mips,
        };
        byHash.set(level.hash, [...(byHash.get(level.hash) ?? []), entry]);
        const shape = `${level.w}x${level.h}/${level.mips}`;
        byShape.set(shape, [...(byShape.get(shape) ?? []), entry]);
      }
    }
  }
  return { byHash, byShape, textures };
}

/**
 * Одно созданное игрой событие против указателя: `{ kind, refs, shapeOk }`.
 * `kind` — `top`/`drop1`/`drop2` (отпечаток совпал с этим мипом), `shape` (совпала только форма: ширина, высота, число
 * мипов — другая текстура), `none`. `shapeOk` — у совпавшего отпечатка совпала и форма (иначе это подозрительно).
 */
export function matchCreated(lookup, event) {
  const hits = lookup.byHash.get(event.hash);
  if (hits) {
    const kind = MIP_KEYS.find((key) => hits.some((hit) => hit.mip === key));
    const same = hits.filter((hit) => hit.mip === kind);
    return {
      kind,
      refs: same,
      shapeOk: same.some(
        (hit) =>
          hit.w === event.w && hit.h === event.h && hit.mips === event.mips,
      ),
    };
  }
  const shaped = lookup.byShape.get(`${event.w}x${event.h}/${event.mips}`);
  return shaped
    ? { kind: "shape", refs: shaped, shapeOk: false }
    : { kind: "none", refs: [], shapeOk: false };
}

/**
 * Сводка по журналу: сколько создано, чем совпало, какие текстуры указателя встречены (любым мипом), по группам.
 *
 * @param {object} doc документ указателя
 * @param {object[]} events события из `parseCreatedLog`
 */
export function summarizeCreated(doc, events) {
  const lookup = indexLookup(doc);
  const byKind = { top: 0, drop1: 0, drop2: 0, shape: 0, none: 0 };
  const met = new Map();
  const odd = [];
  for (const event of events) {
    const match = matchCreated(lookup, event);
    byKind[match.kind] += 1;
    if (!MIP_KEYS.includes(match.kind)) continue;
    if (!match.shapeOk)
      odd.push({ hash: event.hash, w: event.w, h: event.h, mips: event.mips });
    for (const ref of match.refs) {
      const key = `${ref.group}/${ref.id}`;
      met.set(key, { ...(met.get(key) ?? {}), [match.kind]: true });
    }
  }
  const groups = doc.groups.map((group) => {
    const seen = group.textures.filter((texture) =>
      met.has(`${group.id}/${texture.id}`),
    );
    const byMip = Object.fromEntries(
      MIP_KEYS.map((key) => [
        key,
        seen.filter((texture) => met.get(`${group.id}/${texture.id}`)[key])
          .length,
      ]),
    );
    return {
      id: group.id,
      textures: group.textures.length,
      met: seen.length,
      byMip,
      unmet: group.textures
        .filter((texture) => !met.has(`${group.id}/${texture.id}`))
        .map((texture) => texture.id),
    };
  });
  return {
    created: events.length,
    byKind,
    textures: lookup.textures.length,
    met: groups.reduce((sum, group) => sum + group.met, 0),
    groups,
    odd,
  };
}
