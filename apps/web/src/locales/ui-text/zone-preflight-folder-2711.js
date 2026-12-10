/*
 * Отказ проверки перед установкой по папке игры (журнал тестера 27.11.2026): совет — проверка целостности того магазина, откуда папка, а у второй папки
 * Astral — собрать её заново (лаунчер её не проверяет). Движок называет папку в сообщении («Папка игры: …», `preflight-refusal.js`), окно подбирает совет
 * (`utils/installFailure.js`, `refineGameFolder`). Названия кнопок второй папки — те же, что на самих кнопках (`rockstar-delivery-copy.js`), сверяет тест.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-preflight-folder-2711.js`.
 */
export const zonePreflightFolder2711 = {
  "Steam — правой кнопкой по игре в библиотеке → Свойства → Установленные файлы → Проверить целостность файлов игры.":
    [
      "Steam — правою кнопкою по грі в бібліотеці → Властивості → Встановлені файли → Перевірити цілісність файлів гри.",
      "Steam — right-click the game in your library → Properties → Installed Files → Verify integrity of game files.",
      "Steam — Rechtsklick auf das Spiel in der Bibliothek → Eigenschaften → Installierte Dateien → Spieldateien auf Fehler überprüfen.",
      "Steam — prawy przycisk na grze w bibliotece → Właściwości → Zainstalowane pliki → Zweryfikuj spójność plików gry.",
    ],
  "Rockstar Games Launcher — Настройки → Мои установленные игры → Grand Theft Auto V → Проверить целостность.":
    [
      "Rockstar Games Launcher — Налаштування → Мої встановлені ігри → Grand Theft Auto V → Перевірити цілісність.",
      "Rockstar Games Launcher — Settings → My installed games → Grand Theft Auto V → Verify Integrity.",
      "Rockstar Games Launcher — Einstellungen → Meine installierten Spiele → Grand Theft Auto V → Integrität überprüfen.",
      "Rockstar Games Launcher — Ustawienia → Moje zainstalowane gry → Grand Theft Auto V → Zweryfikuj integralność.",
    ],
  "Epic Games — Библиотека → «…» у GTA V → Управление → Проверить.": [
    "Epic Games — Бібліотека → «…» біля GTA V → Керування → Перевірити.",
    "Epic Games — Library → “…” next to GTA V → Manage → Verify.",
    "Epic Games — Bibliothek → „…“ bei GTA V → Verwalten → Überprüfen.",
    "Epic Games — Biblioteka → „…” przy GTA V → Zarządzaj → Zweryfikuj.",
  ],
  "Это вторая папка Astral: лаунчер её не проверяет, и проверка целостности её не чинит. Откройте Настройки → Rockstar Games → «{copies}», у этой папки нажмите «{remove}», затем «{build}» — Astral соберёт её заново из оригинала. Моды второй папки после этого поставьте заново. Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. В игру ничего не записано.":
    [
      "Це друга тека Astral: лаунчер її не перевіряє, і перевірка цілісності її не лагодить. Відкрийте Налаштування → Rockstar Games → «{copies}», біля цієї теки натисніть «{remove}», потім «{build}» — Astral збере її заново з оригіналу. Моди другої теки після цього поставте знову. Не допомогло — завантажте журнал ({logs}) і надішліть у підтримку. У гру нічого не записано.",
      "This is an Astral second folder: the launcher does not check it, and verifying game files does not fix it. Open Settings → Rockstar Games → “{copies}”, press “{remove}” next to this folder, then “{build}” — Astral will build it again from the original. Then install the second folder’s mods again. Didn’t help — download the log ({logs}) and send it to support. Nothing was written to the game.",
      "Das ist ein zweiter Astral-Ordner: Der Launcher prüft ihn nicht, und die Dateiprüfung repariert ihn nicht. Öffne Einstellungen → Rockstar Games → „{copies}“, drücke bei diesem Ordner „{remove}“ und dann „{build}“ — Astral baut ihn aus dem Original neu. Installiere danach die Mods des zweiten Ordners erneut. Hat nicht geholfen — lade das Protokoll herunter ({logs}) und schicke es an den Support. In das Spiel wurde nichts geschrieben.",
      "To drugi folder Astral: launcher go nie sprawdza, a weryfikacja plików go nie naprawi. Otwórz Ustawienia → Rockstar Games → „{copies}”, przy tym folderze naciśnij „{remove}”, a potem „{build}” — Astral zbuduje go od nowa z oryginału. Potem zainstaluj ponownie mody drugiego folderu. Nie pomogło — pobierz dziennik ({logs}) i wyślij go do wsparcia. Do gry nic nie zapisano.",
    ],
  "Вторые папки этой игры": [
    "Другі теки цієї гри",
    "Second folders of this game",
    "Zweite Ordner dieses Spiels",
    "Drugie foldery tej gry",
  ],
  "Собрать вторую папку": [
    "Зібрати другу теку",
    "Build second folder",
    "Zweiten Ordner bauen",
    "Zbuduj drugi folder",
  ],
  "Собрать полную копию": [
    "Зібрати повну копію",
    "Build full copy",
    "Vollständige Kopie bauen",
    "Zbuduj pełną kopię",
  ],
};
