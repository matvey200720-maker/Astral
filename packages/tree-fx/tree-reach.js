/*
 * Где игра берёт файл дерева: в основных архивах или в паке.
 *
 * У части деревьев действующая копия лежит в паке `update/x64/dlcpacks/<пак>/
 * dlc.rpf` (патч-паки `patchdayNNng`, `mp2025_02`, зимние `mpchristmas*`…). Копию
 * из пака игрок и получает, поэтому правленый файл собирается из неё, а не из
 * основных архивов. Куда он потом ложится: модель — в контейнер слоя Astral,
 * описание архетипов — в свой пакет `astral_trees`
 * (`install-engine/tree-package-manifest-trust.js`). Сам пак не переписывается.
 * Запись описи — `tree-set.js`: у дерева из пака `file` вида
 * `update/x64/dlcpacks/<пак>/dlc.rpf:<вложенный архив>/<файл>`.
 */

const DLC_PLACE = /^update\/x64\/dlcpacks\/[^/]+\/dlc\.rpf:[^:]+$/i;

/**
 * Адрес файла в паке игры (`update/x64/dlcpacks/<пак>/dlc.rpf:<запись>`) или
 * пустая строка, если это не адрес в паке. Годится и для записи описи деревьев
 * (`tree.file`), и для адреса описания архетипов (`tree.ytyp`).
 */
export const dlcPlaceOf = (address) => {
  const text = typeof address === "string" ? address : "";
  return DLC_PLACE.test(text) ? text : "";
};

/** Место модели дерева в паке игры или пустая строка (модель лежит в основных архивах). */
export const treeDlcPlace = (tree) => dlcPlaceOf(tree?.file);
