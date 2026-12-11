/*
 * Оружие игры → группа петли (владелец, 11.12.2026: ролик под каждое оружие). Петли снимаются по группам, и предпросмотр берёт петлю той
 * группы, к которой относится оружие мода; записи нужной группы в наборе нет — запасная `rifle`.
 *
 * Группа петли — `weaponClass` записи манифеста (это `weapon.class` из `loop.json`; поле `weapon` записи — имя модели игры). Нет поля — `rifle`.
 *
 * Таблица ниже — единственное место, где имя ствола становится группой. Состав — по группам игры (`tools/data/weapon_data_v3717.json`, `Group`:
 * GROUP_PISTOL, GROUP_SMG, GROUP_RIFLE, GROUP_SHOTGUN, GROUP_SNIPER), тест `fx-loop-weapon-groups.test.js` сверяет её с этим файлом. Пулемёты
 * (GROUP_MG) своей группы не имеют и идут в `rifle`. Тяжёлое, метательное, холодное и электрошокер пулями не стреляют — группы у них нет.
 */

/** Группы в порядке вкладок. */
export const LOOP_WEAPON_GROUPS = Object.freeze(["pistol", "smg", "rifle", "shotgun", "sniper"]);

/** Запасная группа: петли без указания оружия и стволы без своих записей. */
export const DEFAULT_LOOP_WEAPON_GROUP = "rifle";

const WEAPONS_OF_GROUP = Object.freeze({
  pistol: [
    "PISTOL", "PISTOL_MK2", "COMBATPISTOL", "APPISTOL", "PISTOL50", "SNSPISTOL", "SNSPISTOL_MK2", "HEAVYPISTOL", "VINTAGEPISTOL",
    "MARKSMANPISTOL", "REVOLVER", "REVOLVER_MK2", "DOUBLEACTION", "NAVYREVOLVER", "CERAMICPISTOL", "GADGETPISTOL", "PISTOLXM3",
    "FLAREGUN", "RAYPISTOL",
  ],
  smg: ["MICROSMG", "SMG", "SMG_MK2", "ASSAULTSMG", "COMBATPDW", "MACHINEPISTOL", "MINISMG", "TECPISTOL"],
  rifle: [
    "ASSAULTRIFLE", "ASSAULTRIFLE_MK2", "CARBINERIFLE", "CARBINERIFLE_MK2", "ADVANCEDRIFLE", "SPECIALCARBINE", "SPECIALCARBINE_MK2",
    "BULLPUPRIFLE", "BULLPUPRIFLE_MK2", "COMPACTRIFLE", "MILITARYRIFLE", "HEAVYRIFLE", "TACTICALRIFLE", "BATTLERIFLE",
    /* Пулемёты игры (GROUP_MG): своих записей нет, очередь ближе всего к винтовочной. */
    "MG", "COMBATMG", "COMBATMG_MK2", "GUSENBERG", "RAYCARBINE",
  ],
  shotgun: [
    "PUMPSHOTGUN", "PUMPSHOTGUN_MK2", "SAWNOFFSHOTGUN", "ASSAULTSHOTGUN", "BULLPUPSHOTGUN", "HEAVYSHOTGUN", "DBSHOTGUN",
    "AUTOSHOTGUN", "COMBATSHOTGUN",
  ],
  sniper: ["SNIPERRIFLE", "HEAVYSNIPER", "HEAVYSNIPER_MK2", "MARKSMANRIFLE", "MARKSMANRIFLE_MK2", "PRECISIONRIFLE", "MUSKET"],
});

/** `WEAPON_…` → группа. */
export const LOOP_GROUP_OF_WEAPON = Object.freeze(
  Object.fromEntries(LOOP_WEAPON_GROUPS.flatMap((group) => WEAPONS_OF_GROUP[group].map((name) => [`WEAPON_${name}`, group]))),
);

/** Хэш имени, как у игры (joaat строчного имени), беззнаковый. */
export function weaponHash(name) {
  let hash = 0;
  const lower = String(name).toLowerCase();
  for (let i = 0; i < lower.length; i += 1) {
    hash = (hash + (lower.charCodeAt(i) & 0xff)) >>> 0;
    hash = (hash + (hash << 10)) >>> 0;
    hash = (hash ^ (hash >>> 6)) >>> 0;
  }
  hash = (hash + (hash << 3)) >>> 0;
  hash = (hash ^ (hash >>> 11)) >>> 0;
  return (hash + (hash << 15)) >>> 0;
}

