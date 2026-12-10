/*
 * Файлы маячков игры: `carcols.ymt` (PSO) и `carcols.meta` (XML) — чтение
 * записей `SirenSettings` и правка значений на их местах.
 *
 * Пишутся только значения названных договором полей: длина PSO не меняется
 * (сумма CHKS пересчитывается), в XML меняется один текст значения атрибута.
 * Всё прочее — байт в байт.
 *
 * ОБРАТНО БЕЗ ПАМЯТИ ПРИЛОЖЕНИЯ. Штатные значения изменённых полей Astral
 * кладёт запиской в тот же update.rpf (`VEHICLE_SIRENS_NOTE_ENTRY`): поле —
 * его штатное значение в виде файла и то, что записал Astral. Возврат ставит
 * штатное туда, где всё ещё стоит записанное нами, — поэтому записка,
 * пережившая чужую правку или перемотку архива, не портит файл. Если живой
 * файл — ровно наш (sha256), после возврата он обязан стать штатным байт в
 * байт, и это проверяется.
 */

import { createHash } from "node:crypto";
import { literalHash, psoChecksum, readPso } from "@modovik/optimizer/pso.js";
import {
  vehicleSirenChanges,
  vehicleSirenKey,
} from "@modovik/ptfx-studio/vehicle-sirens.js";

export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");

const LIGHT_COUNT = 20;
const MAX_ENTRIES = 256;

const fail = (text) =>
  Object.assign(new Error(text), { code: "ASTRAL_SIRENS_FILE" });

/*
 * Записи с одним `id` в одном файле (мод ставит свой SirenSettings рядом со штатным, 27.11.2026): ключ поля — `слот.огонь.поле`, и слоты должны различаться,
 * иначе правилась бы только последняя запись, а прежние молча оставались штатными. Последняя запись держит слот `id` (так писали записки прежних работ:
 * они продолжают читаться), прежние — `id#номер` по порядку в файле. Единственная запись с id — слот `id`, как всегда.
 */
export function sirenSlots(ids) {
  const total = new Map();
  for (const id of ids) total.set(id, (total.get(id) || 0) + 1);
  const seen = new Map();
  return ids.map((id) => {
    const number = (seen.get(id) || 0) + 1;
    seen.set(id, number);
    return number === total.get(id) ? id : `${id}#${number}`;
  });
}

/* ---------- PSO ---------- */

const PSO_SIZE = Object.freeze({
  0x00: 1,
  0x01: 1,
  0x02: 1,
  0x03: 2,
  0x04: 2,
  0x05: 4,
  0x06: 4,
  0x07: 4,
});

/* Имена полей PSO — литеральный joaat имени из carcols.meta. */
const structureOf = (pso, name) => {
  const found = pso.structures.get(literalHash(name));
  if (!found)
    throw fail(`carcols.ymt: нет структуры ${name} — другая сборка игры.`);
  return found;
};
const fieldOf = (structure, name, types) => {
  const field = structure.fields.get(literalHash(name));
  if (!field || (types && !types.includes(field.type)))
    throw fail(`carcols.ymt: поле ${name} не того вида — другая сборка игры.`);
  return field;
};

function psoReader(pso, bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dataEnd = pso.dataAt + pso.dataLength;
  const inside = (at, size) => {
    if (at < pso.dataAt || at + size > dataEnd)
      throw fail("carcols.ymt: поле за пределами данных.");
    return at;
  };
  const read = (at, type) => {
    inside(at, PSO_SIZE[type] || 4);
    if (type === 0x00) return view.getUint8(at) !== 0;
    if (type === 0x01) return view.getInt8(at);
    if (type === 0x02) return view.getUint8(at);
    if (type === 0x03) return view.getInt16(at);
    if (type === 0x04) return view.getUint16(at);
    if (type === 0x05) return view.getInt32(at);
    if (type === 0x07) return view.getFloat32(at);
    return view.getUint32(at);
  };
  const value = (base, structure, name, types) => {
    const field = fieldOf(structure, name, types);
    return {
      at: inside(base + field.offset, PSO_SIZE[field.type] || 4),
      type: field.type,
      value: read(base + field.offset, field.type),
    };
  };
  return { view, inside, read, value };
}

const NUMBER = [0x02, 0x06, 0x05, 0x04];
const FLOAT = [0x07];
const BOOL = [0x00];

