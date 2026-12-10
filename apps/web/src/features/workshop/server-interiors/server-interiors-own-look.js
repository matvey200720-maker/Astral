/*
 * «Интерьеры серверов»: свой облик ОДНОЙ вещи — `entities[вещь].own = { лист: { colour?, gloss? } }` (`work.js`). Установка ставит его копией модели вещи
 * (`item-copies.js` главного процесса), поэтому на другие вещи с этими листами он не ложится. Здесь — правки слоя работы (теми же функциями, что правка
 * листов), что показать в панели и в кадре и сколько копий займут свои облики. React здесь нет.
 */

import {
  applyItemGloss,
  applyItemPage,
  applySheetFill,
  lookGroupsOf,
} from "./server-interiors-item-looks.js";
import { entityKeyOf } from "./server-interiors-keys.js";

/** Сколько разных копий моделей ставит установка на интерьер (равенство с её пределом держит тест). */
export const SERVER_INTERIORS_ITEM_COPIES = 64;

export const ownOfKey = (entities, key) => entities?.[key]?.own || {};

/** Номер вещи помещения `room` по её ключу в работе или `null`, если ключ другого помещения. */
export function numberOfKey(unit, room, key) {
  const at = key.indexOf(":");
  const number = Number(at < 0 ? key : key.slice(at + 1));
  if (!Number.isInteger(number)) return null;
  if (at < 0) return entityKeyOf(unit, room, 0) === "0" ? number : null;
  return key.slice(0, at) === room ? number : null;
}

/* Слой с новым своим обликом вещи; пустой облик и пустая запись вещи не остаются. */
function withOwn(layer, key, own) {
  const entities = { ...layer.entities };
  const { own: _own, ...rest } = entities[key] || {};
  if (Object.keys(own).length) entities[key] = { ...rest, own };
  else if (Object.keys(rest).length) entities[key] = rest;
  else delete entities[key];
  return { ...layer, entities };
}

/* Правка своего облика теми же функциями, что правят листы интерьера: им он показан как «листы». */
const onOwn = (layer, key, change) =>
  withOwn(layer, key, change({ sheets: ownOfKey(layer.entities, key) }).sheets);

/** Итог страницы вещи («Цвет», «Как в игре») для одной вещи `number` с листами `names`. */
export const applyOwnPage = (layer, { key, number, names, look }) =>
  onOwn(layer, key, (virtual) => {
    const sheetsByNumber = new Map([[number, names]]);
    return applyItemPage(virtual, {
      numbers: [number],
      look,
      sheetsByNumber,
      looks: lookGroupsOf({ sheets: virtual.sheets, sheetsByNumber }),
    });
  });

/** Страница листа вещи: цвет этого листа или снятие. */
export const applyOwnFill = (layer, { key, texture, look }) =>
  onOwn(layer, key, (virtual) => applySheetFill(virtual, { texture, look }));

/** Блеск листов одной вещи; `null` снимает. */
export const applyOwnGloss = (layer, { key, names, gloss }) =>
  onOwn(layer, key, (virtual) => applyItemGloss(virtual, { names, gloss }));

/** Группы облика для страницы вещи в режиме «только эта вещь»: по её своим листам. */
export const ownLookGroups = (own, number, names) =>
  lookGroupsOf({ sheets: own, sheetsByNumber: new Map([[number, names]]) });

/**
 * Что на листах вещей видно на деле (для «Из чего»): общие листы, а у вещи со своим обликом — они же, перекрытые им (свой цвет сменяет и общую картинку).
 */
export function effectiveLookGroups({
  sheets,
  sheetsByNumber,
  entities,
  unit,
  room,
  numberOf = (key) => numberOfKey(unit, room, key),
}) {
  const groups = lookGroupsOf({ sheets, sheetsByNumber });
  for (const [key, edit] of Object.entries(entities || {})) {
    if (!edit.own) continue;
    const number = numberOf(key);
    const names = sheetsByNumber.get(number);
    if (!names) continue;
    const merged = { ...sheets };
    for (const [name, own] of Object.entries(edit.own)) {
      const next = { ...merged[name], ...own };
      if (own.colour) {
        delete next.tone;
        delete next.picture;
        delete next.finish;
        delete next.effect;
      }
      merged[name] = next;
    }
    const at = groups.findIndex((group) => group.keys.includes(number));
    const found = ownLookGroups(merged, number, names);
    groups.splice(at < 0 ? groups.length : at, at < 0 ? 0 : 1, ...found);
  }
  return groups;
}

/** Облик вещей помещения для кадра (`entityLooks`): `{ номер: { sheets } }` или `null`, когда своего облика здесь нет. */
export function ownFrameLooks({
  entities,
  unit,
  room,
  numberOf = (key) => numberOfKey(unit, room, key),
}) {
  if (!room) return null;
  const out = {};
  for (const [key, edit] of Object.entries(entities || {})) {
    if (!edit.own || edit.hidden) continue;
    const number = numberOf(key);
    if (number !== null) out[number] = { sheets: edit.own };
  }
  return Object.keys(out).length ? out : null;
}

/** Подпись копии, что займёт свой облик вещи: одинаковые помещение, модель, цвета и блеск делят копию. */
export function ownSignature(key, edit, modelOfKey) {
  const at = key.indexOf(":");
  const values = (field) =>
    Object.entries(edit.own)
      .filter(([, sheet]) => sheet[field] !== undefined)
      .map(([name, sheet]) => [name.toLowerCase(), sheet[field]])
      .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([
    at < 0 ? "" : key.slice(0, at),
    modelOfKey?.(key) || key,
    values("colour"),
    values("gloss"),
  ]);
}

/**
 * Сколько разных копий займут свои облики — так же, как их складывает установка. `modelOfKey(ключ)` — имя модели вещи, если её помещение уже открывали;
 * неизвестная вещь считается отдельной копией (счёт может быть только больше настоящего).
 */
export function ownCopiesCount({ entities, modelOfKey }) {
  const seen = new Set();
  for (const [key, edit] of Object.entries(entities || {})) {
    if (!edit.own || edit.hidden) continue;
    seen.add(ownSignature(key, edit, modelOfKey));
  }
  return seen.size;
}
