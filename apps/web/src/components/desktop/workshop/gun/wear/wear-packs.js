/*
 * Свои паки одежды (слово владельца 10.12.2026, «Вариант 1»: «чтобы люди могли собирать свои паки, чтобы оно всё вставало корректно»).
 *
 * Пак — снимок того, что надето на персонаже: по вещи на место игры (слот мастерской), с расцветкой и с местом в игре, на которое вещь
 * встанет (выбор окна «Установить комплект», если он уже сделан). «Деталь к вещи» — ещё одна модель того же места, что склеивается
 * с вещью в одну вещь игры (наушники на кепку): хранится у вещи списком `details`.
 *
 * Ставится пак тем же путём, что комплект: вещи пака надеваются на персонажа, их места ложатся в память окна комплекта, и окно
 * «Установить комплект» ставит их одним действием (`installOutfit` студии → `installGunSkinHeadless`, та же очередь установок, что у
 * одиночной вещи). Движок установки пак не трогает.
 *
 * Несколько вещей в одном месте мастерской — можно (альфа 154, п. 16: олимпийка и водолазка — обе «Верх»): каждая — своя замена своей
 * вещи игры (`wear-rows.js`). Отказ до установки, без тихой перезаписи, — только когда в игре это одна вещь: `packPlaceClash` (маска и
 * борода — оба `berd`; две вещи пака на одну и ту же вещь игры) и `outfitClashes` (две строки окна выбрали одну и ту же вещь игры).
 */

import { BERD_RIVAL } from "./wear-slots.js";

const PACKS_KEY = "astral.wear.packs.v1";
const DETAILS_KEYS = Object.freeze({
  male: "astral.wear.details.v1",
  female: "astral.wear.details.f.v1",
});
const PACKS_MAX = 40;
const DETAILS_MAX = 4;
const ITEM_ID = /^(?:game:[a-z-]+-\d+|catalog:.{1,120})$/;
const SLOT = /^[a-z-]+$/;