function motionOf(reader, pso, base, parent, name) {
  const field = fieldOf(parent, name, [0x0c]);
  const structure = pso.structures.get(field.ref);
  if (!structure) throw fail(`carcols.ymt: нет структуры поля ${name}.`);
  const at = base + field.offset;
  return {
    delta: reader.value(at, structure, "delta", FLOAT).value,
    start: reader.value(at, structure, "start", FLOAT).value,
    speed: reader.value(at, structure, "speed", FLOAT).value,
    sequencer: reader.value(at, structure, "sequencer", [0x06]).value >>> 0,
    direction: reader.value(at, structure, "direction", BOOL).value,
    syncToBpm: reader.value(at, structure, "syncToBpm", BOOL).value,
  };
}

function parsePso(bytes) {
  const pso = readPso(bytes);
  const reader = psoReader(pso, bytes);
  const map = pso.found.get(0x504d4150);
  const root = pso.blocks[reader.view.getInt32(map.at + 8) - 1];
  if (!root) throw fail("carcols.ymt: нет корневого блока.");
  const rootStructure = pso.structures.get(root.name);
  const sirensField = rootStructure && fieldOf(rootStructure, "Sirens", [0x0d]);
  if (!sirensField)
    throw fail("carcols.ymt: в корне нет Sirens — другая сборка игры.");
  const head = reader.inside(pso.dataAt + root.offset + sirensField.offset, 16);
  /* Ссылка PSO: младшее слово — номер блока (12 бит) и смещение в нём (20 бит). */
  const word = reader.view.getUint32(head);
  const count = reader.view.getUint16(head + 8);
  if (count > MAX_ENTRIES)
    throw fail("carcols.ymt: слишком много записей сирен.");
  const block = count ? pso.blocks[(word & 0xfff) - 1] : null;
  const entryStructure = structureOf(pso, "sirenSettings");
  const lightStructure = structureOf(pso, "sirenLight");
  if (count && (!block || block.name !== literalHash("sirenSettings")))
    throw fail("carcols.ymt: список сирен указывает не на записи сирен.");

  const entries = [];
  const places = new Map();
  const baseOf = (index) =>
    pso.dataAt +
    block.offset +
    ((word >>> 12) & 0xfffff) +
    index * entryStructure.length;
  /* Слоты — по всем id файла заранее (`sirenSlots`): повтор id не сливает записи. */
  const slots = sirenSlots(
    Array.from({ length: count }, (_, index) => {
      reader.inside(baseOf(index), entryStructure.length);
      return reader.value(baseOf(index), entryStructure, "id", NUMBER).value;
    }),
  );
  for (let index = 0; index < count; index += 1) {
    const base = baseOf(index);
    reader.inside(base, entryStructure.length);
    const id = reader.value(base, entryStructure, "id", NUMBER).value;
    const slot = slots[index];
    const bpm = reader.value(base, entryStructure, "sequencerBpm", NUMBER);
    const falloff = reader.value(
      base,
      entryStructure,
      "lightFalloffMax",
      FLOAT,
    );
    places.set(vehicleSirenKey(slot, 0, "bpm"), bpm);
    places.set(vehicleSirenKey(slot, 0, "falloffMax"), falloff);
    const lightsField = fieldOf(entryStructure, "sirens", [0x0d]);
    const total = lightsField.ref >>> 16;
    if (
      total !== LIGHT_COUNT ||
      lightsField.offset + total * lightStructure.length > entryStructure.length
    )
      throw fail(
        "carcols.ymt: у записи сирен не 20 огней — другая сборка игры.",
      );
    const lights = [];
    for (let lamp = 0; lamp < total; lamp += 1) {
      const at = base + lightsField.offset + lamp * lightStructure.length;
      const corona = fieldOf(lightStructure, "corona", [0x0c]);
      const coronaStructure = pso.structures.get(corona.ref);
      if (!coronaStructure) throw fail("carcols.ymt: нет структуры ореола.");
      const coronaAt = at + corona.offset;
      const colour = reader.value(at, lightStructure, "color", [0x06]);
      const intensity = reader.value(at, lightStructure, "intensity", FLOAT);
      const coronaIntensity = reader.value(
        coronaAt,
        coronaStructure,
        "intensity",
        FLOAT,
      );
      const coronaSize = reader.value(coronaAt, coronaStructure, "size", FLOAT);
      for (const [field, place] of [
        ["color", colour],
        ["intensity", intensity],
        ["coronaIntensity", coronaIntensity],
        ["coronaSize", coronaSize],
      ])
        places.set(vehicleSirenKey(slot, lamp + 1, field), place);
      lights.push({
        color: colour.value >>> 0,
        intensity: intensity.value,
        coronaIntensity: coronaIntensity.value,
        coronaSize: coronaSize.value,
        coronaPull: reader.value(coronaAt, coronaStructure, "pull", FLOAT)
          .value,
        lightGroup: reader.value(at, lightStructure, "lightGroup", NUMBER)
          .value,
        rotate: reader.value(at, lightStructure, "rotate", BOOL).value,
        flash: reader.value(at, lightStructure, "flash", BOOL).value,
        light: reader.value(at, lightStructure, "light", BOOL).value,
        spotLight: reader.value(at, lightStructure, "spotLight", BOOL).value,
        rotation: motionOf(reader, pso, at, lightStructure, "rotation"),
        flashiness: motionOf(reader, pso, at, lightStructure, "flashiness"),
      });
    }
    entries.push({
      id,
      slot,
      bpm: bpm.value,
      falloffMax: falloff.value,
      timeMultiplier: reader.value(
        base,
        entryStructure,
        "timeMultiplier",
        FLOAT,
      ).value,
      falloffExponent: reader.value(
        base,
        entryStructure,
        "lightFalloffExponent",
        FLOAT,
      ).value,
      innerCone: reader.value(
        base,
        entryStructure,
        "lightInnerConeAngle",
        FLOAT,
      ).value,
      outerCone: reader.value(
        base,
        entryStructure,
        "lightOuterConeAngle",
        FLOAT,
      ).value,
      lights,
    });
  }
  return { format: "pso", entries, places };
}

