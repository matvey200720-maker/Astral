// Правка blood-routing-v1: нормализация, наложение на документ bloodfx.dat, снятие по журналу, слияние.

import { replaceToken } from "./document.js";
import {
  findBloodRecordSection,
  findBloodTable,
  BLOOD_BODY_PARTS,
  BLOOD_WEAPON_CLASSES,
  BLOODFX_EMPTY_NAME,
  BLOODFX_FIELD,
} from "./schema.js";

export const BLOOD_ROUTING_STRATEGY = "blood-routing-v1";

const MAX_ROUTES = 2200; // 4 таблицы × 22 кости × 25 классов
const MAX_EFFECTS = 256;

const columnsOf = (...keys) => keys.map((key) => BLOODFX_FIELD[key]);

const NAME_KEYS = ["fxSystem", "fxSystemBodyArmour", "fxSystemHeavyArmour", "fxSystemUnderwater"];
const TINT_COLUMNS = columnsOf("tintRed", "tintGreen", "tintBlue");
const DECAL_COLUMNS = columnsOf(
  "splatDecalNormal",
  "splatDecalSoak",
  "sprayDecalNormal",
  "sprayDecalSoak",
  "mistDecalNormal",
  "mistDecalSoak",
);
const SIZE_COLUMNS = columnsOf(
  "sizeAHighMin",
  "sizeAHighMax",
  "sizeALowMin",
  "sizeALowMax",
  "sizeBHighMin",
  "sizeBHighMax",
  "sizeBLowMin",
  "sizeBLowMax",
);

const listOf = (value) => (Array.isArray(value) ? value : []);
const plainText = (value) => String(value || "");
const isPresent = (value) => value !== undefined && value !== null;
const byLocale = (a, b) => a.localeCompare(b);

const isEntryNumber = (text) => text.length >= 1 && text.length <= 4 && [...text].every((ch) => ch >= "0" && ch <= "9");
const isEffectName = (name) => name.length <= 64 && /^[A-Za-z_]\w*$/.test(name);
const isJournalWord = (word) => /^[\w.+-]{1,64}$/.test(word);

const routeKey = ({ table, bodyPart, weaponClass }) => `${table}/${bodyPart}/${weaponClass}`;

// ---------- нормализация: разборщики полей «сырое значение -> каноническое или исключение» ----------

const knownId = (find, label) => (raw) => {
  const found = find(raw);
  if (!found) throw new Error(`${label}: ${raw}`);
  return found.id;
};

const memberOf = (list, label) => (raw) => {
  const text = plainText(raw);
  if (!list.includes(text)) throw new Error(`${label}: ${text}`);
  return text;
};

const entryNumber = (raw) => {
  const text = plainText(raw).trim();
  if (!isEntryNumber(text)) throw new Error(`Недопустимый номер записи bloodfx: ${text}`);
  return text;
};

const boundedNumber = (label, raw, min, max) => {
  const number = Number(raw);
  if (number >= min && number <= max) return number;
  throw new Error(`${label}: допустимо от ${min} до ${max}.`);
};

const rangeParser = (field, min, max) => (raw) => boundedNumber(field, raw, min, max);

const nameParser = (field) => (raw) => {
  const name = String(raw).trim();
  if (name === BLOODFX_EMPTY_NAME || isEffectName(name)) return name;
  throw new Error(`${field}: недопустимое имя эффекта «${name}».`);
};

// Дыры в массиве тона остаются дырами: map их не вызывает.
const parseTint = (raw) => {
  const parts = listOf(raw);
  if (parts.length !== 3) throw new Error("Тон записи bloodfx задаётся тремя числами.");
  return parts.map((part, index) => Math.round(boundedNumber(`tint[${index}]`, part, 0, 255)));
};

const parseDecals = (raw) => {
  if (raw === false) return raw;
  throw new Error("Декали записи bloodfx можно только выключить.");
};

const ROUTE_PARSERS = [
  ["table", knownId(findBloodTable, "Неизвестная таблица bloodfx")],
  ["bodyPart", memberOf(BLOOD_BODY_PARTS, "Неизвестная кость bloodfx")],
  ["weaponClass", memberOf(BLOOD_WEAPON_CLASSES, "Неизвестный класс оружия bloodfx")],
  ["entry", entryNumber],
];

