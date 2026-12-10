/*
 * Режим Rockstar, правка 29.11.2026: строки новой зоны. Порядок языков тот же,
 * что в `rockstar-mode-copy.js`: ru, uk, en, de, pl, fr. Файл подмешивается
 * в таблицу журнала одной строкой, чтобы не ссориться с чужими правками словаря.
 *
 *   LOG_2811      — коды журнала `write:*` (сверка после записи в игру) и новые `writer-busy`;
 *   EXPOSED       — причины, по которым моды после записи остались видны лаунчеру Rockstar;
 *   TEXT_2811     — строки страницы: состояние «моды видны лаунчеру» и фаза по каждому архиву.
 */

export const LOG_2811 = {
  "write:parked": [
    "Моды убраны в образ, в игре файл Rockstar: {rel}, {size} байт",
    "Моди прибрано в образ, у грі файл Rockstar: {rel}, {size} байт",
    "Mods moved into the image, the game holds the Rockstar file: {rel}, {size} bytes",
    "Mods ins Abbild verschoben, im Spiel liegt die Rockstar-Datei: {rel}, {size} Bytes",
    "Mody przeniesiono do obrazu, w grze leży plik Rockstar: {rel}, {size} B",
    "Mods déplacés dans l'image, le jeu contient le fichier Rockstar : {rel}, {size} octets",
  ],
  "write:idle": [
    "{rel}: в игре файл Rockstar ({size} байт), модов в этом архиве нет",
    "{rel}: у грі файл Rockstar ({size} байт), модів у цьому архіві немає",
    "{rel}: the game holds the Rockstar file ({size} bytes), no mods in this archive",
    "{rel}: im Spiel liegt die Rockstar-Datei ({size} Bytes), keine Mods in diesem Archiv",
    "{rel}: w grze leży plik Rockstar ({size} B), w tym archiwum nie ma modów",
    "{rel} : le jeu contient le fichier Rockstar ({size} octets), aucun mod dans cette archive",
  ],
  "write:exposed": [
    "{rel}: моды остались в игре, лаунчер Rockstar их увидит — {reason}",
    "{rel}: моди залишилися в грі, лаунчер Rockstar їх побачить — {reason}",
    "{rel}: the mods stayed in the game and the Rockstar launcher will see them — {reason}",
    "{rel}: die Mods sind im Spiel geblieben, der Rockstar-Launcher sieht sie — {reason}",
    "{rel}: mody zostały w grze, launcher Rockstar je zobaczy — {reason}",
    "{rel} : les mods sont restés dans le jeu, le launcher Rockstar les verra — {reason}",
  ],
  "write:launcher-file": [
    "{rel}: в игре лежит другой файл ({size} байт) — это файл лаунчера, он станет оригиналом; моды встанут на него заново",
    "{rel}: у грі лежить інший файл ({size} байт) — це файл лаунчера, він стане оригіналом; моди стануть на нього заново",
    "{rel}: a different file ({size} bytes) is in the game — it is the launcher's file and becomes the original; the mods will be rebuilt on it",
    "{rel}: im Spiel liegt eine andere Datei ({size} Bytes) — es ist die Datei des Launchers und wird zum Original; die Mods werden darauf neu aufgebaut",
    "{rel}: w grze leży inny plik ({size} B) — to plik launchera, stanie się oryginałem; mody zostaną zbudowane na nim od nowa",
    "{rel} : un autre fichier ({size} octets) est dans le jeu — c'est celui du launcher, il devient l'original ; les mods seront reconstruits dessus",
  ],
  "write:capture-failed": [
    "{rel}: не удалось запомнить файл лаунчера — моды не трогаю",
    "{rel}: не вдалося запам'ятати файл лаунчера — моди не чіпаю",
    "{rel}: could not remember the launcher's file — leaving the mods alone",
    "{rel}: Datei des Launchers konnte nicht gesichert werden — Mods bleiben unberührt",
    "{rel}: nie udało się zapamiętać pliku launchera — nie ruszam modów",
    "{rel} : impossible de mémoriser le fichier du launcher — je ne touche pas aux mods",
  ],
  "write:other-base": [
    "{rel}: моды собраны не на тот файл, что принял лаунчер, — нужна пересборка: нажмите «Вернуть» в «Библиотеке»",
    "{rel}: моди зібрані не на той файл, що прийняв лаунчер, — потрібне перезбирання: натисніть «Повернути» в «Бібліотеці»",
    "{rel}: the mods were built on a different file than the launcher accepted — rebuild needed: press “Restore” in the Library",
    "{rel}: die Mods wurden auf einer anderen Datei gebaut, als der Launcher akzeptiert hat — Neuaufbau nötig: in der Bibliothek „Wiederherstellen“ drücken",
    "{rel}: mody zbudowano na innym pliku niż ten, który przyjął launcher — potrzebna przebudowa: naciśnij „Przywróć” w Bibliotece",
    "{rel} : les mods ont été construits sur un autre fichier que celui accepté par le launcher — reconstruction nécessaire : cliquez sur « Restaurer » dans la Bibliothèque",
  ],
  "disarm:writer-busy": [
    "Окно Astral пишет в игру (PID {pid}) — возврат подождёт",
    "Вікно Astral пише в гру (PID {pid}) — повернення почекає",
    "The Astral window is writing to the game (PID {pid}) — the restore will wait",
    "Das Astral-Fenster schreibt ins Spiel (PID {pid}) — Zurücksetzen wartet",
    "Okno Astral zapisuje do gry (PID {pid}) — przywracanie poczeka",
    "La fenêtre Astral écrit dans le jeu (PID {pid}) — la restauration attendra",
  ],
  "recover:writer-busy": [
    "Окно Astral пишет в игру — восстановление после сбоя не нужно, не трогаю файлы",
    "Вікно Astral пише в гру — відновлення після збою не потрібне, файлів не чіпаю",
    "The Astral window is writing to the game — no crash recovery needed, leaving the files alone",
    "Das Astral-Fenster schreibt ins Spiel — keine Wiederherstellung nötig, Dateien bleiben unberührt",
    "Okno Astral zapisuje do gry — odzyskiwanie po awarii niepotrzebne, nie ruszam plików",
    "La fenêtre Astral écrit dans le jeu — pas de récupération nécessaire, je ne touche pas aux fichiers",
  ],
};

