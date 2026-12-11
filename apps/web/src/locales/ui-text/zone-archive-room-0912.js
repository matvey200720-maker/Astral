/*
 * Отказ «архив игры заполнен» с числами (09.12.2026, Б3 к 1.0.31; `update-room.js: roomMark`, `utils/installFailure.js: refineArchiveFull`): что не влезло,
 * сколько свободно и что занимает больше всего. Русская строка → [uk, en, de, pl]; французский — `fr/zone-archive-room-0912.js`.
 */

export const zoneArchiveRoom0912 = {
  "Не влезло: {need} МБ, свободно {free} МБ (архив занят на {archive} из {limit} МБ).":
    [
      "Не влізло: {need} МБ, вільно {free} МБ (архів зайнятий на {archive} з {limit} МБ).",
      "Doesn’t fit: {need} MB needed, {free} MB free (archive {archive} of {limit} MB used).",
      "Passt nicht: {need} MB nötig, {free} MB frei (Archiv zu {archive} von {limit} MB belegt).",
      "Nie mieści się: potrzeba {need} MB, wolne {free} MB (archiwum zajęte w {archive} z {limit} MB).",
    ],
  "Свободно {free} МБ из {limit} МБ (архив занят на {archive} МБ).": [
    "Вільно {free} МБ з {limit} МБ (архів зайнятий на {archive} МБ).",
    "{free} MB free of {limit} MB (archive {archive} MB used).",
    "{free} MB frei von {limit} MB (Archiv zu {archive} MB belegt).",
    "Wolne {free} MB z {limit} MB (archiwum zajęte w {archive} MB).",
  ],
  "Больше всего места занимают: {top}.": [
    "Найбільше місця займають: {top}.",
    "Taking the most space: {top}.",
    "Am meisten Platz belegen: {top}.",
    "Najwięcej miejsca zajmują: {top}.",
  ],
};