const sectionParser = knownId(findBloodRecordSection, "Неизвестная секция записей bloodfx");

// Необязательные поля записи в каноническом порядке ключей.
const EFFECT_PARSERS = [
  ...NAME_KEYS.map((field) => [field, nameParser(field)]),
  ["tint", parseTint],
  ["sizeEvolution", rangeParser("sizeEvolution", 0, 25)],
  ["probability", rangeParser("probability", 0, 1)],
  ["sizeScale", rangeParser("sizeScale", 0.25, 4)],
  ["decals", parseDecals],
];

// Выдаёт проверку ключа: второй раз тот же ключ — ошибка с заданным текстом.
const claimKey = (describe) => {
  const taken = new Set();
  return (key) => {
    if (taken.has(key)) throw new Error(describe(key));
    taken.add(key);
  };
};

const routeNormalizer = () => {
  const claim = claimKey((key) => `Маршрут ${key} задан дважды.`);
  return (raw) => {
    const source = raw ?? {};
    const route = Object.fromEntries(ROUTE_PARSERS.map(([field, parse]) => [field, parse(source[field])]));
    claim(routeKey(route));
    return Object.freeze(route);
  };
};

const effectNormalizer = () => {
  const claim = claimKey((key) => `Запись ${key} задана дважды.`);
  return (raw) => {
    const source = raw ?? {};
    const section = sectionParser(source.section);
    const id = entryNumber(source.id);
    const key = `${section}/${id}`;
    claim(key);

    const given = EFFECT_PARSERS.flatMap(([field, parse]) =>
      isPresent(source[field]) ? [[field, parse(source[field])]] : [],
    );
    if (given.length === 0) throw new Error(`Запись ${key} не меняет ни одного поля.`);
    return Object.freeze({ section, id, ...Object.fromEntries(given) });
  };
};

const sealPatch = (routes, effects) => {
  const [sealedRoutes, sealedEffects] = [routes, effects].map((list) => Object.freeze(list));
  return Object.freeze({ strategy: BLOOD_ROUTING_STRATEGY, routes: sealedRoutes, effects: sealedEffects });
};

export const normalizeBloodRouting = (input = {}) => {
  const { routes: rawRoutes, effects: rawEffects } = input;
  const [routes, effects] = [rawRoutes, rawEffects].map(listOf);
  const limits = [
    [routes, MAX_ROUTES, "Слишком много маршрутов bloodfx."],
    [effects, MAX_EFFECTS, "Слишком много записей эффектов bloodfx."],
  ];
  for (const [list, max, message] of limits) {
    if (list.length > max) throw new RangeError(message);
  }

  const normalRoutes = routes.map(routeNormalizer());
  const normalEffects = effects.map(effectNormalizer());
  if (normalRoutes.length + normalEffects.length === 0) throw new Error("Правка bloodfx пуста.");
  return sealPatch(normalRoutes, normalEffects);
};

// ---------- общее для наложения и снятия ----------

// Строка таблицы по полям маршрута; отсутствующий маршрут читается как пустой.
const rowOfRoute = (document, route) => {
  const { table, bodyPart } = route ?? {};
  return document.tables?.[table]?.rows?.get(bodyPart);
};

const rowOfRecord = (document, record) => {
  const { section, id } = record ?? {};
  return document.records?.[section]?.rows?.get(id);
};

// Колонка класса оружия в строке таблицы: индекс класса + 1 (0 — класс не найден).
const classColumn = (route) => BLOOD_WEAPON_CLASSES.indexOf(route?.weaponClass) + 1;

const editorFor = (document, row) => ({
  read: (column) => row.tokens[column].text,
  put: (column, value) => replaceToken(document, row.line, row.tokens, column, value),
});

// Число «как образец»: без точки — целое, с точкой — столько же знаков после неё.
const fractionDigits = (sample) => (sample.includes(".") ? sample.length - sample.indexOf(".") - 1 : -1);