/* Причина, по которой моды видны лаунчеру: ключ — `reason` в записи; порядок языков тот же. */
export const EXPOSED = {
  "no-original": [
    "Astral не знает, какой файл Rockstar положить на место",
    "Astral не знає, який файл Rockstar покласти на місце",
    "Astral does not know which Rockstar file to put back",
    "Astral weiß nicht, welche Rockstar-Datei zurückgelegt werden soll",
    "Astral nie wie, który plik Rockstar odłożyć na miejsce",
    "Astral ne sait pas quel fichier Rockstar remettre en place",
  ],
  "game-alive": [
    "игра запущена, а убрать моды нечем",
    "гра запущена, а прибрати моди нічим",
    "the game is running and there is nothing to swap back",
    "das Spiel läuft und es gibt nichts zum Zurücktauschen",
    "gra jest uruchomiona, a nie ma czym zastąpić modów",
    "le jeu est lancé et il n'y a rien à remettre",
  ],
  "live-not-original": [
    "в игре лежит файл, которого нет ни среди оригиналов, ни среди модов",
    "у грі лежить файл, якого немає ні серед оригіналів, ні серед модів",
    "the game holds a file that is neither an original nor the mods",
    "im Spiel liegt eine Datei, die weder Original noch Mods ist",
    "w grze leży plik, który nie jest ani oryginałem, ani modami",
    "le jeu contient un fichier qui n'est ni un original ni les mods",
  ],
  "park-failed": [
    "убрать моды не вышло (файл занят или нет прав)",
    "прибрати моди не вдалося (файл зайнятий або немає прав)",
    "could not move the mods away (file busy or no permission)",
    "Mods konnten nicht entfernt werden (Datei belegt oder keine Rechte)",
    "nie udało się usunąć modów (plik zajęty lub brak uprawnień)",
    "impossible de retirer les mods (fichier occupé ou droits insuffisants)",
  ],
  "not-parked": [
    "после записи моды не встали в образ",
    "після запису моди не стали в образ",
    "after the write the mods did not go into the image",
    "nach dem Schreiben sind die Mods nicht ins Abbild gewandert",
    "po zapisie mody nie trafiły do obrazu",
    "après l'écriture, les mods ne sont pas passés dans l'image",
  ],
  "no-file": [
    "в игре нет файла на этом месте",
    "у грі немає файлу на цьому місці",
    "there is no file in this place in the game",
    "an dieser Stelle liegt keine Datei im Spiel",
    "w grze nie ma pliku w tym miejscu",
    "il n'y a pas de fichier à cet endroit dans le jeu",
  ],
};

export const TEXT_2811 = {
  stateExposed: [
    "Включён, но моды сейчас видны лаунчеру: {reason}",
    "Увімкнено, але моди зараз видно лаунчеру: {reason}",
    "On, but the mods are currently visible to the launcher: {reason}",
    "Ein, aber die Mods sind für den Launcher gerade sichtbar: {reason}",
    "Włączony, ale mody są teraz widoczne dla launchera: {reason}",
    "Activé, mais les mods sont actuellement visibles pour le launcher : {reason}",
  ],
  phaseTitle: [
    "Архивы",
    "Архіви",
    "Archives",
    "Archive",
    "Archiwa",
    "Archives",
  ],
  phaseParked: [
    "в игре оригинал, моды в образе",
    "у грі оригінал, моди в образі",
    "the original is in the game, the mods are in the image",
    "im Spiel liegt das Original, die Mods im Abbild",
    "w grze jest oryginał, mody w obrazie",
    "l'original est dans le jeu, les mods dans l'image",
  ],
  phaseLive: [
    "моды в игре",
    "моди в грі",
    "the mods are in the game",
    "die Mods sind im Spiel",
    "mody są w grze",
    "les mods sont dans le jeu",
  ],
  phaseOff: [
    "в игре файл Rockstar, моды в нём не стоят",
    "у грі файл Rockstar, модів у ньому немає",
    "the game holds the Rockstar file, no mods in it",
    "im Spiel liegt die Rockstar-Datei, keine Mods darin",
    "w grze jest plik Rockstar, bez modów",
    "le jeu contient le fichier Rockstar, sans mods",
  ],
  phaseStale: [
    "ждёт пересборки на новый файл",
    "чекає перезбирання на новий файл",
    "waiting for a rebuild on the new file",
    "wartet auf Neuaufbau auf der neuen Datei",
    "czeka na przebudowę na nowym pliku",
    "en attente d'une reconstruction sur le nouveau fichier",
  ],
  phaseBroken: [
    "подмена оборвалась, при следующей проверке встанет оригинал",
    "підміна обірвалась, під час наступної перевірки стане оригінал",
    "the swap was interrupted, the original will be put back on the next check",
    "der Austausch wurde unterbrochen, beim nächsten Check kommt das Original zurück",
    "podmiana została przerwana, przy następnym sprawdzeniu wróci oryginał",
    "l'échange a été interrompu, l'original sera remis lors de la prochaine vérification",
  ],
};
