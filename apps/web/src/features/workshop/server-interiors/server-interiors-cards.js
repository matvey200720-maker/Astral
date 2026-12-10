/*
 * «Интерьеры серверов»: карточка из нескольких записей реестра (казино Majestic, слово владельца 01.12.2026) — чистые функции без React.
 * Карточка — только показ поверх записей: одна плитка на полке, одна лента помещений в редакторе и одно «Снаружи». Записи, наборы, черновики и установка остаются
 * по записям. Что входит в карточку и в каком порядке идёт лента, говорит реестр (`card` у записи, пишет генератор `build-registry.mjs`).
 */

import { SERVER_INTERIORS } from "@modovik/climb-contract/recolor/server-interiors/registry";

/** Разделитель между записями в порядке ленты реестра. */
const BREAK = "|";

/* Одна карточка на одну главную запись: ссылки на записи и записи — те же объекты, что в реестре. */
const built = new WeakMap();

function mainOf(interior) {
  if (!interior?.card) return null;
  if (interior.card.main) return interior;
  return SERVER_INTERIORS.find((item) => item.card?.id === interior.card.id && item.card.main) || null;
}

/**
 * Карточка записи реестра: `{ id, main, records, rooms }` — главная запись, записи по порядку (главная первой) и порядок ленты (хеши и `|`).
 * Запись без карточки — `null`. У всех записей карточки ответ один и тот же объект.
 */
export function cardOf(interior) {
  const main = mainOf(interior);
  if (!main) return null;
  let card = built.get(main);
  if (!card) {
    const records = main.card.records.map((key) => SERVER_INTERIORS.find((item) => item.key === key)).filter(Boolean);
    card = Object.freeze({ id: main.card.id, main, records: Object.freeze(records), rooms: Object.freeze([...main.card.rooms]) });
    built.set(main, card);
  }
  return card;
}

/** Запись не главная в своей карточке: полка её не показывает, открывается она из ленты карточки. */
export const isCardTail = (interior) => Boolean(interior?.card && !interior.card.main);

/** Что не показано, по карточке — сумма записей; запись без карточки — её собственное (`own`). */
export function cardMissing(card, own = null) {
  if (!card) return own?.missing || null;
  const sum = { models: 0, sheets: 0, items: 0, names: [] };
  for (const record of card.records) {
    sum.models += record.missing?.models || 0;
    sum.sheets += record.missing?.sheets || 0;
    sum.items += record.missing?.items || 0;
    sum.names.push(...(record.missing?.names || []));
  }
  return sum;
}

/**
 * Пункты ленты карточки по порядку реестра: `{ hash, record, name, start }` — хеш помещения, его запись, русское имя и признак «первое после
 * разделителя» (начало новой группы). Скрытые помещения записи (`hiddenRooms`) в ленту не идут.
 */
export function cardRibbon(card) {
  if (!card) return [];
  const out = [];
  let fresh = false;
  for (const hash of card.rooms) {
    if (hash === BREAK) {
      fresh = true;
      continue;
    }
    const record = card.records.find((item) => item.roomNames?.[hash] !== undefined);
    if (!record || record.hiddenRooms?.includes(hash)) continue;
    out.push({ hash, record, name: record.roomNames[hash], start: fresh && out.length > 0 });
    fresh = false;
  }
  return out;
}