function writePso(bytes, places, raws) {
  const copy = new Uint8Array(bytes);
  const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
  for (const [key, raw] of raws) {
    const place = places.get(key);
    if (place.type === 0x07) view.setFloat32(place.at, raw);
    else if (place.type === 0x02) view.setUint8(place.at, raw & 0xff);
    else if (place.type === 0x04) view.setUint16(place.at, raw & 0xffff);
    else view.setUint32(place.at, raw >>> 0);
  }
  const chks = readPso(copy).found.get(0x43484b53);
  if (chks && chks.length === 20) {
    view.setUint32(chks.at + 8, 0);
    view.setUint32(chks.at + 12, 0);
    const sum = psoChecksum(copy);
    view.setUint32(chks.at + 8, copy.length);
    view.setUint32(chks.at + 12, sum);
  }
  return copy;
}

/* ---------- XML ---------- */

/* Комментарии и объявления пропускаются: `<!-- SIREN1 -->` перед каждым огнём. */
const TOKEN =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
const VALUE_ATTRIBUTE = /\svalue\s*=\s*("([^"]*)"|'([^']*)')/;

/* Дерево элементов с местом значения `value="…"` и текстом (для имён). */
function readXmlTree(text) {
  const root = { name: "", children: [], text: "", value: null };
  const stack = [root];
  TOKEN.lastIndex = 0;
  let match;
  while ((match = TOKEN.exec(text))) {
    const [whole, closing, name, attributes, selfClosing, chunk] = match;
    const parent = stack[stack.length - 1];
    if (chunk !== undefined) {
      parent.text += chunk;
      continue;
    }
    if (!name) continue;
    if (closing) {
      if (parent.name !== name)
        throw fail(`carcols.meta: тег </${name}> закрывает <${parent.name}>.`);
      stack.pop();
      continue;
    }
    const node = { name, children: [], text: "", value: null };
    const found = VALUE_ATTRIBUTE.exec(attributes || "");
    if (found) {
      const raw = found[2] ?? found[3] ?? "";
      /* Место самого значения в тексте файла: внутри этого тега, после кавычки. */
      const at =
        match.index +
        whole.indexOf(attributes) +
        found.index +
        found[0].length -
        raw.length -
        1;
      node.value = { start: at, end: at + raw.length, text: raw };
    }
    parent.children.push(node);
    if (!selfClosing) stack.push(node);
    if (stack.length > 64)
      throw fail("carcols.meta: слишком глубокая вложенность.");
  }
  if (stack.length !== 1) throw fail("carcols.meta: теги не закрыты.");
  return root;
}

const child = (node, name) =>
  node?.children.find((item) => item.name === name) || null;

function valueOf(node, name, kind) {
  const found = child(node, name);
  if (!found?.value) throw fail(`carcols.meta: нет значения ${name}.`);
  const { text } = found.value;
  if (kind === "bool") return { ...found.value, number: text === "true" };
  const number = Number(text.trim());
  if (!Number.isFinite(number))
    throw fail(`carcols.meta: ${name} — не число (${text}).`);
  return {
    ...found.value,
    number: kind === "colour" ? number >>> 0 : number,
    kind,
  };
}

/*
 * Поля, которые Astral не правит (прожектор, вращение, углы и т. п.), читаются мягко: чужой текст вместо числа («1,5», «auto») даёт значение по умолчанию, а не
 * отказ всего файла (27.11.2026: строгость — только к полям, которые правим: `valueOf` ниже без `optional`).
 */
