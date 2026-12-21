/*
 * Подсказки про вторую папку Astral после того, как у неё появилась кнопка «Собрать заново» (20.12.2026, жалоба игрока).
 * Прежние подсказки отправляли человека к «Удалить» в списке «Вторые папки этой игры» у оригинала — у выбранной второй
 * папки этой кнопки нет. Теперь: Настройки → Rockstar Games, у самой папки «Собрать заново» (удалить и собрать из оригинала
 * одним шагом). Кнопка — `components/desktop/settings/rockstar-delivery-copy.js` (`copyRebuild`), слова подсказок —
 * `utils/installFailure.js`. Русская строка → [uk, en, de, pl]; французский — `fr/zone-linked-rebuild-2012.js`.
 */
export const zoneLinkedRebuild2012 = {
  "Собрать заново": [
    "Зібрати наново",
    "Rebuild",
    "Neu aufbauen",
    "Zbuduj ponownie",
  ],
  "Это вторая папка Astral: лаунчер её не проверяет, и проверка целостности её не чинит. Откройте Настройки → Rockstar Games и нажмите «{rebuild}» — Astral удалит папку и соберёт её заново из оригинала. Моды второй папки после этого поставьте заново. Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. В игру ничего не записано.":
    [
      "Це друга тека Astral: лаунчер її не перевіряє, і перевірка цілісності її не лагодить. Відкрийте Налаштування → Rockstar Games і натисніть «{rebuild}» — Astral видалить теку й збере її заново з оригіналу. Моди другої теки після цього поставте знову. Не допомогло — завантажте журнал ({logs}) і надішліть у підтримку. У гру нічого не записано.",
      "This is an Astral second folder: the launcher does not check it, and verifying game files does not fix it. Open Settings → Rockstar Games and press “{rebuild}” — Astral will delete the folder and build it again from the original. Then install the second folder’s mods again. Didn’t help — download the log ({logs}) and send it to support. Nothing was written to the game.",
      "Das ist ein zweiter Astral-Ordner: Der Launcher prüft ihn nicht, und die Dateiprüfung repariert ihn nicht. Öffne Einstellungen → Rockstar Games und drücke „{rebuild}“ — Astral löscht den Ordner und baut ihn aus dem Original neu auf. Installiere danach die Mods des zweiten Ordners erneut. Hat nicht geholfen — lade das Protokoll herunter ({logs}) und schicke es an den Support. In das Spiel wurde nichts geschrieben.",
      "To drugi folder Astral: launcher go nie sprawdza, a weryfikacja plików go nie naprawi. Otwórz Ustawienia → Rockstar Games i naciśnij „{rebuild}” — Astral usunie folder i zbuduje go od nowa z oryginału. Potem zainstaluj ponownie mody drugiego folderu. Nie pomogło — pobierz dziennik ({logs}) i wyślij go do wsparcia. Do gry nic nie zapisano.",
    ],
  "Восстановите его проверкой целостности игры: {verify} Потом перезапустите Astral. Если это вторая папка Astral, после проверки оригинала нажмите у неё «Собрать заново» (Настройки → Rockstar Games) — она повторяет файлы исходной игры. Или выберите другую игру: Настройки → GTA V → «Сделать основной». В игру ничего не записано.":
    [
      "Відновіть його перевіркою цілісності гри: {verify} Потім перезапустіть Astral. Якщо це друга тека Astral, після перевірки оригіналу натисніть у неї «Зібрати наново» (Налаштування → Rockstar Games) — вона повторює файли вихідної гри. Або виберіть іншу гру: Налаштування → GTA V → «Зробити основною». У гру нічого не записано.",
      "Restore it by verifying the game files: {verify} Then restart Astral. If this is an Astral second folder, press “Rebuild” on it after checking the original (Settings → Rockstar Games) — it repeats the files of the original game. Or pick another game: Settings → GTA V → “Make main”. Nothing was written to the game.",
      "Stelle sie durch eine Dateiprüfung des Spiels wieder her: {verify} Starte Astral danach neu. Ist das ein zweiter Astral-Ordner, drücke nach der Prüfung des Originals bei ihm „Neu aufbauen“ (Einstellungen → Rockstar Games) — er wiederholt die Dateien des Originalspiels. Oder wähle ein anderes Spiel: Einstellungen → GTA V → „Als Hauptkopie“. In das Spiel wurde nichts geschrieben.",
      "Przywróć go, weryfikując pliki gry: {verify} Potem uruchom Astral ponownie. Jeśli to drugi folder Astral, po sprawdzeniu oryginału naciśnij przy nim „Zbuduj ponownie” (Ustawienia → Rockstar Games) — powtarza on pliki oryginalnej gry. Albo wybierz inną grę: Ustawienia → GTA V → „Ustaw jako główną”. Do gry nic nie zapisano.",
    ],
};
