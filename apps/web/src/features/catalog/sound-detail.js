import {
  FAMILY_LABELS,
  SOUND_FAMILIES,
  referenceRank,
} from "./sound-pack-profile.js";

/*
 * Открытая карточка звуков с выбором ствола (владелец 13.12.2026: «непонятно на какое оружие этот звук», выбран вид «витрина с лентой»).
 * Модуль без React: записи списка, порядок и группы по виду ствола.
 */

/** С какого числа разных стволов список делится по видам оружия. */
export const GROUP_AFTER = 10;

/** Подпись стволов, у которых вид неизвестен (звук ни за каким стволом не закреплён). */
export const OTHER_LABEL = "Другое";

const rankOf = (entry) => referenceRank(entry.weapon ? [entry.weapon.id] : []);
const byReference = (a, b) => rankOf(a) - rankOf(b);

/** Строка пака звуков (`soundWeaponRows` + `soundRowFacts`) → запись списка карточки; без файла звука записи нет. */
export function soundDetailEntry({ item, facts }) {
  if (!facts.url) return null;
  return {
    key: item.key,
    weapon: item.weapon,
    family: item.weapon?.family || "",
    name: facts.name,
    shared: facts.shared,
    picture: facts.picture,
    url: facts.url,
    length: facts.length,
    burst: facts.burst,
  };
}

/**
 * Записи списка → группы `[{ id, label, items }]` в порядке показа. Мало стволов — одна группа без подписи; больше `GROUP_AFTER` —
 * по видам ствола в порядке значков плитки (`SOUND_FAMILIES`), стволы без вида — последней. Внутри группы первым эталонный ствол
 * (тот же, что играет плитка каталога), дальше как в паке.
 */
export function soundGroups(entries) {
  const weapons = new Set(
    entries.map((entry) => entry.weapon?.id).filter(Boolean),
  );
  if (weapons.size <= GROUP_AFTER)
    return [{ id: "all", label: "", items: [...entries].sort(byReference) }];
  const familyOf = (entry) =>
    SOUND_FAMILIES.includes(entry.weapon?.family) ? entry.weapon.family : "";
  return [...SOUND_FAMILIES, ""]
    .map((family) => ({
      id: family || "other",
      label: family ? FAMILY_LABELS[family] : OTHER_LABEL,
      items: entries
        .filter((entry) => familyOf(entry) === family)
        .sort(byReference),
    }))
    .filter((group) => group.items.length > 0);
}
