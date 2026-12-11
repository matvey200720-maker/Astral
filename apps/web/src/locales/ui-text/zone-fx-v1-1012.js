/*
 * Вариант 1 мастерской, эффекты (10.12.2026, слово владельца: «вынеси его в код, вынеси в альфу»): попадания и кровь
 * (`ImpactInspectorV1.jsx`), огонь и взрывы (`EnvironmentInspectorV1.jsx`), килл-эффекты (`KillEffectV1.jsx`) — «на месте строки».
 * Строки, которые уже есть в словаре («Всё сразу», «Тонкая настройка», «Какая кровь», «Своя картинка»…), здесь не повторяются.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-fx-v1-1012.js`.
 */

export const zoneFxV11012 = {
  /* Попадания и кровь */
  "Слои попадания": [
    "Шари влучання",
    "Hit layers",
    "Trefferebenen",
    "Warstwy trafienia",
  ],
  "Частицы игры": [
    "Частинки гри",
    "Game particles",
    "Spielpartikel",
    "Cząsteczki z gry",
  ],
  "Слои тела — на голову": [
    "Шари тіла — на голову",
    "Body layers onto the head",
    "Körperebenen auf den Kopf",
    "Warstwy ciała na głowę",
  ],
  "Слои головы — на тело": [
    "Шари голови — на тіло",
    "Head layers onto the body",
    "Kopfebenen auf den Körper",
    "Warstwy głowy na ciało",
  ],
  "эффект|эффекта|эффектов": [
    "ефект|ефекти|ефектів",
    "effect|effects",
    "Effekt|Effekte",
    "efekt|efekty|efektów",
  ],
  "значок|значка|значков": [
    "значок|значки|значків",
    "icon|icons",
    "Symbol|Symbole",
    "ikona|ikony|ikon",
  ],
  "Без эффектов": ["Без ефектів", "No effects", "Keine Effekte", "Bez efektów"],
  "Один цвет крови на всё": [
    "Один колір крові на все",
    "One blood colour for everything",
    "Eine Blutfarbe für alles",
    "Jeden kolor krwi na wszystko",
  ],
  "Сила брызг у всех": [
    "Сила бризок у всіх",
    "Splatter strength for all",
    "Spritzstärke für alle",
    "Siła rozprysku dla wszystkich",
  ],
  "Дальность для зоны": [
    "Дальність для зони",
    "Range for the zone",
    "Reichweite für die Zone",
    "Zasięg dla strefy",
  ],
  "{n} за попадание": [
    "{n} за влучання",
    "{n} per hit",
    "{n} pro Treffer",
    "{n} na trafienie",
  ],
  "Вылет как в игре": [
    "Виліт як у грі",
    "Launch as in the game",
    "Austritt wie im Spiel",
    "Wylot jak w grze",
  ],
  "без эффекта": ["без ефекту", "no effect", "kein Effekt", "bez efektu"],
  "кровь игры": ["кров гри", "game blood", "Spielblut", "krew z gry"],
  "В игре здесь крови нет совсем": [
    "У грі тут крові немає зовсім",
    "No blood here in the game at all",
    "Hier gibt es im Spiel gar kein Blut",
    "W grze nie ma tu krwi wcale",
  ],
  "Штатная Rockstar: у зоны слоёв нет": [
    "Стандартна Rockstar: у зони шарів немає",
    "Stock Rockstar: the zone has no layers",
    "Standard von Rockstar: die Zone hat keine Ebenen",
    "Standardowa Rockstar: strefa nie ma warstw",
  ],
  "Зона без эффекта: в игре здесь не рисуется ничего. Глаз в строке вернёт кровь игры, первый слой — свой эффект.":
    [
      "Зона без ефекту: у грі тут нічого не малюється. Око в рядку поверне кров гри, перший шар — свій ефект.",
      "Zone without an effect: nothing is drawn here in the game. The eye in the row brings back the game blood, a first layer adds your own effect.",
      "Zone ohne Effekt: hier wird im Spiel nichts gezeichnet. Das Auge in der Zeile bringt das Spielblut zurück, eine erste Ebene einen eigenen Effekt.",
      "Strefa bez efektu: w grze nic się tu nie rysuje. Oko w wierszu przywróci krew z gry, pierwsza warstwa doda własny efekt.",
    ],
  "Готовые попадания, один цвет крови, сила брызг и дальность": [
    "Готові влучання, один колір крові, сила бризок і дальність",
    "Ready-made hits, one blood colour, splatter strength and range",
    "Fertige Treffer, eine Blutfarbe, Spritzstärke und Reichweite",
    "Gotowe trafienia, jeden kolor krwi, siła rozprysku i zasięg",
  ],
  "Попадания убраны целиком («Без эффектов» во «Всё сразу»): слои сохранены и вернутся вместе с эффектами.":
    [
      "Влучання прибрано повністю («Без ефектів» в «Усе одразу»): шари збережено, вони повернуться разом з ефектами.",
      "Hits are removed entirely (“No effects” in “Everything at once”): the layers are kept and come back with the effects.",
      "Treffer sind ganz entfernt („Keine Effekte“ unter „Alles auf einmal“): die Ebenen bleiben erhalten und kommen mit den Effekten zurück.",
      "Trafienia usunięto całkowicie („Bez efektów” we „Wszystko naraz”): warstwy zostały zachowane i wrócą razem z efektami.",
    ],
  "Новый слой — кровь, частицы или картинка": [
    "Новий шар — кров, частинки або картинка",
    "New layer: blood, particles or a picture",
    "Neue Ebene: Blut, Partikel oder Bild",
    "Nowa warstwa: krew, cząsteczki lub obrazek",
  ],
  "Слоёв крови пока нет — общий цвет и сила брызг появятся вместе с первым.": [
    "Шарів крові поки немає — спільний колір і сила бризок з'являться разом із першим.",
    "No blood layers yet: the shared colour and splatter strength appear with the first one.",
    "Noch keine Blutebenen: gemeinsame Farbe und Spritzstärke erscheinen mit der ersten.",
    "Nie ma jeszcze warstw krwi: wspólny kolor i siła rozprysku pojawią się z pierwszą.",
  ],
  "Дальность — у зоны со слоями: добавьте слой голове или телу.": [
    "Дальність — у зони з шарами: додайте шар голові або тілу.",
    "Range belongs to a zone with layers: add a layer to the head or the body.",
    "Reichweite hat nur eine Zone mit Ebenen: fügen Sie Kopf oder Körper eine Ebene hinzu.",
    "Zasięg ma strefa z warstwami: dodaj warstwę głowie lub ciału.",
  ],
  /* Огонь и взрывы */
  "Огонь, вспышки, взрывы, дым": [
    "Вогонь, спалахи, вибухи, дим",
    "Fire, flashes, explosions, smoke",
    "Feuer, Blitze, Explosionen, Rauch",
    "Ogień, błyski, wybuchy, dym",
  ],
  "правка|правки|правок": [
    "зміна|зміни|змін",
    "change|changes",
    "Änderung|Änderungen",
    "zmiana|zmiany|zmian",
  ],
  "Готовый вид, один оттенок, яркость и плотность на все семейства": [
    "Готовий вигляд, один відтінок, яскравість і щільність на всі сімейства",
    "A ready look, one tint, brightness and density for all families",
    "Fertiger Look, ein Farbton, Helligkeit und Dichte für alle Familien",
    "Gotowy wygląd, jeden odcień, jasność i gęstość dla wszystkich rodzin",
  ],
  "Один оттенок на всё": [
    "Один відтінок на все",
    "One tint for everything",
    "Ein Farbton für alles",
    "Jeden odcień na wszystko",
  ],
  "Сила оттенка у всех": [
    "Сила відтінку в усіх",
    "Tint strength for all",
    "Farbtonstärke für alle",
    "Siła odcienia dla wszystkich",
  ],
  "Яркость у всех": [
    "Яскравість в усіх",
    "Brightness for all",
    "Helligkeit für alle",
    "Jasność dla wszystkich",
  ],
  "Плотность у всех": [
    "Щільність в усіх",
    "Density for all",
    "Dichte für alle",
    "Gęstość dla wszystkich",
  ],
  "Вспышка у дула": [
    "Спалах біля дула",
    "Muzzle flash",
    "Mündungsfeuer",
    "Błysk u wylotu lufy",
  ],
  "Вылет из ствола": [
    "Виліт зі ствола",
    "Barrel burst",
    "Ausstoß aus dem Lauf",
    "Wylot z lufy",
  ],
  "стволы не выбраны": [
    "стволи не вибрані",
    "no weapons chosen",
    "keine Waffen gewählt",
    "broń nie wybrana",
  ],
  "форма|формы|форм": [
    "форма|форми|форм",
    "shape|shapes",
    "Form|Formen",
    "kształt|kształty|kształtów",
  ],
  "набор|набора|наборов": [
    "набір|набори|наборів",
    "set|sets",
    "Set|Sets",
    "zestaw|zestawy|zestawów",
  ],
  "PNG, JPG или WEBP — она станет частицей": [
    "PNG, JPG або WEBP — вона стане частинкою",
    "PNG, JPG or WEBP — it becomes the particle",
    "PNG, JPG oder WEBP — es wird zum Partikel",
    "PNG, JPG lub WEBP — stanie się cząsteczką",
  ],
  "Скрыть только «{0}»": [
    "Сховати лише «{0}»",
    "Hide only “{0}”",
    "Nur „{0}“ ausblenden",
    "Ukryj tylko „{0}”",
  ],
  /* Килл-эффекты */
  "Готовые эффекты, один цвет, интенсивность и длительность": [
    "Готові ефекти, один колір, інтенсивність і тривалість",
    "Ready effects, one colour, intensity and duration",
    "Fertige Effekte, eine Farbe, Intensität und Dauer",
    "Gotowe efekty, jeden kolor, intensywność i czas trwania",
  ],
  "Один цвет на всё": [
    "Один колір на все",
    "One colour for everything",
    "Eine Farbe für alles",
    "Jeden kolor na wszystko",
  ],
  "Свой из игры": [
    "Свій із гри",
    "Yours from the game",
    "Ihrer aus dem Spiel",
    "Twój z gry",
  ],
  "Эффект экрана": [
    "Ефект екрана",
    "Screen effect",
    "Bildschirmeffekt",
    "Efekt ekranu",
  ],
  "движение|движения|движений": [
    "рух|рухи|рухів",
    "motion|motions",
    "Bewegung|Bewegungen",
    "ruch|ruchy|ruchów",
  ],
  "знак|знака|знаков": [
    "знак|знаки|знаків",
    "mark|marks",
    "Zeichen|Zeichen",
    "znak|znaki|znaków",
  ],
  "крестик игры": [
    "хрестик гри",
    "game cross",
    "Kreuz des Spiels",
    "krzyżyk gry",
  ],
  "Своё движение": ["Свій рух", "Own motion", "Eigene Bewegung", "Własny ruch"],
  "Как играет гифка": [
    "Як грає гіфка",
    "How the GIF plays",
    "Wie das GIF läuft",
    "Jak odtwarza się GIF",
  ],
  "Один раз": ["Один раз", "Once", "Einmal", "Raz"],
  /* Альфа 155, п. 13: обязательный выбор стволов у вспышки и вылета */
  "Выберите стволы": [
    "Виберіть стволи",
    "Choose weapons",
    "Waffen wählen",
    "Wybierz broń",
  ],
  /* Альфа 156: штатный трассер стволов не просит — «Применить» снимает наш след. */
  "Трассер как в игре: «Применить» снимет наш след из игры": [
    "Трасер як у грі: «Застосувати» зніме наш слід із гри",
    "The tracer is as in the game: “Apply” will remove our trail from the game",
    "Die Leuchtspur ist wie im Spiel: „Anwenden“ entfernt unsere Spur aus dem Spiel",
    "Smuga jest jak w grze: „Zastosuj” usunie naszą smugę z gry",
  ],
  /* Альфа 156: «Вернуть всё» у ганпака V1 — вопрос перед стиранием правок стволов. */
  "Вернуть весь пак к игре? Правки {list} сотрутся, отменить это нельзя.": [
    "Повернути весь пак до гри? Правки {list} зітруться, скасувати це не можна.",
    "Return the whole pack to the game? Edits to {list} will be erased and can't be undone.",
    "Das ganze Pack wie im Spiel zurücksetzen? Änderungen an {list} werden gelöscht und lassen sich nicht rückgängig machen.",
    "Przywrócić cały pak do gry? Zmiany {list} zostaną usunięte i nie da się ich cofnąć.",
  ],
  "Что уже стоит в игре, снимет «Поставить ганпак».": [
    "Те, що вже стоїть у грі, зніме «Поставити ганпак».",
    "Whatever is already in the game will be removed by “Install gunpack”.",
    "Was schon im Spiel ist, entfernt „Gunpack installieren“.",
    "To, co już jest w grze, usunie „Zainstaluj gunpack”.",
  ],
  "Вернуть пак к игре": [
    "Повернути пак до гри",
    "Return pack to the game",
    "Pack zurücksetzen",
    "Przywróć pak do gry",
  ],
};
