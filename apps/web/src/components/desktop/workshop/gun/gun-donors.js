/*
 * «Выбрать из другого ганпака» (слово владельца 07.12.2026): модель любого ствола любого ганпака каталога — на выбранный ствол мастерской.
 *
 * Пак каталога — мод с составом (`includedModIds`, `isGunpackPack`), у каждого ствола пака — свой мод с готовой моделью (`mod.model`, GLB со скином автора) и
 * моделью игры (`domain.weapon.model`). Ствол другого вида (пулемёт на карабин) — «донор»: в «Моделях» он стоит рядом с моделями «Из каталога» этого ствола
 * (`weaponCatalogModels`, тот же вид записи и тот же путь в игру — «Взять в «Мои паки»», только под именем целевого ствола).
 *
 * Выбранные доноры ствол помнит (`astral.gun.donors.v1`, «полка → id модов, свежий первым»): плитка не пропадает из «Моделей» после выхода из мастерской,
 * а черновик, открытый на доноре, находит его модель.
 */

import {
  identifyWeaponModel,
  studioSlotOf,
  weaponByModel,
  weaponByShelf,
} from "@modovik/rpf-inspector/weapon-identity";
import { weaponAttachPoints } from "@modovik/rpf-inspector/weapon-attachments";
import { isGunpackPack } from "../../../../features/library/gunpack-state.js";
import { workshopOrder } from "../../../../features/catalog/recommend.js";
import { tr } from "../../../../locales/ui.js";
import { gunSlotInfo } from "./gun-models.js";

export const DONORS_KEY = "astral.gun.donors.v1";
/* Пак «Моих паков», взятый донором под ствол (`takeCatalogWeapon` с `as`): id пака → модель донора. Файлы пака названы уже по цели, а рукоять — донора. */
export const DONOR_PACKS_KEY = "astral.gun.donor-packs.v1";
const KEEP_PACKS = 64;
const KEEP_PER_SLOT = 12;
const NAME_SEPARATOR = " · ";
const TRAILING_NICKNAME = /\s*\(«[^»]*»\)\s*$/;

const fold = (text) =>
  String(text ?? "")
    .toLocaleLowerCase("ru")
    .replaceAll("ё", "е");
const hasModel = (mod) => typeof mod?.model === "string" && mod.model !== "";

/** Модель игры ствола-мода (`w_mg_combatmg`), если это ствол, а не обвес и не пак. */
export function donorWeaponModel(mod) {
  const model = mod?.domain?.weapon?.model;
  if (typeof model !== "string" || !model || mod?.domain?.weapon?.pack)
    return "";
  return identifyWeaponModel(model).kind === "attachment" ? "" : model;
}

/** Ствол пака, годный в доноры: у него есть готовая модель и модель игры. */
export const isDonorGun = (mod) =>
  hasModel(mod) && Boolean(donorWeaponModel(mod));

/**
 * Вид оружия по модели игры — на языке окна: подпись полки мастерской («Пулемёт»), у ствола без полки — из таблицы игры, у чужой модели — имя мода до « · ».
 * Подпись полки — русская строка словаря (`tr`), как у названия ствола в шапке мастерской.
 */
export function weaponKindName(model, mod = null) {
  const known =
    weaponByModel(model) || identifyWeaponModel(model).weapon || null;
  if (known) {
    const label = gunSlotInfo(studioSlotOf(known))?.labels?.ru || known.name;
    return tr(label);
  }
  const [head] = String(mod?.name || model).split(NAME_SEPARATOR);
  return head.replace(TRAILING_NICKNAME, "").trim() || String(model);
}

/** Ближний бой или метательное (бита, нож, граната), а не огнестрел. */
export function isCloseCombat(model) {
  const known =
    weaponByModel(model) || identifyWeaponModel(model).weapon || null;
  return CLOSE_FAMILIES.has(known?.family);
}

/**
 * Стволы пака для цели `slotId` двумя группами (07.12.2026, ведущая: «огнестрел — первым, ближний бой и метательное — в конце, отдельной группой»):
 * `own` — того же рода, что цель (к карабину — огнестрел), `other` — другого, в конце сетки под своим заголовком. Внутри группы — порядок пака.
 * `otherClose` — в другой группе ближний бой и метательное (у огнестрельной цели), а не огнестрел (у биты, ножа, гранаты).
 * Выбрать можно и другую группу: проба игры 07.12.2026 — у всех моделей ближнего боя и метательного есть кость рукояти `Gun_GripR` (кроме бутылки
 * `w_me_bottle`), «В руках» и в игре их держат за рукоять, как штатные. Огнестрельной цели у них нет кости дула (`Gun_Muzzle`): выстрел пойдёт из начала модели.
 */
