/*
 * Копии вложенных архивов паков с новым описанием деревьев — `update/update.rpf:dlc_patch/<пак>/<архив>` (04.12.2026).
 *
 * Свой пакет `astral_trees` (`trees-dlc.js`) RAGE MP (GTA 5 RP) не подключает, а `dlc_patch` внутри update.rpf — это то,
 * чем сама игра заменяет файлы паков, и читает она его без своих пакетов. Игра накладывает `dlc_patch/<пак>/` только на
 * паки из своего списка подмен (`common/data/extratitleupdatedata.meta`), поэтому здесь только паки, что в нём есть:
 * строк в этот список Astral не пишет. Копия — весь вложенный архив пака с одним заменённым описанием; собирает её
 * приложение из пака самого игрока (`apps/desktop/src/tree-dlcpatch.js`).
 */

import { TREE_DLC_ENTRIES } from "./tree-dlc-names.js";

/** Паки из списка подмен игры (проверено чтением живой игры). Остальные паки таблицы описаний сюда не входят. */
export const TREE_DLCPATCH_PACKS = Object.freeze([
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

/** `{ name, pack, archive, ytyp, entry }`: имя файла копии в пакете, вложенный архив пака, описание в нём, место в update.rpf. */
export const TREE_DLCPATCH_COPIES = Object.freeze(
  TREE_DLCPATCH_PACKS.flatMap((pack) =>
    TREE_DLC_ENTRIES[pack].map((place) => {
      const at = place.lastIndexOf("/");
      const archive = place.slice(0, at);
      return Object.freeze({
        name: archive.slice(archive.lastIndexOf("/") + 1),
        pack,
        archive,
        ytyp: place.slice(at + 1),
        entry: `dlc_patch/${pack}/${archive}`,
      });
    }),
  ),
);

const BY_NAME = new Map(TREE_DLCPATCH_COPIES.map((copy) => [copy.name, copy]));
const PACK_ADDRESS =
  /^update\/x64\/dlcpacks\/([^/]+)\/dlc\.rpf:(.+\.rpf)\/([^/]+\.ytyp)$/i;

/** Копия по имени файла пакета деревьев или `null`. */
export const treeDlcPatchCopy = (name) => BY_NAME.get(String(name)) || null;

/** Копия для адреса описания из описи деревьев (`…/dlc.rpf:<архив>/<описание>`) или `null`: пак не в списке подмен. */
export function treeDlcPatchFor(address) {
  const found = PACK_ADDRESS.exec(String(address || ""));
  if (!found) return null;
  const [, pack, archive, ytyp] = found.map((part) => part.toLowerCase());
  return (
    TREE_DLCPATCH_COPIES.find(
      (copy) =>
        copy.pack === pack && copy.archive === archive && copy.ytyp === ytyp,
    ) || null
  );
}