const likeSample = (sample, number) => {
  const digits = fractionDigits(sample);
  return digits < 0 ? String(Math.round(number)) : number.toFixed(digits);
};

const scaledWord = (previous, effect) => {
  const number = Number(previous);
  return Number.isFinite(number) ? likeSample(previous, number * effect.sizeScale) : undefined;
};

// ---------- поля записи: наложение (forward) и возврат по журналу (backward) ----------

// Одна колонка; в журнале изменение — { previous, value }.
const wordField = (key, column, render) => ({
  key,
  forward(editor, effect, required) {
    const wanted = effect[key];
    if (wanted === undefined) return undefined;
    const previous = editor.read(column);
    const value = render(wanted, previous, required);
    if (value === previous) return undefined;
    editor.put(column, value);
    return { previous, value };
  },
  *backward(changes) {
    yield [column, changes[key]?.value, changes[key]?.previous];
  },
});

// Несколько колонок; в журнале изменение — список { field, previous, value } только по тронутым колонкам.
const listField = (key, listColumns, isWanted, nextWord) => ({
  key,
  forward(editor, effect) {
    if (!isWanted(effect)) return undefined;
    const done = listColumns.flatMap((field) => {
      const previous = editor.read(field);
      const value = nextWord(previous, effect);
      if (value === undefined || value === previous) return [];
      editor.put(field, value);
      return [{ field, previous, value }];
    });
    return done.length > 0 ? done : undefined;
  },
  *backward(changes) {
    for (const { field, value, previous } of listOf(changes[key])) yield [field, value, previous];
  },
});

const nameField = (key) =>
  wordField(key, BLOODFX_FIELD[key], (wanted, _previous, required) => {
    if (wanted !== BLOODFX_EMPTY_NAME) required.add(wanted);
    return wanted;
  });

// Тон: запись об изменении есть всегда, даже если все три слова совпали.
const tintField = {
  key: "tint",
  forward(editor, { tint }) {
    if (!tint) return undefined;
    const previous = TINT_COLUMNS.map((column) => editor.read(column));
    TINT_COLUMNS.forEach((column, index) => {
      const word = String(tint[index]);
      if (word !== previous[index]) editor.put(column, word);
    });
    return { previous, value: [...tint] };
  },
  *backward(changes) {
    for (const [index, column] of TINT_COLUMNS.entries()) {
      yield [column, changes.tint?.value?.[index], changes.tint?.previous?.[index]];
    }
  },
};

// Порядок обработчиков — порядок ключей changes в отчёте и порядок возврата по журналу.
const FIELD_HANDLERS = [
  ...NAME_KEYS.map(nameField),
  tintField,
  wordField("sizeEvolution", BLOODFX_FIELD.sizeEvolution, (wanted, previous) => likeSample(previous, wanted)),
  wordField("probability", BLOODFX_FIELD.fxProbability, (wanted, previous) => likeSample(previous, wanted)),
  listField("decals", DECAL_COLUMNS, (effect) => effect.decals === false, () => "0"),
  listField("sizeScale", SIZE_COLUMNS, (effect) => effect.sizeScale !== undefined, scaledWord),
];

// ---------- наложение ----------

/*
 * Правка, которую пропустили: `skipped` — список, куда её записать, или `null` (строгий разбор: отказ). Запись о пропуске называет, что именно не легло и почему;
 * отчёт наложения отдаёт её наружу (`report.skipped`), а `skippedRoutingNotes` переводит в строки для журнала.
 */
const skipRoute = (skipped, route, reason) => {
  skipped.push({ kind: "route", table: route.table, bodyPart: route.bodyPart, weaponClass: route.weaponClass, entry: route.entry, reason });
  return [];
};

