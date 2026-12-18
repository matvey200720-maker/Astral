/*
 * Наборы «работы мастерской» для Astral ReShade (15.12.2026, круг C9, только альфа).
 *
 * Рядом с дополнением лежит папка `astral-live/`; в ней по папке на набор: `pack.json` и картинки. Панель в игре
 * показывает набор в своей группе («набор из мастерской»), движок дополнения подменяет штатную текстуру на картинку
 * набора по отпечатку из указателя (`astral-live-index.js`). Этот модуль — чистая часть: вид `pack.json` и его
 * проверка, имя набора из имени работы, разбор «изменилась ли текстура работы против указателя», потолок диска и
 * уборка старого. Файлов и игры он не касается: читает и пишет `apps/desktop/src/astral-live-works.js`.
 *
 * Вид документа (схема 1):
 *   { schema, id, name, group, installed?, textures: [{ texture, file, size, alpha }] }
 * `texture` — `id` текстуры из указателя (группа — отдельное поле `group`); `file` — картинка рядом с `pack.json`
 * (`.dds` в формате штатной текстуры, если у работы он такой же, иначе `.png`); `size`: `source` — картинку привести
 * к размеру штатной текстуры, `exact` — брать как есть; `alpha`: `file` — альфа из картинки, `keep` — штатную оставить.
 * `installed: true` — работа уже стоит в игре обычной установкой: её текстуры в игре и есть текстуры работы, картинок у
 * такого набора нет (`textures: []`), панель пишет «уже в игре».
 */

import { createHash } from "node:crypto";

export const LIVE_PACK_SCHEMA = 1;
export const LIVE_PACK_FILE = "pack.json";
export const LIVE_WORKS_DIR = "astral-live";
/* Итог последней сборки наборов в месте: счётчики для вкладки и отпечатки наборов (чтобы не переписывать то же). */
export const LIVE_WORKS_STATE_FILE = "works.json";
export const LIVE_WORKS_BUILDER = "astral-live-works/1";
/* Потолок всех наборов одного места: диск у людей почти полон, поэтому он есть и называется. */
export const LIVE_WORKS_BUDGET = 256 * 1024 * 1024;

export const LIVE_PACK_SIZES = Object.freeze(["source", "exact"]);
export const LIVE_PACK_ALPHAS = Object.freeze(["file", "keep"]);
/* Причины, по которым работа или набор не вошли (в итоге и на вкладке). */
export const LIVE_SKIP_REASONS = Object.freeze([
  "unreadable",
  "no-files",
  "budget",
  "too-big",
  "export-failed",
]);

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/;
const GROUP_PATTERN = /^[a-z0-9_]{1,32}$/;
const FILE_PATTERN = /^[A-Za-z0-9._-]{1,120}\.(?:dds|png)$/;
const MAX_TEXTURES = 512;

const sha1 = (text) => createHash("sha1").update(text, "utf8").digest("hex");

/**
 * Имя из латиницы, цифр и дефиса. Что уже так записано — остаётся как есть; остальное (кириллица, пробелы,
 * подчёркивания) сводится к латинице и получает восьмизнаковый отпечаток исходного текста: «Мой огонь» и «Мой
 * огонь 2» не сливаются в одно имя, а то же имя при каждой сборке даёт то же.
 */
export function packSlug(text, limit = 40) {
  const source = String(text ?? "").trim();
  const plain = source
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (source && plain === source && plain.length <= limit) return plain;
  const body = plain.slice(0, limit).replace(/-$/, "");
  return `${body || "work"}-${sha1(source).slice(0, 8)}`;
}

/**
 * Имя набора: работа + группа (`radar_masks` → `radar-masks`). Одна работа может перекрашивать несколько групп — набор
 * у каждой свой. Группы указателя — латиница с подчёркиванием, отпечаток им не нужен.
 */
