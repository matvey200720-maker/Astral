/*
 * Черновик склейки «несколько своих вещей на одной вещи игры» (задача владельца 10.12.2026, только альфа за V1).
 *
 * Склейка живёт в строке места мастерской одежды: основа — вещь каталога, надетая на это место, к ней — до трёх деталей (вещи каталога и
 * свои модели .glb). Черновик помнит детали места: у каждого пола свой. Основу черновик не хранит — это надетая вещь места; сменили её —
 * детали остаются, они ложатся на новую основу.
 *
 * Запрос Desktop (`applyClothingCombo`) собирается здесь же: видимые детали по порядку, у вещей каталога — пакет (`packageOf`), имя
 * склейки — своё или «А + Б» по видимым деталям, цель и согласие заменить — из выбора места (окно «Установить комплект» / «На какую вещь»).
 * Прежняя «Деталь к вещи» (`wear-packs.js readDetails`) — другая память и в склейку не идёт.
 */

import { categoryById, COMPONENTS } from "@modovik/clothing/taxonomy";
import { COMBO_BONES, COMBO_LIMITS } from "@modovik/clothing/combo";

const KEYS = Object.freeze({
  male: "astral.wear.combo.v1",
  female: "astral.wear.combo.f.v1",
});
/* Место (`tops`) или строка места с несколькими заменами (`tops~x1a2b3c4d`, `wear-rows.js` `rowKey`). */
const SLOT = /^[a-z-]+(?:~[a-z0-9]+)?$/;
const CATALOG_ID = /^[a-z0-9][a-z0-9._-]{0,95}$/i;
const LETTER = /^[a-z]$/;
const BONE_IDS = new Set(COMBO_BONES.map((bone) => bone.id));
/* Основа — одна из деталей: своих к ней — на одну меньше предела. */
export const COMBO_EXTRA_MAX = COMBO_LIMITS.maxParts - 1;
/* Аксессуары головы игры: деталь-аксессуар всегда на кости (как решает Desktop). */
const HEAD_PROPS = new Set(["p_head", "p_eyes", "p_ears"]);

/* Место аксессуара игры (шапки, очки, уши, часы, браслеты): склейка ставится только на одежду — аксессуар игры держит одну вещь
   (`clothing-combo.js`, CLOTHING_COMBO_TARGET), а окно выбора места у надетого аксессуара предлагает только аксессуары. Строки там нет. */
export function comboPlaceAllowed(slot) {
  const components = categoryById(slot)?.components || [];
  return !components.length || components.some((id) => !COMPONENTS[id]?.prop);
}

/* Та же граница по самой вещи игры: место «Аксессуары» держит и цепочку (одежда), и аксессуары игры (рот, бедро, руки) —
   цель-аксессуар (вид из таксономии или папка персонажа `…_p`) склейку не примет. */
export function comboTargetAllowed(target) {
  if (!target) return false;
  if (COMPONENTS[String(target.component || "")]?.prop) return false;
  return !/_p$/i.test(String(target.folder || ""));
}

const keyOf = (gender) => KEYS[gender === "female" ? "female" : "male"];
const finite = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const triple = (list, limit) =>
  [0, 1, 2].map((at) =>
    clamp(finite(Array.isArray(list) ? list[at] : 0, 0), limit),
  );
const text = (value, max = 120) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

/** Деталь из памяти или окна — проверенная; негодная — null. */
export function cleanPart(raw) {
  const source =
    raw?.source === "glb" ? "glb" : raw?.source === "catalog" ? "catalog" : "";
  if (!source) return null;
  const id = text(raw.id, 96);
  const file = text(raw.file, 1024);
  if (source === "catalog" && !CATALOG_ID.test(id)) return null;
  if (source === "glb" && !/\.glb$/i.test(file)) return null;
  const bone = BONE_IDS.has(raw?.bone) ? raw.bone : "head";
  /* Своя модель весов не имеет — всегда на кости (`normalizeComboPart`). */
  const mode = source === "glb" || raw?.mode === "bone" ? "bone" : "skin";
  return {
    key: text(raw.key, 40) || `${source}:${id || file}`,
    source,
    ...(source === "catalog" ? { id } : { file }),
    name: text(raw.name) || (source === "glb" ? fileName(file) : id),
    cover: text(raw.cover, 600),
    variant: LETTER.test(raw?.variant) ? raw.variant : "a",
    mode,
    bone,
    offset: triple(raw?.offset, COMBO_LIMITS.maxOffset),
    rotation: triple(raw?.rotation, COMBO_LIMITS.maxRotation),
    scale: Math.max(
      COMBO_LIMITS.minScale,
      Math.min(COMBO_LIMITS.maxScale, finite(raw?.scale, 1)),
    ),
    hidden: raw?.hidden === true,
    ...(raw?.prop && HEAD_PROPS.has(raw.prop) ? { prop: raw.prop } : {}),
  };
}