let groupByHash = null;

/** Группа ствола по имени (`WEAPON_PISTOL`, регистр любой) или хэшу (число, знаковое или нет). Не стрелковое и незнакомое — `null`. */
export function weaponGroupOf(weapon) {
  if (typeof weapon === "number") {
    groupByHash ??= new Map(Object.entries(LOOP_GROUP_OF_WEAPON).map(([name, group]) => [weaponHash(name), group]));
    return groupByHash.get(weapon >>> 0) ?? null;
  }
  return LOOP_GROUP_OF_WEAPON[String(weapon || "").toUpperCase()] ?? null;
}

/** Группа записи манифеста: `weaponClass`; нет поля, пулемёт (`mg`) или без оружия — `rifle`. */
export const loopWeaponGroup = (entry) => (LOOP_WEAPON_GROUPS.includes(entry?.weaponClass) ? entry.weaponClass : DEFAULT_LOOP_WEAPON_GROUP);

/**
 * Замечание к `weapon` из `loop.json` для сборки набора: группа записи (`class`) не та, что у ствола (`model`) по таблице, — запись легла бы под чужую
 * вкладку. Годится или ствол в таблице не значится — `null`.
 */
export function loopWeaponProblem(weapon) {
  const own = weaponGroupOf(weapon?.model);
  if (!own || loopWeaponGroup({ weaponClass: weapon.class }) === own) return null;
  return `weapon.class «${weapon.class}», а ${weapon.model} — группа «${own}»`;
}

const inTabOrder = (found) => LOOP_WEAPON_GROUPS.filter((group) => found.has(group));

/**
 * Группы оружия мода по списку стволов, в порядке вкладок. Стволы не названы (мод на всё оружие или оружия не знает) — `null`; названы, но стрелковых
 * среди них нет — пустой список.
 */
export function weaponGroupsOf(weapons) {
  if (!Array.isArray(weapons) || !weapons.length) return null;
  return inTabOrder(new Set(weapons.map(weaponGroupOf)));
}

/* Эффекты попадания называют оружие не стволами, а группами правил крови (`project.impact.weaponGroups`, `BLOOD_WEAPON_GROUPS` пакета bloodfx). */
const GROUPS_OF_BLOOD_GROUP = Object.freeze({ firearms: ["pistol", "smg", "rifle"], shotgun: ["shotgun"], sniper: ["sniper"] });

/** То же по группам правил крови: ближний бой, взрывы и особое записей не имеют. Не названы — `null`. */
export function weaponGroupsOfBlood(bloodGroups) {
  if (!Array.isArray(bloodGroups) || !bloodGroups.length) return null;
  return inTabOrder(new Set(bloodGroups.flatMap((id) => GROUPS_OF_BLOOD_GROUP[id] ?? [])));
}

/**
 * Выбор по оружию среди записей одного режима (и кости). `modGroups` — группы мода (`weaponGroupsOf`, `weaponGroupsOfBlood`), `null` — любое оружие.
 *   `groups`  — вкладки: группы мода, у которых есть своя запись;
 *   `group`   — показываемая: выбранная вкладка (`wanted`), иначе `rifle`, если она среди вкладок, иначе первая; вкладок нет — запасная `rifle`;
 *   `entries` — записи этой группы; нет и запасных — все, чтобы кадр был.
 */
export function pickWeaponGroup(all, { modGroups = null, wanted = null } = {}) {
  const recorded = new Set(all.map(loopWeaponGroup));
  const groups = (modGroups ?? LOOP_WEAPON_GROUPS).filter((group) => recorded.has(group));
  let group = DEFAULT_LOOP_WEAPON_GROUP;
  if (groups.includes(wanted)) group = wanted;
  else if (groups.length && !groups.includes(DEFAULT_LOOP_WEAPON_GROUP)) group = groups[0];
  const own = all.filter((entry) => loopWeaponGroup(entry) === group);
  return { groups, group, entries: own.length ? own : all };
}
