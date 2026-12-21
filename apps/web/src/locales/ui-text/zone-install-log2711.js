/*
 * Слова починки установки по журналу игрока (27.11.2026): «GTA V зависла» (`utils/installFailure.js`, семейство `game-hung`) и плашка
 * «игра запущена не из папки с модами» (`features/launchers/LauncherPathNotice.jsx`; с 21.12.2026 — и запуск через Majestic Launcher, и «закрыть его полностью, значок у часов»). «Скрыть» уже есть в словаре.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-install-log2711.js`.
 */
export const zoneInstallLog2711 = {
  "GTA V зависла": [
    "GTA V зависла",
    "GTA V is frozen",
    "GTA V hängt",
    "GTA V się zawiesiło",
  ],
  "Игра запущена, но окна нет или оно не отвечает, поэтому Astral не может менять её файлы. Закройте её кнопкой «Закрыть зависшую GTA V» или в диспетчере задач и нажмите «Повторить». В игру ничего не записано.":
    [
      "Гра запущена, але вікна немає або воно не відповідає, тому Astral не може змінювати її файли. Закрийте її кнопкою «Закрити завислу GTA V» або в диспетчері завдань і натисніть «Повторити». У гру нічого не записано.",
      "The game is running, but it has no window or the window is not responding, so Astral cannot change its files. Close it with the “Close the frozen GTA V” button or in Task Manager, then press “Retry”. Nothing was written to the game.",
      "Das Spiel läuft, hat aber kein Fenster oder das Fenster reagiert nicht, deshalb kann Astral seine Dateien nicht ändern. Beende es über die Schaltfläche „Hängende GTA V beenden“ oder im Task-Manager und drücke „Wiederholen“. Im Spiel wurde nichts verändert.",
      "Gra jest uruchomiona, ale nie ma okna albo okno nie odpowiada, więc Astral nie może zmieniać jej plików. Zamknij ją przyciskiem „Zamknij zawieszone GTA V” albo w Menedżerze zadań i naciśnij „Ponów”. Nic nie zostało zapisane w grze.",
    ],
  "Не хватает места на диске {drive}: нужно {need}, свободно {free}": [
    "Бракує місця на диску {drive}: потрібно {need}, вільно {free}",
    "Not enough space on drive {drive}: {need} needed, {free} free",
    "Nicht genug Speicherplatz auf Laufwerk {drive}: {need} nötig, {free} frei",
    "Za mało miejsca na dysku {drive}: potrzeba {need}, wolne {free}",
  ],
  "Не хватает места на диске {drive}: свободно {free}": [
    "Бракує місця на диску {drive}: вільно {free}",
    "Not enough space on drive {drive}: {free} free",
    "Nicht genug Speicherplatz auf Laufwerk {drive}: {free} frei",
    "Za mało miejsca na dysku {drive}: wolne {free}",
  ],
  "Игра запущена не из папки с модами": [
    "Гра запущена не з папки з модами",
    "The game is running outside the mods folder",
    "Das Spiel läuft nicht aus dem Mod-Ordner",
    "Gra jest uruchomiona nie z folderu z modami",
  ],
  "Установка закончена, но моды в игре не появятся": [
    "Установку завершено, але моди в грі не з’являться",
    "Installation finished, but the mods will not appear in the game",
    "Installation abgeschlossen, aber die Mods erscheinen nicht im Spiel",
    "Instalacja zakończona, ale mody nie pojawią się w grze",
  ],
  "Лаунчер откроет игру не из папки с модами": [
    "Лаунчер відкриє гру не з папки з модами",
    "The launcher will open the game outside the mods folder",
    "Der Launcher öffnet das Spiel nicht aus dem Mod-Ordner",
    "Launcher otworzy grę nie z folderu z modami",
  ],
  "Игра запущена из исходной папки ({original}), а моды Astral стоят во второй папке ({copy}) — в запущенной игре их нет. Закройте игру и запустите её кнопкой «Запустить» в Astral: она стартует игру из папки с модами.":
    [
      "Гру запущено з вихідної папки ({original}), а моди Astral стоять у другій папці ({copy}) — у запущеній грі їх немає. Закрийте гру й запустіть її кнопкою «Запустити» в Astral: вона стартує гру з папки з модами.",
      "The game is running from the original folder ({original}), while Astral’s mods are in the second folder ({copy}) — they are not in the running game. Close the game and start it with the “Launch” button in Astral: it starts the game from the mods folder.",
      "Das Spiel läuft aus dem Originalordner ({original}), die Astral-Mods liegen aber im zweiten Ordner ({copy}) — im laufenden Spiel sind sie nicht vorhanden. Schließe das Spiel und starte es über die Schaltfläche „Starten“ in Astral: Sie startet das Spiel aus dem Mod-Ordner.",
      "Gra jest uruchomiona z oryginalnego folderu ({original}), a mody Astral leżą w drugim folderze ({copy}) — w uruchomionej grze ich nie ma. Zamknij grę i uruchom ją przyciskiem „Uruchom” w Astral: uruchamia grę z folderu z modami.",
    ],
  "{launchers} запускает игру не из папки с модами Astral ({copy}), поэтому моды в ней не появятся.":
    [
      "{launchers} запускає гру не з папки з модами Astral ({copy}), тому моди в ній не з’являться.",
      "{launchers} starts the game outside Astral’s mods folder ({copy}), so mods will not appear in it.",
      "{launchers} startet das Spiel nicht aus dem Astral-Mod-Ordner ({copy}), deshalb erscheinen die Mods darin nicht.",
      "{launchers} uruchamia grę nie z folderu z modami Astral ({copy}), więc mody się w niej nie pojawią.",
    ],
  "Чтобы {launchers} тоже открывал игру из папки с модами, переключите в нём путь.":
    [
      "Щоб {launchers} теж відкривав гру з папки з модами, перемкніть у ньому шлях.",
      "To make {launchers} open the game from the mods folder too, switch its path.",
      "Damit {launchers} das Spiel ebenfalls aus dem Mod-Ordner öffnet, stelle dort den Pfad um.",
      "Aby {launchers} też otwierał grę z folderu z modami, przełącz w nim ścieżkę.",
    ],
  "Путь в {launchers} переключить не удалось. Укажите папку {copy} в самом лаунчере сервера.":
    [
      "Шлях у {launchers} перемкнути не вдалося. Вкажіть папку {copy} у самому лаунчері сервера.",
      "Could not switch the path in {launchers}. Select the folder {copy} in the server launcher itself.",
      "Der Pfad in {launchers} ließ sich nicht umstellen. Wähle den Ordner {copy} im Server-Launcher selbst aus.",
      "Nie udało się przełączyć ścieżki w {launchers}. Wskaż folder {copy} w samym launcherze serwera.",
    ],
  "Игра запущена через Majestic Launcher из исходной папки ({original}), а моды Astral стоят во второй папке ({copy}) — в запущенной игре их нет. Закройте игру и Majestic Launcher полностью (и значок у часов): Astral сам переключит в нём путь, и игра откроется с модами.":
    [
      "Гру запущено через Majestic Launcher з вихідної папки ({original}), а моди Astral стоять у другій папці ({copy}) — у запущеній грі їх немає. Закрийте гру та Majestic Launcher повністю (і значок біля годинника): Astral сам перемкне в ньому шлях, і гра відкриється з модами.",
      "The game was started through Majestic Launcher from the original folder ({original}), while the Astral mods are in the second folder ({copy}) — the running game does not have them. Close the game and Majestic Launcher completely (the icon by the clock too): Astral will switch the path in it by itself, and the game will open with the mods.",
      "Das Spiel wurde über den Majestic Launcher aus dem Originalordner ({original}) gestartet, die Astral-Mods liegen aber im zweiten Ordner ({copy}) — im laufenden Spiel fehlen sie. Beende das Spiel und den Majestic Launcher vollständig (auch das Symbol neben der Uhr): Astral stellt den Pfad darin selbst um, und das Spiel startet mit den Mods.",
      "Gra została uruchomiona przez Majestic Launcher z folderu źródłowego ({original}), a mody Astral są w drugim folderze ({copy}) — w uruchomionej grze ich nie ma. Zamknij grę i Majestic Launcher całkowicie (także ikonę przy zegarze): Astral sam przełączy w nim ścieżkę, a gra uruchomi się z modami.",
    ],
  "Закройте Majestic Launcher полностью: и окно, и значок у часов (правой кнопкой мыши по нему — закрыть). Пока он открыт, он вернёт старый путь. Как только он закроется, Astral сам переключит путь.":
    [
      "Закрийте Majestic Launcher повністю: і вікно, і значок біля годинника (правою кнопкою миші по ньому — закрити). Поки він відкритий, він поверне старий шлях. Щойно він закриється, Astral сам перемкне шлях.",
      "Close Majestic Launcher completely: both the window and the icon by the clock (right-click it and close it). While it is open it will put the old path back. As soon as it closes, Astral will switch the path by itself.",
      "Schließe den Majestic Launcher vollständig: das Fenster und das Symbol neben der Uhr (Rechtsklick darauf, dann beenden). Solange er geöffnet ist, setzt er den alten Pfad zurück. Sobald er geschlossen ist, stellt Astral den Pfad selbst um.",
      "Zamknij Majestic Launcher całkowicie: zarówno okno, jak i ikonę przy zegarze (prawym przyciskiem myszy — zamknij). Dopóki jest otwarty, przywróci starą ścieżkę. Gdy tylko się zamknie, Astral sam przełączy ścieżkę.",
    ],
  "Majestic Launcher открыт: закройте его полностью, в том числе значок у часов, затем нажмите «Переключить путь».":
    [
      "Majestic Launcher відкритий: закрийте його повністю, разом зі значком біля годинника, потім натисніть «Перемкнути шлях».",
      "Majestic Launcher is open: close it completely, including the icon by the clock, then press “Switch path”.",
      "Der Majestic Launcher ist geöffnet: Schließe ihn vollständig, auch das Symbol neben der Uhr, und drücke dann „Pfad umstellen“.",
      "Majestic Launcher jest otwarty: zamknij go całkowicie, także ikonę przy zegarze, a potem naciśnij „Przełącz ścieżkę”.",
    ],
  "Переключить путь": [
    "Перемкнути шлях",
    "Switch path",
    "Pfad umstellen",
    "Przełącz ścieżkę",
  ],
  "Не ждать": ["Не чекати", "Don’t wait", "Nicht warten", "Nie czekaj"],
  "Путь переключён: лаунчер теперь запускает игру из папки с модами Astral. Закройте игру, если она запущена, и запустите её снова.":
    [
      "Шлях перемкнено: лаунчер тепер запускає гру з папки з модами Astral. Закрийте гру, якщо вона запущена, і запустіть її знову.",
      "Path switched: the launcher now starts the game from Astral’s mods folder. Close the game if it is running and start it again.",
      "Pfad umgestellt: Der Launcher startet das Spiel jetzt aus dem Astral-Mod-Ordner. Schließe das Spiel, falls es läuft, und starte es neu.",
      "Ścieżka przełączona: launcher uruchamia teraz grę z folderu z modami Astral. Zamknij grę, jeśli jest uruchomiona, i uruchom ją ponownie.",
    ],
  /* Лаунчер настроен человеком на свою третью папку (независимое чтение 27.11.2026): спокойная строка вместо плашки «моды не появятся». */
  "{launchers} открывает игру из другой папки ({folders}), не из папки с модами Astral. Если так и задумано, делать ничего не нужно.":
    [
      "{launchers} відкриває гру з іншої папки ({folders}), а не з папки з модами Astral. Якщо так і задумано, нічого робити не потрібно.",
      "{launchers} opens the game from another folder ({folders}), not from Astral’s mods folder. If that is intended, there is nothing to do.",
      "{launchers} öffnet das Spiel aus einem anderen Ordner ({folders}), nicht aus dem Astral-Mod-Ordner. Wenn das so gewollt ist, musst du nichts tun.",
      "{launchers} otwiera grę z innego folderu ({folders}), a nie z folderu z modami Astral. Jeśli tak ma być, nie musisz nic robić.",
    ],
  /* Подтверждение закрытия было открыто, а зависшей игры в опросе уже нет. */
  "GTA V больше не зависла — закрывать нечего": [
    "GTA V більше не зависла — закривати нічого",
    "GTA V is no longer frozen — nothing to close",
    "GTA V hängt nicht mehr — es gibt nichts zu schließen",
    "GTA V już się nie zawiesza — nie ma czego zamykać",
  ],
  "Не показывать для этого пути": [
    "Не показувати для цього шляху",
    "Don’t show for this path",
    "Für diesen Pfad nicht anzeigen",
    "Nie pokazuj dla tej ścieżki",
  ],
};
