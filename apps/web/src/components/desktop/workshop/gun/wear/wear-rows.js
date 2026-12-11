/*
 * Несколько замен в одном месте игры (альфа 154, замечания владельца, п. 16: «заменить и олимпийку, и водолазку — оба «Верх»; венок
 * вместо цепочки, рожки, кобуру вместо бабочки»). У места мастерской — строки, каждая строка — своя наша вещь и своя замена в игре
 * (что заменить, выбирается в окне «Установить комплект» у этой строки). Движок установки так умеет: слот замены — вещь игры
 * (коллекция, компонент, номер), а не место мастерской, поэтому замены на разные вещи одного компонента стоят вместе.
 *
 * На персонаже в кадре — вещь выбранной строки: в игре у компонента одна вещь, и предпросмотр показывает ту, что выбрана. Реестр
 * надетого (`wear-outfit.js`, `слот → id`) хранит вещь выбранной строки, как раньше; остальные строки места живут здесь, у каждой —
 * её вещь и её правки (проект). Черновик студии один на место: он всегда у выбранной строки, при смене строки уходящая уносит свои
 * правки сюда, приходящая приносит свои в черновик (`switchPlaceRow`).
 *
 * Запись есть только у места с двумя и больше строками: `{ [слот]: { active, rows: [{ id, item, project? }] } }`, первая строка — `main`.
 * Место с одной строкой — обычное надетое, записи нет.
 */

export const ROW_MAIN = "main";
export const ROWS_MAX = 6;

const ROWS_KEYS = Object.freeze({
  male: "astral.wear.rows.v1",
  female: "astral.wear.rows.f.v1",
});
const ITEM_ID = /^(?:game:[a-z-]+-\d+|catalog:.{1,120})$/;
const SLOT = /^[a-z-]+$/;
const ROW_ID = /^(?:main|x[a-z0-9]{1,16})$/;

const rowsKey = (gender) => ROWS_KEYS[gender === "female" ? "female" : "male"];

/** Ключ строки: у первой строки места — само место (память окна комплекта и строки V1 те же, что были), у остальных — `место~id`. */
export const rowKey = (slot, id = ROW_MAIN) =>
  id && id !== ROW_MAIN ? `${slot}~${id}` : slot;

/** Место и строка по ключу строки. */
export const parseRowKey = (key) => {
  const [slot, id] = String(key).split("~");
  return { slot, id: id || ROW_MAIN };
};

export const newRowId = (now = Date.now(), random = Math.random()) =>
  `x${now.toString(36).slice(-6)}${Math.floor(random * 1296)
    .toString(36)
    .padStart(2, "0")}`;

/*
 * Расцветка строки (альфа 154, п. 17: «панама синяя ← одна замена, панама красная ← другая»): у вещи игры — номер текстуры, у вещи
 * каталога — буква цвета. У выбранной строки расцветка живёт в общей памяти студии (`readTextures`/`readColours`), строка помнит её,
 * когда уходит в фон, и отдаёт обратно, когда снова выбрана.
 */
export const cleanPick = (pick) => {
  if (!pick || typeof pick !== "object") return null;
  const out = {};
  if (Number.isInteger(pick.texture) && pick.texture >= 0 && pick.texture < 26)
    out.texture = pick.texture;
  if (/^[a-z]$/.test(String(pick.colour || ""))) out.colour = pick.colour;
  return Object.keys(out).length ? out : null;
};

const cleanRow = (row) => {
  if (!row || !ROW_ID.test(String(row.id))) return null;
  const item = ITEM_ID.test(String(row.item)) ? String(row.item) : "";
  const project =
    row.project &&
    typeof row.project === "object" &&
    !Array.isArray(row.project)
      ? row.project
      : null;
  const pick = cleanPick(row.pick);
  return {
    id: String(row.id),
    item,
    ...(project ? { project } : {}),
    ...(pick ? { pick } : {}),
  };
};

const cleanRecord = (record) => {
  if (!record || typeof record !== "object") return null;
  const seen = new Set();
  const rows = (Array.isArray(record.rows) ? record.rows : [])
    .map(cleanRow)
    .filter((row) => row && !seen.has(row.id) && seen.add(row.id))
    .slice(0, ROWS_MAX);
  if (rows.length < 2) return null;
  const active = rows.some((row) => row.id === record.active)
    ? record.active
    : rows[0].id;
  return { active, rows };
};

/** Строки мест фигуры пола `gender`; битые записи и места с одной строкой отброшены. */
export function readPlaceRows(
  storage = globalThis.localStorage,
  gender = "male",
) {
  let all = {};
  try {
    const raw = storage?.getItem(rowsKey(gender));
    all = raw ? JSON.parse(raw) : {};
  } catch {
    all = {};
  }
  if (!all || typeof all !== "object" || Array.isArray(all)) return {};
  return Object.fromEntries(
    Object.entries(all)
      .filter(([slot]) => SLOT.test(slot))
      .map(([slot, record]) => [slot, cleanRecord(record)])
      .filter(([, record]) => record),
  );
}

/** Записать строки мест фигуры; места с одной строкой не пишутся. Возвращает записанное. */
export function writePlaceRows(storage, gender, all) {
  const clean = Object.fromEntries(
    Object.entries(all || {})
      .filter(([slot]) => SLOT.test(slot))
      .map(([slot, record]) => [slot, cleanRecord(record)])
      .filter(([, record]) => record),
  );
  try {
    storage?.setItem(rowsKey(gender), JSON.stringify(clean));
  } catch {
    /* память не записалась — строки живут до перезапуска */
  }
  return clean;
}

