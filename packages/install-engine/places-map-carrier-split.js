/*
 * Что из снятого с контейнера едет носителем сетевой карты Majestic (`places-map-carrier.js`, 05.12.2026, альфа) и что окно говорит после этого. Отдельным модулем: тянет таблицы наборов
 * (`places-rp-parts.js`), а модуль носителя читает проверка манифеста движка — ему такие импорты не нужны.
 */
import { placesRpGroupOf } from "./places-rp-parts.js";
import { RECOLOR_SETS } from "./recolor-manifest-trust.js";
import { MAP_CARRIER_OUTRANKED, placesMapCarrierCarries, placesMapCarrierSet } from "./places-map-carrier.js";

/** Имена файлов набора строчными (по таблице набора, а не по сборке: двойник сетевой карты мог не меняться и в сборку не попасть). */
export const placesSetNames = (setId) => new Set([...RECOLOR_SETS[setId].files, ...RECOLOR_SETS[setId].extra].map((name) => String(name).toLowerCase()));

/**
 * Разбор снятого (`split` — ответ `placesRpSplit`): `{ carried, chosen, refused }`. `carried` — имена, что едут носителем; группа «не видно» становится «видно», если в ней есть
 * хоть один файл носителя и нет файла, который перебивает пакет старше носителя (`MAP_CARRIER_OUTRANKED`). Двойники под базовым именем, что носитель не везёт, группу не портят:
 * правку несёт их файл сетевой карты.
 */
export function placesMapCarrierSplit(setId, split) {
  if (!placesMapCarrierSet(setId)) return { carried: [], chosen: [...split.chosen], refused: split.refused.map((item) => ({ ...item })) };
  const names = placesSetNames(setId);
  const carried = split.dropped.filter((name) => placesMapCarrierCarries(name, names));
  const withCarried = new Set(carried.map((name) => placesRpGroupOf(setId, name)).filter(Boolean));
  const outranked = new Set(split.dropped.filter((name) => MAP_CARRIER_OUTRANKED.test(String(name))).map((name) => placesRpGroupOf(setId, name)).filter(Boolean));
  const seen = (id) => withCarried.has(id) && !outranked.has(id);
  return {
    carried,
    chosen: [...split.chosen, ...split.refused.map(({ id }) => id).filter(seen)],
    refused: split.refused.filter(({ id }) => !seen(id)).map((item) => ({ ...item })),
  };
}
