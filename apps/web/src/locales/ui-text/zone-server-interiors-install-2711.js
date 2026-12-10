/*
 * «Интерьеры серверов», установка (27.11.2026, int-install): подпись у кнопки и отказы сборщика
 * (`apps/desktop/src/server-interiors/install.js`). Русская строка → [uk, en, de, pl]. Строки со вставками {n} — те же,
 * что в `SERVER_INTERIORS_REFUSALS`: слой перевода разметки ищет их по ключу.
 */

export const zoneServerInteriorsInstall2711 = {
  "Ставится в слой Astral поверх файлов сервера. На сервере в игре ещё не проверено. Снятие возвращает как было":
    [
      "Ставиться в шар Astral поверх файлів сервера. На сервері в грі ще не перевірено. Зняття повертає як було",
      "Installed into the Astral layer on top of the server files. Not yet checked on the server in the game. Removing it restores everything as it was",
      "Wird in die Astral-Ebene über den Serverdateien installiert. Auf dem Server im Spiel noch nicht geprüft. Das Entfernen stellt alles wieder her, wie es war",
      "Instaluje się w warstwie Astral nad plikami serwera. Na serwerze w grze jeszcze niesprawdzone. Usunięcie przywraca wszystko jak było",
    ],
  "Снять интерьеры серверов Astral — в игре всё станет как было, остальное на месте":
    [
      "Зняти інтер’єри серверів Astral — у грі все стане як було, решта на місці",
      "Remove the Astral server interiors — everything in the game goes back to how it was, the rest stays",
      "Astral-Server-Innenräume entfernen — im Spiel wird alles wieder wie vorher, der Rest bleibt",
      "Usuń wnętrza serwerów Astral — w grze wszystko wróci do stanu sprzed zmian, reszta zostaje",
    ],
  "Записи «{0}» и «{1}» стоят на одном интерьере и правят «{2}» по-разному — оставьте одну правку.":
    [
      "Записи «{0}» і «{1}» стоять на одному інтер’єрі й правлять «{2}» по-різному — залиште одну правку.",
      "The entries “{0}” and “{1}” sit on the same interior and edit “{2}” differently — keep one edit.",
      "Die Einträge „{0}“ und „{1}“ liegen auf demselben Innenraum und ändern „{2}“ unterschiedlich — behalte eine Änderung.",
      "Wpisy „{0}” i „{1}” dotyczą tego samego wnętrza i różnie zmieniają „{2}” — zostaw jedną zmianę.",
    ],
  "Модель «{0}» интерьера «{1}» не записана: клиент сервера принимает только модели с прежним строением, а эта правка его меняет — остаётся модель сервера.":
    [
      "Модель «{0}» інтер’єра «{1}» не записано: клієнт сервера приймає лише моделі з колишньою будовою, а ця правка її змінює — лишається модель сервера.",
      "The model “{0}” of the interior “{1}” was not written: the server client accepts only models with the same structure, and this edit changes it — the server’s model stays.",
      "Das Modell „{0}“ des Innenraums „{1}“ wurde nicht geschrieben: Der Server-Client akzeptiert nur Modelle mit unverändertem Aufbau, und diese Änderung ändert ihn — das Servermodell bleibt.",
      "Model „{0}” wnętrza „{1}” nie został zapisany: klient serwera przyjmuje tylko modele o niezmienionej budowie, a ta zmiana ją zmienia — zostaje model serwera.",
    ],
  "Блеск модели «{0}» интерьера «{1}» не записан: он меняет строение модели, которое клиент сервера не принимает; перекраска листов осталась.":
    [
      "Блиск моделі «{0}» інтер’єра «{1}» не записано: він змінює будову моделі, яку клієнт сервера не приймає; перефарбування листів залишилось.",
      "The gloss of the model “{0}” of the interior “{1}” was not written: it changes the model structure, which the server client does not accept; the sheet recolouring stays.",
      "Der Glanz des Modells „{0}“ des Innenraums „{1}“ wurde nicht geschrieben: Er ändert den Aufbau des Modells, den der Server-Client nicht akzeptiert; die Umfärbung der Texturen bleibt.",
      "Połysk modelu „{0}” wnętrza „{1}” nie został zapisany: zmienia budowę modelu, której klient serwera nie przyjmuje; przemalowanie arkuszy zostaje.",
    ],
  "На Majestic правки типов интерьера «{0}» (спрятать вещь, слой «добавлено Astral») пока не ставятся: не проверено в игре.":
    [
      "На Majestic правки типів інтер’єра «{0}» (сховати річ, шар «додано Astral») поки не встановлюються: не перевірено в грі.",
      "On Majestic, edits to the types of the interior “{0}” (hide an item, the “added by Astral” layer) are not installed yet: not checked in the game.",
      "Auf Majestic werden Änderungen an den Typen des Innenraums „{0}“ (Objekt verstecken, Ebene „von Astral hinzugefügt“) noch nicht installiert: im Spiel nicht geprüft.",
      "Na Majestic zmiany typów wnętrza „{0}” (ukrycie rzeczy, warstwa „dodane przez Astral”) nie są jeszcze instalowane: niesprawdzone w grze.",
    ],
  "Правок нет — ставить нечего.": [
    "Правок немає — встановлювати нічого.",
    "There are no edits — nothing to install.",
    "Es gibt keine Änderungen — nichts zu installieren.",
    "Brak zmian — nie ma czego instalować.",
  ],
  "Интерьеры серверов ставятся рядом с файлами вашей игры — подключите GTA V.":
    [
      "Інтер’єри серверів встановлюються поряд із файлами вашої гри — підключіть GTA V.",
      "Server interiors are installed next to your game files — connect GTA V.",
      "Server-Innenräume werden neben deinen Spieldateien installiert — verbinde GTA V.",
      "Wnętrza serwerów instalują się obok plików twojej gry — podłącz GTA V.",
    ],
  "Интерьера «{0}» нет в списке этой версии Astral — обновите Astral.": [
    "Інтер’єра «{0}» немає у списку цієї версії Astral — оновіть Astral.",
    "The interior “{0}” is not in the list of this Astral version — update Astral.",
    "Den Innenraum „{0}“ gibt es in der Liste dieser Astral-Version nicht — aktualisiere Astral.",
    "Wnętrza „{0}” nie ma na liście tej wersji Astral — zaktualizuj Astral.",
  ],
  "У интерьера «{0}» в списке нет номера в каталоге — поставить его нельзя.": [
    "В інтер’єра «{0}» у списку немає номера в каталозі — встановити його не можна.",
    "The interior “{0}” has no catalog number in the list — it cannot be installed.",
    "Der Innenraum „{0}“ hat in der Liste keine Katalognummer — er kann nicht installiert werden.",
    "Wnętrze „{0}” nie ma na liście numeru w katalogu — nie można go zainstalować.",
  ],
  "Интерьера «{0}» нет среди ваших файлов: укажите папку с файлами сервера, где он лежит, и нажмите «Установить» ещё раз.":
    [
      "Інтер’єра «{0}» немає серед ваших файлів: вкажіть теку з файлами сервера, де він лежить, і натисніть «Встановити» ще раз.",
      "The interior “{0}” is not among your files: choose the folder with the server files where it is, and press “Install” again.",
      "Der Innenraum „{0}“ ist nicht unter deinen Dateien: Wähle den Ordner mit den Serverdateien, in dem er liegt, und drücke noch einmal „Installieren“.",
      "Wnętrza „{0}” nie ma wśród twoich plików: wskaż folder z plikami serwera, w którym leży, i naciśnij „Zainstaluj” jeszcze raz.",
    ],
  "Файл «{0}» интерьера «{1}» уже есть в самой игре — правка файла игры не ставится.":
    [
      "Файл «{0}» інтер’єра «{1}» уже є в самій грі — правка файлу гри не встановлюється.",
      "The file “{0}” of the interior “{1}” already exists in the game itself — edits to a game file are not installed.",
      "Die Datei „{0}“ des Innenraums „{1}“ gibt es schon im Spiel selbst — Änderungen an einer Spieldatei werden nicht installiert.",
      "Plik „{0}” wnętrza „{1}” już istnieje w samej grze — zmiany pliku gry nie są instalowane.",
    ],
  "Правки затронут {0} файлов — больше предела в {1} за один раз.": [
    "Правки зачеплять {0} файлів — більше за ліміт у {1} за один раз.",
    "The edits would touch {0} files — more than the limit of {1} per install.",
    "Die Änderungen betreffen {0} Dateien — mehr als die Grenze von {1} pro Durchgang.",
    "Zmiany obejmą {0} plików — więcej niż limit {1} na jedną instalację.",
  ],
  "Правки интерьера «{0}» не коснулись ни одного файла: листы и вещи из работы не нашлись ни в файлах пака, ни у штатных вещей игры.":
    [
      "Правки інтер’єра «{0}» не торкнулися жодного файлу: листи та речі з роботи не знайшлися ні у файлах паку, ні у штатних речей гри.",
      "The edits to the interior “{0}” touched no file: the sheets and items from the work were found neither in the pack files nor among the game's stock items.",
      "Die Änderungen am Innenraum „{0}“ betreffen keine Datei: Die Texturen und Objekte aus der Arbeit wurden weder in den Paketdateien noch bei den Standardobjekten des Spiels gefunden.",
      "Zmiany wnętrza „{0}” nie dotknęły żadnego pliku: arkuszy i rzeczy z pracy nie znaleziono ani w plikach paczki, ani wśród standardowych rzeczy gry.",
    ],
  "Вещь «{0}» интерьера «{1}» названа неверно: нужен номер или «помещение:номер».":
    [
      "Річ «{0}» інтер’єра «{1}» названо хибно: потрібен номер або «приміщення:номер».",
      "The item “{0}” of the interior “{1}” is named wrongly: a number or “room:number” is needed.",
      "Das Objekt „{0}“ des Innenraums „{1}“ ist falsch benannt: Nötig ist eine Nummer oder „Raum:Nummer“.",
      "Rzecz „{0}” wnętrza „{1}” jest źle nazwana: potrzebny jest numer albo „pomieszczenie:numer”.",
    ],
  "Помещения «{0}» нет в интерьере «{1}» — слой «добавлено Astral» собран для другой версии пака.":
    [
      "Приміщення «{0}» немає в інтер’єрі «{1}» — шар «додано Astral» зібрано для іншої версії паку.",
      "The room “{0}” is not in the interior “{1}” — the “added by Astral” layer was built for another version of the pack.",
      "Den Raum „{0}“ gibt es im Innenraum „{1}“ nicht — die Ebene „von Astral hinzugefügt“ wurde für eine andere Paketversion gebaut.",
      "Pomieszczenia „{0}” nie ma we wnętrzu „{1}” — warstwa „dodane przez Astral” została zbudowana dla innej wersji paczki.",
    ],
  "Запись слоя «добавлено Astral» интерьера «{0}» не читается — обновите Astral.":
    [
      "Запис шару «додано Astral» інтер’єра «{0}» не читається — оновіть Astral.",
      "An entry of the “added by Astral” layer of the interior “{0}” cannot be read — update Astral.",
      "Ein Eintrag der Ebene „von Astral hinzugefügt“ des Innenraums „{0}“ ist nicht lesbar — aktualisiere Astral.",
      "Wpis warstwy „dodane przez Astral” wnętrza „{0}” nie daje się odczytać — zaktualizuj Astral.",
    ],
  "Слоя «добавлено Astral» «{0}» интерьера «{1}» в этой версии Astral нет — обновите Astral или выключите слой.":
    [
      "Шару «додано Astral» «{0}» інтер’єра «{1}» у цій версії Astral немає — оновіть Astral або вимкніть шар.",
      "The “added by Astral” layer “{0}” of the interior “{1}” is not in this Astral version — update Astral or turn the layer off.",
      "Die Ebene „von Astral hinzugefügt“ „{0}“ des Innenraums „{1}“ gibt es in dieser Astral-Version nicht — aktualisiere Astral oder schalte die Ebene aus.",
      "Warstwy „dodane przez Astral” „{0}” wnętrza „{1}” nie ma w tej wersji Astral — zaktualizuj Astral albo wyłącz warstwę.",
    ],
  "нет такой вещи в файлах пака": [
    "немає такої речі у файлах паку",
    "there is no such item in the pack files",
    "ein solches Objekt gibt es in den Paketdateien nicht",
    "w plikach paczki nie ma takiej rzeczy",
  ],
  "вещь набора, а не помещения: спрятать нельзя": [
    "річ набору, а не приміщення: сховати не можна",
    "an item of a set, not of the room: it cannot be hidden",
    "Objekt eines Sets, nicht des Raums: Es lässt sich nicht verstecken",
    "rzecz zestawu, a nie pomieszczenia: nie można jej ukryć",
  ],
  "штатная вещь игры: модели у сервера нет": [
    "штатна річ гри: моделі в сервера немає",
    "stock game item: the server has no model for it",
    "Standardobjekt des Spiels: Der Server hat kein Modell dafür",
    "standardowa rzecz gry: serwer nie ma dla niej modelu",
  ],
  "штатная модель не нашлась в вашей игре: вещь осталась как была": [
    "штатна модель не знайшлася у вашій грі: річ залишилася як була",
    "the stock model was not found in your game: the item stays as it was",
    "Das Standardmodell wurde in Ihrem Spiel nicht gefunden: Das Objekt bleibt, wie es war",
    "standardowego modelu nie znaleziono w Twojej grze: rzecz została bez zmian",
  ],
  "у вещи составная модель .yft: своя копия таких вещей пока не ставится": [
    "у речі складена модель .yft: власна копія таких речей поки не ставиться",
    "this item uses a fragment .yft model: a copy of its own is not installed for such items yet",
    "Dieses Objekt hat ein zusammengesetztes .yft-Modell: Für solche Objekte wird noch keine eigene Kopie installiert",
    "ta rzecz ma złożony model .yft: własna kopia takich rzeczy nie jest jeszcze instalowana",
  ],
  "листы вещи не прочитались": [
    "листи речі не прочиталися",
    "the sheets of the item could not be read",
    "die Texturen des Objekts konnten nicht gelesen werden",
    "arkusze rzeczy nie zostały odczytane",
  ],
  "здание снаружи собрано из карт пака: правка части по номеру пока не ставится": [
    "будівлю зовні зібрано з мап паку: правка частини за номером поки не встановлюється",
    "the exterior building is made from the pack’s maps: edits to a part by number are not installed yet",
    "Das Außengebäude besteht aus den Karten des Pakets: Änderungen an einem Teil per Nummer werden noch nicht installiert",
    "budynek z zewnątrz jest złożony z map paczki: zmiany części według numeru nie są jeszcze instalowane",
  ],
  "встала в комнату «{0}», а в слое — «{1}»": [
    "стала в кімнату «{0}», а в шарі — «{1}»",
    "ended up in the room “{0}”, while the layer says “{1}”",
    "ist im Raum „{0}“ gelandet, in der Ebene steht „{1}“",
    "trafiła do pokoju „{0}”, a w warstwie jest „{1}”",
  ],
  "файл есть в самой игре: библиотека не ставится": [
    "файл є в самій грі: бібліотека не встановлюється",
    "the file already exists in the game itself: the library is not installed",
    "Die Datei gibt es schon im Spiel selbst: Die Bibliothek wird nicht installiert",
    "plik już istnieje w samej grze: biblioteka nie jest instalowana",
  ],
  "нет такой части здания в сборке мира": [
    "такої частини будівлі немає у збірці світу",
    "there is no such building part in the world build",
    "einen solchen Gebäudeteil gibt es im Weltaufbau nicht",
    "w złożeniu świata nie ma takiej części budynku",
  ],
  "здание в мире — запись карты игры, спрятать часть пока нельзя": [
    "будівля у світі — запис мапи гри, сховати частину поки не можна",
    "the building in the world is a game map entry: a part cannot be hidden yet",
    "Das Gebäude in der Welt ist ein Eintrag der Spielkarte: Einen Teil zu verstecken ist noch nicht möglich",
    "budynek w świecie to wpis mapy gry: ukrycie części jest na razie niemożliwe",
  ],
  "файл модели здания не найден в игре": [
    "файл моделі будівлі не знайдено в грі",
    "the building model file was not found in the game",
    "Die Modelldatei des Gebäudes wurde im Spiel nicht gefunden",
    "nie znaleziono w grze pliku modelu budynku",
  ],
  "листа нет у частей здания снаружи": [
    "листа немає у частин будівлі зовні",
    "the exterior building parts do not have this sheet",
    "Die Teile des Außengebäudes haben diese Textur nicht",
    "części budynku z zewnątrz nie mają tego arkusza",
  ],
  "Лист «{0}» интерьера «{1}» не залит чёрным: это свечение, от чёрного лампа погаснет — лист остался как на сервере.": [
    "Лист «{0}» інтер’єра «{1}» не залито чорним: це світіння, від чорного лампа погасне — лист лишився як на сервері.",
    "The sheet “{0}” of the interior “{1}” was not filled with black: it is a glow sheet, black would switch the lamp off — the sheet stays as on the server.",
    "Die Textur „{0}“ des Innenraums „{1}“ wurde nicht schwarz gefüllt: Sie ist eine Leuchttextur, bei Schwarz würde die Lampe ausgehen — die Textur bleibt wie auf dem Server.",
    "Arkusz „{0}” wnętrza „{1}” nie został zalany czernią: to arkusz świecenia, od czerni lampa by zgasła — arkusz został jak na serwerze.",
  ],
  "Цвет листа «{0}» интерьера «{1}» поднят до нижнего порога яркости: в игре чёрное на чёрном не видно, оттенок и рисунок листа сохранены.": [
    "Колір листа «{0}» інтер’єра «{1}» піднято до нижнього порогу яскравості: у грі чорне на чорному не видно, відтінок і малюнок листа збережено.",
    "The colour of the sheet “{0}” of the interior “{1}” was raised to the lower brightness limit: black on black is invisible in the game; the hue and pattern of the sheet are kept.",
    "Die Farbe der Textur „{0}“ des Innenraums „{1}“ wurde auf die untere Helligkeitsgrenze angehoben: Schwarz auf Schwarz ist im Spiel unsichtbar, Farbton und Muster der Textur bleiben erhalten.",
    "Kolor arkusza „{0}” wnętrza „{1}” został podniesiony do dolnego progu jasności: czerń na czerni w grze jest niewidoczna, odcień i wzór arkusza zostały zachowane.",
  ],
  "блеск не лёг ни в одну модель: его принимают только модели .ydr с блестящим шейдером": [
    "блиск не ліг на жодну модель: його приймають лише моделі .ydr із блискучим шейдером",
    "the gloss did not land on any model: only .ydr models with a glossy shader accept it",
    "der Glanz ist auf keinem Modell gelandet: Ihn nehmen nur .ydr-Modelle mit einem Glanz-Shader an",
    "połysk nie trafił na żaden model: przyjmują go tylko modele .ydr z błyszczącym shaderem",
  ],
  "В update.rpf игры не осталось места для интерьеров": [
    "В update.rpf гри не залишилось місця для інтер’єрів",
    "There is no room left in the game’s update.rpf for the interiors",
    "In der update.rpf des Spiels ist kein Platz mehr für die Innenräume",
    "W update.rpf gry nie ma już miejsca na wnętrza",
  ],
  "Снимите другие наборы Astral (в мастерской — «Снять из игры») или часть правок интерьера и нажмите «Повторить». В игру ничего не записано.": [
    "Зніміть інші набори Astral (у майстерні — «Зняти з гри») або частину правок інтер’єра і натисніть «Повторити». У гру нічого не записано.",
    "Remove other Astral sets (in the workshop — “Remove from the game”) or some of the interior edits and press “Retry”. Nothing was written to the game.",
    "Entferne andere Astral-Sets (in der Werkstatt — „Aus dem Spiel entfernen“) oder einen Teil der Innenraum-Änderungen und drücke „Wiederholen“. Im Spiel wurde nichts verändert.",
    "Usuń inne zestawy Astral (w warsztacie — „Usuń z gry”) albo część zmian wnętrza i naciśnij „Ponów”. Nic nie zostało zapisane w grze.",
  ],
  "Игра вылетела: клиент Majestic не принял файл «{0}» из интерьера «{1}», который поставил Astral.": [
    "Гра вилетіла: клієнт Majestic не прийняв файл «{0}» з інтер’єру «{1}», який поставив Astral.",
    "The game crashed: the Majestic client rejected the file “{0}” from the interior “{1}” installed by Astral.",
    "Das Spiel ist abgestürzt: Der Majestic-Client hat die Datei „{0}“ aus dem von Astral installierten Innenraum „{1}“ abgelehnt.",
    "Gra się zawiesiła: klient Majestic odrzucił plik „{0}” z wnętrza „{1}”, które zainstalował Astral.",
  ],
  "Игра вылетела: клиент Majestic не принял файл «{0}», который поставил Astral.": [
    "Гра вилетіла: клієнт Majestic не прийняв файл «{0}», який поставив Astral.",
    "The game crashed: the Majestic client rejected the file “{0}” installed by Astral.",
    "Das Spiel ist abgestürzt: Der Majestic-Client hat die von Astral installierte Datei „{0}“ abgelehnt.",
    "Gra się zawiesiła: klient Majestic odrzucił plik „{0}”, który zainstalował Astral.",
  ],
  "облик одной вещи ставится только на модель .ydr: у этой вещи модель другого вида": [
    "вигляд однієї речі ставиться лише на модель .ydr: у цієї речі модель іншого виду",
    "the look of a single item is applied only to .ydr models: this item has a model of another kind",
    "Das Aussehen eines einzelnen Objekts wird nur auf .ydr-Modelle angewendet: Dieses Objekt hat ein Modell anderer Art",
    "wygląd pojedynczej rzeczy jest stosowany tylko do modeli .ydr: ta rzecz ma model innego rodzaju",
  ],
  "у листа «{0}» ставятся цвет и блеск, поля «{1}» вещи пока не легли": [
    "у аркуша «{0}» ставляться колір і блиск, поля «{1}» речі поки не лягли",
    "for the sheet “{0}” colour and gloss are applied; the fields “{1}” did not apply to a single item yet",
    "Für die Textur „{0}“ werden Farbe und Glanz angewendet; die Felder „{1}“ gelten für ein einzelnes Objekt noch nicht",
    "dla arkusza „{0}” stosowane są kolor i połysk; pola „{1}” nie zadziałały jeszcze dla pojedynczej rzeczy",
  ],
  "листа «{0}» нет у модели вещи": [
    "аркуша «{0}» немає в моделі речі",
    "the sheet “{0}” is not in the item’s model",
    "Die Textur „{0}“ gibt es im Modell des Objekts nicht",
    "arkusza „{0}” nie ma w modelu rzeczy",
  ],
  "обликов вещей больше {0}: эта вещь осталась как была": [
    "виглядів речей більше {0}: ця річ залишилася як була",
    "there are more than {0} item looks: this item was left as it was",
    "Es gibt mehr als {0} Objektansichten: Dieses Objekt blieb unverändert",
    "wyglądów rzeczy jest więcej niż {0}: ta rzecz pozostała bez zmian",
  ],
  "копия модели вещи не собралась: вещь осталась как была": [
    "копія моделі речі не зібралася: річ залишилася як була",
    "the item model copy could not be built: the item was left as it was",
    "Die Kopie des Objektmodells konnte nicht erstellt werden: Das Objekt blieb unverändert",
    "nie udało się zbudować kopii modelu rzeczy: rzecz pozostała bez zmian",
  ],
  "лист «{0}» не удалось записать: файл не принял правку, лист остался как в игре": [
    "аркуш «{0}» не вдалося записати: файл не прийняв правку, аркуш залишився як у грі",
    "the sheet “{0}” could not be written: the file did not accept the edit, the sheet stayed as in the game",
    "Die Textur „{0}“ konnte nicht geschrieben werden: Die Datei hat die Änderung nicht angenommen, die Textur blieb wie im Spiel",
    "arkusza „{0}” nie udało się zapisać: plik nie przyjął zmiany, arkusz został jak w grze",
  ],
  "стены, пол и потолок помещения спрятать нельзя: в игре не останется комнаты": [
    "стіни, підлогу й стелю приміщення сховати не можна: у грі не залишиться кімнати",
    "the walls, floor and ceiling of the room cannot be hidden: the game would be left without a room",
    "Wände, Boden und Decke des Raums lassen sich nicht verstecken: Im Spiel bliebe kein Raum übrig",
    "ścian, podłogi i sufitu pomieszczenia nie można ukryć: w grze nie zostałoby pomieszczenia",
  ],
  "Интерьер «{0}»: добавленные Astral вещи показаны только в окне, на сервере их ставит скрипт — в игру Astral их не пишет.":
    [
      "Інтер’єр «{0}»: додані Astral речі показані лише у вікні, на сервері їх ставить скрипт — у гру Astral їх не записує.",
      "Interior “{0}”: items added by Astral are only shown in the window. On the server a script places them, and Astral does not write them into the game.",
      "Innenraum „{0}“: Die von Astral hinzugefügten Objekte werden nur im Fenster gezeigt. Auf dem Server stellt sie ein Skript auf, Astral schreibt sie nicht ins Spiel.",
      "Wnętrze „{0}”: rzeczy dodane przez Astral widać tylko w oknie. Na serwerze stawia je skrypt, a Astral nie zapisuje ich do gry.",
    ],
  "Здание интерьера «{0}» снаружи перекрашено вблизи, а издалека остаётся штатным: дальние виды здания Astral пока не красит.": [
    "Будівлю інтер’єру «{0}» ззовні перефарбовано зблизька, а здалеку вона лишається штатною: дальні види будівлі Astral поки не фарбує.",
    "The exterior of the building of the interior “{0}” is recoloured up close but stays stock from far away: Astral does not recolour the distant views of the building yet.",
    "Das Gebäude des Innenraums „{0}“ ist von außen aus der Nähe umgefärbt, aus der Ferne bleibt es wie im Spiel: Astral färbt die Fernansichten des Gebäudes noch nicht um.",
    "Budynek wnętrza „{0}” z zewnątrz jest przemalowany z bliska, a z daleka zostaje standardowy: dalekich widoków budynku Astral jeszcze nie maluje.",
  ],
};
