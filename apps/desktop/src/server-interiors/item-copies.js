/*
 * «Интерьеры серверов» — облик ОДНОЙ вещи копией модели (этап 6, 28.11.2026, int-install; слова владельца «каждая деталь отдельно»).
 *
 * Листы интерьера общие: цвет листа `sheets[лист]` красит ВСЕ вещи, что его носят (в отчёте — `sharedSheets`). Чтобы перекрасить только одну вещь, путь тот же, что у
 * арены (`recolor-arenas.js`, «Облик вещей зала»): файл модели игры общий и не правится, а вещь переводится на СВОЮ копию.
 *
 *   • копия — `astral_si<номер интерьера>_i<N>.ydr` (и `.ytd` с общими листами, `buildPaintedCopy`): модель вещи (уже со всеми правками листов интерьера) с её листами,
 *     перекрашенными тоном по светотени, и блеском шейдеру (`tools.shine`); имя НЕ серверное, строение модели сервера не трогается;
 *   • архетип копии — в файле типов помещения (`compile-mlo-models`): хост дописывает архетип и временную сущность в том же помещении, сущность прячется дальностью 1 см (как «Спрятать»);
 *   • сущность вещи — на копию (`patchMloEntities`: поле `archetype`; место, поворот, комната и номер те же). Остальные вещи той же модели и остальные помещения не меняются.
 *
 * Работа: `entities[<вещь>].own = { <лист>: { colour?, gloss? } }` (`work.js`, `normalizeInteriorEntityEdit`). Ставятся цвет (тоном) и блеск; остальные поля листа
 * (`picture`, `fit`, `fill`, `finish`, `hidden`) вещи пока не ставятся — отчёт называет их словами (`itemSheetField`).
 *
 * Только там, где правки типов включены (`ytypEditsAllowed`: проекты без сторожа строения; у Majestic — за включателем): перенаправление сущности — правка `.ytyp` сервера.
 * Одинаковые обличья одной модели в одном файле типов делят одну копию. Предел — `SERVER_INTERIORS_ITEM_COPIES`: лишние вещи остаются как были, отчёт говорит об этом.
 * Штатная вещь игры (модели в паке нет) копируется так же: модель и листы читаются из игры (`stock-items.js`), архетип копии берёт флаги, дальности и физику
 * архетипа оригинала. Вещи из наборов сущностей помещения переводятся наравне со своими. Составные модели `.yft` пока не копируются.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { skipRecord } from "@modovik/climb-contract/recolor/server-interiors/report";
import { isScriptScreenSheet } from "@modovik/climb-contract/recolor/server-interiors/work";
import { joaat, mloEntities, mloEntitySlot, readMapTypes } from "../project-interiors/meta.js";
import { buildPaintedCopy } from "../recolor-arenas.js";
import { HIDDEN_LOD, patchArchetypeFields, patchMloEntities } from "../recolor-shops.js";

/** Сколько разных копий моделей ставится на интерьер: копия — пара «модель + облик», а не вещь (300 стульев одного цвета — одна копия). */
export const SERVER_INTERIORS_ITEM_COPIES = 64;
/* Дальность прорисовки копии, у чьего оригинала своей нет, и флаги временной сущности — те же, что у копий вещей арены. */
const ITEM_LOD = 150;
const ENTITY_FLAGS = 32;
/* Хост берёт до 64 моделей за запрос. */
const HOST_MODELS = 64;
/* Допуск сверки места: положение хранится числом одинарной точности. */
const NEAR = 2e-3;
/** Поля листа, которые вещи пока не ставятся. */
export const SERVER_INTERIORS_ITEM_UNSUPPORTED = Object.freeze([
  "picture",
  "fit",
  "fill",
  "finish",
  "hidden",
]);

const hex8 = (hash) => (hash >>> 0).toString(16).padStart(8, "0");
const stemOf = (name) => name.replace(/\.[^.]+$/, "");
const near = (a, b) =>
  Array.isArray(a) &&
  Array.isArray(b) &&
  a.every((value, axis) => Math.abs(value - b[axis]) < NEAR);

/** Имя копии: у интерьера `unit.id`, номер — по порядку обличий. */
export const itemCopyName = (unitId, index) =>
  `astral_si${String(unitId).toLowerCase()}_i${index}`;

