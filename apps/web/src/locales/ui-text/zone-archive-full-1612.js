/*
 * Отказ «архив игры заполнен» с точной нехваткой и выходом (16.12.2026, разбор игрока: update.rpf вышел за предел 4096 МБ, а окно говорило «не влезло 1882 МБ,
 * свободно 2497 МБ»; `update-room.js: roomMark`, `utils/installFailure.js: parseRoomMark`, `features/downloads/ArchiveFullHelp.jsx`).
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-archive-full-1612.js`. «Сбросить GTA до стандартной» — то же имя, что на кнопке
 * «Настройки → Игра» (`stockResetCopyFor(язык).title`): равенство держит тест.
 */

export const zoneArchiveFull1612 = {
  "Не хватает {short} МБ: после установки архив игры занял бы {build} МБ при пределе {limit} МБ.":
    [
      "Не вистачає {short} МБ: після встановлення архів гри займав би {build} МБ при межі {limit} МБ.",
      "{short} MB short: after the install the game archive would take {build} MB against a limit of {limit} MB.",
      "Es fehlen {short} MB: Nach der Installation würde das Spielarchiv {build} MB belegen, bei einer Grenze von {limit} MB.",
      "Brakuje {short} MB: po instalacji archiwum gry zajęłoby {build} MB przy limicie {limit} MB.",
    ],
  "В основе архива около {dead} МБ мёртвых данных от чужой сборки игры: сначала Настройки → Игра → {reset}, места станет достаточно.":
    [
      "В основі архіву близько {dead} МБ мертвих даних від чужої збірки гри: спершу Налаштування → Гра → {reset}, місця стане досить.",
      "The archive base holds about {dead} MB of dead data from another game build: first go to Settings → Game → {reset}, and there will be enough room.",
      "In der Basis des Archivs stecken etwa {dead} MB tote Daten aus einem fremden Spiel-Build: Gehen Sie zuerst zu Einstellungen → Spiel → {reset}, dann reicht der Platz.",
      "W bazie archiwum jest około {dead} MB martwych danych z cudzego buildu gry: najpierw Ustawienia → Gra → {reset}, wtedy miejsca wystarczy.",
    ],
  "В основе архива около {dead} МБ мёртвых данных от чужой сборки игры: часть места вернёт Настройки → Игра → {reset}.":
    [
      "В основі архіву близько {dead} МБ мертвих даних від чужої збірки гри: частину місця поверне Налаштування → Гра → {reset}.",
      "The archive base holds about {dead} MB of dead data from another game build: Settings → Game → {reset} will win back part of the room.",
      "In der Basis des Archivs stecken etwa {dead} MB tote Daten aus einem fremden Spiel-Build: Einstellungen → Spiel → {reset} gibt einen Teil des Platzes zurück.",
      "W bazie archiwum jest około {dead} MB martwych danych z cudzego buildu gry: część miejsca zwróci Ustawienia → Gra → {reset}.",
    ],
  "Сбросить GTA до стандартной": [
    "Скинути GTA до стандартної",
    "Reset GTA to stock",
    "GTA auf Standard zurücksetzen",
    "Przywróć standardowe GTA",
  ],
  "В игру ничего не записано.": [
    "У гру нічого не записано.",
    "Nothing was written to the game.",
    "Ins Spiel wurde nichts geschrieben.",
    "Do gry nic nie zapisano.",
  ],
  "Самое тяжёлое в архиве игры, убрать можно по одному:": [
    "Найважче в архіві гри, прибрати можна по одному:",
    "The heaviest items in the game archive, you can remove them one by one:",
    "Das Schwerste im Spielarchiv, Sie können es einzeln entfernen:",
    "Najcięższe w archiwum gry, możesz zdjąć je pojedynczo:",
  ],
  "Самые тяжёлые моды в архиве игры": [
    "Найважчі моди в архіві гри",
    "Heaviest mods in the game archive",
    "Die größten Mods im Spielarchiv",
    "Najcięższe mody w archiwum gry",
  ],
  "Снять из игры: {name}": [
    "Зняти з гри: {name}",
    "Remove from the game: {name}",
    "Aus dem Spiel entfernen: {name}",
    "Usuń z gry: {name}",
  ],
  Снято: ["Знято", "Removed", "Entfernt", "Zdjęto"],
};
