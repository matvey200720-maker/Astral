/*
 * Отказы записи в settings.xml (журнал игрока 09.12.2026, Astral 1.0.29: «Только чтение» на файле настроек — пятнадцать «Применить» подряд
 * падали EPERM) и итог «графика везде», когда записались не все файлы. Русские строки — тексты главного процесса
 * (`apps/desktop/src/settings-file-guard.js`, `graphics-everywhere.js`, `game-settings-ipc.js`): окно переводит их шаблоном (`{0}` — имя файла,
 * «GTAV Enhanced\settings.xml») через `trAny`. Порядок переводов: uk, en, de, pl; французский — `fr/zone-settings-readonly-0912.js`.
 */
export const zoneSettingsReadonly0912 = {
  "Не удалось записать «{0}»: Windows не даёт менять файл. Снимите «Только чтение» в свойствах файла или разрешите Astral в «Защита от программ-шантажистов → Контролируемый доступ к папкам», затем повторите.":
    [
      "Не вдалося записати «{0}»: Windows не дозволяє змінювати файл. Зніміть «Лише для читання» у властивостях файлу або дозвольте Astral у «Захист від програм-вимагачів → Контрольований доступ до папок», потім повторіть.",
      "Couldn’t write “{0}”: Windows won’t let the file be changed. Clear “Read-only” in the file’s properties, or allow Astral under “Ransomware protection → Controlled folder access”, then try again.",
      "„{0}“ konnte nicht geschrieben werden: Windows erlaubt keine Änderung der Datei. Entfernen Sie „Schreibgeschützt“ in den Dateieigenschaften oder erlauben Sie Astral unter „Schutz vor Ransomware → Überwachter Ordnerzugriff“ und versuchen Sie es erneut.",
      "Nie udało się zapisać „{0}”: Windows nie pozwala zmienić pliku. Odznacz „Tylko do odczytu” we właściwościach pliku albo zezwól Astral w „Ochrona przed ransomware → Kontrolowany dostęp do folderów”, a potem spróbuj ponownie.",
    ],
  "Не удалось сохранить копию «{0}»: Windows не даёт записать файл. Снимите «Только чтение» в свойствах файла или разрешите Astral в «Защита от программ-шантажистов → Контролируемый доступ к папкам», затем повторите.":
    [
      "Не вдалося зберегти копію «{0}»: Windows не дозволяє записати файл. Зніміть «Лише для читання» у властивостях файлу або дозвольте Astral у «Захист від програм-вимагачів → Контрольований доступ до папок», потім повторіть.",
      "Couldn’t save the backup copy “{0}”: Windows won’t let the file be written. Clear “Read-only” in the file’s properties, or allow Astral under “Ransomware protection → Controlled folder access”, then try again.",
      "Die Sicherungskopie „{0}“ konnte nicht gespeichert werden: Windows erlaubt das Schreiben der Datei nicht. Entfernen Sie „Schreibgeschützt“ in den Dateieigenschaften oder erlauben Sie Astral unter „Schutz vor Ransomware → Überwachter Ordnerzugriff“ und versuchen Sie es erneut.",
      "Nie udało się zapisać kopii „{0}”: Windows nie pozwala zapisać pliku. Odznacz „Tylko do odczytu” we właściwościach pliku albo zezwól Astral w „Ochrona przed ransomware → Kontrolowany dostęp do folderów”, a potem spróbuj ponownie.",
    ],
  "Графика записана в {0}, но не везде. {1}": [
    "Графіку записано в {0}, але не всюди. {1}",
    "Graphics were written to {0}, but not everywhere. {1}",
    "Die Grafik wurde in {0} geschrieben, aber nicht überall. {1}",
    "Grafikę zapisano w {0}, ale nie wszędzie. {1}",
  ],
  "Графика возвращена в {0}, но не везде. {1}": [
    "Графіку повернено в {0}, але не всюди. {1}",
    "Graphics were restored in {0}, but not everywhere. {1}",
    "Die Grafik wurde in {0} zurückgesetzt, aber nicht überall. {1}",
    "Grafikę przywrócono w {0}, ale nie wszędzie. {1}",
  ],
  "профиль Majestic": [
    "профіль Majestic",
    "Majestic profile",
    "Majestic-Profil",
    "profil Majestic",
  ],
  "Закройте GTA V: при выходе игра перепишет settings.xml своими настройками.":
    [
      "Закрийте GTA V: під час виходу гра перепише settings.xml своїми налаштуваннями.",
      "Close GTA V: when it exits, the game will overwrite settings.xml with its own settings.",
      "Schließen Sie GTA V: Beim Beenden überschreibt das Spiel settings.xml mit eigenen Einstellungen.",
      "Zamknij GTA V: przy wyjściu gra nadpisze settings.xml własnymi ustawieniami.",
    ],
  "settings.xml не найден. Сначала запустите GTA V хотя бы один раз.": [
    "settings.xml не знайдено. Спершу запустіть GTA V бодай раз.",
    "settings.xml was not found. Launch GTA V at least once first.",
    "settings.xml wurde nicht gefunden. Starten Sie zuerst GTA V mindestens einmal.",
    "Nie znaleziono settings.xml. Najpierw uruchom GTA V przynajmniej raz.",
  ],
  "Формат settings.xml не поддерживается этой версией Astral.": [
    "Формат settings.xml не підтримується цією версією Astral.",
    "This version of Astral does not support the settings.xml format.",
    "Das Format von settings.xml wird von dieser Astral-Version nicht unterstützt.",
    "Ta wersja Astral nie obsługuje formatu settings.xml.",
  ],
  "Astral ещё не менял настройки графики — возвращать нечего.": [
    "Astral ще не змінював налаштування графіки — повертати нічого.",
    "Astral hasn’t changed the graphics settings yet — nothing to restore.",
    "Astral hat die Grafikeinstellungen noch nicht geändert — es gibt nichts zurückzusetzen.",
    "Astral nie zmieniał jeszcze ustawień grafiki — nie ma czego przywracać.",
  ],
};