export function packId(workId, group) {
  const tail =
    String(group ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "group";
  return `${packSlug(workId, 48)}-${tail.slice(0, 20)}`.slice(0, 80);
}

/** Имя файла картинки по `id` текстуры; повторы получают номер. */
export function imageName(textureId, extension, taken = new Set()) {
  const stem =
    String(textureId ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "_")
      .replace(/^[._-]+/, "")
      .slice(0, 100) || "texture";
  let name = `${stem}.${extension}`;
  for (let number = 2; taken.has(name); number += 1)
    name = `${stem}-${number}.${extension}`;
  taken.add(name);
  return name;
}

const clip = (text, limit) =>
  String(text ?? "")
    .trim()
    .slice(0, limit);

/** Документ набора из частей; лишние поля не пишутся. */
export function packDocument({
  id,
  name,
  group,
  installed = false,
  textures = [],
}) {
  return {
    schema: LIVE_PACK_SCHEMA,
    id,
    name: clip(name, 120) || id,
    group,
    ...(installed ? { installed: true } : {}),
    textures: textures.map((item) => ({
      texture: item.texture,
      file: item.file,
      size: item.size,
      alpha: item.alpha,
    })),
  };
}

/** Проверка `pack.json`: `{ ok: true }` или `{ ok: false, error }`. Строго: чужой или битый документ набором не считается. */
export function validatePack(document) {
  const fail = (error) => ({ ok: false, error });
  if (!document || typeof document !== "object" || Array.isArray(document))
    return fail("not-object");
  if (document.schema !== LIVE_PACK_SCHEMA) return fail("schema");
  if (typeof document.id !== "string" || !ID_PATTERN.test(document.id))
    return fail("id");
  if (
    typeof document.name !== "string" ||
    !document.name.trim() ||
    document.name.length > 120
  )
    return fail("name");
  if (typeof document.group !== "string" || !GROUP_PATTERN.test(document.group))
    return fail("group");
  if ("installed" in document && typeof document.installed !== "boolean")
    return fail("installed");
  if (
    !Array.isArray(document.textures) ||
    document.textures.length > MAX_TEXTURES
  )
    return fail("textures");
  if (document.installed !== true && document.textures.length === 0)
    return fail("textures-empty");
  const textures = new Set();
  const files = new Set();
  for (const item of document.textures) {
    if (!item || typeof item !== "object") return fail("texture");
    if (
      typeof item.texture !== "string" ||
      !item.texture ||
      item.texture.length > 160
    )
      return fail("texture-id");
    if (typeof item.file !== "string" || !FILE_PATTERN.test(item.file))
      return fail("file");
    if (!LIVE_PACK_SIZES.includes(item.size)) return fail("size");
    if (!LIVE_PACK_ALPHAS.includes(item.alpha)) return fail("alpha");
    if (textures.has(item.texture) || files.has(item.file))
      return fail("duplicate");
    textures.add(item.texture);
    files.add(item.file);
  }
  return { ok: true };
}

/* ---------------------------------------------------------------- указатель → поиск

   Работа хранит словарь целиком (`graphics.ytd` со ста девятнадцатью текстурами, из них изменена одна). Искать в нём
   надо только то, что есть в указателе: ключ — имя словаря и имя текстуры без регистра. Копии текстуры в других файлах
   (`also`: тот же лист в `ptfx_hi.rpf`, встроенный лист модели флага) — те же текстуры указателя. */

const keyOf = (dict, name) =>
  `${String(dict).toLowerCase()}\u0000${String(name).toLowerCase()}`;
const dictOfPlace = (place) =>
  String(place).slice(String(place).lastIndexOf("/") + 1);

/** Указатель (документ) → `Map<ключ, [{ group, entry }]>`. */
export function indexTable(document) {
  const table = new Map();
  const put = (dict, name, group, entry) => {
    const key = keyOf(dict, name);
    const list = table.get(key) ?? [];
    if (!list.some((item) => item.group === group && item.entry === entry))
      list.push({ group, entry });
    table.set(key, list);
  };
  for (const group of document?.groups ?? []) {
    for (const entry of group.textures ?? []) {
      put(entry.src.dict, entry.src.name, group.id, entry);
      for (const also of entry.also ?? [])
        put(dictOfPlace(also), entry.src.name, group.id, entry);
    }
  }
  return table;
}

/** Имена словарей указателя строчными: основной файл текстуры и места копий (`also`). Остальное разбирать незачем. */
export function indexDicts(document) {
  const dicts = new Set();
  for (const group of document?.groups ?? [])
    for (const entry of group.textures ?? []) {
      dicts.add(String(entry.src.dict).toLowerCase());
      for (const also of entry.also ?? [])
        dicts.add(dictOfPlace(also).toLowerCase());
    }
  return dicts;
}

/** Совпадения указателя для текстуры словаря (`dict` — имя файла словаря, `name` — имя текстуры). */
export const indexMatches = (table, dict, name) =>
  table.get(keyOf(dict, name)) ?? [];

/**
 * Текстура работы против записи указателя. `print` — отпечаток верхнего уровня текстуры работы
 * (`{ hash, w, h, format, mips }`, считает `astral-live-index.js` тем же способом, что и сам указатель).
 * Совпал — текстура такая же, как в игре сейчас (не тронута работой либо работа уже стоит); нет — текстура другая.
 */
export function sameAsIndex(print, entry) {
  return (
    print.hash === entry.hash &&
    print.w === entry.w &&
    print.h === entry.h &&
    print.format === entry.format &&
    print.mips === entry.mips
  );
}

/**
 * Что взять у работы по группе. `found` — текстуры работы, которые есть в указателе:
 * `[{ group, entry, print, same, ... }]`. Возвращает по группе `{ changed, same }`.
 */
export function splitByGroup(found) {
  const groups = new Map();
  for (const item of found) {
    const slot = groups.get(item.group) ?? { changed: [], same: [] };
    slot[item.same ? "same" : "changed"].push(item);
    groups.set(item.group, slot);
  }
  return groups;
}

/**
 * Какие наборы дать работе. Изменённые текстуры группы → набор с картинками. Группа, где всё совпало с игрой и
 * работа поставлена обычной установкой (`installedGroups` — её группы по семейству патча; `"*"` — все группы: слои движка лежат в игре целиком), → набор `installed` без
 * картинок: игра уже содержит эти текстуры, второй раз их не выгружаем.
 */
export function packPlans(work, found, installedGroups = []) {
  const plans = [];
  for (const [group, slot] of splitByGroup(found)) {
    if (slot.changed.length)
      plans.push({ group, installed: false, items: slot.changed });
    else if (
      slot.same.length &&
      (installedGroups.includes(group) || installedGroups.includes("*"))
    )
      plans.push({ group, installed: true, items: [] });
  }
  return plans.sort((left, right) => left.group.localeCompare(right.group));
}

/* ---------------------------------------------------------------- потолок диска и уборка */

/**
 * Какие наборы помещаются под потолок. Старые работы уходят первыми: набор новее — в приоритете. `packs`:
 * `[{ id, time, bytes }]`; возвращает `{ kept, dropped: [{ id, reason }] }` — `too-big` у набора, который один не
 * помещается, `budget` у тех, кому не хватило места после более новых. Порядок остальных сохраняется.
 */
export function withinBudget(packs, budget = LIVE_WORKS_BUDGET) {
  const order = [...packs].sort(
    (left, right) => right.time - left.time || left.id.localeCompare(right.id),
  );
  const kept = new Set();
  const dropped = [];
  let used = 0;
  for (const pack of order) {
    if (pack.bytes > budget) dropped.push({ id: pack.id, reason: "too-big" });
    else if (used + pack.bytes > budget)
      dropped.push({ id: pack.id, reason: "budget" });
    else {
      used += pack.bytes;
      kept.add(pack.id);
    }
  }
  return {
    kept: packs.filter((pack) => kept.has(pack.id)),
    dropped,
    bytes: used,
  };
}

/** Папки `astral-live/`, которые наши (есть годный `pack.json`), но в новом наборе их нет, — их убирают. */
export const stalePackIds = (existing, wanted) => {
  const keep = new Set(wanted);
  return existing.filter((id) => !keep.has(id));
};

/* ---------------------------------------------------------------- итог для вкладки */

/**
 * Итог сборки: сколько работ стоит набором, сколько наборов, сколько не вошло и почему. `skipped` —
 * `[{ work, name?, group?, reason }]`.
 */
export function summarizeWorks(packs, skipped = []) {
  const works = new Set(packs.map((pack) => pack.work));
  const reasons = {};
  for (const item of skipped)
    reasons[item.reason] = (reasons[item.reason] ?? 0) + 1;
  return {
    works: works.size,
    packs: packs.length,
    installed: packs.filter((pack) => pack.installed).length,
    textures: packs.reduce((sum, pack) => sum + (pack.textures ?? 0), 0),
    bytes: packs.reduce((sum, pack) => sum + (pack.bytes ?? 0), 0),
    skipped: skipped.length,
    reasons,
  };
}
