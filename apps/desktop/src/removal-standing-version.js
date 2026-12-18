/*
 * Какую версию места снимать, если запись окна отстала от игры.
 *
 * Журнал игрока 18.12.2026 (1.0.40): строка «Завод» хранила id
 * `local-legacy-factory-5c1eca62b1ce`, а в игре стоял `…-b4ae8ac38076`.
 * Корзина искала только id строки, отвечала «уже не стояло» и ничего не
 * снимала, а «Применить» дальше отказывало: «набор уже стоит».
 *
 * Набор мест в игре один («Применить» заменяет прежний), поэтому id той же
 * семьи, стоящий в одиночку, — это та же работа. Два одной семьи — не
 * угадываем. Моды каталога и слои, которых в игре бывает несколько
 * (оптимизация, интерьеры серверов), сюда не входят.
 */
import {
  RECOLOR_SETS,
  recolorSetOfModId,
} from "@modovik/install-engine/recolor-manifest-trust.js";

const placeSetOf = (modId) => {
  const set = recolorSetOfModId(modId);
  return set && Object.hasOwn(RECOLOR_SETS, set) ? set : null;
};

/** `Map(id строки → id стоящей версии)` — только для строк, чьего id в игре нет. */
export function standingVersions(asked = [], installed = []) {
  const standing = new Map();
  for (const item of installed) {
    const set = placeSetOf(item);
    if (set) standing.set(set, [...(standing.get(set) || []), String(item)]);
  }
  const present = new Set([...installed].map(String));
  const found = new Map();
  for (const modId of asked) {
    if (present.has(modId)) continue;
    const same = standing.get(placeSetOf(modId)) || [];
    if (same.length === 1) found.set(modId, same[0]);
  }
  return found;
}

/** Просьба вместе со стоящими версиями, без повторов; порядок строк прежний. */
export const withStandingVersions = (asked, found) => [
  ...new Set([...asked, ...found.values()]),
];