function optional(node, name, kind, fallback) {
  if (!child(node, name)?.value) return fallback;
  try {
    return valueOf(node, name, kind).number;
  } catch {
    return fallback;
  }
}

function xmlMotion(light, name) {
  const node = child(light, name);
  return {
    delta: optional(node, "delta", "float", 0),
    start: optional(node, "start", "float", 0),
    speed: optional(node, "speed", "float", 0),
    sequencer: optional(node, "sequencer", "uint", 0) >>> 0,
    direction: optional(node, "direction", "bool", false),
    syncToBpm: optional(node, "syncToBpm", "bool", true),
  };
}

function parseXml(text) {
  const document = readXmlTree(text);
  const root = document.children[0];
  const sirens = child(root, "Sirens");
  const items = sirens
    ? sirens.children.filter((item) => item.name === "Item")
    : [];
  if (items.length > MAX_ENTRIES)
    throw fail("carcols.meta: слишком много записей сирен.");
  const entries = [];
  const places = new Map();
  /* Слоты — по всем id файла заранее (`sirenSlots`): повтор id не сливает записи. */
  const slots = sirenSlots(
    items.map((item) => valueOf(item, "id", "uint").number),
  );
  for (const [index, item] of items.entries()) {
    const id = valueOf(item, "id", "uint").number;
    const slot = slots[index];
    const bpm = valueOf(item, "sequencerBpm", "uint");
    const falloff = valueOf(item, "lightFalloffMax", "float");
    places.set(vehicleSirenKey(slot, 0, "bpm"), bpm);
    places.set(vehicleSirenKey(slot, 0, "falloffMax"), falloff);
    const lamps = (child(item, "sirens")?.children || []).filter(
      (node) => node.name === "Item",
    );
    if (lamps.length !== LIGHT_COUNT)
      throw fail(`carcols.meta: у записи ${id} не 20 огней.`);
    const lights = lamps.map((lamp, index) => {
      const corona = child(lamp, "corona");
      const colour = valueOf(lamp, "color", "colour");
      const intensity = valueOf(lamp, "intensity", "float");
      const coronaIntensity = valueOf(corona, "intensity", "float");
      const coronaSize = valueOf(corona, "size", "float");
      for (const [field, place] of [
        ["color", colour],
        ["intensity", intensity],
        ["coronaIntensity", coronaIntensity],
        ["coronaSize", coronaSize],
      ])
        places.set(vehicleSirenKey(slot, index + 1, field), place);
      return {
        color: colour.number,
        intensity: intensity.number,
        coronaIntensity: coronaIntensity.number,
        coronaSize: coronaSize.number,
        coronaPull: optional(corona, "pull", "float", 0),
        lightGroup: optional(lamp, "lightGroup", "uint", 0),
        rotate: optional(lamp, "rotate", "bool", false),
        flash: optional(lamp, "flash", "bool", false),
        light: optional(lamp, "light", "bool", false),
        spotLight: optional(lamp, "spotLight", "bool", false),
        rotation: xmlMotion(lamp, "rotation"),
        flashiness: xmlMotion(lamp, "flashiness"),
      };
    });
    entries.push({
      id,
      slot,
      bpm: bpm.number,
      falloffMax: falloff.number,
      timeMultiplier: optional(item, "timeMultiplier", "float", 1),
      falloffExponent: optional(item, "lightFalloffExponent", "float", 8),
      innerCone: optional(item, "lightInnerConeAngle", "float", 0),
      outerCone: optional(item, "lightOuterConeAngle", "float", 70),
      lights,
    });
  }
  return { format: "xml", entries, places };
}

/* ---------- общее ---------- */

/* XML читается по байтам (latin1): правка не трогает ни одного чужого байта, даже в именах не по-английски. */
export function parseSirenFile(input) {
  const bytes = Buffer.from(input);
  if (bytes.subarray(0, 4).toString("latin1") === "PSIN")
    return parsePso(bytes);
  const text = bytes.toString("latin1");
  if (!/^\s*(\xef\xbb\xbf)?\s*</.test(text))
    throw fail("carcols: это не PSO и не XML.");
  return parseXml(text);
}

/* Значение поля в том виде, в каком оно лежит в файле: у PSO — число, у XML — текст атрибута. */
export function currentRaw(parsed, key) {
  const place = parsed.places.get(key);
  if (!place) return undefined;
  return parsed.format === "pso" ? place.value : place.text;
}

