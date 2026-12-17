/*
 * Majestic пропускает пакеты Astral `astral_audio` и `astral_places` (15.12.2026, журнал игрока: «Skipping game DLC … not whitelisted»): слова отказа вместо тихого «установлено» при пустой игре
 * (`features/workshop/install-queue/tasks/rp-update-notes.js`). Новых слов про «переустановите» для уже стоящих работ нет (запрет владельца 23.11.2026). Главный процесс присылает КОД отказа (`apps/desktop/src/majestic-skipped-packs.js`), слова собирает окно.
 * В словах нет «пакет» и «контейнер»: человеку нужно «где видно и что делать». Русская строка → [uk, en, de, pl]; французский — `fr/zone-majestic-skipped-packs-1512.js`.
 * Вставки {0}…{3} — названия кнопок и разделов из словаря окна («Только сюжет», «Настройки», «GTA V», «Где играю»), поэтому подписи на экране и в словах совпадают.
 */
export const zoneMajesticSkipped1512 = {
  "Для сюжетной игры выберите «{0}» в разделе «{1} → {2} → {3}» и примените снова.":
    [
      "Для сюжетної гри виберіть «{0}» у розділі «{1} → {2} → {3}» і застосуйте знову.",
      "For the story game, choose “{0}” in “{1} → {2} → {3}” and apply again.",
      "Für das Story-Spiel wähle „{0}“ unter „{1} → {2} → {3}“ und wende erneut an.",
      "Do gry fabularnej wybierz „{0}” w sekcji „{1} → {2} → {3}” i zastosuj ponownie.",
    ],
  "Звук из студии не поставить для Majestic: клиент Majestic не загружает файлы Astral, в которые он ложится, и на сервере его не было бы слышно. Ничего не установлено.":
    [
      "Звук зі студії не поставити для Majestic: клієнт Majestic не завантажує файли Astral, у які він лягає, і на сервері його не було б чути. Нічого не встановлено.",
      "A studio sound cannot be installed for Majestic: the Majestic client does not load the Astral files it goes into, so it would not be heard on the server. Nothing was installed.",
      "Ein Studio-Sound lässt sich für Majestic nicht installieren: Der Majestic-Client lädt die Astral-Dateien, in die er kommt, nicht, deshalb wäre er auf dem Server nicht zu hören. Es wurde nichts installiert.",
      "Dźwięku ze studia nie da się zainstalować dla Majestic: klient Majestic nie wczytuje plików Astral, do których on trafia, więc na serwerze nie byłoby go słychać. Nic nie zostało zainstalowane.",
    ],
  "Прежним способом эту работу для Majestic тоже не поставить: клиент Majestic не загружает файлы, в которые она тогда легла бы. Ничего не установлено.":
    [
      "Попереднім способом цю роботу для Majestic теж не поставити: клієнт Majestic не завантажує файли, у які вона тоді лягла б. Нічого не встановлено.",
      "The old way cannot install this work for Majestic either: the Majestic client does not load the files it would then go into. Nothing was installed.",
      "Auf die alte Weise lässt sich diese Arbeit für Majestic ebenfalls nicht installieren: Der Majestic-Client lädt die Dateien, in die sie dann käme, nicht. Es wurde nichts installiert.",
      "Starym sposobem tej pracy dla Majestic też nie da się zainstalować: klient Majestic nie wczytuje plików, do których by wtedy trafiła. Nic nie zostało zainstalowane.",
    ],
};
