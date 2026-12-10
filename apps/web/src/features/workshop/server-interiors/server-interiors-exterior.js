/*
 * «Снаружи» интерьеров серверов в окне: у каких интерьеров снаружи штатное здание игры (Diamond Casino).
 * Реестр называет здание полями `exterior.kind` (`game`, `pack+game`, `pack`, `unknown`), `exterior.anchor` и `exterior.models`; координаты и список моделей читает главный
 * процесс (`apps/desktop/src/server-interiors/exterior-places.js`) по ключу `<проект>:<пак>`, окно только называет ключ. Новое казино Majestic снаружи — то же
 * здание Diamond, что у дополнения (слово владельца 27.11.2026): его ключ — в `EXTERIOR_ALIAS_KEYS`, главный процесс называет ту же запись
 * (`EXTERIOR_ALIASES`, `tests/server-interiors-scene.test.js` сверяет списки). Нет места в мире — «Снаружи» выключено.
 */

import { EXTERIOR_ALIASES } from "@modovik/climb-contract/recolor/server-interiors/exterior";

/* Правило «Снаружи» (вид здания, точка, псевдонимы) — одно на окно, главный процесс и стенд: `climb-contract/recolor/server-interiors/exterior.js`. */
export {
  exteriorWorldKeyOf,
  isGameExterior,
} from "@modovik/climb-contract/recolor/server-interiors/exterior";

export const EXTERIOR_ALIAS_KEYS = Object.freeze(Object.keys(EXTERIOR_ALIASES));

/* Вход Diamond Casino (Vinewood Park Dr, около 925; 47): у казино снаружи слова про Diamond, у остальных зданий (автомастерская Hayes, магазины) — общие. */
const DIAMOND = Object.freeze({ x: 925, y: 47 });
const DIAMOND_REACH = 250;

/** Здание снаружи — Diamond Casino: точка здания записи рядом с его входом. */
export const isDiamondExterior = (interior) => {
  const anchor = interior?.exterior?.anchor;
  if (!anchor) return false;
  return (
    Math.hypot(anchor.x - DIAMOND.x, anchor.y - DIAMOND.y) <= DIAMOND_REACH
  );
};