/** Новое число — в вид файла (у XML тот же, что был: знаков после точки и заглавные буквы цвета). */
export function formatRaw(parsed, key, value) {
  const place = parsed.places.get(key);
  if (!place) throw fail(`carcols: нет поля ${key}.`);
  if (parsed.format === "pso")
    return place.type === 0x07 ? Math.fround(value) : Math.round(value) >>> 0;
  if (place.kind === "colour") {
    const hex = (value >>> 0).toString(16).padStart(8, "0");
    const lower = /^0x[0-9a-f]+$/.test(place.text);
    return /^0x/i.test(place.text)
      ? `0x${lower ? hex : hex.toUpperCase()}`
      : String(value >>> 0);
  }
  if (place.kind === "uint") return String(Math.round(value) >>> 0);
  /* Знаков не меньше шести (как у игры) или столько, сколько в исходнике, если там больше: «0.5» × 105 % — «0.525000», а не «0.5» (правка пропала),
     «0.5» × 5 % — «0.025000», а не «0.0» (ореол погас). Возврат кладёт исходный текст из записки, а не пересчитанный. */
  const decimals = /\.(\d+)$/.exec(place.text.trim());
  return value.toFixed(
    Math.min(20, Math.max(6, decimals ? decimals[1].length : 0)),
  );
}

/** Файл с новыми значениями `raws: Map<ключ, значение в виде файла>`. */
export function writeSirenFile(input, parsed, raws) {
  const bytes = Buffer.from(input);
  if (!raws.size) return bytes;
  if (parsed.format === "pso")
    return Buffer.from(writePso(bytes, parsed.places, raws));
  const edits = [...raws]
    .map(([key, raw]) => ({ ...parsed.places.get(key), raw }))
    .sort((left, right) => right.start - left.start);
  let text = bytes.toString("latin1");
  for (const edit of edits)
    text = text.slice(0, edit.start) + edit.raw + text.slice(edit.end);
  return Buffer.from(text, "latin1");
}

/**
 * Файл без правок Astral: `record` — часть записки об этом файле
 * (`{ base, produced, changes: [[ключ, штатное, наше]] }`). Поле возвращается,
 * только если в нём всё ещё записанное нами.
 */
export function restoreSirenFile(input, record) {
  const bytes = Buffer.from(input);
  if (!record?.changes?.length)
    return {
      bytes,
      restored: 0,
      exact: !record || sha256(bytes) === record.base,
    };
  const parsed = parseSirenFile(bytes);
  const raws = new Map();
  for (const [key, original, written] of record.changes) {
    if (currentRaw(parsed, key) === written) raws.set(key, original);
  }
  const restored = writeSirenFile(bytes, parsed, raws);
  const exact = sha256(restored) === record.base;
  if (sha256(bytes) === record.produced && !exact)
    throw fail(
      "Штатный файл маячков не восстановился байт в байт — Astral его не трогает.",
    );
  return { bytes: restored, restored: raws.size, exact };
}

/**
 * Штатный файл с настройками маячков: `{ bytes, changes, entries }` —
 * `changes` для записки, `entries` — записи штатного файла (для кадра).
 */
export function buildSirenFile(pristine, settings) {
  const parsed = parseSirenFile(pristine);
  const raws = new Map();
  const changes = [];
  for (const change of vehicleSirenChanges(parsed.entries, settings)) {
    const original = currentRaw(parsed, change.key);
    const raw = formatRaw(parsed, change.key, change.value);
    if (raw === original) continue;
    raws.set(change.key, raw);
    changes.push([change.key, original, raw]);
  }
  return {
    bytes: writeSirenFile(pristine, parsed, raws),
    changes,
    entries: parsed.entries,
  };
}

/* ---------- записка ---------- */

const NOTE_KIND = "vehicle-sirens";
const NOTE_VERSION = 1;

/** Записка из байтов; пустая или чужая — без файлов. */
export function readSirenNote(bytes) {
  try {
    const note = JSON.parse(Buffer.from(bytes).toString("utf8"));
    if (
      note?.astral !== NOTE_KIND ||
      note.version !== NOTE_VERSION ||
      !note.files ||
      typeof note.files !== "object"
    )
      return { files: {} };
    return { files: note.files };
  } catch {
    return { files: {} };
  }
}

/* Порядок ключей постоянный: одинаковая работа — одинаковые байты записки. */
export function writeSirenNote(files) {
  const sorted = Object.fromEntries(
    Object.entries(files).sort(([left], [right]) => (left < right ? -1 : 1)),
  );
  return Buffer.from(
    `${JSON.stringify({ astral: NOTE_KIND, version: NOTE_VERSION, files: sorted })}\n`,
    "utf8",
  );
}
