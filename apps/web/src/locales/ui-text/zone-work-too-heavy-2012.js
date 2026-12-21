/*
 * Отказ «работа слишком тяжёлая для установки» (20.12.2026, игрок 1.0.44, «UZI PURPLE V2 Arena»): картинки работы вместе
 * тяжелее потолка вызова «подготовить пакет», и вместо английской строки транспорта человек читает, что сделать.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-work-too-heavy-2012.js`. Слова семейства `work-too-heavy` в
 * `utils/installFailure.js`.
 */
export const zoneWorkTooHeavy2012 = {
  "Работа слишком тяжёлая для установки": [
    "Робота надто важка для встановлення",
    "The work is too heavy to install",
    "Die Arbeit ist zu schwer für die Installation",
    "Praca jest zbyt ciężka do instalacji",
  ],
  "Картинки в работе вместе весят больше, чем Astral может передать за один раз. В игру ничего не записано. Уберите часть картинок или замените их меньшими по размеру (одинаковые считаются один раз) и нажмите «Повторить».":
    [
      "Зображення в роботі разом важать більше, ніж Astral може передати за один раз. У гру нічого не записано. Приберіть частину зображень або замініть їх меншими за розміром (однакові враховуються один раз) і натисніть «Повторити».",
      "The pictures in this work weigh more together than Astral can pass on in one go. Nothing was written to the game. Remove some of the pictures or replace them with smaller ones (identical pictures count once) and press “Retry”.",
      "Die Bilder in dieser Arbeit wiegen zusammen mehr, als Astral auf einmal weitergeben kann. Ins Spiel wurde nichts geschrieben. Entfernen Sie einen Teil der Bilder oder ersetzen Sie sie durch kleinere (gleiche Bilder zählen einmal) und klicken Sie auf „Wiederholen“.",
      "Obrazy w tej pracy razem ważą więcej, niż Astral może przekazać za jednym razem. Do gry nic nie zapisano. Usuń część obrazów lub zastąp je mniejszymi (identyczne liczą się raz) i kliknij „Ponów”.",
    ],
};
