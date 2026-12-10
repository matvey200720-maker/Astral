/*
 * Облик вещей сцены по сущностям (проп `entityLooks` у `ModelStage`, 1б шаг 1, 27.11.2026): цвет и блеск ОДНОЙ вещи (или набора вещей) сцены интерьера, а не материала —
 * материал общий у всех вещей. Сцена рисуется пачками по материалу (`scene-batches.js`, `entityRanges`); вещи с обликом вынимаются из пачки (как спрятанные) и рисуются
 * отдельной сеткой на общих вершинах с копией материала. Чистые помощники: сам кадр — `orbit-stage.js`.
 *
 * Облик бывает «вся вещь» (`{ colour, gloss }`) и по листам (`{ sheets: { лист: { colour, gloss } } }`, свой облик одной вещи у «Интерьеров серверов»);
 * облик без `sheets` идёт прежней дорогой.
 *
 * Строго добавочно: без облика (`null`, пусто) `excludedEntities` возвращает ТОТ ЖЕ набор спрятанных, что и раньше, — вызовы кадра остаются байт в байт прежними.
 */

const HEX = /^#[0-9a-f]{6}$/i;

const wholeKey = (look) =>
  `${HEX.test(look.colour || "") ? look.colour.toLowerCase() : ""}|${Number.isFinite(look.gloss) ? look.gloss : ""}`;

/* Годные цвет и блеск; чего нет, того поля нет. */
function paintOf(look) {
  const next = {};
  if (HEX.test(look.colour || "")) next.colour = look.colour.toLowerCase();
  if (Number.isFinite(look.gloss))
    next.gloss = Math.min(1, Math.max(0, look.gloss));
  return next;
}

/** Ключ облика для сравнения: цвет и блеск, а с `sheets` — ещё и листы (по порядку имён). */
export const lookKey = (look) => {
  if (!look) return "";
  if (!look.sheets) return wholeKey(look);
  const sheets = Object.keys(look.sheets)
    .sort()
    .map((name) => `${name}=${wholeKey(look.sheets[name])}`);
  return `${wholeKey(look)}|${sheets.join(";")}`;
};

/** `{ номер: { colour, gloss, sheets } }` или `Map` → `Map(номер → { colour?, gloss?, sheets? })` только с годным цветом или блеском; имена листов строчными. */
export function normaliseEntityLooks(raw) {
  const out = new Map();
  if (!raw) return out;
  const entries = raw instanceof Map ? raw.entries() : Object.entries(raw);
  for (const [key, look] of entries) {
    const entity = Number(key);
    if (!Number.isInteger(entity) || entity < 0 || !look) continue;
    const next = paintOf(look);
    const sheets = {};
    for (const [name, paint] of Object.entries(look.sheets || {})) {
      const own = paintOf(paint || {});
      if (Object.keys(own).length) sheets[name.toLowerCase()] = own;
    }
    if (Object.keys(sheets).length) next.sheets = sheets;
    if (Object.keys(next).length) out.set(entity, next);
  }
  return out;
}

/**
 * Облик материала `info` вещи с `sheets` поверх `base` (общий облик листа и «вся вещь»): свой цвет листа — тоном по светотени, как цвет листа в
 * «Листах» (плашка и ровная заливка — ровным цветом), свой блеск — шероховатостью. Нет `sheets`, нет такого листа или лист убран — `base` как есть.
 */
export function withOwnSheet(base, info, spec) {
  const own = spec?.sheets?.[String(info?.name || "").toLowerCase()];
  if (!own || base.visible === false) return base;
  let next = base;
  if (own.colour) {
    const { tint: _tint, finish: _finish, multiply: _multiply, ...rest } = base;
    next =
      !base.texture && (info.texture == null || base.map === false)
        ? { ...rest, colour: own.colour, map: false }
        : {
            ...rest,
            colour: base.texture ? base.colour : info.colour,
            tint: { colour: own.colour, ref: 0.5, brightness: 1 },
          };
  }
  if (Number.isFinite(own.gloss))
    next = { ...next, roughness: tintParams({ gloss: own.gloss }).roughness };
  return next;
}

/** Что изменилось между двумя наборами: `{ added, updated, removed }` — номера вещей. */
export function diffEntityLooks(prev, next) {
  const added = [];
  const updated = [];
  const removed = [];
  for (const [entity, look] of next) {
    if (!prev.has(entity)) added.push(entity);
    else if (lookKey(prev.get(entity)) !== lookKey(look)) updated.push(entity);
  }
  for (const entity of prev.keys()) if (!next.has(entity)) removed.push(entity);
  return { added, updated, removed };
}

/** Вещи, которые пачка не рисует: спрятанные и те, что с обликом. Без облика — тот же набор `hidden` (тот же объект). */
export function excludedEntities(hidden, looks) {
  if (!looks || !looks.size) return hidden;
  const out = new Set(hidden);
  for (const entity of looks.keys()) out.add(entity);
  return out;
}

/** Индексы вещи из полного массива пачки (`ranges`: `[сущность, с, по)`): отдельный массив того же типа. */
export function entityIndices(full, ranges, entity) {
  let total = 0;
  for (const [owner, from, to] of ranges)
    if (owner === entity) total += to - from;
  const out = new full.constructor(total);
  let put = 0;
  for (const [owner, from, to] of ranges) {
    if (owner !== entity) continue;
    out.set(full.subarray(from, to), put);
    put += to - from;
  }
  return out;
}

/** Что ставить копии материала: цвет (по умножению на лист, с запасом яркости) и шероховатость по блеску. */
export function tintParams(look) {
  return {
    colour: look?.colour || null,
    roughness: Number.isFinite(look?.gloss)
      ? Math.min(1, Math.max(0.1, 1 - look.gloss * 0.9))
      : null,
  };
}