const applyRoute = (document, entries, route, skipped) => {
  if (!entries.has(route.entry)) {
    if (skipped) return skipRoute(skipped, route, "missing");
    throw new Error(`Запись ${route.entry} отсутствует в BLOODFX_ENTRY_INFO — маршрут повис бы в пустоте.`);
  }
  const row = rowOfRoute(document, route);
  if (!row) throw new Error(`В таблице ${route.table} нет строки ${route.bodyPart}.`);
  const column = classColumn(route);
  const previous = row.tokens[column]?.text;
  /* Колонки класса в таблице нет (файл другой версии игры): строгий разбор молча оставляет клетку, мягкий — называет её. */
  if (previous === undefined && skipped) return skipRoute(skipped, route, "no-column");
  const stale = previous !== undefined && previous !== route.entry;
  if (stale) replaceToken(document, row.line, row.tokens, column, route.entry);
  return stale ? [{ ...route, previous }] : [];
};

/* Почему записи нет среди читаемых: она в файле есть, но «не того вида» (мод, другая версия игры), или её в файле нет вовсе. */
const absentReason = (document, { section, id }) => {
  const odd = (document.records?.[section]?.irregular ?? []).find((item) => item.id === id);
  return odd ? { reason: "irregular", fields: odd.fields, problem: odd.problem } : { reason: "missing" };
};

const applyEffect = (document, effect, required, skipped) => {
  const row = rowOfRecord(document, effect);
  if (!row) {
    if (!skipped) throw new Error(`Записи ${effect.id} нет в секции ${effect.section} этого bloodfx.dat.`);
    skipped.push({ kind: "effect", section: effect.section, id: effect.id, ...absentReason(document, effect) });
    return [];
  }
  const editor = editorFor(document, row);
  const changes = Object.fromEntries(
    FIELD_HANDLERS.flatMap((handler) => {
      const change = handler.forward(editor, effect, required);
      return change === undefined ? [] : [[handler.key, change]];
    }),
  );
  return Object.keys(changes).length > 0 ? [{ section: effect.section, id: effect.id, changes }] : [];
};

const entryRows = (document) => {
  const rows = document.records?.entry?.rows;
  if (!rows) throw new Error("В документе bloodfx нет секции записей.");
  return rows;
};

/* Номера входных записей, которые в файле есть вообще: и читаемые, и «не того вида» (игра их читает, Astral лишь не правит их поля) — к ним маршрут вести можно. */
const presentEntries = (document) =>
  new Set([...entryRows(document).keys(), ...(document.records.entry.irregular ?? []).map((item) => item.id)]);

/*
 * `lenient` (установка на компьютере игрока): правка, которой в этом файле негде лечь, — записи нет или она не того вида, клетке некуда вести — пропускается и
 * называется в `report.skipped`; остальное накладывается. Файл игрока — не штатный (моды, другая версия игры), и одна чужая запись не должна ронять установку
 * мода целиком. Без `lenient` — прежний отказ: так работают проверки и мастерская, где файл разобран тем же кодом и пропуск означал бы ошибку программы.
 */
export const applyBloodRouting = (document, input, { lenient = false } = {}) => {
  const patch = normalizeBloodRouting(input);
  const entries = lenient ? presentEntries(document) : entryRows(document);
  const required = new Set();
  const skipped = [];
  const into = lenient ? skipped : null;

  const routes = patch.routes.flatMap((route) => applyRoute(document, entries, route, into));
  const effects = patch.effects.flatMap((effect) => applyEffect(document, effect, required, into));
  return {
    strategy: BLOOD_ROUTING_STRATEGY,
    routes,
    effects,
    requiredEffectRules: [...required].sort(byLocale),
    skipped,
    changed: routes.length + effects.length > 0,
  };
};

const recordLabel = (section, id) => `${findBloodRecordSection(section)?.section ?? section}/${id}`;

const SKIPPED_NOTE = {
  effect: ({ section, id, reason, problem }) =>
    reason === "irregular"
      ? `запись ${recordLabel(section, id)}: в этом bloodfx.dat она не того вида (${problem}) — правку мода для неё Astral пропустил, запись осталась как есть`
      : `запись ${recordLabel(section, id)}: в этом bloodfx.dat её нет — правку мода для неё Astral пропустил`,
  route: ({ table, bodyPart, weaponClass, entry, reason }) =>
    reason === "no-column"
      ? `клетка ${table}/${bodyPart}/${weaponClass}: в таблице нет колонки этого класса (файл другой версии игры) — клетка осталась как была`
      : `клетка ${table}/${bodyPart}/${weaponClass}: запись ${entry} в этом bloodfx.dat не найдена — клетка осталась как была`,
};