/**
 * Что из `own` вещи ставится: `{ colours: Map<лист, #rrggbb>, gloss: Map<лист, 0..1>, unsupported: [{ sheet, fields }] }`. Имена листов — строчными.
 */
export function splitItemLook(own) {
  const colours = new Map();
  const gloss = new Map();
  const unsupported = [];
  for (const [sheet, edit] of Object.entries(own || {})) {
    const name = sheet.toLowerCase();
    /* Экран рисует скрипт игры: краска на нём в игре не нужна (старый черновик мог её записать). */
    if (isScriptScreenSheet(name)) continue;
    const extra = SERVER_INTERIORS_ITEM_UNSUPPORTED.filter(
      (field) => edit[field] !== undefined && edit[field] !== false,
    );
    if (extra.length) unsupported.push({ sheet: name, fields: extra });
    if (edit.colour !== undefined) colours.set(name, edit.colour);
    if (edit.gloss !== undefined) gloss.set(name, edit.gloss);
  }
  return { colours, gloss, unsupported };
}

/* Помещение в файле типов: `{ archetype, entities }` или `null`. */
function mloIn(types, hash) {
  const archetype = types.archetypes.find(
    (item) => item.mlo && item.name >>> 0 === hash >>> 0,
  );
  return archetype ? { archetype, entities: mloEntities(archetype) } : null;
}

/* Вещь помещения по месту в файле типов (`mloEntitySlot`): своя или из набора сущностей. */
const entityAt = (archetype, slot) =>
  slot.set === null
    ? archetype.entities[slot.at]
    : archetype.entitySets?.[slot.set]?.entities[slot.at];

/*
 * Что копия берёт у архетипа оригинала. Физика, названная именем самой модели, — коллизия из её же файла: у копии файл другой, и имя переезжает на него;
 * физика с чужим именем остаётся как есть.
 */
function fieldsOfOriginal(original, copyHash) {
  const fields = {};
  for (const field of ["lodDist", "flags", "specialAttribute", "hdTextureDist", "clipDictionary"])
    if (original[field]) fields[field] = original[field];
  if (original.physicsDictionary)
    fields.physicsDictionary =
      original.physicsDictionary >>> 0 === original.name >>> 0
        ? copyHash
        : original.physicsDictionary >>> 0;
  return fields;
}

/**
 * Копия модели с перекрашенными листами и блеском. `source` — `[файл модели, [файлы словарей]]` (имена в папке интерьера), `readAt(имя)` — их байты (модель — уже
 * с правками листов интерьера), `gloss` — `Map<лист, 0..1>`, `shine` — `tools.shine`. `null` — файла у игрока нет или лист не нашёлся.
 * Возвращает `{ files: [{ name, bytes }], painted, shared, shined }`.
 */
export async function buildItemCopy({
  name,
  source,
  readAt,
  colours,
  gloss,
  shine,
  compile,
  work,
}) {
  const elements = [...colours].map(([texture, colour]) => ({
    texture,
    colour,
  }));
  const built = await buildPaintedCopy({
    name,
    colour: null,
    source,
    readAt,
    work,
    compile,
    kind: "ydr",
    elements,
  });
  if (!built) return null;
  let shined = 0;
  if (gloss?.size && typeof shine === "function") {
    const model = built.files.find((file) => file.name === `${name}.ydr`);
    const lit = shine(model.bytes, gloss);
    if (lit?.shined) {
      model.bytes = Buffer.from(lit.bytes);
      shined = lit.shined;
    }
  }
  return {
    files: built.files.map((file) => ({
      name: file.name,
      bytes: Buffer.from(file.bytes),
    })),
    painted: built.painted,
    shared: built.shared,
    shined,
  };
}

/**
 * Файл типов с архетипами копий: хост дописывает архетип и временную сущность каждой копии в помещение `mloHash`, временная сущность прячется, сущности вещей
 * (`redirect`) смотрят на копию. `copies` — `[{ name, bbMin, bbMax, position, original?, redirect: [{ index, expect, slot? }] }]`: `original` — архетип
 * оригинала (флаги, дальности и физика переезжают на копию), `slot` — место вещи в файле типов (`mloEntitySlot`), без него номер `index` читается по этому
 * файлу. Возвращает `{ bytes, placed }`; после записи файл читается обратно и сверяется: архетипы объявлены, сущности вещей на копиях в своих местах,
 * остальные сущности помещения и всех его наборов — как были.
 */
