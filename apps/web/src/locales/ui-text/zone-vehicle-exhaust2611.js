/*
 * «Настройка автомобиля», выхлоп (26.11.2026): настройки огня, свет на кузов
 * и дорогу, искры, дым после вспышки и из трубы, шаблоны. Русская строка →
 * [uk, en, de, pl]; французский — `fr/zone-vehicle-exhaust2611.js`.
 */
export const zoneVehicleExhaust2611 = {
  /* --- режимы и шаблоны --- */
  "У трубы и на конце": [
    "Біля труби й на кінці",
    "Pipe to tip",
    "Vom Rohr zur Spitze",
    "Od rury po koniec",
  ],
  "у трубы один цвет, на конце языка — другой": [
    "біля труби один колір, на кінці язика — інший",
    "one colour at the pipe, another at the tip of the flame",
    "am Rohr eine Farbe, an der Flammenspitze eine andere",
    "przy rurze jeden kolor, na końcu płomienia inny",
  ],
  "цвет игры: синеватое у трубы, оранжевое на конце": [
    "колір гри: синювате біля труби, помаранчеве на кінці",
    "the game’s colour: bluish at the pipe, orange at the tip",
    "Spielfarbe: am Rohr bläulich, an der Spitze orange",
    "kolor gry: niebieskawy przy rurze, pomarańczowy na końcu",
  ],
  "Свой дым": ["Свій дим", "Custom smoke", "Eigener Rauch", "Własny dym"],
  Реалистичный: ["Реалістичний", "Realistic", "Realistisch", "Realistyczny"],
  "Анти-лаг": ["Анти-лаг", "Anti-lag", "Anti-Lag", "Anti-lag"],
  "Короткие хлопки": [
    "Короткі хлопки",
    "Short pops",
    "Kurze Knaller",
    "Krótkie strzały",
  ],
  "Фиолетовый газ": [
    "Фіолетовий газ",
    "Violet gas",
    "Violettes Gas",
    "Fioletowy gaz",
  ],
  "Без огня": ["Без вогню", "No flame", "Ohne Flamme", "Bez ognia"],

  /* --- ползунки и их строчные имена в истории --- */
  "Свечение пламени": [
    "Свічення полум’я",
    "Flame glow",
    "Flammenleuchten",
    "Poświata płomienia",
  ],
  "свечение пламени": [
    "свічення полум’я",
    "flame glow",
    "Flammenleuchten",
    "poświata płomienia",
  ],
  "Длина языка": [
    "Довжина язика",
    "Flame length",
    "Flammenlänge",
    "Długość płomienia",
  ],
  "длина языка": [
    "довжина язика",
    "flame length",
    "Flammenlänge",
    "długość płomienia",
  ],
  "Густота пламени": [
    "Густота полум’я",
    "Flame density",
    "Flammendichte",
    "Gęstość płomienia",
  ],
  "густота пламени": [
    "густота полум’я",
    "flame density",
    "Flammendichte",
    "gęstość płomienia",
  ],
  "Дальность света": [
    "Дальність світла",
    "Light range",
    "Lichtreichweite",
    "Zasięg światła",
  ],
  "дальность света": [
    "дальність світла",
    "light range",
    "Lichtreichweite",
    "zasięg światła",
  ],
  "Густота дыма": [
    "Густота диму",
    "Smoke density",
    "Rauchdichte",
    "Gęstość dymu",
  ],
  "густота дыма": [
    "густота диму",
    "smoke density",
    "Rauchdichte",
    "gęstość dymu",
  ],

  /* --- панель огня --- */
  "У трубы": ["Біля труби", "At the pipe", "Am Rohr", "Przy rurze"],
  "На конце": ["На кінці", "At the tip", "An der Spitze", "Na końcu"],
  "Красятся пламя, свечение и свет от него; дымок — своими ручками.": [
    "Фарбуються полум’я, свічення й світло від нього; димок — своїми повзунками.",
    "The flame, its glow and the light it casts are coloured; the smoke has its own controls.",
    "Eingefärbt werden Flamme, Leuchten und ihr Licht; der Rauch hat eigene Regler.",
    "Barwione są płomień, poświata i światło od niego; dym ma własne ustawienia.",
  ],
  Пламя: ["Полум’я", "Flame", "Flamme", "Płomień"],
  "Яркость, свечение, размер, длина языка, сколько горит, густота": [
    "Яскравість, свічення, розмір, довжина язика, скільки горить, густота",
    "Brightness, glow, size, flame length, burn time, density",
    "Helligkeit, Leuchten, Größe, Flammenlänge, Brenndauer, Dichte",
    "Jasność, poświata, rozmiar, długość płomienia, czas płonięcia, gęstość",
  ],
  "Свечение пламени — как сильно светится сам язык и ореол вокруг него.": [
    "Свічення полум’я — наскільки яскраво світиться сам язик і ореол навколо нього.",
    "Flame glow is how strongly the flame and the halo around it shine.",
    "Flammenleuchten: wie stark die Flamme und der Schein um sie leuchten.",
    "Poświata płomienia to siła, z jaką świeci płomień i otoczka wokół niego.",
  ],
  "Длина языка — как далеко пламя бьёт из трубы, «Сколько горит» — сколько живёт каждый его клочок.":
    [
      "Довжина язика — як далеко полум’я б’є з труби, «Скільки горить» — скільки живе кожен його клаптик.",
      "Flame length is how far the fire shoots from the pipe; “Burn time” is how long each puff of it lives.",
      "Flammenlänge: wie weit das Feuer aus dem Rohr schlägt; „Brenndauer“: wie lange jedes Stück davon lebt.",
      "Długość płomienia to jak daleko ogień wystrzeliwuje z rury, „Jak długo płonie” — jak długo żyje każdy jego strzęp.",
    ],
  "Свет на кузов и дорогу": [
    "Світло на кузов і дорогу",
    "Light on the body and road",
    "Licht auf Karosserie und Straße",
    "Światło na karoserii i drodze",
  ],
  "Свет вспышки на кузове и дороге": [
    "Світло спалаху на кузові й дорозі",
    "The flash light on the body and road",
    "Aufblitzendes Licht auf Karosserie und Straße",
    "Błysk na karoserii i drodze",
  ],
  "Отсвет от вспышки на бампере и дороге: сила и как далеко он достаёт. 0 % силы — пламя без отсвета.":
    [
      "Відблиск спалаху на бампері й дорозі: сила та як далеко він сягає. 0 % сили — полум’я без відблиску.",
      "The glow a flash throws on the bumper and road: strength and how far it reaches. 0 % strength means flame with no glow on them.",
      "Der Widerschein des Aufflammens auf Stoßstange und Straße: Stärke und Reichweite. 0 % Stärke: Flamme ohne Widerschein.",
      "Odblask błysku na zderzaku i drodze: siła i zasięg. 0 % siły to płomień bez odblasku.",
    ],
  "Искры и дым": [
    "Іскри й дим",
    "Sparks and smoke",
    "Funken und Rauch",
    "Iskry i dym",
  ],
  "Искры из трубы и дым после вспышки": [
    "Іскри з труби й дим після спалаху",
    "Sparks from the pipe and smoke after the flash",
    "Funken aus dem Rohr und Rauch nach dem Aufflammen",
    "Iskry z rury i dym po błysku",
  ],
  "Искры — вылетают вместе с задним огнём; у огня игры искр нет.": [
    "Іскри — вилітають разом із заднім вогнем; у вогню гри іскор немає.",
    "Sparks fly out with the backfire; the game’s own flame has none.",
    "Funken: fliegen mit der Fehlzündungsflamme; die Flamme des Spiels hat keine.",
    "Iskry lecą razem z ogniem z wydechu; płomień z gry ich nie ma.",
  ],
  "Дым после вспышки идёт и после хлопков. «Как в игре» — на месте его не видно, он тянется за едущей машиной.":
    [
      "Дим після спалаху йде й після хлопків. «Як у грі» — на місці його не видно, він тягнеться за машиною, що їде.",
      "Smoke follows pops too. “As in game” leaves it invisible while the car stands; it trails behind a moving car.",
      "Rauch folgt auch den Knallern. „Wie im Spiel“: im Stand nicht sichtbar, er zieht hinter dem fahrenden Auto her.",
      "Dym pojawia się też po strzałach. „Jak w grze” — w miejscu go nie widać, ciągnie się za jadącym autem.",
    ],
  "Дым после вспышки": [
    "Дим після спалаху",
    "Smoke after the flash",
    "Rauch nach dem Aufflammen",
    "Dym po błysku",
  ],
  "Цвет и густота дыма после вспышки": [
    "Колір і густота диму після спалаху",
    "Colour and density of the smoke after the flash",
    "Farbe und Dichte des Rauchs nach dem Aufflammen",
    "Kolor i gęstość dymu po błysku",
  ],
  "Пламя из трубы": [
    "Полум’я з труби",
    "Flame from the pipe",
    "Flamme aus dem Rohr",
    "Płomień z rury",
  ],
  "выключено — огня нет вовсе: остаются дымок и марево": [
    "вимкнено — вогню немає зовсім: лишаються димок і марево",
    "off means no fire at all: only the smoke and heat haze remain",
    "aus bedeutet gar kein Feuer: nur Rauch und Hitzeflimmern bleiben",
    "wyłączone — w ogóle bez ognia: zostają dymek i falowanie powietrza",
  ],
  "Хлопки с пламенем": [
    "Хлопки з полум’ям",
    "Pops with flames",
    "Knaller mit Flammen",
    "Strzały z płomieniem",
  ],
  "к искрам и дымку хлопков добавить пламя заднего огня": [
    "додати до іскор і димку хлопків полум’я заднього вогню",
    "adds the backfire flame to the sparks and smoke of the pops",
    "fügt den Funken und dem Rauch der Knaller die Flamme hinzu",
    "dodaje płomień z wydechu do iskier i dymku strzałów",
  ],
  "Огонь меняется у машин, у которых он в игре есть: у большинства легковых и мотоциклов; у грузовиков, лодок и самолётов заднего огня нет.":
    [
      "Вогонь змінюється в машин, у яких він є в грі: у більшості легкових і мотоциклів; у вантажівок, човнів і літаків заднього вогню немає.",
      "The fire changes only on vehicles that have it in the game: most cars and motorcycles; trucks, boats and planes have no backfire.",
      "Das Feuer ändert sich nur bei Fahrzeugen, die es im Spiel haben: die meisten Autos und Motorräder; Lkw, Boote und Flugzeuge haben keine Fehlzündungsflamme.",
      "Ogień zmienia się tylko w pojazdach, które mają go w grze: w większości aut osobowych i motocykli; ciężarówki, łodzie i samoloty go nie mają.",
    ],
  "Когда вспыхивать огню и хлопать, решает сама игра: частоты хлопков в её файлах нет.":
    [
      "Коли спалахувати вогню й хлопати, вирішує сама гра: частоти хлопків у її файлах немає.",
      "The game itself decides when the exhaust flashes and pops: its files hold no pop frequency.",
      "Wann es aufflammt und knallt, entscheidet das Spiel selbst: In seinen Dateien gibt es keine Knallhäufigkeit.",
      "Kiedy wydech błyska i strzela, decyduje sama gra: w jej plikach nie ma częstotliwości strzałów.",
    ],
  "Огонь игры: свой цвет, все ползунки 100 %, без своих искр и дыма": [
    "Вогонь гри: свій колір, усі повзунки 100 %, без власних іскор і диму",
    "The game’s fire: its own colour, every slider at 100 %, no added sparks or smoke",
    "Feuer des Spiels: eigene Farbe, alle Regler auf 100 %, keine zusätzlichen Funken oder Rauch",
    "Ogień z gry: jego kolor, wszystkie suwaki 100 %, bez dodanych iskier i dymu",
  ],

  /* --- дым из трубы --- */
  "Дым из трубы": [
    "Дим із труби",
    "Tailpipe smoke",
    "Auspuffrauch",
    "Dym z rury",
  ],
  "дым из трубы": [
    "дим із труби",
    "tailpipe smoke",
    "Auspuffrauch",
    "dym z rury",
  ],
  "Обычный дым из выхлопной трубы": [
    "Звичайний дим із вихлопної труби",
    "Ordinary smoke from the tailpipe",
    "Gewöhnlicher Rauch aus dem Auspuff",
    "Zwykły dym z rury wydechowej",
  ],
  "Дым двигателя у легковых машин, мотоциклов и грузовиков. Лодки, самолёты и вертолёты остаются как в игре.":
    [
      "Дим двигуна в легкових машин, мотоциклів і вантажівок. Човни, літаки й гелікоптери лишаються як у грі.",
      "Engine smoke on cars, motorcycles and trucks. Boats, planes and helicopters stay as in the game.",
      "Motorrauch bei Autos, Motorrädern und Lkw. Boote, Flugzeuge und Hubschrauber bleiben wie im Spiel.",
      "Dym silnika w autach, motocyklach i ciężarówkach. Łodzie, samoloty i śmigłowce zostają jak w grze.",
    ],
  "Без дыма из трубы": [
    "Без диму з труби",
    "No tailpipe smoke",
    "Kein Auspuffrauch",
    "Bez dymu z rury",
  ],
  "без дыма из трубы": [
    "без диму з труби",
    "no tailpipe smoke",
    "ohne Auspuffrauch",
    "bez dymu z rury",
  ],
  "Цвет дыма из трубы": [
    "Колір диму з труби",
    "Tailpipe smoke colour",
    "Farbe des Auspuffrauchs",
    "Kolor dymu z rury",
  ],
  "Заметность, густота, размер": [
    "Помітність, густота, розмір",
    "Visibility, density, size",
    "Sichtbarkeit, Dichte, Größe",
    "Widoczność, gęstość, rozmiar",
  ],
  "Дым игры из трубы: сизый, все ползунки 100 %": [
    "Дим гри з труби: сизий, усі повзунки 100 %",
    "The game’s tailpipe smoke: grey-blue, every slider at 100 %",
    "Auspuffrauch des Spiels: graublau, alle Regler auf 100 %",
    "Dym z rury z gry: siny, wszystkie suwaki 100 %",
  ],

  /* --- редактор --- */
  "Пламя из трубы: цвет, форма, свет на кузов и дорогу, искры; кадр вспыхивает сам":
    [
      "Полум’я з труби: колір, форма, світло на кузов і дорогу, іскри; кадр спалахує сам",
      "Exhaust flame: colour, shape, light on the body and road, sparks; the preview flashes by itself",
      "Auspuffflamme: Farbe, Form, Licht auf Karosserie und Straße, Funken; die Vorschau blitzt von selbst",
      "Płomień z rury: kolor, kształt, światło na karoserii i drodze, iskry; podgląd błyska sam",
    ],
  "Обычный дым двигателя: цвет, густота, размер или совсем без дыма": [
    "Звичайний дим двигуна: колір, густота, розмір або зовсім без диму",
    "Ordinary engine smoke: colour, density, size, or none at all",
    "Gewöhnlicher Motorrauch: Farbe, Dichte, Größe oder gar keiner",
    "Zwykły dym silnika: kolor, gęstość, rozmiar albo wcale",
  ],
  "Дым из трубы как в игре: сизый, во всех ползунках 100 %": [
    "Дим із труби як у грі: сизий, у всіх повзунках 100 %",
    "Tailpipe smoke as in the game: grey-blue, every slider at 100 %",
    "Auspuffrauch wie im Spiel: graublau, alle Regler auf 100 %",
    "Dym z rury jak w grze: siny, wszystkie suwaki 100 %",
  ],
  "Огонь выхлопа как в игре: свой цвет, во всех ползунках 100 %": [
    "Вогонь вихлопу як у грі: свій колір, у всіх повзунках 100 %",
    "Exhaust fire as in the game: its own colour, every slider at 100 %",
    "Auspufffeuer wie im Spiel: eigene Farbe, alle Regler auf 100 %",
    "Ogień wydechu jak w grze: jego kolor, wszystkie suwaki 100 %",
  ],
  "{0} — огонь игры: эта часть выключена в «Где горит».": [
    "{0} — вогонь гри: цю частину вимкнено в «Де горить».",
    "{0}: the game’s fire — this part is switched off in “Where it burns”.",
    "{0}: Feuer des Spiels – dieser Teil ist unter „Wo es brennt“ ausgeschaltet.",
    "{0} — ogień z gry: ta część jest wyłączona w „Gdzie się pali”.",
  ],
  "Читаем дым из трубы вашей GTA V…": [
    "Читаємо дим із труби вашої GTA V…",
    "Reading the tailpipe smoke from your GTA V…",
    "Auspuffrauch aus Ihrem GTA V wird gelesen…",
    "Czytamy dym z rury z Twojej GTA V…",
  ],
  "Перезапустите Astral — тогда дым из трубы появится в кадре.": [
    "Перезапустіть Astral — тоді дим із труби з’явиться в кадрі.",
    "Restart Astral to see the tailpipe smoke in the preview.",
    "Starten Sie Astral neu – dann erscheint der Auspuffrauch in der Vorschau.",
    "Uruchom Astral ponownie, aby zobaczyć dym z rury w podglądzie.",
  ],
  "Дым из трубы не прочитался — в кадре его нет.": [
    "Дим із труби не прочитався — у кадрі його немає.",
    "The tailpipe smoke could not be read, so it is not in the preview.",
    "Der Auspuffrauch konnte nicht gelesen werden – er fehlt in der Vorschau.",
    "Nie udało się odczytać dymu z rury — nie ma go w podglądzie.",
  ],

  /* --- отказы установщика --- */
  "В vfxvehicleinfo.ymt игры нет штатного дыма из трубы — так его оставляет чужой мод. Дыму из трубы некуда встать.":
    [
      "У vfxvehicleinfo.ymt гри немає штатного диму з труби — так його лишає чужий мод. Диму з труби нікуди стати.",
      "The game’s vfxvehicleinfo.ymt has no stock tailpipe smoke — another mod leaves it that way. There is nowhere to put the tailpipe smoke.",
      "Die vfxvehicleinfo.ymt des Spiels enthält keinen originalen Auspuffrauch – so hinterlässt sie ein anderer Mod. Der Auspuffrauch hat keinen Platz.",
      "W vfxvehicleinfo.ymt gry nie ma oryginalnego dymu z rury — tak zostawia go obcy mod. Dym z rury nie ma gdzie trafić.",
    ],
  "В update.rpf нет vfxvehicleinfo.ymt — дыму из трубы некуда встать (другая сборка игры).":
    [
      "В update.rpf немає vfxvehicleinfo.ymt — диму з труби нікуди стати (інша збірка гри).",
      "update.rpf has no vfxvehicleinfo.ymt — there is nowhere to put the tailpipe smoke (another game build).",
      "In update.rpf fehlt vfxvehicleinfo.ymt – der Auspuffrauch hat keinen Platz (anderer Spielbuild).",
      "W update.rpf nie ma vfxvehicleinfo.ymt — dym z rury nie ma gdzie trafić (inna wersja gry).",
    ],
  "В ядре игры у частицы {0} нет кадров {1} — настройку огня выхлопа на этой сборке игры не поставить.":
    [
      "У ядрі гри в частинки {0} немає кадрів {1} — налаштування вогню вихлопу на цій збірці гри не поставити.",
      "In the game core particle {0} has no {1} keyframes, so these exhaust fire settings can’t be installed on this game build.",
      "Im Spielkern hat das Partikel {0} keine {1}-Keyframes – diese Auspufffeuer-Einstellungen lassen sich auf diesem Spielbuild nicht installieren.",
      "W rdzeniu gry cząstka {0} nie ma klatek {1} — tych ustawień ognia wydechu nie da się zainstalować na tej wersji gry.",
    ],
  "Помощник RPF не выписал правила огня выхлопа — свет и цвет пламени не поставить.":
    [
      "Помічник RPF не виписав правила вогню вихлопу — світло й колір полум’я не поставити.",
      "The RPF helper could not export the exhaust fire rules, so the flame light and colour can’t be installed.",
      "Der RPF-Helfer konnte die Regeln des Auspufffeuers nicht auslesen – Licht und Farbe der Flamme lassen sich nicht installieren.",
      "Pomocnik RPF nie wypisał reguł ognia wydechu — światła i koloru płomienia nie da się zainstalować.",
    ],

  /* --- сводка работы и история --- */
  "выхлоп без огня": [
    "вихлоп без вогню",
    "exhaust without flames",
    "Auspuff ohne Flammen",
    "wydech bez ognia",
  ],
  "свет {0} %": ["світло {0} %", "light {0} %", "Licht {0} %", "światło {0} %"],
  "хлопки с пламенем": [
    "хлопки з полум’ям",
    "pops with flames",
    "Knaller mit Flammen",
    "strzały z płomieniem",
  ],
  "свой дым после вспышки": [
    "свій дим після спалаху",
    "custom smoke after the flash",
    "eigener Rauch nach dem Aufflammen",
    "własny dym po błysku",
  ],
  "без дыма после вспышки": [
    "без диму після спалаху",
    "no smoke after the flash",
    "ohne Rauch nach dem Aufflammen",
    "bez dymu po błysku",
  ],
  "Огонь выхлопа: дым после вспышки": [
    "Вогонь вихлопу: дим після спалаху",
    "Exhaust fire: smoke after the flash",
    "Auspufffeuer: Rauch nach dem Aufflammen",
    "Ogień wydechu: dym po błysku",
  ],
  "Огонь выхлопа: цвет дыма": [
    "Вогонь вихлопу: колір диму",
    "Exhaust fire: smoke colour",
    "Auspufffeuer: Rauchfarbe",
    "Ogień wydechu: kolor dymu",
  ],
  "Огонь выхлопа: пламя": [
    "Вогонь вихлопу: полум’я",
    "Exhaust fire: flame",
    "Auspufffeuer: Flamme",
    "Ogień wydechu: płomień",
  ],
  "Огонь выхлопа: без огня": [
    "Вогонь вихлопу: без вогню",
    "Exhaust fire: no flame",
    "Auspufffeuer: ohne Flamme",
    "Ogień wydechu: bez ognia",
  ],
  "Огонь выхлопа: хлопки с пламенем": [
    "Вогонь вихлопу: хлопки з полум’ям",
    "Exhaust fire: pops with flames",
    "Auspufffeuer: Knaller mit Flammen",
    "Ogień wydechu: strzały z płomieniem",
  ],
  "Дым из трубы: как в игре": [
    "Дим із труби: як у грі",
    "Tailpipe smoke: as in game",
    "Auspuffrauch: wie im Spiel",
    "Dym z rury: jak w grze",
  ],
  "Дым из трубы: {0}": [
    "Дим із труби: {0}",
    "Tailpipe smoke: {0}",
    "Auspuffrauch: {0}",
    "Dym z rury: {0}",
  ],
  "Дым из трубы: без дыма": [
    "Дим із труби: без диму",
    "Tailpipe smoke: none",
    "Auspuffrauch: keiner",
    "Dym z rury: brak",
  ],
  "Дым из трубы: с дымом": [
    "Дим із труби: з димом",
    "Tailpipe smoke: on",
    "Auspuffrauch: an",
    "Dym z rury: włączony",
  ],
  "Дым из трубы: режим цвета": [
    "Дим із труби: режим кольору",
    "Tailpipe smoke: colour mode",
    "Auspuffrauch: Farbmodus",
    "Dym z rury: tryb koloru",
  ],
  "Дым из трубы: цвет": [
    "Дим із труби: колір",
    "Tailpipe smoke: colour",
    "Auspuffrauch: Farbe",
    "Dym z rury: kolor",
  ],

  /* --- какие ручки огня живы при нынешних выключателях (27.11.2026) --- */
  "«Задний огонь» и «Хлопки» выключены — у труб горит огонь игры, настройки огня ничего не меняют.":
    [
      "«Задній вогонь» і «Хлопки» вимкнені — біля труб горить вогонь гри, налаштування вогню нічого не змінюють.",
      "“Backfire flames” and “Pops” are both off — the pipes burn the game’s own fire, so the fire settings change nothing.",
      "„Fehlzündungsflammen“ und „Knallen“ sind aus — an den Rohren brennt das Feuer des Spiels, die Feuereinstellungen ändern nichts.",
      "„Płomień z wydechu” i „Strzały” są wyłączone — przy rurach pali się ogień gry, ustawienia ognia niczego nie zmieniają.",
    ],
  "«Длина языка», «Сила света» и «Дальность света» работают только с «Хлопками с пламенем», «Искры» — только с «Задним огнём».":
    [
      "«Довжина язика», «Сила світла» і «Дальність світла» працюють лише з «Хлопками з полум’ям», «Іскри» — лише із «Заднім вогнем».",
      "“Flame length”, “Light strength” and “Light range” only work with “Pops with flames”; “Sparks” only works with “Backfire flames”.",
      "„Flammenlänge“, „Lichtstärke“ und „Lichtreichweite“ wirken nur mit „Knaller mit Flammen“, „Funken“ nur mit „Fehlzündungsflammen“.",
      "„Długość płomienia”, „Siła światła” i „Zasięg światła” działają tylko ze „Strzałami z płomieniem”, „Iskry” — tylko z „Płomieniem z wydechu”.",
    ],
  "«Искры» вылетают только с «Задним огнём».": [
    "«Іскри» вилітають лише із «Заднім вогнем».",
    "“Sparks” only fly with “Backfire flames”.",
    "„Funken“ fliegen nur mit „Fehlzündungsflammen“.",
    "„Iskry” lecą tylko z „Płomieniem z wydechu”.",
  ],
  "У малых легковых машин игры у пламени нет поля скорости: там «Длина языка» растягивает только ореол вокруг него, сам язык остаётся прежним.":
    [
      "У малих легкових машин гри в полум’я немає поля швидкості: там «Довжина язика» розтягує лише ореол навколо нього, сам язик лишається колишнім.",
      "On the game’s small cars the flame has no speed field: there “Flame length” only stretches the halo around it, the tongue itself stays as it was.",
      "Bei den kleinen Pkw des Spiels hat die Flamme kein Geschwindigkeitsfeld: „Flammenlänge“ dehnt dort nur den Lichthof um sie, die Zunge selbst bleibt gleich.",
      "U małych aut osobowych gry płomień nie ma pola prędkości: „Długość płomienia” rozciąga tam tylko poświatę wokół niego, sam język zostaje taki jak był.",
    ],
};
