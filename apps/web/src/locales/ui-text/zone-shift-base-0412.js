/*
 * Семейства «shift-base-*» и «original-shifted» (`utils/installFailure.js`): громкость из микшера звука — сдвиг к штатной записи
 * `categories.dat22.rel`, и собранная поверх уже сдвинутой она копится (находка 04.12.2026). Установка отказывает, когда штатный вид записи взять
 * неоткуда (копии Astral нет, она устарела, не читается или основа не очищена); возврат «без модов» — когда копию «до Astral» не сверить.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-shift-base-0412.js`.
 */
export const zoneShiftBase0412 = {
  "Копии файла игры у Astral нет или она устарела": [
    "Копії файлу гри в Astral немає або вона застаріла",
    "Astral’s copy of the game file is missing or out of date",
    "Die Kopie der Spieldatei bei Astral fehlt oder ist veraltet",
    "Kopii pliku gry w Astral nie ma albo jest nieaktualna",
  ],
  "Громкость из микшера звука прибавляется к штатной записи игры, а штатный вид этой записи Astral берёт только из своей копии update.rpf. Копии нет или она снята до последнего обновления игры, поэтому архив не собран: иначе громкость сдвинулась бы второй раз. Проверьте файлы игры: {verify} Затем нажмите «Повторить». Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. В игру ничего не записано.":
    [
      "Гучність із мікшера звуку додається до штатного запису гри, а штатний вигляд цього запису Astral бере лише зі своєї копії update.rpf. Копії немає або її знято до останнього оновлення гри, тому архів не зібрано: інакше гучність зсунулася б удруге. Перевірте файли гри: {verify} Потім натисніть «Повторити». Не допомогло — завантажте журнал ({logs}) і надішліть у підтримку. У гру нічого не записано.",
      "Volume from the sound mixer is added on top of the game’s stock entry, and Astral takes the stock form of that entry only from its own copy of update.rpf. The copy is missing or was taken before the last game update, so the archive was not built: otherwise the volume would shift a second time. Verify the game files: {verify} Then press “Retry”. If that doesn’t help, download the log ({logs}) and send it to support. Nothing was written to the game.",
      "Die Lautstärke aus dem Soundmixer wird zum Originaleintrag des Spiels addiert, und die Originalform dieses Eintrags nimmt Astral nur aus seiner eigenen Kopie von update.rpf. Die Kopie fehlt oder wurde vor dem letzten Spielupdate angelegt, deshalb wurde das Archiv nicht gebaut: sonst würde sich die Lautstärke ein zweites Mal verschieben. Prüfe die Spieldateien: {verify} Drücke dann „Wiederholen“. Hilft das nicht, lade das Protokoll herunter ({logs}) und schicke es an den Support. Im Spiel wurde nichts verändert.",
      "Głośność z miksera dźwięku dodaje się do standardowego wpisu gry, a standardową postać tego wpisu Astral bierze tylko z własnej kopii update.rpf. Kopii nie ma albo została zrobiona przed ostatnią aktualizacją gry, więc archiwum nie zostało zbudowane: inaczej głośność przesunęłaby się drugi raz. Sprawdź pliki gry: {verify} Potem naciśnij „Ponów”. Nie pomogło — pobierz dziennik ({logs}) i wyślij go do wsparcia. Nic nie zostało zapisane w grze.",
    ],
  "Копия файла игры у Astral повреждена": [
    "Копію файлу гри в Astral пошкоджено",
    "Astral’s copy of the game file is damaged",
    "Die Kopie der Spieldatei bei Astral ist beschädigt",
    "Kopia pliku gry w Astral jest uszkodzona",
  ],
  "Громкость из микшера звука прибавляется к штатной записи игры, а штатный вид этой записи Astral берёт только из своей копии update.rpf. Копия не читается, поэтому архив не собран: иначе громкость сдвинулась бы второй раз. Скачайте журнал ({logs}) и пришлите в поддержку. В игру ничего не записано.":
    [
      "Гучність із мікшера звуку додається до штатного запису гри, а штатний вигляд цього запису Astral бере лише зі своєї копії update.rpf. Копія не читається, тому архів не зібрано: інакше гучність зсунулася б удруге. Завантажте журнал ({logs}) і надішліть у підтримку. У гру нічого не записано.",
      "Volume from the sound mixer is added on top of the game’s stock entry, and Astral takes the stock form of that entry only from its own copy of update.rpf. The copy can’t be read, so the archive was not built: otherwise the volume would shift a second time. Download the log ({logs}) and send it to support. Nothing was written to the game.",
      "Die Lautstärke aus dem Soundmixer wird zum Originaleintrag des Spiels addiert, und die Originalform dieses Eintrags nimmt Astral nur aus seiner eigenen Kopie von update.rpf. Die Kopie ist nicht lesbar, deshalb wurde das Archiv nicht gebaut: sonst würde sich die Lautstärke ein zweites Mal verschieben. Lade das Protokoll herunter ({logs}) und schicke es an den Support. Im Spiel wurde nichts verändert.",
      "Głośność z miksera dźwięku dodaje się do standardowego wpisu gry, a standardową postać tego wpisu Astral bierze tylko z własnej kopii update.rpf. Kopii nie da się odczytać, więc archiwum nie zostało zbudowane: inaczej głośność przesunęłaby się drugi raz. Pobierz dziennik ({logs}) i wyślij go do wsparcia. Nic nie zostało zapisane w grze.",
    ],
  "Astral не смог подготовить update.rpf к громкости из микшера": [
    "Astral не зміг підготувати update.rpf до гучності з мікшера",
    "Astral couldn’t prepare update.rpf for the mixer volume",
    "Astral konnte update.rpf nicht für die Lautstärke aus dem Mixer vorbereiten",
    "Astral nie zdołał przygotować update.rpf pod głośność z miksera",
  ],
  "Громкость из микшера звука прибавляется к штатной записи игры, и собирать её можно только на копии архива без записей Astral. Очистить копию не вышло (причина — в «Подробностях»), поэтому архив не собран: иначе громкость сдвинулась бы второй раз. Проверьте файлы игры: {verify} Затем нажмите «Повторить». Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. В игру ничего не записано.":
    [
      "Гучність із мікшера звуку додається до штатного запису гри, і збирати її можна лише на копії архіву без записів Astral. Очистити копію не вдалося (причина — у «Подробицях»), тому архів не зібрано: інакше гучність зсунулася б удруге. Перевірте файли гри: {verify} Потім натисніть «Повторити». Не допомогло — завантажте журнал ({logs}) і надішліть у підтримку. У гру нічого не записано.",
      "Volume from the sound mixer is added on top of the game’s stock entry, and it can only be built on a copy of the archive without Astral’s entries. Cleaning the copy failed (the reason is in Details), so the archive was not built: otherwise the volume would shift a second time. Verify the game files: {verify} Then press “Retry”. If that doesn’t help, download the log ({logs}) and send it to support. Nothing was written to the game.",
      "Die Lautstärke aus dem Soundmixer wird zum Originaleintrag des Spiels addiert und lässt sich nur auf einer Kopie des Archivs ohne Einträge von Astral bauen. Die Kopie ließ sich nicht bereinigen (den Grund findest du unter „Details“), deshalb wurde das Archiv nicht gebaut: sonst würde sich die Lautstärke ein zweites Mal verschieben. Prüfe die Spieldateien: {verify} Drücke dann „Wiederholen“. Hilft das nicht, lade das Protokoll herunter ({logs}) und schicke es an den Support. Im Spiel wurde nichts verändert.",
      "Głośność z miksera dźwięku dodaje się do standardowego wpisu gry i można ją budować tylko na kopii archiwum bez wpisów Astral. Nie udało się wyczyścić kopii (powód jest w „Szczegółach”), więc archiwum nie zostało zbudowane: inaczej głośność przesunęłaby się drugi raz. Sprawdź pliki gry: {verify} Potem naciśnij „Ponów”. Nie pomogło — pobierz dziennik ({logs}) i wyślij go do wsparcia. Nic nie zostało zapisane w grze.",
    ],
  "Astral не смог подготовить update.rpf к возврату без модов": [
    "Astral не зміг підготувати update.rpf до повернення без модів",
    "Astral couldn’t prepare update.rpf for restoring without mods",
    "Astral konnte update.rpf nicht für die Wiederherstellung ohne Mods vorbereiten",
    "Astral nie zdołał przygotować update.rpf do przywrócenia bez modów",
  ],
  "Чтобы вернуть игру без модов, Astral берёт за основу копию update.rpf без своих записей. Подготовить её не вышло (причина — в «Подробностях»). Проверьте файлы игры: {verify} Затем снова нажмите «Вернуть GTA V без модов». Не помогло — скачайте журнал ({logs}) и пришлите в поддержку. Игра не тронута.":
    [
      "Щоб повернути гру без модів, Astral бере за основу копію update.rpf без своїх записів. Підготувати її не вдалося (причина — у «Подробицях»). Перевірте файли гри: {verify} Потім знову натисніть «Повернути GTA V без модів». Не допомогло — завантажте журнал ({logs}) і надішліть у підтримку. Гру не зачеплено.",
      "To restore the game without mods, Astral uses a copy of update.rpf without its own entries as the base. Preparing it failed (the reason is in Details). Verify the game files: {verify} Then press “Restore GTA V without mods” again. If that doesn’t help, download the log ({logs}) and send it to support. The game was not touched.",
      "Um das Spiel ohne Mods wiederherzustellen, nimmt Astral eine Kopie von update.rpf ohne eigene Einträge als Grundlage. Sie ließ sich nicht vorbereiten (den Grund findest du unter „Details“). Prüfe die Spieldateien: {verify} Drücke dann erneut „GTA V ohne Mods wiederherstellen“. Hilft das nicht, lade das Protokoll herunter ({logs}) und schicke es an den Support. Das Spiel wurde nicht angetastet.",
      "Aby przywrócić grę bez modów, Astral bierze za podstawę kopię update.rpf bez własnych wpisów. Nie udało się jej przygotować (powód jest w „Szczegółach”). Sprawdź pliki gry: {verify} Potem znowu naciśnij „Przywróć GTA V bez modów”. Nie pomogło — pobierz dziennik ({logs}) i wyślij go do wsparcia. Gra nie została naruszona.",
    ],
  "Копию игры «до Astral» не проверить": [
    "Копію гри «до Astral» не перевірити",
    "The “before Astral” copy of the game can’t be checked",
    "Die Kopie des Spiels „vor Astral“ lässt sich nicht prüfen",
    "Nie da się sprawdzić kopii gry „sprzed Astral”",
  ],
  "В ней могла остаться громкость из микшера звука, а сверить её не с чем: копии файла игры у Astral нет, она устарела или не читается. Чтобы не вернуть игре приглушённый звук, Astral ничего не менял. Проверьте файлы игры: {verify} Затем снова нажмите «Вернуть GTA V без модов». Игра не тронута.":
    [
      "У ній могла лишитися гучність із мікшера звуку, а звірити її нема з чим: копії файлу гри в Astral немає, вона застаріла або не читається. Щоб не повернути грі приглушений звук, Astral нічого не змінював. Перевірте файли гри: {verify} Потім знову натисніть «Повернути GTA V без модів». Гру не зачеплено.",
      "It may still carry volume from the sound mixer, and there is nothing to compare it with: Astral’s copy of the game file is missing, out of date or unreadable. So as not to give the game muffled sound back, Astral changed nothing. Verify the game files: {verify} Then press “Restore GTA V without mods” again. The game was not touched.",
      "Darin kann noch Lautstärke aus dem Soundmixer stecken, und es gibt nichts, womit sie sich abgleichen ließe: Die Kopie der Spieldatei bei Astral fehlt, ist veraltet oder nicht lesbar. Damit das Spiel keinen gedämpften Ton zurückbekommt, hat Astral nichts geändert. Prüfe die Spieldateien: {verify} Drücke dann erneut „GTA V ohne Mods wiederherstellen“. Das Spiel wurde nicht angetastet.",
      "Mogła w niej zostać głośność z miksera dźwięku, a nie ma jej z czym porównać: kopii pliku gry w Astral nie ma, jest nieaktualna albo nie da się jej odczytać. Żeby nie przywrócić grze przytłumionego dźwięku, Astral niczego nie zmienił. Sprawdź pliki gry: {verify} Potem znowu naciśnij „Przywróć GTA V bez modów”. Gra nie została naruszona.",
    ],
};