export async function growTypesWithCopies(
  bytes,
  { mloHash, copies, compile, work, readTypes = readMapTypes },
) {
  if (!copies.length) return { bytes, placed: [] };
  if (typeof compile !== "function")
    throw new Error(
      "Нативный хост не подключён: копии вещей не вписать в помещение — обновите Astral.",
    );
  const typesOf = (data) => readTypes(new Uint8Array(data));
  const before = mloIn(typesOf(bytes), mloHash);
  if (!before)
    throw new Error(
      "Помещения нет в этом файле типов: облик вещи собран для другой версии пака.",
    );
  let compiled = bytes;
  for (let from = 0; from < copies.length; from += HOST_MODELS) {
    const step = path.join(work, `step-${from}`);
    await fs.mkdir(path.join(step, "base"), { recursive: true });
    const basePath = path.join(step, "base", "types.ytyp");
    await fs.writeFile(basePath, compiled);
    const request = path.join(step, "request.json");
    await fs.writeFile(
      request,
      JSON.stringify({
        format: "astral.compile-mlo-models",
        version: 1,
        base: basePath,
        mlo: mloHash >>> 0,
        models: copies.slice(from, from + HOST_MODELS).map((copy) => ({
          name: copy.name,
          lodDist: copy.original?.lodDist || ITEM_LOD,
          bbMin: copy.bbMin,
          bbMax: copy.bbMax,
          flags: (copy.original?.flags || 0) >>> 0,
          position: copy.position,
          entityFlags: ENTITY_FLAGS,
        })),
      }),
    );
    const output = path.join(step, "out", "types.ytyp");
    await compile("compile-mlo-models", { input: request, output });
    compiled = await fs.readFile(output).catch(() => null);
    if (!compiled?.length)
      throw new Error(
        "Копии вещей не встали в помещение: хост не вернул файл типов.",
      );
  }

  const grown = mloIn(typesOf(compiled), mloHash);
  if (!grown) throw new Error("Хост вернул файл типов без помещения.");
  const own = before.archetype.entities.length;
  const edits = [];
  const temporary = new Map();
  /* Место переводимой вещи: номер набора в типах от дописанных копий не меняется, а сквозной номер вещи набора — сдвигается. */
  const slotOf = (item) => {
    const slot = item.slot ?? mloEntitySlot(before.archetype, item.index);
    if (!slot) throw new Error(`В помещении нет сущности ${item.index}.`);
    return slot;
  };
  for (const copy of copies) {
    const hash = joaat(copy.name) >>> 0;
    const at = grown.entities.findIndex(
      (entity, position) =>
        position >= own &&
        position < own + copies.length &&
        entity.archetype >>> 0 === hash,
    );
    if (at < 0)
      throw new Error(
        `Сущность копии «${copy.name}» не нашлась в помещении после записи.`,
      );
    temporary.set(copy.name, at);
    edits.push({ index: at, expect: hash, lodDist: HIDDEN_LOD });
    for (const item of copy.redirect) {
      const slot = slotOf(item);
      edits.push({
        index: slot.at,
        ...(slot.set === null ? {} : { set: slot.set }),
        expect: item.expect,
        archetype: hash,
      });
    }
  }
  let patched = patchMloEntities(compiled, [
    { mlo: mloHash >>> 0, entities: edits },
  ]);
  const fields = new Map();
  for (const copy of copies) {
    if (!copy.original) continue;
    const hash = joaat(copy.name) >>> 0;
    const changed = fieldsOfOriginal(copy.original, hash);
    if (Object.keys(changed).length) fields.set(hash, changed);
  }
  if (fields.size) patched = patchArchetypeFields(patched, fields);

  /* Проверка по итогу. */
  const final = mloIn(typesOf(patched), mloHash);
  if (!final) throw new Error("Файл типов с копиями потерял помещение.");
  const types = typesOf(patched);
  const redirected = new Set();
  const placed = [];
  for (const copy of copies) {
    const hash = joaat(copy.name) >>> 0;
    if (!types.archetypes.some((item) => !item.mlo && item.name >>> 0 === hash))
      throw new Error(`Архетип копии «${copy.name}» не объявлен в типах.`);
    for (const item of copy.redirect) {
      const slot = slotOf(item);
      const entity = entityAt(final.archetype, slot);
      const was = entityAt(before.archetype, slot);
      if (
        !entity ||
        !was ||
        entity.archetype >>> 0 !== hash ||
        !near(entity.position, was.position) ||
        !near(entity.rotation, was.rotation)
      )
        throw new Error(
          `Вещь ${item.index} после записи не на копии «${copy.name}» или сдвинулась.`,
        );
      redirected.add(`${slot.set}:${slot.at}`);
    }
    placed.push({
      copy: copy.name,
      entities: copy.redirect.map((item) => item.index),
      hiddenEntity: temporary.get(copy.name),
    });
  }
  /* Остальные сущности — свои и всех наборов, и тех, что в нумерацию вещей не входят. */
  const untouched = (was, entity, key) => {
    if (redirected.has(key)) return;
    if (
      !entity ||
      entity.archetype >>> 0 !== was.archetype >>> 0 ||
      !near(entity.position, was.position) ||
      !near(entity.rotation, was.rotation)
    )
      throw new Error(
        `Файл типов с копиями изменён не только вещами облика: сущность ${key} другая.`,
      );
  };
  before.archetype.entities.forEach((was, index) =>
    untouched(was, final.archetype.entities[index], `null:${index}`),
  );
  (before.archetype.entitySets || []).forEach((set, number) =>
    set.entities.forEach((was, index) =>
      untouched(was, final.archetype.entitySets?.[number]?.entities[index], `${number}:${index}`),
    ),
  );
  return { bytes: patched, placed };
}