const readJson = (storage, key, fallback) => {
  try {
    const raw = storage?.getItem(key);
    const value = raw ? JSON.parse(raw) : fallback;
    return value && typeof value === "object" ? value : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (storage, key, value) => {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

const cleanChoice = (choice) =>
  choice && Array.isArray(choice.targets) && choice.targets.length
    ? {
        targets: choice.targets,
        server: typeof choice.server === "string" ? choice.server : "",
        replace: Array.isArray(choice.replace)
          ? choice.replace.filter((id) => typeof id === "string" && id)
          : [],
      }
    : null;

const cleanItem = (item) => {
  if (!item || !SLOT.test(String(item.slot)) || !ITEM_ID.test(String(item.id)))
    return null;
  const details = (Array.isArray(item.details) ? item.details : [])
    .filter((id) => ITEM_ID.test(String(id)) && id !== item.id)
    .slice(0, DETAILS_MAX);
  return {
    slot: String(item.slot),
    id: String(item.id),
    ...(Number.isInteger(item.texture) ? { texture: item.texture } : {}),
    ...(typeof item.colour === "string" && item.colour
      ? { colour: item.colour }
      : {}),
    ...(details.length ? { details } : {}),
    ...(cleanChoice(item.choice) ? { choice: cleanChoice(item.choice) } : {}),
    ...(typeof item.choiceKey === "string" &&
    item.choiceKey &&
    cleanChoice(item.choice)
      ? { choiceKey: item.choiceKey.slice(0, 200) }
      : {}),
  };
};

const cleanPack = (pack) => {
  if (!pack || typeof pack.id !== "string" || !pack.id) return null;
  const items = (Array.isArray(pack.items) ? pack.items : [])
    .map(cleanItem)
    .filter(Boolean);
  if (!items.length) return null;
  return {
    id: pack.id,
    name: String(pack.name || "").slice(0, 80),
    gender: pack.gender === "female" ? "female" : "male",
    at: String(pack.at || ""),
    items,
  };
};

/** Паки этого компьютера, новые сверху; битые записи отброшены. */
export function readPacks(storage = globalThis.localStorage) {
  const all = readJson(storage, PACKS_KEY, []);
  return (Array.isArray(all) ? all : []).map(cleanPack).filter(Boolean);
}

/**
 * Записать пак. Пак с тем же `id` заменяется, новый встаёт первым; лишние старые уходят (держим `PACKS_MAX`).
 * Пак с двумя вещами на одно место не пишется: возвращает `{ ok: false, clash }`.
 */
export function savePack(storage, pack, at = new Date().toISOString()) {
  const clean = cleanPack({ ...pack, at });
  if (!clean) return { ok: false, clash: null, packs: readPacks(storage) };
  const clash = packPlaceClash(clean.items);
  if (clash) return { ok: false, clash, packs: readPacks(storage) };
  const next = [
    clean,
    ...readPacks(storage).filter((item) => item.id !== clean.id),
  ].slice(0, PACKS_MAX);
  return {
    ok: writeJson(storage, PACKS_KEY, next),
    clash: null,
    pack: clean,
    packs: next,
  };
}

/** Убрать пак; возвращает оставшиеся. */
export function removePack(storage, id) {
  const next = readPacks(storage).filter((item) => item.id !== id);
  writeJson(storage, PACKS_KEY, next);
  return next;
}

export const newPackId = (now = Date.now(), random = Math.random()) =>
  `pack-${now.toString(36)}-${Math.floor(random * 1e6).toString(36)}`;

/**
 * Две вещи пака, что в игре — одно место: маска и борода (компонент `berd`) или две вещи с выбранной одной и той же вещью игры (`choice.targets`).
 * Две вещи одного места мастерской с разными заменами (или ещё без выбора) — не спор. Первое такое — `{ slot, other, a?, b? }` (`a`, `b` — имена вещей,
 * если они есть), иначе `null`.
 */
export function packPlaceClash(items) {
  const berd = new Map();
  const targets = new Map();
  for (const item of items || []) {
    if (BERD_RIVAL[item.slot]) {
      const other = [...berd.keys()].find((slot) => slot !== item.slot);
      if (other) return { slot: berd.get(other).slot, other: item.slot };
      berd.set(item.slot, item);
    }
    for (const target of item.choice?.targets || []) {
      const key = targetKey(target);
      if (!key.replace(/\|/g, "")) continue;
      const first = targets.get(key);
      if (first && first !== item)
        return {
          slot: first.slot,
          other: item.slot,
          a: first.name || "",
          b: item.name || "",
        };
      targets.set(key, item);
    }
  }
  return null;
}

/* Одна вещь игры: папка персонажа, магазин, компонент, номер, суффикс модели, раса. */
export const targetKey = (target) =>
  target
    ? [
        target.folder,
        target.shop,
        target.component,
        target.drawable,
        target.modelSuffix,
        target.race,
      ]
        .map((part) =>
          part === undefined || part === null ? "" : String(part),
        )
        .join("|")
    : "";

/**
 * Другая строка комплекта, что уже заменяет одну из вещей игры `targets` (слово владельца 11.12.2026: «две вещи на одно место» — внятный отказ):
 * `[ключ строки, запись]` или `null`. `places` — ключ строки → `{ choice: { targets }, row }` (`wornPlaces` студии), `self` — ключ той строки, что выбирает
 * (её прежний выбор не мешает). Пустой выбор (нет номера и папки) ничьим не считается.
 */
export function rowTargetOwner(places, self, targets) {
  const keys = new Set(
    (targets || []).map(targetKey).filter((key) => key.replace(/\|/g, "")),
  );
  if (!keys.size) return null;
  return (
    Object.entries(places || {}).find(
      ([key, entry]) =>
        key !== self &&
        (entry?.choice?.targets || []).some((target) =>
          keys.has(targetKey(target)),
        ),
    ) || null
  );
}

/**
 * Строки окна «Установить комплект», что встают на одну и ту же вещь игры (ставимые, не пропущенные, с выбором). Каждая пара — `{ slots: [a, b], target }`.
 * Ставить такое нельзя: вторая вещь молча перезаписала бы первую.
 */
export function outfitClashes(rows, choices = {}, skipped = new Set()) {
  const owner = new Map();
  const clashes = [];
  for (const row of rows || []) {
    const rowId = row.key || row.slot;
    if (!row.installable || skipped.has(rowId)) continue;
    for (const target of choices[rowId]?.targets || []) {
      const key = targetKey(target);
      if (!key.replace(/\|/g, "")) continue;
      if (owner.has(key) && owner.get(key) !== rowId)
        clashes.push({ slots: [owner.get(key), rowId], target });
      else owner.set(key, rowId);
    }
  }
  return clashes;
}

/**
 * Снимок надетого в пак: вещь на место, её расцветка (`pickOf(id)` → `{ texture, colour }`), детали места и место в игре, если оно уже выбрано
 * (`placeOf(slot)` → `{ key, choice }`: ключ памяти окна комплекта и выбор `{ targets, server, replace }`).
 */
export function packFromWorn({
  worn = {},
  rows = [],
  activeKey = (slot) => slot,
  details = {},
  pickOf = () => ({}),
  placeOf = () => null,
  name = "",
  gender = "male",
  id = newPackId(),
} = {}) {
  /* Надетое (выбранная строка места) и остальные замены мест (`rows`: `[{ slot, key, item }]`, `wear-rows.js`): в пак уходят все. `placeOf` — по ключу строки. */
  const worn1 = Object.entries(worn)
    .filter(
      ([slot, itemId]) => slot !== "tattoos" && ITEM_ID.test(String(itemId)),
    )
    .map(([slot, itemId]) => ({ slot, itemId, key: activeKey(slot) }));
  const more = (rows || [])
    .filter((row) => row.slot !== "tattoos" && ITEM_ID.test(String(row.item)))
    .map((row) => ({
      slot: row.slot,
      itemId: row.item,
      key: row.key,
      pick: row.pick || null,
    }));
  const items = [...worn1, ...more]
    .map(({ slot, itemId, key, pick }) => {
      const place = placeOf(key) || {};
      /* У невыбранной замены места — её своя расцветка (`pick` строки), у надетой — общая студии (`pickOf`). */
      return cleanItem({
        slot,
        id: itemId,
        ...pickOf(itemId),
        ...(pick || {}),
        details: details[slot] || [],
        choice: place.choice || null,
        choiceKey: place.key || "",
      });
    })
    .filter(Boolean);
  return { id, name, gender: gender === "female" ? "female" : "male", items };
}

/* --- «Деталь к вещи»: модели, что склеиваются с вещью места в одну вещь игры --- */

const detailsKey = (gender) =>
  DETAILS_KEYS[gender === "female" ? "female" : "male"];

/** Детали фигуры пола `gender`: `{ слот: [id модели] }`. */
export function readDetails(
  storage = globalThis.localStorage,
  gender = "male",
) {
  const all = readJson(storage, detailsKey(gender), {});
  return Object.fromEntries(
    Object.entries(all)
      .filter(([slot, list]) => SLOT.test(slot) && Array.isArray(list))
      .map(([slot, list]) => [
        slot,
        list.filter((id) => ITEM_ID.test(String(id))).slice(0, DETAILS_MAX),
      ])
      .filter(([, list]) => list.length),
  );
}

/** Добавить или убрать (`on = false`) деталь места; деталь, равная самой вещи места, не пишется. Возвращает детали после записи. */
export function writeDetail(
  storage,
  slot,
  id,
  on = true,
  gender = "male",
  wornId = "",
) {
  const all = readDetails(storage, gender);
  const list = (all[slot] || []).filter((item) => item !== id);
  if (on && ITEM_ID.test(String(id)) && id !== wornId) list.push(String(id));
  if (list.length) all[slot] = list.slice(0, DETAILS_MAX);
  else delete all[slot];
  writeJson(storage, detailsKey(gender), all);
  return all;
}

/** Снять все детали места (вещь места сняли или сменили). */
export function clearDetails(storage, slot, gender = "male") {
  const all = readDetails(storage, gender);
  if (!all[slot]) return all;
  delete all[slot];
  writeJson(storage, detailsKey(gender), all);
  return all;
}