/**
 * Строки места для списка: `[{ id, item }]`, первая — `main`. Вещь выбранной строки — из реестра надетого (`wornId`): он главный.
 * Места без записи — одна строка с надетой вещью (или ни одной, если не надето ничего).
 */
export function placeRowsOf(all, slot, wornId = "") {
  const record = all?.[slot];
  if (!record) return wornId ? [{ id: ROW_MAIN, item: wornId }] : [];
  return record.rows.map((row) => ({
    id: row.id,
    item: row.id === record.active ? wornId : row.item,
  }));
}

/** Какая строка места выбрана (на персонаже). */
export const activeRowOf = (all, slot) => all?.[slot]?.active || ROW_MAIN;

/*
 * Щелчок по плитке вкладки места (11.12.2026, владелец к альфе 156: «белые кроссовки пропали с модели», «в «Добавлено» появилась вещь, которую я
 * не добавлял»): щелчок молча менял вещь выбранной строки на плитку — добавленная пропадала из пака, щёлкнутая вставала на её место. Теперь
 * щелчок строк не переписывает: вещь, что уже в строке, — раскрыть её строку; новая — своей строкой, как «+». На персонаже — раскрытая.
 * Возвращает `{ open: id строки }` или `{ add: true }`.
 */
export function tileChoice(all, slot, wornId, item) {
  const row = placeRowsOf(all, slot, wornId).find(
    (entry) => entry.item === item,
  );
  return row ? { open: row.id } : { add: true };
}

/*
 * Сменить выбранную строку места. `current` — что сейчас у выбранной строки: `{ item, project }` (вещь из реестра надетого и правки из
 * черновика). Уходящая строка уносит их в запись, приходящая отдаёт свои: `incoming` — `{ item, project }` для реестра и черновика.
 */
export function switchPlaceRow(all, slot, toId, current = {}) {
  const record = all?.[slot];
  if (!record || record.active === toId) return { next: all, incoming: null };
  const target = record.rows.find((row) => row.id === toId);
  if (!target) return { next: all, incoming: null };
  const rows = record.rows.map((row) =>
    row.id === record.active
      ? cleanRow({
          id: row.id,
          item: current.item || "",
          project: current.project || null,
          pick: current.pick || null,
        })
      : row,
  );
  return {
    next: { ...all, [slot]: { active: toId, rows } },
    incoming: {
      item: target.item || "",
      project: target.project || null,
      pick: target.pick || null,
    },
  };
}

/**
 * Ещё одна замена в месте: новая строка без вещи, сразу выбранная (вещь выбирается её галереей). У места без записи первая строка —
 * надетая вещь с её правками (`current`). Строк больше `ROWS_MAX` не бывает: тогда `added` пусто.
 */
export function addPlaceRow(all, slot, current = {}, id = newRowId()) {
  const record = all?.[slot] || {
    active: ROW_MAIN,
    rows: [{ id: ROW_MAIN, item: current.item || "" }],
  };
  if (record.rows.length >= ROWS_MAX) return { next: all, added: "" };
  const rows = record.rows.map((row) =>
    row.id === record.active
      ? cleanRow({
          id: row.id,
          item: current.item || "",
          project: current.project || null,
          pick: current.pick || null,
        })
      : row,
  );
  return {
    next: { ...all, [slot]: { active: id, rows: [...rows, { id, item: "" }] } },
    added: id,
  };
}

/** Вещь выбранной строки сменилась (выбор в галерее): запись помнит её и для своей строки. */
export function setActiveRowItem(all, slot, item) {
  const record = all?.[slot];
  if (!record) return all;
  return {
    ...all,
    [slot]: {
      ...record,
      rows: record.rows.map((row) =>
        row.id === record.active ? { ...row, item: item || "" } : row,
      ),
    },
  };
}

/*
 * Убрать строку места. Убрали выбранную — выбранной становится первая из оставшихся, и `incoming` — её вещь и правки для реестра и черновика.
 * Осталась одна строка — запись места снимается: дальше это обычное надетое.
 */
export function dropPlaceRow(all, slot, id) {
  const record = all?.[slot];
  if (!record) return { next: all, incoming: null };
  const rows = record.rows.filter((row) => row.id !== id);
  if (rows.length === record.rows.length) return { next: all, incoming: null };
  const wasActive = record.active === id;
  const active = wasActive ? rows[0]?.id || ROW_MAIN : record.active;
  const incoming =
    wasActive && rows[0]
      ? {
          item: rows[0].item || "",
          project: rows[0].project || null,
          pick: rows[0].pick || null,
        }
      : null;
  const next = { ...all };
  if (rows.length >= 2) next[slot] = { active, rows };
  else delete next[slot];
  return { next, incoming };
}

/**
 * Невыбранные строки мест — вещи комплекта сверх надетого: `[{ slot, key, item, project }]` (строки без вещи пропущены). Выбранная
 * строка места уже в реестре надетого; её ключ — `rowKey(slot, activeRowOf(all, slot))`.
 */
export function idleRows(all) {
  const out = [];
  for (const [slot, record] of Object.entries(all || {}))
    for (const row of record.rows)
      if (row.id !== record.active && row.item)
        out.push({
          slot,
          key: rowKey(slot, row.id),
          item: row.item,
          project: row.project || null,
          pick: row.pick || null,
        });
  return out;
}

/** Расцветка невыбранной строки по ключу строки (`место~id`); у выбранной и у места без записи — `null` (расцветка — в общей памяти). */
export function rowPickOf(all, key) {
  const { slot, id } = parseRowKey(key);
  const record = all?.[slot];
  if (!record || record.active === id) return null;
  return record.rows.find((row) => row.id === id)?.pick || null;
}