// Строки журнала по-русски: что из правки мода не легло в файл игрока (см. `applyBloodRouting`, `lenient`).
export const skippedRoutingNotes = (report) => listOf(report?.skipped).map((item) => SKIPPED_NOTE[item.kind](item));

// ---------- снятие по журналу ----------

// Слово для возврата или null: колонка всё ещё держит то, что записали мы, а прежнее слово безопасно.
const journalWord = (row, column, written, previous) => {
  if (!row || !isPresent(previous)) return null;
  const word = String(previous);
  if (!isJournalWord(word)) return null;
  const expected = String(written);
  return row.tokens[column]?.text === expected && word !== expected ? word : null;
};

// Лениво: каждый шаг читает документ только когда до него дошли.
function* journalSteps(document, report) {
  for (const route of listOf(report?.routes)) {
    const row = rowOfRoute(document, route);
    const column = classColumn(route);
    if (column > 0) yield [row, column, route.entry, route.previous];
  }
  for (const effect of listOf(report?.effects)) {
    const row = rowOfRecord(document, effect);
    const changes = effect?.changes || {};
    for (const handler of FIELD_HANDLERS) {
      for (const [column, written, previous] of handler.backward(changes)) yield [row, column, written, previous];
    }
  }
}

export const revertBloodRouting = (document, report) => {
  let restored = 0;
  for (const [row, column, written, previous] of journalSteps(document, report)) {
    const word = journalWord(row, column, written, previous);
    if (word === null) continue;
    replaceToken(document, row.line, row.tokens, column, word);
    restored += 1;
  }
  return restored;
};

// ---------- слияние и добавление классов ----------

/*
 * Пересечение слоёв (слово владельца 27.11.2026: «при пересечении файлов двух редуксов главнее поставленное позже, игрока не спрашивать»).
 * Правки приходят в порядке установки (слои записи, `bloodfx-composer.js`): тот же маршрут или то же поле записи у более поздней правки
 * заменяет прежнее (`absorb`), остальное прежней правки остаётся. Противоречие внутри одной правки и битые данные по-прежнему отказ
 * (`normalizeBloodRouting`: «задан дважды», неизвестные поля).
 */

// Складывает поля extra в base: поле, заданное раньше, берёт поздняя правка.
const combine = (base, extra) => Object.assign(base, extra);

const absorb = (pool, patch) => {
  for (const route of patch.routes) {
    const key = routeKey(route);
    pool.routes.set(key, route);
  }
  for (const effect of patch.effects) {
    const key = `${effect.section}/${effect.id}`;
    pool.effects.set(key, combine(pool.effects.get(key) ?? {}, effect));
  }
  return pool;
};

export const mergeBloodRouting = (patches) => {
  const pool = [...patches].reduce((merged, patch) => absorb(merged, normalizeBloodRouting(patch)), {
    routes: new Map(),
    effects: new Map(),
  });
  return normalizeBloodRouting({
    effects: Array.from(pool.effects.values()),
    routes: Array.from(pool.routes.values()),
  });
};

// ---------- места правки: что отнято у слоя и что в файле ещё от него (16.12.2026) ----------

/*
 * Место — клетка «кость × класс» (`alive/HEAD/RIFLE_ASSAULT`) или поле записи (`entry/105` → `["fxSystem", "tint"]`). Решение владельца 16.12.2026: игрок
 * поставил в мастерской свои попадания поверх редукса и потом убрал их — спорное место становится штатным, а не возвращается редуксу; редукс остаётся
 * установленным, остальное его на месте. Такие места помнит слой (`yielded`), сборка их не кладёт; переустановка редукса даёт новый слой без отметки.
 */
const FIELD_COLUMNS = Object.freeze({
  ...Object.fromEntries(NAME_KEYS.map((key) => [key, [BLOODFX_FIELD[key]]])),
  tint: TINT_COLUMNS,
  sizeEvolution: [BLOODFX_FIELD.sizeEvolution],
  probability: [BLOODFX_FIELD.fxProbability],
  decals: DECAL_COLUMNS,
  sizeScale: SIZE_COLUMNS,
});

