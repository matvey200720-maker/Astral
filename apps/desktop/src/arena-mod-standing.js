/*
 * Правка листов мода арены и состояние установок (условие приёмки 03.12.2026, «сирота»): снятие правки НЕ привязано к файлу работы. Id правки выводится из id мода (`arenaModOverlayId`),
 * версия мода держится при самой правке (метка в версии записи, `arenaModVersionTag`), поэтому по одному состоянию установок видно, чья правка и стоит ли её мод.
 * Модуль лёгкий: проверка доверия грузится по вызову, и только если правка вообще стоит.
 */

import { loadArenaModTrust } from "@modovik/install-engine";

const OVERLAY_ID = /^local-legacy-arenamod-[a-f0-9]{12}$/;
const ARENA_SET_LAYER = /^local-legacy-arenas-[a-f0-9]{12}$/;

/** Id пакета правки мода (`local-legacy-arenamod-…`). */
export const isArenaModOverlayId = (modId) => OVERLAY_ID.test(String(modId || ""));

/** Записи правок мода, что стоят в игре (`[{ modId, version, … }]`). */
export function standingOverlayItems(state, targetId) {
  return (state?.targets?.[targetId]?.installed || []).filter((item) => isArenaModOverlayId(item?.modId));
}

/** Какие из правок этих модов стоят: id правок (`arenaModOverlayId(мод)`), которые снимаются ТОЙ ЖЕ операцией, что снимает или заменяет мод. Правок нет — пусто, проверка доверия не грузится. */
export async function overlayIdsOf(state, targetId, modIds) {
  const standing = new Set(standingOverlayItems(state, targetId).map((item) => item.modId));
  if (!standing.size) return [];
  const ids = (modIds || []).map(String).filter(Boolean);
  /* Откат «арены» из библиотеки: снимается слой штатного набора (`local-legacy-arenas-…`), а правки листов мода — часть той же работы арены и уходят с ним (все стоящие: работа арены одна). */
  if (ids.some((id) => ARENA_SET_LAYER.test(id))) return [...standing].filter((id) => !ids.includes(id));
  const { arenaModOverlayId } = await loadArenaModTrust();
  return [...new Set(ids.map((modId) => arenaModOverlayId(modId)))].filter((id) => standing.has(id));
}

/** Правки без своего мода этой версии (страховка от обрыва посередине): мода нет, версия не та, сведений о версии нет, мод положен поверх правки позже неё. Только чтение состояния. */
export async function orphanOverlayIds(state, targetId) {
  if (!standingOverlayItems(state, targetId).length) return [];
  const { orphanedOverlays } = await loadArenaModTrust();
  return orphanedOverlays(state, targetId);
}