export function donorGunGroups(pack, slotId) {
  const targetClose = isCloseCombat(weaponByShelf(slotId)?.model || "");
  const own = [];
  const other = [];
  for (const gun of pack?.guns || [])
    (gun.close === targetClose ? own : other).push(gun);
  return { own, other, otherClose: !targetClose };
}

/** Полка мастерской этого вида (`carbine-rifle`) — по ней видно, «свой» ли это вид у выбранного ствола. */
export function donorShelf(model) {
  const known =
    weaponByModel(model) || identifyWeaponModel(model).weapon || null;
  return known ? studioSlotOf(known) : "";
}

const packCache = new WeakMap();

/**
 * Ганпаки каталога с их стволами — для выбора донора в «Моделях». Порядок — как у мастерской (`workshopOrder`: меньше риска, популярнее, свежее), паки без годных стволов не идут.
 * @param {object[]} items моды раздела «Ганпаки» (то же, что приходит студии в `catalogItems`)
 * @returns {{ id: string, name: string, cover: string, mod: object, guns: { id: string, mod: object, model: string, cover: string, close: boolean }[] }[]}
 */
export function catalogDonorPacks(items = []) {
  if (!Array.isArray(items)) return [];
  const cached = packCache.get(items);
  if (cached) return cached;
  const byId = new Map(items.map((mod) => [mod.id, mod]));
  const packs = [];
  for (const pack of workshopOrder(items.filter(isGunpackPack))) {
    const guns = [];
    const seen = new Set();
    for (const id of pack.includedModIds || []) {
      const mod = byId.get(id);
      if (!isDonorGun(mod) || seen.has(mod.id)) continue;
      seen.add(mod.id);
      const model = donorWeaponModel(mod);
      guns.push({
        id: mod.id,
        mod,
        model,
        cover: mod.cover || mod.image || "",
        close: isCloseCombat(model),
      });
    }
    if (!guns.length) continue;
    packs.push({
      id: pack.id,
      name: String(pack.name || pack.id),
      cover: pack.cover || pack.image || guns[0].cover,
      mod: pack,
      guns,
    });
  }
  packCache.set(items, packs);
  return packs;
}