/**
 * Облики одиночных вещей интерьера: копии моделей в `out` (имя файла → `{ bytes, … }`), файлы типов — с архетипами копий и перенаправленными вещами.
 * `requests` — `[{ key, index, slot?, place: { name, archetype }, entity, own, original?, bounds? }]` (вещи с `own`, уже проверенные установкой: место есть,
 * не спрятана; `index` — номер вещи, `slot` — её место в файле типов, `original` — архетип из типов пака, `bounds` — его рамка); `modelOf(хеш архетипа)` —
 * `{ file, dictionaries, read?, archetype? }` (у штатной вещи `read(имя)` читает из игры, `archetype` — штатный), `{ reason: "fragment" | "stock" }` или `null`;
 * `typeBytes(имя файла типов)` — исходные байты, если файл ещё не правился; `tools` — `modelSheets`, `shine`, `itemCopy`, `itemTypes`, `readTypes`. Возвращает `{ count, copies }`.
 * Не поставленное называет в `report.skipped`; невозможное — ошибкой.
 */
export async function addItemCopies({
  unit,
  list,
  read,
  out,
  report,
  compile,
  work,
  requests,
  modelOf,
  typeBytes,
  tools,
}) {
  if (!requests.length) return { count: 0, copies: [] };
  /* Файл интерьера (уже с правками) старше файла игры с тем же именем: так же его берёт игра. */
  const readerOf = (found) => async (name) => {
    const key = String(name).toLowerCase();
    return (
      out.get(key)?.bytes ??
      (list.has(key) ? read(list.get(key)) : (found?.read?.(key) ?? null))
    );
  };

  /* Обличья: одна модель + один файл типов + те же листы и значения — одна копия. */
  const groups = new Map();
  for (const request of requests) {
    const { key, place, entity, own } = request;
    const found = await modelOf(entity.archetype);
    if (!found?.file) {
      const kind = { fragment: "itemFragment", stock: "itemStock" }[found?.reason];
      report.skipped.push(skipRecord(kind || "vanilla", key));
      continue;
    }
    if (!/\.ydr$/i.test(found.file)) {
      report.skipped.push(skipRecord("itemModelKind", key));
      continue;
    }
    const bytes = await readerOf(found)(found.file).catch(() => null);
    const sheets = new Set(
      bytes
        ? tools.modelSheets(bytes, found.file).map((s) => s.toLowerCase())
        : [],
    );
    if (!sheets.size) {
      report.skipped.push(skipRecord("unreadSheets", key));
      continue;
    }
    const look = splitItemLook(own);
    for (const item of look.unsupported)
      report.skipped.push(
        skipRecord(
          "itemSheetField",
          `${key} · лист ${item.sheet}`,
          [item.sheet, item.fields.join(", ")],
          key,
        ),
      );
    const colours = new Map();
    const gloss = new Map();
    for (const [sheet, value] of look.colours)
      if (sheets.has(sheet)) colours.set(sheet, value);
      else report.skipped.push(skipRecord("itemNoSheet", key, [sheet]));
    for (const [sheet, value] of look.gloss)
      if (sheets.has(sheet)) gloss.set(sheet, value);
      else if (!look.colours.has(sheet))
        report.skipped.push(skipRecord("itemNoSheet", key, [sheet]));
    if (!colours.size && !gloss.size) continue;
    const signature = JSON.stringify([
      place.name,
      place.archetype.name >>> 0,
      found.file,
      [...colours].sort(([a], [b]) => (a < b ? -1 : 1)),
      [...gloss].sort(([a], [b]) => (a < b ? -1 : 1)),
    ]);
    const group = groups.get(signature) || {
      place,
      file: found.file,
      found,
      dictionaries: found.dictionaries || [],
      colours,
      gloss,
      requests: [],
    };
    group.requests.push(request);
    groups.set(signature, group);
  }

  const built = [];
  let number = 0;
  for (const group of groups.values()) {
    if (number >= SERVER_INTERIORS_ITEM_COPIES) {
      for (const request of group.requests)
        report.skipped.push(
          skipRecord("itemLimit", request.key, [SERVER_INTERIORS_ITEM_COPIES]),
        );
      continue;
    }
    number += 1;
    const name = itemCopyName(unit.id, number);
    const source = [group.file, group.dictionaries];
    /* Облик вещи — необязательная часть установки: копия, что не собралась (нет файла, лист не нашёлся, хост отказал), не роняет остальное — вещь остаётся как была, причина названа в отчёте. */
    let copy = null;
    try {
      copy = await tools.itemCopy({
        name,
        source,
        readAt: readerOf(group.found),
        colours: group.colours,
        gloss: group.gloss,
        shine: tools.shine,
        compile,
        work: path.join(work, name),
      });
    } catch (error) {
      (report.itemFailures ||= []).push({
        copy: name,
        message: String(error?.message || error).slice(0, 300),
      });
    }
    if (!copy) {
      for (const request of group.requests)
        report.skipped.push(skipRecord("itemBuild", request.key));
      number -= 1;
      continue;
    }
    built.push({ name, group, copy });
  }

  /* Файлы типов: по файлу — один заход хоста на помещение. */
  const byMlo = new Map();
  for (const item of built) {
    const mlo = item.group.requests[0].place.archetype.name >>> 0;
    const key = `${item.group.place.name}\u0000${mlo}`;
    const entry = byMlo.get(key) || { place: item.group.place, mlo, items: [] };
    entry.items.push(item);
    byMlo.set(key, entry);
  }
  const copies = [];
  for (const { place, mlo, items } of byMlo.values()) {
    const base = out.get(place.name)?.bytes ?? typeBytes(place.name);
    const models = items.map(({ name, group }) => {
      const first = group.requests[0];
      const original = first.original || group.found.archetype || null;
      return {
        name,
        bbMin: first.bounds?.min ?? [...(original?.bbMin || [-0.5, -0.5, -0.5])],
        bbMax: first.bounds?.max ?? [...(original?.bbMax || [0.5, 0.5, 0.5])],
        position: first.entity.position,
        original,
        redirect: group.requests.map((request) => ({
          index: request.index,
          expect: request.entity.archetype >>> 0,
          ...(request.slot ? { slot: request.slot } : {}),
        })),
      };
    });
    const grown = await tools.itemTypes(base, {
      mloHash: mlo,
      copies: models,
      compile,
      work: path.join(work, "types", stemOf(place.name), hex8(mlo)),
      readTypes: tools.readTypes,
    });
    out.set(place.name, {
      bytes: Buffer.from(grown.bytes),
      painted: 0,
      shined: 0,
    });
    for (const { name, group, copy } of items) {
      for (const file of copy.files)
        out.set(file.name.toLowerCase(), {
          bytes: Buffer.from(file.bytes),
          painted: file.name.toLowerCase().endsWith(".ydr") ? copy.painted : 0,
          shined: file.name.toLowerCase().endsWith(".ydr") ? copy.shined : 0,
          item: true,
        });
      copies.push({
        name,
        model: group.file,
        file: place.name,
        entities: group.requests.map((request) => request.key),
        colours: Object.fromEntries(group.colours),
        gloss: Object.fromEntries(group.gloss),
        shared: copy.shared,
      });
    }
  }
  report.items = {
    count: copies.reduce((sum, item) => sum + item.entities.length, 0),
    copies,
  };
  return { count: report.items.count, copies };
}
