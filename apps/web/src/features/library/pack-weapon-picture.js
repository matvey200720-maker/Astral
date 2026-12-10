import { modPicture } from "./mod-picture.js";

/*
 * Кадр ствола из пака в «Библиотеке» (владелец, 10.12.2026: «вместо скина серая заглушка»).
 *
 * Ствол из пака ставит студия ствола (`pack-skin.js`): запись помнит пак «Моих паков» (`packId`), вариант и модель, но не мод каталога, из
 * которого пак взят (`takeCatalogWeapon`). Каталог рисует ствол обложкой его мода (`modPicture`) — библиотеке нужна та же. Поэтому:
 *   • при «Взять в Мои паки» окно запоминает «пак → мод каталога» (`rememberPackCatalog`, ключ ниже);
 *   • у паков, взятых раньше, связь узнаётся у Desktop: имя пака — это имя мода каталога (папка пака названа им), по нему мод находится
 *     и запоминается (`learnPackCatalog`); второй раз — без обмена.
 * Модуль без React и без моста: его читает стартовый кусок окна (полка библиотеки), мост приносит тот, кто зовёт `learnPackCatalog`.
 */

export const PACK_CATALOG_KEY = "astral.gun.pack-catalog.v1";
/* Помнить не больше стольких паков: давние уходят первыми. */
const KEEP = 400;

const text = (value) => (typeof value === "string" ? value.trim() : "");

function readTable(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(PACK_CATALOG_KEY) || "null");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** Пак → id мода каталога, из которого он взят. */
export const readPackCatalog = (storage = globalThis.localStorage) =>
  readTable(storage);

/** Запомнить, из какого мода каталога взят пак «Моих паков». */
export function rememberPackCatalog(
  packId,
  modId,
  storage = globalThis.localStorage,
) {
  const pack = text(packId);
  const mod = text(modId);
  if (!pack || !mod) return;
  const table = readTable(storage);
  if (table[pack] === mod) return;
  delete table[pack];
  const kept = Object.entries(table).slice(-(KEEP - 1));
  try {
    storage?.setItem(
      PACK_CATALOG_KEY,
      JSON.stringify(Object.fromEntries([...kept, [pack, mod]])),
    );
  } catch {
    /* хранилища нет — кадр найдётся по имени пака в следующий раз */
  }
}

/** Пак записи ствола: поле записи или ключ `pack:<пак>:<вариант>:<модель>`. */
export function packIdOf(item) {
  const own = text(item?.packId);
  if (own) return own;
  const [head, packId] = text(item?.key).split(":");
  return head === "pack" ? text(packId) : "";
}

/** Мод каталога, из которого взят пак, или `null`. */
export function packCatalogMod(
  packId,
  mods = [],
  table = readTable(globalThis.localStorage),
) {
  const modId = text(table?.[packId]);
  return modId ? mods.find((mod) => mod?.id === modId) || null : null;
}

/** Обложка ствола из пака, как в каталоге, или пусто. */
export function packWeaponPicture(packId, mods = [], table) {
  const mod = packCatalogMod(packId, mods, table);
  return mod ? modPicture(mod) : "";
}

/* Имя без знаков, регистра и хвоста «(ствол)», который студия дописывает донору (`donorTake`). */
const nameKey = (value) =>
  text(value)
    .replace(/\s*\([^()]*\)\s*$/u, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Паки, взятые до запоминания: Desktop называет пак именем мода каталога, по нему мод и находится. Возвращает, узнали ли что-то новое.
 * @param {string[]} packIds паки записей без связи
 * @param {object[]} mods каталог
 * @param {{ list: () => Promise<object[]>, storage?: Storage }} deps `list` — «Мои паки» Desktop (`listPacks`)
 */
export async function learnPackCatalog(
  packIds,
  mods,
  { list, storage = globalThis.localStorage } = {},
) {
  const wanted = [...new Set(packIds.filter(Boolean))].filter(
    (id) => !readTable(storage)[id],
  );
  if (!wanted.length || !list || !mods?.length) return false;
  const packs = (await list()) || [];
  const byName = new Map();
  for (const mod of mods) {
    if (
      !mod?.id ||
      !(mod.domain?.weapon || mod.catalogSection === "gunpacks") ||
      !modPicture(mod)
    )
      continue;
    const key = nameKey(mod.name);
    if (key && !byName.has(key)) byName.set(key, mod);
  }
  let learned = false;
  for (const id of wanted) {
    const pack = packs.find((item) => item?.id === id);
    const mod = pack ? byName.get(nameKey(pack.name)) : null;
    if (!mod) continue;
    rememberPackCatalog(id, mod.id, storage);
    learned = true;
  }
  return learned;
}
