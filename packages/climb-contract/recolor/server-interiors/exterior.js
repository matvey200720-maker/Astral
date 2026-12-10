/*
 * «Снаружи» интерьеров серверов — одно правило на окно (`server-interiors-exterior.js`), главный процесс (`exterior-places.js`) и стенд (`walk.mjs`).
 * Решение ведущей 04.12.2026 (Сэнди-Шорс): копий правила было три, и стенд со своей ошибался.
 *
 * Место в мире у записи реестра есть, если вид здания — из мира (`game`, `pack+game`, `pack`, `unknown`) и у записи есть точка здания `exterior.anchor`
 * (ТЗ владельца 03.12.2026, п. Д: «настоящий мир под чёрным куполом»). «Не определён» с точкой — круг мира у точки с подменами сервера, только для вида.
 * `shells` (корпуса под картой) и запись без точки (Bahama) — без «Снаружи». Здание игры (`game`, `pack+game` со списком моделей) — его модели
 * выбираются и красятся.
 */

/** Виды здания, у которых «Снаружи» есть. */
export const EXTERIOR_WORLD_KINDS = Object.freeze([
  "game",
  "pack+game",
  "pack",
  "unknown",
]);
/** Виды здания игры: его модели — свои части «Снаружи». */
export const EXTERIOR_GAME_KINDS = Object.freeze(["game", "pack+game"]);

/**
 * Псевдонимы мест: ключ места интерьера → ключ записи, чьё здание показывается (слово владельца 27.11.2026: новое казино Majestic снаружи — Diamond
 * дополнения). Окно называет ключ самого интерьера, главный процесс показывает здание записи-цели.
 */
export const EXTERIOR_ALIASES = Object.freeze({});

/** Ключ места записи: `<проект>:<пак>`. */
export const exteriorPlaceKey = (interior) =>
  `${interior?.project}:${interior?.pack}`;

/** Есть ли у записи место в мире: вид здания из мира и точка здания. */
export const hasExteriorPlace = (interior) => {
  const exterior = interior?.exterior;
  return (
    EXTERIOR_WORLD_KINDS.includes(exterior?.kind) && Boolean(exterior?.anchor)
  );
};

/** Здание снаружи — штатное игры: вид игры, точка и список моделей. */
export const isGameExterior = (interior) => {
  const exterior = interior?.exterior;
  return (
    EXTERIOR_GAME_KINDS.includes(exterior?.kind) &&
    Boolean(exterior?.anchor && exterior?.models?.length)
  );
};

/** Ключ места записи или пустая строка, если места в мире у неё нет. Псевдоним — всегда свой ключ: место дают записи-цели. */
export const exteriorWorldKeyOf = (interior) => {
  const key = exteriorPlaceKey(interior);
  if (Object.hasOwn(EXTERIOR_ALIASES, key)) return key;
  return hasExteriorPlace(interior) ? key : "";
};