const effectKey = ({ section, id }) => `${section}/${id}`;
const effectFields = (effect) => Object.keys(effect).filter((key) => key !== "section" && key !== "id");

/** Места правки. */
export const bloodPatchPlaces = (input) => {
  const patch = normalizeBloodRouting(input);
  return {
    routes: patch.routes.map(routeKey),
    effects: Object.fromEntries(patch.effects.map((effect) => [effectKey(effect), effectFields(effect)])),
  };
};

/** Правка без мест `places`; `null` — не осталось ничего. */
export const bloodPatchWithout = (input, places) => {
  const patch = normalizeBloodRouting(input);
  const routesOff = new Set(listOf(places?.routes));
  const fieldsOff = places?.effects && typeof places.effects === "object" ? places.effects : {};
  const routes = patch.routes.filter((route) => !routesOff.has(routeKey(route)));
  const effects = patch.effects.flatMap((effect) => {
    const off = new Set(listOf(fieldsOff[effectKey(effect)]));
    const kept = Object.fromEntries(Object.entries(effect).filter(([key]) => key === "section" || key === "id" || !off.has(key)));
    return effectFields(kept).length ? [Object.freeze(kept)] : [];
  });
  return routes.length + effects.length ? sealPatch(Object.freeze(routes), Object.freeze(effects)) : null;
};

// Клетки мест в документе — в одном порядке для любых документов.
const placeCells = (document, places) => {
  const cells = [];
  for (const key of listOf(places?.routes)) {
    const [table, bodyPart, weaponClass] = String(key).split("/");
    cells.push({ kind: "route", key, row: rowOfRoute(document, { table, bodyPart }), column: classColumn({ weaponClass }) });
  }
  for (const [key, fields] of Object.entries(places?.effects ?? {})) {
    const cut = key.lastIndexOf("/");
    const row = rowOfRecord(document, { section: key.slice(0, cut), id: key.slice(cut + 1) });
    for (const field of listOf(fields))
      for (const column of FIELD_COLUMNS[field] ?? []) cells.push({ kind: "effect", key, field, row, column });
  }
  return cells;
};

const wordOf = (cell) => (cell.row && cell.column > 0 ? cell.row.tokens[cell.column]?.text : undefined);

const pickPlaces = (cells, keep) => {
  const routes = new Set();
  const effects = {};
  for (const cell of cells) {
    if (!keep(cell)) continue;
    if (cell.kind === "route") routes.add(cell.key);
    else (effects[cell.key] ??= new Set()).add(cell.field);
  }
  return {
    routes: [...routes].sort(byLocale),
    effects: Object.fromEntries(Object.entries(effects).map(([key, set]) => [key, [...set].sort(byLocale)])),
  };
};

/** Места `places`, где `document` расходится с `expected` (тем, что положила бы сборка). */
export const bloodPlacesDiffering = (document, expected, places) => {
  const ours = placeCells(document, places);
  const theirs = placeCells(expected, places);
  const differs = new Set(ours.filter((cell, index) => wordOf(cell) !== wordOf(theirs[index])).map((cell) => `${cell.kind}:${cell.key}:${cell.field ?? ""}`));
  return pickPlaces(ours, (cell) => differs.has(`${cell.kind}:${cell.key}:${cell.field ?? ""}`));
};

/*
 * Записи, с которых `document` увёл клетки маршрутом (стенд стака S1, 16.12.2026): мастерская перевела клетки дробовика со 108/508 на свои 101/105,
 * сами 108/508 не правила — и по разнице мест они оставались за редуксом, а после снятия работы клетки возвращались на них. Клетка в `expected` ведёт
 * на X, в `document` — на другую запись Y: на X отнято то из `places`, что `document` правит на Y (те же поля, что работа взяла на себя); поля, которых
 * работа на Y не касалась (подводные, если их не писала), остаются за слоем.
 */
