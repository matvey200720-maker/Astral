/*
 * Где лежит действующее описание архетипа дерева — от этого зависит, дойдёт ли
 * правка до игры.
 *
 *  • `base` — базовые архивы `x64*.rpf`: правленое описание едет контейнером
 *    слоя Astral (общий пакет деревьев). Перекрытие метаданных из контейнера в
 *    самой игре ещё не проверено (и на RP тоже);
 *  • `update` — копия в `update.rpf` (в том числе `dlc_patch`);
 *  • `dlc` — копия в `dlc.rpf` пака из `update/x64/dlcpacks` (`patchday*`,
 *    `mp*`). Пак главнее контейнера, поэтому правленое описание едет в свой
 *    пакет `astral_trees`, который грузится позже паков
 *    (`install-engine/trees-dlc.js`, 03.12.2026); сам пак не переписывается.
 *    Адрес — как в описи:
 *    `update/x64/dlcpacks/<пак>/dlc.rpf:<вложенный архив>/<файл>`;
 *  • `update` — копия в `update.rpf`: писать её движок для деревьев не
 *    умеет, расширения у таких деревьев нет. Штатный листопад, переведённый
 *    через `entityfx.dat`, от этого не зависит.
 */

import { dlcPlaceOf } from "./tree-reach.js";

export const TREE_YTYP_PLACES = Object.freeze(["base", "update", "dlc"]);

export function treeYtypPlace(address) {
  const at = String(address || "").toLowerCase();
  if (/^x64[a-w]?\.rpf:/.test(at) || at.startsWith("common.rpf:"))
    return "base";
  if (
    at.startsWith("update:") ||
    at.startsWith("update/update.rpf:") ||
    at.startsWith("update2:")
  )
    return "update";
  return "dlc";
}

/*
 * RAGE MP (GTA 5 RP) свой пакет `astral_trees` не подключает. Для паков из списка подмен самой игры описание кладётся ещё
 * и копией архива пака в `update.rpf:dlc_patch/` (04.12.2026). Список — тот же, что в
 * `install-engine/tree-dlcpatch-names.js` (равенство держит тест).
 */
export const TREE_RP_COPY_PACKS = Object.freeze([
  "mp2023_02",
  "mp2024_01",
  "mp2025_02",
  "mpchristmas2",
  "mpchristmas2017",
  "mpchristmas2018",
  "mpchristmas3",
  "mpvinewood",
  "mpxmas_604490",
]);

/** Описание лежит в паке игры, и копии для него в `dlc_patch` нет: на GTA 5 RP свои листья не появятся. */
export function treeYtypMissesRp(address) {
  if (treeYtypPlace(address) !== "dlc") return false;
  const pack = /^update\/x64\/dlcpacks\/([^/]+)\//i.exec(String(address))?.[1];
  return !TREE_RP_COPY_PACKS.includes(String(pack || "").toLowerCase());
}

/** Доедет ли до игры правленое описание: базовое — контейнером, из пака — своим пакетом. */
export const treeYtypReachable = (address) =>
  treeYtypPlace(address) === "base" || dlcPlaceOf(address) !== "";
