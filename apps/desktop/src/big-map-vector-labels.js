/*
 * Слои «Большой карты» редукса (путь А, 15.12.2026, слово лида 1).
 *
 * Карта паузы в игре — два слоя: растр `minimap[_sea]_<ряд>_<колонка>.ytd` и вектор `minimap.rpf` (`minimap_X_Y.ydd`), вектор сверху со своей непрозрачностью.
 * С 14.12 печь ВЫБИРАЛА один слой (подписи — светлые треугольники вектора, заливка зон в км², доля цветных точек растра, пороги 20 000 / 8 км² / 1 %).
 * Кадры сюжета GTA V 15.12 с модами авторов показали, что выбор не нужен: у VODITELPOGUBAM зоны залиты в растре, а тёмная суша вектора их закрывает — игрок
 * видит одни тонкие границы зон, а обложка «растр» рисовала залитые зоны; у MAKESIZEGREATAGAIN v1 и 0-38 зоны видны. Теперь кадр собирается как в игре:
 * растр снизу, вектор сверху (`part-covers.js: layeredRoute`, `@modovik/vector-map: mapOverlayVector`). Здесь осталась строка журнала печи.
 */

import * as vectorMap from "@modovik/vector-map";

/** Ступени `mapzoomdata.meta` автора (байты файла) → `[{ tiles: [x, y] }, …]`; пустой или битый файл — `[]`. */
export const authorZoomLevels = (bytes) => (bytes?.length ? vectorMap.parseMapZoomMeta(new TextDecoder().decode(bytes)) : []);

/* Ступени карты паузы у автора: `0:44×44 1:44×44 2:9×4` (vTiles — сколько векторных плиток игра кладёт поверх растра). */
const tilesOf = (levels) =>
  (levels || [])
    .slice(0, 3)
    .map((level, at) => `${at}:${level?.tiles?.[0] ?? "?"}×${level?.tiles?.[1] ?? "?"}`)
    .join(" ");

/** Строка журнала печи о слоях «Большой карты» с растром и вектором: оба, вектор сверху; `vTiles` — из `mapzoomdata.meta` автора, если он лежит в части. */
export function layersNote(levels) {
  const zoom = tilesOf(levels);
  return `слои как в игре: растр снизу, вектор сверху${zoom ? `; vTiles автора ${zoom}` : ""}`;
}