/** Паки по запросу: слова ищутся в названии пака и в именах его стволов (вид оружия на языке окна тоже). */
export function searchDonorPacks(packs, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return packs;
  return packs.filter((pack) => {
    const text = fold(
      [
        pack.name,
        ...pack.guns.map(
          (gun) => `${gun.mod.name} ${weaponKindName(gun.model, gun.mod)}`,
        ),
      ].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}

/** Поиск внутри пака — по названию ствола и виду оружия («карабин», «Томпсон»). */
export function searchDonorGuns(guns, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return guns;
  return guns.filter((gun) => {
    const text = fold(`${gun.mod.name} ${weaponKindName(gun.model, gun.mod)}`);
    return words.every((word) => text.includes(word));
  });
}

/*
 * Откуда брать паки и доноров. Каталог студии (`catalogItems`) зависит от входа: с главной и из «Моих работ» он пуст, с полки — моды раздела. Доноры же — стволы
 * любых паков, поэтому выбору донора и записям доноров нужен весь раздел «Ганпаки» (`all`, у `WeaponWorkshop` — `catalogOf`), прочитанный при надобности:
 * каталог мог догрузиться уже после того, как студия открылась.
 */

/** Каталог выбора донора: моды этого входа и весь раздел «Ганпаки», без повторов по id. */
export function donorPickerItems(items = [], all = []) {
  if (!Array.isArray(all) || !all.length) return items;
  if (!items.length) return all;
  const known = new Set(items.map((mod) => mod.id));
  const extra = all.filter((mod) => mod && !known.has(mod.id));
  return extra.length ? [...items, ...extra] : items;
}

/**
 * Моды выбранных доноров, которых нет в каталоге этого входа: их записи — из всего раздела. Нечего добавить — `NO_MODS`, тот же пустой список.
 * @param {string[]} picks id доноров ствола
 * @param {object[] | Set<string>} items каталог входа или готовый набор его id
 * @param {object[]} all весь раздел «Ганпаки»
 */
export function missingDonorMods(picks = [], items = [], all = []) {
  if (!picks.length || !Array.isArray(all) || !all.length) return NO_MODS;
  const known =
    items instanceof Set ? items : new Set(items.map((mod) => mod.id));
  const wanted = new Set(picks.filter((id) => !known.has(id)));
  if (!wanted.size) return NO_MODS;
  const found = all.filter((mod) => mod && wanted.has(mod.id));
  return found.length ? found : NO_MODS;
}

/** Пак, в который входит мод (для «вернуться к паку» у уже выбранного донора). */
export function packOfGun(packs, modId) {
  return (
    packs.find((pack) => pack.guns.some((gun) => gun.id === modId)) || null
  );
}

// ---------------------------------------------------------------- память выбора

function readTable(storage) {
  try {
    const table = JSON.parse(storage?.getItem(DONORS_KEY) || "null");
    return table && typeof table === "object" && !Array.isArray(table)
      ? table
      : {};
  } catch {
    return {};
  }
}

/** Все выбранные доноры: «полка → id модов, свежий первым». */
export function readDonorTable(storage = globalThis.localStorage) {
  const table = readTable(storage);
  const out = {};
  for (const [slot, list] of Object.entries(table))
    if (Array.isArray(list))
      out[slot] = list.filter((id) => typeof id === "string" && id);
  return out;
}

/** Доноры, выбранные на ствол: id модов, свежий первым. */
export function readDonorPicks(slotId, storage = globalThis.localStorage) {
  return readDonorTable(storage)[slotId] || NO_DONORS;
}

/** Запомнить выбор: мод встаёт первым, повтор не дублируется, на ствол — не больше `KEEP_PER_SLOT`. */
export function rememberDonorPick(
  slotId,
  modId,
  storage = globalThis.localStorage,
) {
  if (!slotId || !modId) return readDonorPicks(slotId, storage);
  const table = readTable(storage);
  const list = [
    modId,
    ...readDonorPicks(slotId, storage).filter((id) => id !== modId),
  ].slice(0, KEEP_PER_SLOT);
  table[slotId] = list;
  try {
    storage?.setItem(DONORS_KEY, JSON.stringify(table));
  } catch {
    /* хранилища нет — выбор живёт до закрытия окна */
  }
  return list;
}

/** Убрать донора со ствола (плитка «Убрать из списка»). */
export function forgetDonorPick(
  slotId,
  modId,
  storage = globalThis.localStorage,
) {
  const table = readTable(storage);
  const list = readDonorPicks(slotId, storage).filter((id) => id !== modId);
  if (list.length) table[slotId] = list;
  else delete table[slotId];
  try {
    storage?.setItem(DONORS_KEY, JSON.stringify(table));
  } catch {
    /* хранилища нет */
  }
  return list;
}

// ---------------------------------------------------------------- донор на стволе

function readPacks(storage) {
  try {
    const table = JSON.parse(storage?.getItem(DONOR_PACKS_KEY) || "null");
    return table && typeof table === "object" && !Array.isArray(table)
      ? table
      : {};
  } catch {
    return {};
  }
}

/** Запомнить: пак `packId` «Моих паков» — донор `model` (после «Взять в «Мои паки»» под другой ствол). */
export function rememberDonorPack(
  packId,
  model,
  storage = globalThis.localStorage,
) {
  if (!packId || !model) return;
  const table = readPacks(storage);
  delete table[packId];
  const kept = Object.entries(table).slice(-(KEEP_PACKS - 1));
  try {
    storage?.setItem(
      DONOR_PACKS_KEY,
      JSON.stringify(Object.fromEntries([...kept, [packId, model]])),
    );
  } catch {
    /* хранилища нет — рукоять у пака будет ствола полки */
  }
}

/**
 * Модель игры донора, что стоит на стволе `slotId`, или пусто — модель этого же ствола.
 *  • «Из каталога»: ствол другого вида, выбранный в «Выбрать из другого ганпака» (он в `picks` полки, а его модель — не модель полки);
 *  • «Мои паки»: пак, взятый донором (`rememberDonorPack`).
 * По ней «В руках» держит модель за рукоять донора, «Обвесы» прячут места, которых у донора нет, а «Применить» берёт пак под этот ствол.
 */
export function donorModelOf(
  model,
  slotId,
  picks = null,
  storage = globalThis.localStorage,
) {
  if (!model || !slotId) return "";
  if (model.source === "gunpack") return readPacks(storage)[model.packId] || "";
  if (model.source !== "catalog" || !model.weaponId) return "";
  const own = weaponByShelf(slotId)?.model || "";
  if (!own || model.weaponId === own) return "";
  return (picks || readDonorPicks(slotId, storage)).includes(model.key)
    ? model.weaponId
    : "";
}

/**
 * Кости обвесов донора (строчными, без `_`): места, где у его скелета точно есть кость, — по таблице игры его собственных обвесов. Мод может нести кости и сверх
 * этого, но наверняка о них не знает никто: обвес цели на такое место окно не предлагает, чтобы он не повис в воздухе.
 */
export function donorBones(model) {
  const bones = new Set();
  for (const point of weaponAttachPoints(model))
    bones.add(String(point.bone).toLowerCase().replaceAll("_", ""));
  return bones;
}

/** Есть ли у донора кость `bone` (`WAPScop_2` и `wapscop2` — одна кость). */
export const donorHasBone = (bones, bone) =>
  bones.has(String(bone).toLowerCase().replaceAll("_", ""));

const CLOSE_FAMILIES = new Set(["melee", "thrown"]);
const NO_DONORS = Object.freeze([]);
const NO_MODS = Object.freeze([]);
export { NO_DONORS, NO_MODS };
