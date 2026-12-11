/*
 * Семейство «game-update-missing» (`utils/installFailure.js`) и метка в первом экране выбора игры
 * (`features/onboarding/GamePickerStep.jsx`): в выбранной копии игры нет `update\update.rpf` (журнал игрока 09.12.2026 —
 * вторая папка «Grant Theft Auto V (Astral)» без файла, вода и эффекты отказывали сырым ENOENT). Главный процесс
 * отказывает с меткой `ASTRAL_GAME_UPDATE_MISSING folder=…` (`apps/desktop/src/game-update-missing.js`), окно говорит словами.
 * Список копий в настройках (`settings/game-copy.js`) держит свои слова сам. С 10.12.2026 (журнал игрока 1.0.31) слова по просьбе
 * ведущей: что не так — нет основного файла GTA V, что делать — проверка целостности и перезапуск Astral; и семейство
 * «game-incomplete» — нет штатного файла базовой игры (`ASTRAL_GAME_INCOMPLETE entry=…`), копия неполная; «game-update-broken» —
 * update.rpf на месте, но без реестра игры (`ASTRAL_GAME_UPDATE_BROKEN entry=…`, редукс каталога в том же журнале).
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-no-update-rpf-0912.js`. Немецкий на «du».
 */
export const zoneNoUpdateRpf0912 = {
  "В папке игры нет основного файла GTA V — update\\update.rpf": [
    "У теці гри немає основного файлу GTA V — update\\update.rpf",
    "The game folder is missing the main GTA V file — update\\update.rpf",
    "Im Spielordner fehlt die Hauptdatei von GTA V — update\\update.rpf",
    "W folderze gry brakuje głównego pliku GTA V — update\\update.rpf",
  ],
  "Восстановите его проверкой целостности игры: {verify} Потом перезапустите Astral. Если это вторая папка Astral, после проверки удалите её и соберите заново — она повторяет файлы исходной игры. Или выберите другую игру: Настройки → GTA V → «Сделать основной». В игру ничего не записано.":
    [
      "Відновіть його перевіркою цілісності гри: {verify} Потім перезапустіть Astral. Якщо це друга тека Astral, після перевірки видаліть її й зберіть заново — вона повторює файли вихідної гри. Або виберіть іншу гру: Налаштування → GTA V → «Зробити основною». У гру нічого не записано.",
      "Restore it by verifying the game files: {verify} Then restart Astral. If this is an Astral second folder, delete it after the check and build it again — it repeats the files of the original game. Or pick another game: Settings → GTA V → “Make main”. Nothing was written to the game.",
      "Stelle sie durch eine Dateiprüfung des Spiels wieder her: {verify} Starte Astral danach neu. Ist das ein zweiter Astral-Ordner, lösche ihn nach der Prüfung und baue ihn neu — er wiederholt die Dateien des Originalspiels. Oder wähle ein anderes Spiel: Einstellungen → GTA V → „Als Hauptkopie“. In das Spiel wurde nichts geschrieben.",
      "Przywróć go, weryfikując pliki gry: {verify} Potem uruchom Astral ponownie. Jeśli to drugi folder Astral, po weryfikacji usuń go i zbuduj od nowa — powtarza on pliki oryginalnej gry. Albo wybierz inną grę: Ustawienia → GTA V → „Ustaw jako główną”. Do gry nic nie zapisano.",
    ],
  "Папка: {folder}": [
    "Тека: {folder}",
    "Folder: {folder}",
    "Ordner: {folder}",
    "Folder: {folder}",
  ],
  "Нет update.rpf": [
    "Немає update.rpf",
    "update.rpf missing",
    "update.rpf fehlt",
    "Brak update.rpf",
  ],
  "Копия игры неполная": [
    "Копія гри неповна",
    "The game copy is incomplete",
    "Die Spielkopie ist unvollständig",
    "Kopia gry jest niekompletna",
  ],
  "В архивах игры нет штатного файла {file} — так бывает с урезанными или недокачанными копиями GTA V. Восстановите игру проверкой целостности: {verify} Потом перезапустите Astral и нажмите «Повторить». Путь к файлу — в «Подробностях». В игру ничего не записано.":
    [
      "В архівах гри немає штатного файлу {file} — так буває з урізаними або недокачаними копіями GTA V. Відновіть гру перевіркою цілісності: {verify} Потім перезапустіть Astral і натисніть «Повторити». Шлях до файлу — у «Подробицях». У гру нічого не записано.",
      "The game archives lack the stock file {file} — this happens with trimmed or partly downloaded copies of GTA V. Restore the game by verifying the game files: {verify} Then restart Astral and press “Retry”. The file path is under “Details”. Nothing was written to the game.",
      "In den Spielarchiven fehlt die Originaldatei {file} — das passiert bei gekürzten oder nicht vollständig geladenen Kopien von GTA V. Stelle das Spiel durch eine Dateiprüfung wieder her: {verify} Starte Astral danach neu und drücke „Wiederholen“. Der Dateipfad steht unter „Details“. In das Spiel wurde nichts geschrieben.",
      "W archiwach gry brakuje oryginalnego pliku {file} — tak bywa z okrojonymi albo niedopobranymi kopiami GTA V. Przywróć grę, weryfikując pliki gry: {verify} Potem uruchom Astral ponownie i naciśnij „Ponów”. Ścieżka pliku jest w „Szczegółach”. Do gry nic nie zapisano.",
    ],
  "update.rpf повреждён или не от этой игры": [
    "update.rpf пошкоджений або не від цієї гри",
    "update.rpf is damaged or not from this game",
    "update.rpf ist beschädigt oder gehört nicht zu diesem Spiel",
    "update.rpf jest uszkodzony albo nie pochodzi z tej gry",
  ],
  "В нём нет реестра игры {file} — так бывает, если update.rpf подменили файлом под другую версию GTA V или он скачался не целиком. Проверьте целостность файлов игры: {verify} Моды из update.rpf при этом пропадут. Затем перезапустите Astral и нажмите «Повторить».":
    [
      "У ньому немає реєстру гри {file} — так буває, якщо update.rpf підмінили файлом під іншу версію GTA V або він завантажився не повністю. Перевірте цілісність файлів гри: {verify} Моди з update.rpf при цьому зникнуть. Потім перезапустіть Astral і натисніть «Повторити».",
      "It lacks the game registry {file} — this happens when update.rpf was replaced with a file for another GTA V version or did not download completely. Verify the game files: {verify} Mods inside update.rpf will be removed. Then restart Astral and press “Retry”.",
      "Darin fehlt das Spielregister {file} — das passiert, wenn update.rpf durch eine Datei für eine andere GTA-V-Version ersetzt wurde oder nicht vollständig geladen ist. Überprüfe die Spieldateien: {verify} Mods in update.rpf gehen dabei verloren. Starte Astral danach neu und drücke „Wiederholen“.",
      "Brakuje w nim rejestru gry {file} — tak bywa, gdy update.rpf podmieniono plikiem pod inną wersję GTA V albo nie pobrał się w całości. Zweryfikuj pliki gry: {verify} Mody w update.rpf zostaną przy tym usunięte. Potem uruchom Astral ponownie i naciśnij „Ponów”.",
    ],
  /* update.rpf нет, а рядом лаунчер RP (журнал игрока 11.12.2026, Majestic): семейство «game-update-held», метка
     `ASTRAL_GAME_UPDATE_HELD holder=… folder=…`; {launcher} — имя лаунчера (Majestic Launcher, RAGE MP), не переводится. */
  "{launcher} сейчас держит update.rpf у себя": [
    "{launcher} зараз тримає update.rpf у себе",
    "{launcher} is holding update.rpf right now",
    "{launcher} hält update.rpf gerade bei sich",
    "{launcher} trzyma teraz update.rpf u siebie",
  ],
  "Закройте {launcher} полностью, и в трее тоже, и нажмите «Повторить». Если update.rpf так и не вернулся в папку игры — проверьте файлы игры: {verify} Сам Astral архив заново не собирает: {launcher} потом положил бы свою копию поверх, и поставленное пропало бы. В игру ничего не записано.":
    [
      "Закрийте {launcher} повністю, і в треї теж, і натисніть «Повторити». Якщо update.rpf так і не повернувся в теку гри — перевірте файли гри: {verify} Сам Astral архів заново не збирає: {launcher} потім поклав би свою копію зверху, і встановлене зникло б. У гру нічого не записано.",
      "Close {launcher} completely, including the tray, and press “Retry”. If update.rpf still hasn’t come back to the game folder, verify the game files: {verify} Astral doesn’t rebuild the archive itself: {launcher} would later put its own copy on top, and what was installed would be lost. Nothing was written to the game.",
      "Schließe {launcher} vollständig, auch im Infobereich, und drücke „Wiederholen“. Ist update.rpf danach nicht wieder im Spielordner, überprüfe die Spieldateien: {verify} Astral baut das Archiv nicht selbst neu: {launcher} würde später seine eigene Kopie darüberlegen, und das Installierte wäre weg. Ins Spiel wurde nichts geschrieben.",
      "Zamknij {launcher} całkowicie, także w zasobniku, i naciśnij „Ponów”. Jeśli update.rpf nie wrócił do folderu gry, zweryfikuj pliki gry: {verify} Astral sam nie buduje archiwum od nowa: {launcher} położyłby potem swoją kopię na wierzch i to, co zainstalowano, by zniknęło. Do gry nic nie zapisano.",
    ],
  /* Мини-карта «как в игре» (11.12.2026): прежняя «Скрыть карту» осталась, а маски вернуть не из чего — нет основы игры
     до Astral (`installed.blur.hiddenLeft`, `install-queue/tasks/minimap.js`). */
  "карта осталась скрытой прежней работой — верните игру в настройках: «Вернуть GTA V без модов»":
    [
      "мапа лишилася прихованою попередньою роботою — поверніть гру в налаштуваннях: «Повернути GTA V без модів»",
      "the map stays hidden by an earlier work — restore the game in settings: “Restore GTA V without mods”",
      "die Karte bleibt durch eine frühere Arbeit ausgeblendet — stelle das Spiel in den Einstellungen wieder her: „GTA V ohne Mods wiederherstellen“",
      "mapa pozostaje ukryta przez wcześniejszą pracę — przywróć grę w ustawieniach: „Przywróć GTA V bez modów”",
    ],
};