const fileName = (file) =>
  String(file || "")
    .split(/[\\/]/)
    .pop()
    .replace(/\.glb$/i, "")
    .slice(0, 120);

const readAll = (storage, gender) => {
  try {
    const raw = JSON.parse(storage?.getItem(keyOf(gender)) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
};

/** Черновик места: `{ name, parts, base }`. `base` — видна ли основа в склейке. */
export function readComboDraft(
  storage = globalThis.localStorage,
  slot,
  gender = "male",
) {
  const raw = SLOT.test(String(slot)) ? readAll(storage, gender)[slot] : null;
  const parts = (Array.isArray(raw?.parts) ? raw.parts : [])
    .map(cleanPart)
    .filter(Boolean)
    .slice(0, COMBO_EXTRA_MAX);
  return {
    name: text(raw?.name),
    parts,
    baseHidden: raw?.baseHidden === true,
  };
}

/** Записать черновик места; пустой (ни деталей, ни имени) — убрать. Возвращает записанный черновик. */
export function writeComboDraft(storage, slot, draft, gender = "male") {
  if (!SLOT.test(String(slot))) return readComboDraft(storage, slot, gender);
  const all = readAll(storage, gender);
  const parts = (draft?.parts || [])
    .map(cleanPart)
    .filter(Boolean)
    .slice(0, COMBO_EXTRA_MAX);
  const next = {
    name: text(draft?.name),
    parts,
    baseHidden: draft?.baseHidden === true,
  };
  if (!parts.length && !next.name && !next.baseHidden) delete all[slot];
  else all[slot] = next;
  try {
    storage?.setItem(keyOf(gender), JSON.stringify(all));
  } catch {
    /* память окна полна — черновик живёт до перезапуска */
  }
  return next;
}

/** Детали склейки по порядку: основа (надетая вещь каталога), затем свои. Скрытые — тоже, с `hidden`. */
export function comboRows(draft, base) {
  const rows = [];
  if (base)
    rows.push({
      ...cleanPart({
        key: "base",
        source: "catalog",
        id: base.id,
        name: base.name,
        cover: base.cover,
        variant: base.variant,
        mode: "skin",
        prop: base.prop,
      }),
      base: true,
      hidden: draft?.baseHidden === true,
    });
  /* Детали — проверенные (`cleanPart`): своя модель всегда на кости, у вещи каталога — буква варианта, у безымянной модели — имя файла. */
  for (const raw of draft?.parts || []) {
    const part = cleanPart(raw);
    if (part) rows.push({ ...part, base: false });
  }
  return rows;
}

/** Имя по умолчанию: видимые детали через « + » («А + Б»). */
export const defaultComboName = (rows) =>
  rows
    .filter((row) => !row.hidden)
    .map((row) => row.name)
    .filter(Boolean)
    .join(" + ")
    .slice(0, 120);

/**
 * Почему склейку нельзя ставить, словами-ключами словаря (окно переводит): нет места, мало деталей, нет вещи каталога. Можно — "".
 */
export function comboBlocker(rows, place) {
  const shown = rows.filter((row) => !row.hidden);
  if (shown.length < COMBO_LIMITS.minParts)
    return "Добавьте ещё вещь: склейка — от двух вещей.";
  if (!shown.some((row) => row.source === "catalog"))
    return "Нужна хотя бы одна вещь каталога.";
  if (!place?.choice?.targets?.length)
    return "Выберите, на какую вещь игры поставить склейку.";
  return "";
}

/**
 * Запрос Desktop. `packageOf(row)` → `{ manifest, baseUrl }` (пакет вещи каталога, `catalogPackageOf`). Цель — первая вещь выбора места:
 * склейка ставится на одну вещь игры.
 */
export async function comboRequest({ rows, name, place, packageOf }) {
  const shown = rows.filter((row) => !row.hidden);
  const parts = [];
  for (const row of shown) {
    const pose = {
      mode: row.mode,
      ...(row.mode === "bone" ? { bone: row.bone } : {}),
      offset: row.offset,
      rotation: row.rotation,
      scale: row.scale,
      name: row.name,
    };
    if (row.source === "glb") {
      parts.push({ source: "glb", file: row.file, ...pose });
      continue;
    }
    const pack = await packageOf(row);
    parts.push({
      source: "catalog",
      manifest: pack.manifest,
      baseUrl: pack.baseUrl,
      variant: row.variant,
      catalogModId: row.id,
      ...pose,
    });
  }
  const choice = place?.choice || {};
  return {
    target: choice.targets?.[0] || null,
    parts,
    name: text(name) || defaultComboName(rows),
    ...(typeof choice.server === "string" && choice.server
      ? { server: choice.server }
      : {}),
    ...(Array.isArray(choice.replace) && choice.replace.length
      ? { replace: choice.replace }
      : {}),
  };
}
