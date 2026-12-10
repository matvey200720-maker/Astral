/*
 * «Интерьеры серверов»: «Снаружи» у карточки из нескольких записей одно (казино Majestic: у обеих записей одно и то же здание Diamond, слово владельца 01.12.2026) —
 * чистые функции без React. Правки здания лежат у главной записи. Старые правки «Снаружи» остальных записей показываются под правками главной и переносятся к главной
 * при первой правке: иначе два контейнера записали бы один файл здания с разным содержимым (`clash` установки).
 */

const EMPTY = Object.freeze({ entities: Object.freeze({}), sheets: Object.freeze({}) });

/** «Снаружи» карточки для показа: правки остальных записей лежат под правками главной (по одному листу или вещи главная главнее). */
export function cardExterior(main, others = []) {
  const list = (others || []).filter(Boolean);
  if (!list.length) return main;
  return {
    entities: Object.assign({}, ...list.map((one) => one.entities), main?.entities),
    sheets: Object.assign({}, ...list.map((one) => one.sheets), main?.sheets),
  };
}

/**
 * Правка «Снаружи» карточки: `update` получает «Снаружи» карточки целиком (`cardExterior`) и возвращает новое; результат ложится к главной записи, а у остальных «Снаружи»
 * очищается — перенос при первой правке. `interiors` — работа набора (ключ записи → правки), возвращается новая; чужие и внутренние правки не меняются,
 * записи, которых в работе нет, не заводятся.
 */
export function editCardExterior(interiors, mainKey, otherKeys, update) {
  const others = otherKeys.filter((key) => interiors[key]);
  const merged = cardExterior(interiors[mainKey]?.exterior || EMPTY, others.map((key) => interiors[key].exterior));
  const next = { ...interiors, [mainKey]: { ...(interiors[mainKey] || {}), exterior: update(merged) } };
  for (const key of others) next[key] = { ...interiors[key], exterior: { entities: {}, sheets: {} } };
  return next;
}