export const bloodPlacesRerouted = (document, expected, places) => {
  const moved = new Map();
  for (const [table, data] of Object.entries(expected?.tables ?? {}))
    for (const [bodyPart, row] of data?.rows ?? []) {
      const ours = rowOfRoute(document, { table, bodyPart });
      if (!ours) continue;
      BLOOD_WEAPON_CLASSES.forEach((weaponClass, index) => {
        const from = row.tokens[index + 1]?.text;
        const to = ours.tokens[index + 1]?.text;
        if (!from || !to || from === to) return;
        if (!moved.has(from)) moved.set(from, new Set());
        moved.get(from).add(to);
      });
    }
  const effects = {};
  for (const [from, targets] of moved)
    for (const section of Object.keys(expected?.records ?? {})) {
      const key = `${section}/${from}`;
      const fields = listOf(places?.effects?.[key]);
      if (!fields.length) continue;
      const written = new Set();
      for (const id of targets) {
        const mine = rowOfRecord(document, { section, id });
        if (!mine) continue;
        const base = rowOfRecord(expected, { section, id });
        for (const [field, columns] of Object.entries(FIELD_COLUMNS))
          if (columns.some((column) => mine.tokens[column]?.text !== base?.tokens[column]?.text)) written.add(field);
      }
      const taken = fields.filter((field) => written.has(field));
      if (taken.length) effects[key] = taken.sort(byLocale);
    }
  return { routes: [], effects };
};

/** Места `places`, где `document` целиком совпадает с `expected`. */
export const bloodPlacesHeld = (document, expected, places) => {
  const differing = bloodPlacesDiffering(document, expected, places);
  const routesOff = new Set(differing.routes);
  const ours = placeCells(document, places);
  return pickPlaces(ours, (cell) => (cell.kind === "route" ? !routesOff.has(cell.key) : !(differing.effects[cell.key] ?? []).includes(cell.field)));
};

/** Возвращает местам `places` слова образца `sample`; число изменённых слов. */
export const restoreBloodPlaces = (document, sample, places) => {
  const ours = placeCells(document, places);
  const theirs = placeCells(sample, places);
  let changed = 0;
  ours.forEach((cell, index) => {
    const word = wordOf(theirs[index]);
    if (word === undefined || !cell.row || wordOf(cell) === undefined || wordOf(cell) === word) return;
    replaceToken(document, cell.row.line, cell.row.tokens, cell.column, word);
    changed += 1;
  });
  return changed;
};

/** Есть ли в местах хоть что-то. */
export const hasBloodPlaces = (places) =>
  listOf(places?.routes).length > 0 || Object.values(places?.effects ?? {}).some((fields) => listOf(fields).length > 0);

/** Объединение мест. */
export const joinBloodPlaces = (left, right) => {
  const routes = new Set([...listOf(left?.routes), ...listOf(right?.routes)]);
  const effects = {};
  for (const side of [left, right])
    for (const [key, fields] of Object.entries(side?.effects ?? {})) effects[key] = [...new Set([...(effects[key] ?? []), ...listOf(fields)])].sort(byLocale);
  return { routes: [...routes].sort(byLocale), effects };
};

const preparedFor = (extra, weaponClass) => {
  const prepared = extra?.[weaponClass];
  if (!Array.isArray(prepared) || prepared.length === 0) {
    throw new Error(`Для класса оружия ${weaponClass} заявка не приготовила маршрутов.`);
  }
  const stray = prepared.findIndex((route) => route?.weaponClass !== weaponClass);
  if (stray >= 0) {
    const route = prepared[stray];
    throw new Error(`Маршрут ${route?.bodyPart}/${route?.weaponClass} не относится к ${weaponClass}.`);
  }
  return prepared;
};

export const addBloodWeaponClasses = (input, extra = {}, classes = []) => {
  const patch = normalizeBloodRouting(input);
  const wanted = Array.isArray(classes) ? Array.from(new Set(classes.map(String))) : [];
  if (wanted.length === 0) return patch;
  const added = wanted.flatMap((weaponClass) => preparedFor(extra, weaponClass));
  return normalizeBloodRouting({ routes: [...patch.routes, ...added], effects: patch.effects });
};
