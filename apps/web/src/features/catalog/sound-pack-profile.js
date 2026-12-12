import { burstPlanOfWeapons } from "./sound-burst.js";
import { isSoundMod, soundPackMembers, soundRow } from "./sound-packs.js";
import { modWeapons } from "./search-concepts.js";

/*
 * Паспорт звукового пака для плитки каталога (владелец 12.12.2026: «карточки звуков … сделать понятнее»): что в паке заменено, какой звук
 * на нём слушать и чем он отличается от остальных. Всё — из данных самого пака, без догадок:
 *  • что заменено — стволы частей пака (`domain.sound.weapons`), по видам ствола игры (`family`: винтовки, ПП, пистолеты…);
 *  • что слушать — один и тот же ствол у всех паков, где он есть (`REFERENCE_WEAPONS`): волны двух плиток сравнимы, а не «первый попавшийся
 *    звук у каждого»; нет такого ствола — первая часть пака со своим файлом;
 *  • чем отличается — длина звука у части (`audio[].duration`, секунды из самого файла) против середины по каталогу у того же ствола.
 *    Сравнение честное только при выборке: у ствола меньше `MIN_PEERS` других звуков в каталоге — слова «короче/дольше» не говорим.
 * Громкость и «басовитость» не считаем: пики в полоске нормированы по самому громкому месту файла, а разбирать звук каждой плитки ради
 * слова на ней значило бы читать десятки файлов на открытии раздела.
 */

/** Виды ствола в порядке заметности (так же идут значки на плитке). */
export const SOUND_FAMILIES = Object.freeze(["rifle", "smg", "pistol", "shotgun", "sniper", "machinegun", "launcher", "thrown"]);

/** Подписи видов — русские строки словаря (`tr`), здесь — только ключи. */
export const FAMILY_LABELS = Object.freeze({
  rifle: "Винтовки",
  smg: "ПП",
  pistol: "Пистолеты",
  shotgun: "Дробовики",
  sniper: "Снайперки",
  machinegun: "Пулемёты",
  launcher: "Гранатомёты",
  thrown: "Метательное",
});

/** Какой ствол слушаем на плитке, если он есть у пака: самый частый в паках звуков игрового сервера. */
export const REFERENCE_WEAPONS = Object.freeze(["WEAPON_CARBINERIFLE", "WEAPON_ASSAULTRIFLE", "WEAPON_PISTOL", "WEAPON_SMG", "WEAPON_PUMPSHOTGUN"]);

/** Сколько других звуков того же ствола нужно в каталоге, чтобы сравнивать длину. */
const MIN_PEERS = 3;
/** Во сколько раз звук длиннее или короче середины, чтобы это назвать. */
const SHORTER = 0.65;
const LONGER = 1.5;

const withUrl = (take) => typeof take?.url === "string" && take.url !== "";
const secondsOf = (part) => {
  const take = Array.isArray(part?.audio) ? part.audio.find(withUrl) : null;
  const value = Number(take?.duration);
  return Number.isFinite(value) && value > 0 ? value : 0;
};

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/* Длины звуков каталога по стволу: «ствол → секунды»; один раз на список модов. */
const norms = new WeakMap();
const normsOf = (mods) => {
  if (!Array.isArray(mods)) return new Map();
  if (norms.has(mods)) return norms.get(mods);
  const byWeapon = new Map();
  for (const mod of mods) {
    if (!isSoundMod(mod) || mod.includedModIds?.length) continue;
    const seconds = secondsOf(mod);
    if (!seconds) continue;
    for (const id of modWeapons(mod)) byWeapon.set(id, [...(byWeapon.get(id) || []), seconds]);
  }
  norms.set(mods, byWeapon);
  return byWeapon;
};

/** «short» / «long» / `null`: длина звука `seconds` у ствола `weaponId` против середины по каталогу (без самого звука). */
export function tailVersus(mods, weaponId, seconds) {
  const peers = normsOf(mods).get(weaponId);
  if (!peers || !seconds) return null;
  const others = [...peers];
  const own = others.indexOf(seconds);
  if (own >= 0) others.splice(own, 1);
  if (others.length < MIN_PEERS) return null;
  const ratio = seconds / median(others);
  if (ratio <= SHORTER) return "short";
  return ratio >= LONGER ? "long" : null;
}

const partOf = (mod) => {
  const row = soundRow(mod);
  const families = [...new Set(row.weapons.map((gun) => gun.family))];
  return { mod, row, id: mod.id, url: row.sound?.url || "", seconds: secondsOf(mod), family: families[0] || "", families, burst: burstPlanOfWeapons(row.weapons) };
};

/** Место ствола среди `REFERENCE_WEAPONS`: чем меньше, тем раньше слушаем; без такого ствола — после всех. */
export const referenceRank = (weaponIds) => {
  const found = REFERENCE_WEAPONS.findIndex((id) => weaponIds.includes(id));
  return found < 0 ? REFERENCE_WEAPONS.length : found;
};

/**
 * Паспорт пака (или одиночного звука).
 * `families` — `[{ family, count }]` (число стволов вида, без повторов); `parts` — части со своим файлом, для «отпечатка»;
 * `signature` — часть, которую слушаем на плитке (`hitId` — найденный поиском звук, он главнее); `tail` — длина её звука и сравнение.
 * Не звуковой мод — `null`.
 */
export function soundPackProfile(mod, mods, hitId = "") {
  if (!isSoundMod(mod)) return null;
  const members = soundPackMembers(mod, mods);
  const parts = (members.length ? members : [mod]).map(partOf).filter((part) => part.url);
  if (!parts.length) return null;
  const guns = new Map();
  for (const part of parts) for (const gun of part.row.weapons) guns.set(gun.id, gun);
  const families = SOUND_FAMILIES.map((family) => ({ family, count: [...guns.values()].filter((gun) => gun.family === family).length })).filter((one) => one.count > 0);
  const hit = hitId ? parts.find((part) => part.id === hitId) : null;
  const signature = hit || [...parts].sort((a, b) => referenceRank(a.row.weapons.map((gun) => gun.id)) - referenceRank(b.row.weapons.map((gun) => gun.id)))[0];
  const lead = signature.row.weapons[0] || null;
  const versus = lead ? tailVersus(mods, lead.id, signature.seconds) : null;
  return {
    parts,
    families,
    weapons: [...guns.values()],
    signature,
    tail: { seconds: signature.seconds, versus },
  };
}
