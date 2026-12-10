/*
 * «Интерьеры серверов»: подпись комнаты внутри помещения в «Предметах» (29.11.2026). У паков сервера комнаты названы технически
 * (`podv_weap`, `2nd_office`, `rm_Toilet_01`): узнанная основа — словом на языке окна, остальное — «Комната N».
 * Основа узнаётся только целым куском имени (между `_`, другими знаками, цифрами и краями): `bar` не срабатывает в `barrack`, `cor` — в `megacor`.
 * Две разные узнанные основы в одном имени — двусмысленно. Сокращения, что читаются по-разному (`kor`, `cam`, `cab`, `med`), в таблицу не берутся.
 * Общий `interiorsRoomLabel` «Интерьеров Majestic» этим не меняется: переводчик зовут только интерьеры серверов.
 */

import { tr } from "../../../locales/ui.js";
import { interiorsRoomLabel } from "../majestic-interiors-editor/interiors-items.js";

/* Слово (ключ словаря) и основы имён комнат (кусок имени строчными), что его значат. */
export const ROOM_WORDS = Object.freeze([
  ["Коридор", ["cor", "corridor"]],
  ["Холл", ["lobby"]],
  ["Зал", ["hall"]],
  ["Игровой зал", ["gamingfloor"]],
  ["Зал ставок", ["bettingroom"]],
  ["Зона отдыха", ["lounge"]],
  ["Приёмная", ["reception", "recep"]],
  ["Вход", ["enter", "entrance"]],
  ["Лестница", ["stair", "stairs"]],
  ["Лифт", ["elevator", "lift"]],
  ["Туалет", ["toilet", "wc"]],
  ["Кабинет", ["office"]],
  ["Кабинет управляющего", ["manager"]],
  ["Гараж", ["garage", "garag"]],
  ["Оружейная", ["weap", "armory"]],
  ["Архив", ["archive"]],
  ["Брифинг-зал", ["breefing", "briefing"]],
  ["Переговорная", ["discuss", "meeting"]],
  ["Комната допросов", ["dopros"]],
  ["Фотокабинет", ["mugshot"]],
  ["Магазин", ["shop"]],
  ["Бар", ["bar"]],
  ["Кухня", ["kitchen"]],
  ["Столовая", ["canteen"]],
  ["Склад", ["storage", "warehouse", "sklad"]],
  ["Библиотека", ["library"]],
  ["Охрана", ["security"]],
  ["Морг", ["morgue"]],
]);

/* Кусок, что называет другую комнату при узнанной (`breefing_cab` — кабинет при зале брифинга): имя двусмысленно. */
const BLOCKERS = new Set(["cab"]);

const WORD_OF = new Map(
  ROOM_WORDS.flatMap(([word, stems]) => stems.map((stem) => [stem, word])),
);

/** Слово (русский ключ словаря) по имени комнаты или `""`: среди кусков имени узнана ровно одна разная основа. */
export function roomWordOf(name) {
  const pieces = String(name || "")
    .toLowerCase()
    .split(/[^a-zа-яё]+/);
  if (pieces.some((piece) => BLOCKERS.has(piece))) return "";
  const words = new Set(
    pieces.map((piece) => WORD_OF.get(piece)).filter(Boolean),
  );
  return words.size === 1 ? [...words][0] : "";
}

/**
 * Подпись комнаты `index` помещения; `rooms` — все комнаты сцены (`{ index, name }`): одному слову у нескольких комнат добавляется порядковый номер
 * («Коридор 1», «Коридор 2»). Вне комнат и номерные комнаты игры — как у общей подписи.
 */
export function serverRoomTitle(name, index, rooms = []) {
  const text = String(name || "");
  if (index === "" || /^limbo$/i.test(text) || /^GtaMloRoom0*\d+$/i.test(text))
    return interiorsRoomLabel(text, index);
  const word = roomWordOf(text);
  if (!word) return interiorsRoomLabel("", index);
  const same = rooms.filter((room) => roomWordOf(room?.name) === word);
  const at = same.findIndex((room) => String(room.index) === String(index));
  return same.length > 1 && at >= 0 ? `${tr(word)} ${at + 1}` : tr(word);
}
