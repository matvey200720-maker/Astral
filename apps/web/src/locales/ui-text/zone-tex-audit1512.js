/*
 * Фразы аудита текстов редакторов мастерской 15.12.2026: «Дым из-под колёс» и
 * «Полоска HP» на uk, en, de, pl — те, которых в словаре main ещё не было
 * (остальные редакторы уже перевели свои зоны; при слиянии 15.12 дубли убраны:
 * этот файл подключён последним и перекрыл бы чужие записи). Ловит их слой
 * перевода разметки (`dom-translate.js`): точный ключ, шаблон со вставкой
 * `{0}` или фраза строки по частям. Сверка — `test/tex-audit-locale-<язык>-<редактор>.test.jsx` (общий набор — `test/helpers/tex-audit-locale-kit.jsx`).
 *
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-tex-audit1512.js`.
 */

export const zoneTexAudit1512 = {
  "Дым из-под колёс ставится только в Astral Desktop": [
    "Дим з-під коліс ставиться лише в Astral Desktop",
    "Tyre smoke can only be installed in Astral Desktop",
    "Reifenrauch lässt sich nur in Astral Desktop installieren",
    "Dym spod kół instaluje się tylko w Astral Desktop",
  ],
  "Вернуть игре её дым: клоны Astral уйдут из ядра": [
    "Повернути грі її дим: клони Astral підуть із ядра",
    "Give the game its own smoke back: the Astral clones leave the core",
    "Dem Spiel seinen Rauch zurückgeben: Die Astral-Klone verschwinden aus dem Kern",
    "Przywrócić grze jej dym: klony Astral znikną z rdzenia",
  ],
  "Поставить дым в GTA V Legacy": [
    "Поставити дим у GTA V Legacy",
    "Install the smoke into GTA V Legacy",
    "Rauch in GTA V Legacy installieren",
    "Zainstaluj dym w GTA V Legacy",
  ],
  "Ставим дым из-под колёс в игру": [
    "Встановлюємо дим з-під коліс у гру",
    "Installing the tyre smoke into the game",
    "Reifenrauch wird ins Spiel installiert",
    "Instalujemy dym spod kół w grze",
  ],
  "Дым из-под колёс установлен": [
    "Дим з-під коліс встановлено",
    "Tyre smoke installed",
    "Reifenrauch installiert",
    "Dym spod kół zainstalowany",
  ],
  "Перезапустите игру": [
    "Перезапустіть гру",
    "Restart the game",
    "Starten Sie das Spiel neu",
    "Uruchom grę ponownie",
  ],
  "Дым из-под колёс снят: в игре снова её дым": [
    "Дим з-під коліс знято: у грі знову її дим",
    "Tyre smoke removed: the game has its own smoke again",
    "Reifenrauch entfernt: Im Spiel ist wieder der eigene Rauch aktiv",
    "Dym spod kół usunięty: w grze znów jest jej własny dym",
  ],
  "Операция не удалась. Нажмите «Повторить». Если снова — напишите в поддержку Astral.":
    [
      "Операція не вдалася. Натисніть «Повторити». Якщо знову — напишіть у підтримку Astral.",
      "The operation failed. Press “Repeat”. If it fails again, write to Astral support.",
      "Der Vorgang ist fehlgeschlagen. Klicken Sie auf „Wiederholen“. Wenn es erneut passiert, schreiben Sie an den Astral-Support.",
      "Operacja się nie powiodła. Naciśnij „Powtórz”. Jeśli znów się nie uda — napisz do wsparcia Astral.",
    ],
  "Свой цвет, два цвета или радуга; «Как в игре» — серый дым.": [
    "Власний колір, два кольори або веселка; «Як у грі» — сірий дим.",
    "Your own colour, two colours or a rainbow; “As in the game” is the grey smoke.",
    "Eine eigene Farbe, zwei Farben oder Regenbogen; „Wie im Spiel“ ist der graue Rauch.",
    "Własny kolor, dwa kolory lub tęcza; „Jak w grze” to szary dym.",
  ],
  "Плотность, размер, густота и сколько дым висит; 100 % — как в игре.": [
    "Щільність, розмір, густота й скільки висить дим; 100 % — як у грі.",
    "Density, size, amount and how long the smoke lingers; 100% is as in the game.",
    "Dichte, Größe, Menge und wie lange der Rauch hängt; 100 % entspricht dem Spiel.",
    "Gęstość, rozmiar, ilość i jak długo dym wisi; 100 % — jak w grze.",
  ],
  "Значки летят, как летит дым игры: тем же разлётом, вращением и ветром. Цвет — в «Цвете», искры и дымку под ними — в «Форме».":
    [
      "Значки летять, як летить дим гри: тим самим розльотом, обертанням і вітром. Колір — у «Кольорі», іскри й серпанок під ними — у «Формі».",
      "The icons fly the way the game's smoke does: with the same spread, spin and wind. Colour is under “Colour”, sparks and the haze beneath them under “Shape”.",
      "Die Symbole fliegen wie der Rauch des Spiels: mit derselben Streuung, Drehung und demselben Wind. Die Farbe finden Sie unter „Farbe“, Funken und Dunst darunter unter „Form“.",
      "Ikony lecą tak jak dym gry: z tym samym rozrzutem, obrotem i wiatrem. Kolor — w „Kolorze”, iskry i mgiełkę pod nimi — w „Kształcie”.",
    ],
  "Цвет, прозрачность и размер — в «Цвете» и «Форме»; кадр отвечает сразу.": [
    "Колір, прозорість і розмір — у «Кольорі» та «Формі»; кадр відповідає одразу.",
    "Colour, opacity and size are under “Colour” and “Shape”; the frame responds at once.",
    "Farbe, Transparenz und Größe finden Sie unter „Farbe“ und „Form“; das Bild reagiert sofort.",
    "Kolor, przezroczystość i rozmiar — w „Kolorze” i „Kształcie”; kadr odpowiada od razu.",
  ],
  "Радуга: {0}": [
    "Веселка: {0}",
    "Rainbow: {0}",
    "Regenbogen: {0}",
    "Tęcza: {0}",
  ],
  "Первый цвет: {0}": [
    "Перший колір: {0}",
    "First colour: {0}",
    "Erste Farbe: {0}",
    "Pierwszy kolor: {0}",
  ],
  "Второй цвет: {0}": [
    "Другий колір: {0}",
    "Second colour: {0}",
    "Zweite Farbe: {0}",
    "Drugi kolor: {0}",
  ],
  "Цвет игры: {0}": [
    "Колір гри: {0}",
    "Game colour: {0}",
    "Spielfarbe: {0}",
    "Kolor gry: {0}",
  ],
  "У вида «Без дыма» красить нечего — выберите вид в «Виде».": [
    "У вигляду «Без диму» фарбувати нічого — оберіть вигляд у «Вигляді».",
    "The “No smoke” style has nothing to colour — pick a style under “Style”.",
    "Beim Stil „Kein Rauch“ gibt es nichts zu färben – wählen Sie den Stil unter „Stil“.",
    "W wyglądzie „Bez dymu” nie ma czego barwić — wybierz wygląd w „Wyglądzie”.",
  ],
  "Первый {0}": ["Перший {0}", "First {0}", "Erster {0}", "Pierwszy {0}"],
  "Второй {0}": ["Другий {0}", "Second {0}", "Zweiter {0}", "Drugi {0}"],
  "У вида «Без дыма» менять нечего — выберите вид в «Виде».": [
    "У вигляду «Без диму» змінювати нічого — оберіть вигляд у «Вигляді».",
    "The “No smoke” style has nothing to change — pick a style under “Style”.",
    "Beim Stil „Kein Rauch“ gibt es nichts zu ändern – wählen Sie den Stil unter „Stil“.",
    "W wyglądzie „Bez dymu” nie ma czego zmieniać — wybierz wygląd w „Wyglądzie”.",
  ],
  "Полупрозрачная дымка игры под": [
    "Напівпрозорий серпанок гри під",
    "The game's translucent haze under",
    "Der durchsichtige Dunst des Spiels unter",
    "Półprzezroczysta mgiełka gry pod",
  ],
  значками: ["значками", "the icons", "den Symbolen", "ikonami"],
  огнём: ["вогнем", "the fire", "dem Feuer", "ogniem"],
  искрами: ["іскрами", "the sparks", "den Funken", "iskrami"],
  ", тем же цветом.": [
    ", того самого кольору.",
    ", in the same colour.",
    ", in derselben Farbe.",
    ", w tym samym kolorze.",
  ],
  "звёзды с искрами": [
    "зорі з іскрами",
    "stars with sparks",
    "Sterne mit Funken",
    "gwiazdy z iskrami",
  ],
  "сердечки с искрами": [
    "сердечка з іскрами",
    "hearts with sparks",
    "Herzchen mit Funken",
    "serduszka z iskrami",
  ],
  "пробуксовка, дрифт и занос": [
    "пробуксовка, дрифт і занос",
    "burnout, drift and skid",
    "Burnout, Drift und Schleudern",
    "burnout, dryf i poślizg",
  ],
  "пробуксовка, мотоциклы": [
    "пробуксовка, мотоцикли",
    "burnout, motorcycles",
    "Burnout, Motorräder",
    "burnout, motocykle",
  ],
  "дрифт и занос, мотоциклы": [
    "дрифт і занос, мотоцикли",
    "drift and skid, motorcycles",
    "Drift und Schleudern, Motorräder",
    "dryf i poślizg, motocykle",
  ],
  "Полоска HP установлена": [
    "Смужку HP встановлено",
    "HP bar installed",
    "HP-Leiste installiert",
    "Pasek HP zainstalowany",
  ],
  "Постановочная сцена: над игроками — метка игры и ваша полоска. «Крупно» в углу — метка того, на кого навелись.":
    [
      "Постановочна сцена: над гравцями — мітка гри й ваша смужка. «Крупно» в кутку — мітка того, на кого навелись.",
      "A staged scene: above the players are the game's tag and your bar. “Large” in the corner shows the tag of the player you aim at.",
      "Inszenierte Szene: Über den Spielern stehen die Markierung des Spiels und Ihre Leiste. „Groß“ in der Ecke zeigt die Markierung des anvisierten Spielers.",
      "Scena inscenizowana: nad graczami jest etykieta gry i twój pasek. „Duży” w rogu pokazuje etykietę namierzonego gracza.",
    ],
  "Меняется метка игрока самой GTA — та, что игра рисует из mp_gamer_info.gfx: в GTA Online и на серверах, которые ставят метки игры. На Majestic RP и GTA 5 RP ник, ID и полоску над игроком рисует интерфейс сервера, а не игра — его не меняет ни один файл игры: ни Astral, ни другой мод.":
    [
      "Змінюється мітка гравця самої GTA — та, що гра малює з mp_gamer_info.gfx: у GTA Online та на серверах, які ставлять мітки гри. На Majestic RP і GTA 5 RP нік, ID і смужку над гравцем малює інтерфейс сервера, а не гра — його не змінює жоден файл гри: ні Astral, ні інший мод.",
      "This changes the player tag drawn by GTA itself — the one the game draws from mp_gamer_info.gfx: in GTA Online and on servers that use the game's tags. On Majestic RP and GTA 5 RP the nickname, ID and bar above a player are drawn by the server's interface, not the game — no game file changes it: neither Astral nor any other mod.",
      "Geändert wird die Spielermarkierung von GTA selbst – die, die das Spiel aus mp_gamer_info.gfx zeichnet: in GTA Online und auf Servern, die die Markierungen des Spiels verwenden. Auf Majestic RP und GTA 5 RP zeichnet die Oberfläche des Servers Name, ID und Leiste über dem Spieler, nicht das Spiel – keine Spieldatei ändert sie: weder Astral noch ein anderer Mod.",
      "Zmienia się etykieta gracza rysowana przez samo GTA — ta, którą gra rysuje z mp_gamer_info.gfx: w GTA Online i na serwerach, które używają etykiet gry. Na Majestic RP i GTA 5 RP nick, ID i pasek nad graczem rysuje interfejs serwera, a nie gra — nie zmienia go żaden plik gry: ani Astral, ani inny mod.",
    ],
  "Проверить свой сервер: поставьте вид «Одна цифра» и «Всегда», примените и зайдите в игру. Над игроками появилось число — это метка игры, полоска поменяется. Числа нет — полоску рисует сервер.":
    [
      "Перевірити свій сервер: поставте вигляд «Одна цифра» і «Завжди», застосуйте й зайдіть у гру. Над гравцями з'явилося число — це мітка гри, смужка зміниться. Числа немає — смужку малює сервер.",
      "Check your server: set the “Single number” style and “Always”, apply and join the game. If a number appears above the players, it is the game's tag and the bar will change. If there is no number, the server draws the bar.",
      "Server prüfen: Stellen Sie den Stil „Eine Zahl“ und „Immer“ ein, wenden Sie an und starten Sie das Spiel. Erscheint über den Spielern eine Zahl, ist es die Markierung des Spiels und die Leiste ändert sich. Ohne Zahl zeichnet der Server die Leiste.",
      "Sprawdź swój serwer: ustaw wygląd „Jedna liczba” i „Zawsze”, zastosuj i wejdź do gry. Jeśli nad graczami pojawi się liczba, to etykieta gry i pasek się zmieni. Bez liczby pasek rysuje serwer.",
    ],
  "Постановочная сцена — это не кадр из игры: игроки — рендер персонажа Astral на фоне Astral, текстур Rockstar в поставке нет. Над головой — метка игрока, как в GTA Online: имя и полоска; полоска — та же раскладка, что уйдёт в mp_gamer_info.gfx, HP и броня — для примера. Размер на экране примерный — игра уменьшает метку с расстоянием; пустую часть HP игра рисует сама, в кадре она приглушена":
    [
      "Постановочна сцена — це не кадр із гри: гравці — рендер персонажа Astral на тлі Astral, текстур Rockstar у поставці немає. Над головою — мітка гравця, як у GTA Online: ім'я та смужка; смужка — та сама розкладка, що піде в mp_gamer_info.gfx, HP і броня — для прикладу. Розмір на екрані приблизний — гра зменшує мітку з відстанню; порожню частину HP гра малює сама, у кадрі вона приглушена",
      "A staged scene, not a frame from the game: the players are a render of an Astral character on an Astral backdrop, and no Rockstar textures ship with the app. Above the head is the player tag, as in GTA Online: name and bar; the bar uses the same layout that goes into mp_gamer_info.gfx, and HP and armour are examples. The on-screen size is approximate — the game shrinks the tag with distance; the game draws the empty part of the HP itself, and in the frame it is muted",
      "Gestellte Szene, kein Spielbild: Die Spieler sind das Render einer Astral-Figur vor einem Astral-Hintergrund, Rockstar-Texturen werden nicht mitgeliefert. Über dem Kopf steht die Spielermarkierung wie in GTA Online: Name und Leiste; die Leiste hat dasselbe Layout, das in mp_gamer_info.gfx geschrieben wird, HP und Rüstung sind Beispiele. Die Bildschirmgröße ist ungefähr – das Spiel verkleinert die Markierung mit der Entfernung; den leeren Teil der HP zeichnet das Spiel selbst, im Bild ist er abgedunkelt",
      "Scena inscenizowana, nie klatka z gry: gracze to render postaci Astral na tle Astral, tekstur Rockstar nie ma w komplecie. Nad głową jest znacznik gracza, jak w GTA Online: nick i pasek; pasek ma ten sam układ, który trafi do mp_gamer_info.gfx, a HP i pancerz są przykładowe. Rozmiar na ekranie jest przybliżony — gra zmniejsza znacznik wraz z odległością; pustą część HP gra rysuje sama, w kadrze jest przygaszona",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Колёса не дымят — так будет и в игре: вид «Без дыма».":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Колеса не димлять — так буде й у грі: вигляд «Без диму».",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. The wheels do not smoke — it will be the same in the game: the “No smoke” style.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Die Räder rauchen nicht – so wird es auch im Spiel sein: Stil „Kein Rauch“.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. Koła nie dymią — tak będzie też w grze: wygląd „Bez dymu”.",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Дым — правила частиц и листы из ядра вашей игры; звёзды и сердечки рисует Astral.":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Дим — правила частинок і листи з ядра вашої гри; зорі й сердечка малює Astral.",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. The smoke uses the particle rules and sheets from your game's core; the stars and hearts are drawn by Astral.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Der Rauch nutzt die Partikelregeln und Blätter aus dem Kern Ihres Spiels; Sterne und Herzchen zeichnet Astral.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. Dym — to reguły cząsteczek i arkusze z rdzenia twojej gry; gwiazdy i serduszka rysuje Astral.",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Дым — правила частиц и листы из ядра вашей игры, собранные так же, как уедут в игру; звёзды и сердечки рисует Astral.":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Дим — правила частинок і листи з ядра вашої гри, зібрані так само, як поїдуть у гру; зорі й сердечка малює Astral.",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. The smoke uses the particle rules and sheets from your game's core, assembled the same way as they will go into the game; the stars and hearts are drawn by Astral.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Der Rauch nutzt die Partikelregeln und Blätter aus dem Kern Ihres Spiels, genauso zusammengesetzt, wie sie ins Spiel gehen; Sterne und Herzchen zeichnet Astral.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. Dym — to reguły cząsteczek i arkusze z rdzenia twojej gry, zebrane tak samo, jak trafią do gry; gwiazdy i serduszka rysuje Astral.",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Дым — правила частиц и листы из ядра вашей игры, собранные так же, как уедут в игру; звёзды и сердечки рисует Astral. В дрифте — дым игры: эта цель выключена в «Где».":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Дим — правила частинок і листи з ядра вашої гри, зібрані так само, як поїдуть у гру; зорі й сердечка малює Astral. У дрифті — дим гри: ця ціль вимкнена в «Де».",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. The smoke uses the particle rules and sheets from your game's core, assembled the same way as they will go into the game; the stars and hearts are drawn by Astral. In a drift the game's smoke is used: this target is switched off under “Where”.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Der Rauch nutzt die Partikelregeln und Blätter aus dem Kern Ihres Spiels, genauso zusammengesetzt, wie sie ins Spiel gehen; Sterne und Herzchen zeichnet Astral. Im Drift gilt der Rauch des Spiels: Dieses Ziel ist unter „Wo“ ausgeschaltet.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. Dym — to reguły cząsteczek i arkusze z rdzenia twojej gry, zebrane tak samo, jak trafią do gry; gwiazdy i serduszka rysuje Astral. W dryfcie — dym gry: ten cel jest wyłączony w „Gdzie”.",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Дым — правила частиц и листы из ядра вашей игры, собранные так же, как уедут в игру; звёзды и сердечки рисует Astral. На пробуксовке — дым игры: эта цель выключена в «Где».":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Дим — правила частинок і листи з ядра вашої гри, зібрані так само, як поїдуть у гру; зорі й сердечка малює Astral. На пробуксовці — дим гри: ця ціль вимкнена в «Де».",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. The smoke uses the particle rules and sheets from your game's core, assembled the same way as they will go into the game; the stars and hearts are drawn by Astral. In a burnout the game's smoke is used: this target is switched off under “Where”.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Der Rauch nutzt die Partikelregeln und Blätter aus dem Kern Ihres Spiels, genauso zusammengesetzt, wie sie ins Spiel gehen; Sterne und Herzchen zeichnet Astral. Beim Burnout gilt der Rauch des Spiels: Dieses Ziel ist unter „Wo“ ausgeschaltet.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. Dym — to reguły cząsteczek i arkusze z rdzenia twojej gry, zebrane tak samo, jak trafią do gry; gwiazdy i serduszka rysuje Astral. Przy burnoucie — dym gry: ten cel jest wyłączony w „Gdzie”.",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Читаем дым из-под колёс вашей GTA V…":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Читаємо дим з-під коліс вашої GTA V…",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. Reading the tyre smoke from your GTA V…",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Der Reifenrauch Ihrer GTA V wird gelesen…",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. Odczytujemy dym spod kół z twojej GTA V…",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Дым игры прочитать не вышло ({0}) — в кадре его нет.":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Не вдалося прочитати дим гри ({0}) — у кадрі його немає.",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. Could not read the game's smoke ({0}) — it is not in the frame.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Der Rauch des Spiels konnte nicht gelesen werden ({0}) – er fehlt im Bild.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. Nie udało się odczytać dymu gry ({0}) — nie ma go w kadrze.",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral. Дыма в кадре нет: он берётся из файлов вашей GTA V — подключите игру.":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral. Диму в кадрі немає: він береться з файлів вашої GTA V — підключіть гру.",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral. There is no smoke in the frame: it is taken from your GTA V files — connect the game.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet. Im Bild gibt es keinen Rauch: Er stammt aus den Dateien Ihrer GTA V – verbinden Sie das Spiel.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral. W kadrze nie ma dymu: pochodzi z plików twojej GTA V — połącz grę.",
    ],
  "Постановочная сцена: кузов Karin Futo — модель из GTA V, колёса и матовый пол нарисованы Astral.":
    [
      "Постановочна сцена: кузов Karin Futo — модель із GTA V, колеса й матова підлога намальовані в Astral.",
      "A staged scene: the Karin Futo body is a model from GTA V; the wheels and the matte floor are drawn by Astral.",
      "Inszenierte Szene: Die Karosserie des Karin Futo ist ein Modell aus GTA V, Räder und matter Boden sind von Astral gezeichnet.",
      "Scena inscenizowana: karoseria Karin Futo to model z GTA V, koła i matowa podłoga są narysowane przez Astral.",
    ],
  "Каждой частице — свой случайный оттенок между двумя цветами. «Как в игре» у значков нет: их рисует Astral.":
    [
      "Кожна частинка отримує власний випадковий відтінок між двома кольорами. «Як у грі» у значків немає: їх малює Astral.",
      "Each particle gets its own random shade between the two colours. “As in the game” does not exist for icons: Astral draws them.",
      "Jedes Teilchen erhält einen eigenen zufälligen Farbton zwischen den zwei Farben. „Wie im Spiel“ gibt es für Symbole nicht: Sie werden von Astral gezeichnet.",
      "Każda cząsteczka dostaje własny losowy odcień między dwoma kolorami. „Jak w grze” nie istnieje dla ikon: rysuje je Astral.",
    ],
  "Цвет бежит по кругу за жизнь частицы, начиная с выбранного. «Как в игре» у значков нет: их рисует Astral.":
    [
      "Колір біжить по колу за час життя частинки, починаючи з вибраного. «Як у грі» у значків немає: їх малює Astral.",
      "The colour runs around the wheel over a particle's life, starting from the chosen one. “As in the game” does not exist for icons: Astral draws them.",
      "Die Farbe läuft während der Lebensdauer des Teilchens im Kreis, beginnend mit der gewählten. „Wie im Spiel“ gibt es für Symbole nicht: Sie werden von Astral gezeichnet.",
      "Kolor biegnie po kole przez życie cząsteczki, zaczynając od wybranego. „Jak w grze” nie istnieje dla ikon: rysuje je Astral.",
    ],
  "Тёмный цвет делает дым чёрным, светлый — светящимся неоном. «Как в игре» у значков нет: их рисует Astral.":
    [
      "Темний колір робить дим чорним, світлий — неоново-сяйним. «Як у грі» у значків немає: їх малює Astral.",
      "A dark colour makes the smoke black, a light one makes it glow like neon. “As in the game” does not exist for icons: Astral draws them.",
      "Eine dunkle Farbe macht den Rauch schwarz, eine helle lässt ihn wie Neon leuchten. „Wie im Spiel“ gibt es für Symbole nicht: Sie werden von Astral gezeichnet.",
      "Ciemny kolor czyni dym czarnym, jasny — świecącym jak neon. „Jak w grze” nie istnieje dla ikon: rysuje je Astral.",
    ],
  "Сохранить в мои работы": [
    "Зберегти в мої роботи",
    "Save to my works",
    "In meine Arbeiten speichern",
    "Zapisz w moich pracach",
  ],
  "Скопировать код": [
    "Копіювати код",
    "Copy code",
    "Code kopieren",
    "Kopiuj kod",
  ],
  "Вставить код": ["Вставити код", "Paste code", "Code einfügen", "Wklej kod"],
  "Добавить шаблон": [
    "Додати шаблон",
    "Add template",
    "Vorlage hinzufügen",
    "Dodaj szablon",
  ],
  Код: ["Код", "Code", "Code", "Kod"],
  "Введите код": ["Введіть код", "Enter a code", "Code eingeben", "Wpisz kod"],
  "Открыть здесь": ["Відкрити тут", "Open here", "Hier öffnen", "Otwórz tutaj"],
  "Добавить в «Мои работы»": [
    "Додати в мої роботи",
    "Add to my works",
    "Zu meinen Arbeiten hinzufügen",
    "Dodaj do moich prac",
  ],
  "Шаблон «{0}» добавлен в «Мои работы»": [
    "Шаблон «{0}» додано до «Моїх робіт»",
    "Template “{0}” added to My works",
    "Vorlage „{0}“ zu „Meine Arbeiten“ hinzugefügt",
    "Szablon „{0}” dodany do „Moje prace”",
  ],
  "В «Мои работы» добавлено: {0}": [
    "Додано до «Моїх робіт»: {0}",
    "Added to My works: {0}",
    "Zu „Meine Arbeiten“ hinzugefügt: {0}",
    "Dodano do „Moje prace”: {0}",
  ],
  "Открыт код «{0}»": [
    "Відкрито код «{0}»",
    "Opened code “{0}”",
    "Code „{0}“ geöffnet",
    "Otwarto kod „{0}”",
  ],
  "Код скопирован — отправьте его другу": [
    "Код скопійовано — надішліть другові",
    "Code copied — send it to a friend",
    "Code kopiert — schick ihn einem Freund",
    "Kod skopiowany — wyślij go znajomemu",
  ],
  "Буфер обмена недоступен — выделите код и скопируйте его сами": [
    "Буфер обміну недоступний — виділіть код і скопіюйте його самі",
    "The clipboard is unavailable — select the code and copy it yourself",
    "Die Zwischenablage ist nicht verfügbar — markiere den Code und kopiere ihn selbst",
    "Schowek jest niedostępny — zaznacz kod i skopiuj go sam",
  ],
  "Код длинный ({0} символов): мессенджер может отправить его файлом.": [
    "Код довгий ({0} символів): месенджер може надіслати його файлом.",
    "The code is long ({0} characters): a messenger may send it as a file.",
    "Der Code ist lang ({0} Zeichen): ein Messenger schickt ihn eventuell als Datei.",
    "Kod jest długi ({0} znaków): komunikator może wysłać go jako plik.",
  ],
  "Код работы": ["Код роботи", "Work code", "Code der Arbeit", "Kod pracy"],
  "Здесь пока нечего передать — настройте хоть что-нибудь.": [
    "Поки що нічим ділитися — спочатку щось змініть.",
    "There is nothing to share yet — tweak something first.",
    "Hier gibt es noch nichts zu teilen — ändere zuerst etwas.",
    "Nie ma jeszcze czym się podzielić — najpierw coś zmień.",
  ],
  "Это не код Astral: код начинается с ASTRAL-.": [
    "Це не код Astral: код починається з ASTRAL-.",
    "This is not an Astral code: a code starts with ASTRAL-.",
    "Das ist kein Astral-Code: ein Code beginnt mit ASTRAL-.",
    "To nie jest kod Astral: kod zaczyna się od ASTRAL-.",
  ],
  "Код оборван или испорчен — скопируйте его целиком.": [
    "Код обрізано або пошкоджено — скопіюйте його повністю.",
    "The code is cut off or damaged — copy it whole.",
    "Der Code ist abgeschnitten oder beschädigt — kopiere ihn vollständig.",
    "Kod jest ucięty lub uszkodzony — skopiuj go w całości.",
  ],
  "Код сделан в более новой версии Astral — обновите приложение.": [
    "Код створено в новішій версії Astral — оновіть застосунок.",
    "The code comes from a newer Astral — update the app.",
    "Der Code stammt aus einer neueren Astral-Version — aktualisiere die App.",
    "Kod pochodzi z nowszej wersji Astral — zaktualizuj aplikację.",
  ],
  "Код слишком большой.": [
    "Код завеликий.",
    "The code is too large.",
    "Der Code ist zu groß.",
    "Kod jest za duży.",
  ],
  "Код не открывается: {0}": [
    "Код не відкривається: {0}",
    "The code does not open: {0}",
    "Der Code lässt sich nicht öffnen: {0}",
    "Kod się nie otwiera: {0}",
  ],
  "В коде нечего открыть.": [
    "У коді немає нічого, що можна відкрити.",
    "There is nothing to open in the code.",
    "Im Code gibt es nichts zu öffnen.",
    "W kodzie nie ma nic do otwarcia.",
  ],
  "Это код старого образца ({0}): он хранился на компьютере автора и здесь не открывается. Попросите новый код — он начинается с ASTRAL-.":
    [
      "Це код старого формату ({0}): його збережено на комп’ютері автора, тому тут він не відкривається. Попросіть новий код — він починається з ASTRAL-.",
      "This is an old-style code ({0}): it was stored on the author's computer and does not open here. Ask for a new code — it starts with ASTRAL-.",
      "Das ist ein Code alten Typs ({0}): er lag auf dem Computer des Autors und öffnet sich hier nicht. Bitte um einen neuen Code — er beginnt mit ASTRAL-.",
      "To kod starego typu ({0}): był zapisany na komputerze autora i tutaj się nie otworzy. Poproś o nowy kod — zaczyna się od ASTRAL-.",
    ],
  "Это код раздела «{0}» — здесь он не откроется. Его можно добавить в «Мои работы».":
    [
      "Це код «{0}» — тут він не відкривається. Його можна додати до «Моїх робіт».",
      "This is a “{0}” code — it does not open here. You can add it to My works.",
      "Das ist ein Code für „{0}“ — hier öffnet er sich nicht. Du kannst ihn zu „Meine Arbeiten“ hinzufügen.",
      "To kod działu „{0}” — tutaj się nie otworzy. Możesz dodać go do „Moje prace”.",
    ],
  "Сохранить в «Мои работы»": [
    "Зберегти в «Мої роботи»",
    "Save to My works",
    "In „Meine Arbeiten“ speichern",
    "Zapisz w „Moje prace”",
  ],
  "Сохранить как новую": [
    "Зберегти як нову",
    "Save as new",
    "Als neue speichern",
    "Zapisz jako nową",
  ],
  "Работа «{0}» обновится. Чтобы оставить её как есть, сохраните как новую.": [
    "Роботу «{0}» буде оновлено. Щоб залишити її як є, збережіть як нову.",
    "The work “{0}” will be updated. To keep it as it is, save as new.",
    "Die Arbeit „{0}“ wird aktualisiert. Um sie zu behalten, speichere als neue.",
    "Praca „{0}” zostanie zaktualizowana. Aby zostawić ją bez zmian, zapisz jako nową.",
  ],
  "Сохранено в «Мои работы»: «{0}»": [
    "Збережено в «Мої роботи»: «{0}»",
    "Saved to My works: “{0}”",
    "In „Meine Arbeiten“ gespeichert: „{0}“",
    "Zapisano w „Moje prace”: „{0}”",
  ],
  "Работа «{0}» обновлена": [
    "Роботу «{0}» оновлено",
    "Work “{0}” updated",
    "Arbeit „{0}“ aktualisiert",
    "Praca „{0}” zaktualizowana",
  ],
  "Здесь пока нечего сохранять — настройте хоть что-нибудь.": [
    "Поки нічого зберігати — змініть хоча б щось.",
    "There is nothing to save yet — tweak something first.",
    "Hier gibt es noch nichts zu speichern — ändere zuerst etwas.",
    "Nie ma jeszcze czego zapisać — najpierw coś zmień.",
  ],
  "В хранилище не хватает места — удалите ненужные работы и попробуйте снова.":
    [
      "У сховищі немає місця — видаліть непотрібні роботи і спробуйте знову.",
      "Storage is full — delete works you no longer need and try again.",
      "Der Speicher ist voll — lösche nicht mehr benötigte Arbeiten und versuche es erneut.",
      "Brakuje miejsca — usuń niepotrzebne prace i spróbuj ponownie.",
    ],
  "Работа слишком большая для сохранения.": [
    "Робота завелика для збереження.",
    "The work is too large to save.",
    "Die Arbeit ist zu groß zum Speichern.",
    "Praca jest za duża, by ją zapisać.",
  ],
  "Моя полоска HP · {0}": [
    "Моя смужка HP · {0}",
    "My HP bar · {0}",
    "Meine HP-Leiste · {0}",
    "Mój pasek HP · {0}",
  ],
  "Полоска HP установлена: {0}. Перезапустите игру.": [
    "Смужку HP встановлено: {0}. Перезапустіть гру.",
    "HP bar installed: {0}. Restart the game.",
    "HP-Leiste installiert: {0}. Starten Sie das Spiel neu.",
    "Pasek HP zainstalowany: {0}. Uruchom grę ponownie.",
  ],
  "Моя полоска HP · {0} · {1}": [
    "Моя смужка HP · {0} · {1}",
    "My HP bar · {0} · {1}",
    "Meine HP-Leiste · {0} · {1}",
    "Mój pasek HP · {0} · {1}",
  ],
  "Полоска HP установлена: {0} · {1}. Перезапустите игру.": [
    "Смужку HP встановлено: {0} · {1}. Перезапустіть гру.",
    "HP bar installed: {0} · {1}. Restart the game.",
    "HP-Leiste installiert: {0} · {1}. Starten Sie das Spiel neu.",
    "Pasek HP zainstalowany: {0} · {1}. Uruchom grę ponownie.",
  ],
  "Моя полоска HP · {0} · {1} · {2}": [
    "Моя смужка HP · {0} · {1} · {2}",
    "My HP bar · {0} · {1} · {2}",
    "Meine HP-Leiste · {0} · {1} · {2}",
    "Mój pasek HP · {0} · {1} · {2}",
  ],
  "Полоска HP установлена: {0} · {1} · {2}. Перезапустите игру.": [
    "Смужку HP встановлено: {0} · {1} · {2}. Перезапустіть гру.",
    "HP bar installed: {0} · {1} · {2}. Restart the game.",
    "HP-Leiste installiert: {0} · {1} · {2}. Starten Sie das Spiel neu.",
    "Pasek HP zainstalowany: {0} · {1} · {2}. Uruchom grę ponownie.",
  ],
  "Моя полоска HP · {0} · {1} · {2} · {3}": [
    "Моя смужка HP · {0} · {1} · {2} · {3}",
    "My HP bar · {0} · {1} · {2} · {3}",
    "Meine HP-Leiste · {0} · {1} · {2} · {3}",
    "Mój pasek HP · {0} · {1} · {2} · {3}",
  ],
  "Полоска HP установлена: {0} · {1} · {2} · {3}. Перезапустите игру.": [
    "Смужку HP встановлено: {0} · {1} · {2} · {3}. Перезапустіть гру.",
    "HP bar installed: {0} · {1} · {2} · {3}. Restart the game.",
    "HP-Leiste installiert: {0} · {1} · {2} · {3}. Starten Sie das Spiel neu.",
    "Pasek HP zainstalowany: {0} · {1} · {2} · {3}. Uruchom grę ponownie.",
  ],
  "как в игре. Перезапустите игру": [
    "як у грі. Перезапустіть гру",
    "as in the game. Restart the game",
    "wie im Spiel. Starten Sie das Spiel neu",
    "jak w grze. Uruchom grę ponownie",
  ],
  "размер {0} %. Перезапустите игру": [
    "розмір {0} %. Перезапустіть гру",
    "size {0} %. Restart the game",
    "Größe {0} %. Starten Sie das Spiel neu",
    "rozmiar {0} %. Uruchom grę ponownie",
  ],
  "дым. Перезапустите игру": [
    "дим. Перезапустіть гру",
    "smoke. Restart the game",
    "Rauch. Starten Sie das Spiel neu",
    "dym. Uruchom grę ponownie",
  ],
  "звёзды. Перезапустите игру": [
    "зорі. Перезапустіть гру",
    "stars. Restart the game",
    "Sterne. Starten Sie das Spiel neu",
    "gwiazdy. Uruchom grę ponownie",
  ],
  "звёзды с искрами. Перезапустите игру": [
    "зорі з іскрами. Перезапустіть гру",
    "stars with sparks. Restart the game",
    "Sterne mit Funken. Starten Sie das Spiel neu",
    "gwiazdy z iskrami. Uruchom grę ponownie",
  ],
  "сердечки. Перезапустите игру": [
    "сердечка. Перезапустіть гру",
    "hearts. Restart the game",
    "Herzchen. Starten Sie das Spiel neu",
    "serduszka. Uruchom grę ponownie",
  ],
  "сердечки с искрами. Перезапустите игру": [
    "сердечка з іскрами. Перезапустіть гру",
    "hearts with sparks. Restart the game",
    "Herzchen mit Funken. Starten Sie das Spiel neu",
    "serduszka z iskrami. Uruchom grę ponownie",
  ],
  "искры. Перезапустите игру": [
    "іскри. Перезапустіть гру",
    "sparks. Restart the game",
    "Funken. Starten Sie das Spiel neu",
    "iskry. Uruchom grę ponownie",
  ],
  "огонь. Перезапустите игру": [
    "вогонь. Перезапустіть гру",
    "fire. Restart the game",
    "Feuer. Starten Sie das Spiel neu",
    "ogień. Uruchom grę ponownie",
  ],
  "без дыма. Перезапустите игру": [
    "без диму. Перезапустіть гру",
    "no smoke. Restart the game",
    "kein Rauch. Starten Sie das Spiel neu",
    "bez dymu. Uruchom grę ponownie",
  ],
  "два цвета. Перезапустите игру": [
    "два кольори. Перезапустіть гру",
    "two colours. Restart the game",
    "zwei Farben. Starten Sie das Spiel neu",
    "dwa kolory. Uruchom grę ponownie",
  ],
  "радуга. Перезапустите игру": [
    "веселка. Перезапустіть гру",
    "rainbow. Restart the game",
    "Regenbogen. Starten Sie das Spiel neu",
    "tęcza. Uruchom grę ponownie",
  ],
  "нигде. Перезапустите игру": [
    "ніде. Перезапустіть гру",
    "nowhere. Restart the game",
    "nirgends. Starten Sie das Spiel neu",
    "nigdzie. Uruchom grę ponownie",
  ],
  "пробуксовка. Перезапустите игру": [
    "пробуксовка. Перезапустіть гру",
    "burnout. Restart the game",
    "Burnout. Starten Sie das Spiel neu",
    "burnout. Uruchom grę ponownie",
  ],
  "дрифт и занос. Перезапустите игру": [
    "дрифт і занос. Перезапустіть гру",
    "drift and skid. Restart the game",
    "Drift und Schleudern. Starten Sie das Spiel neu",
    "dryf i poślizg. Uruchom grę ponownie",
  ],
  "мотоциклы. Перезапустите игру": [
    "мотоцикли. Перезапустіть гру",
    "motorcycles. Restart the game",
    "Motorräder. Starten Sie das Spiel neu",
    "motocykle. Uruchom grę ponownie",
  ],
  "пробуксовка, дрифт и занос. Перезапустите игру": [
    "пробуксовка, дрифт і занос. Перезапустіть гру",
    "burnout, drift and skid. Restart the game",
    "Burnout, Drift und Schleudern. Starten Sie das Spiel neu",
    "burnout, dryf i poślizg. Uruchom grę ponownie",
  ],
  "пробуксовка, мотоциклы. Перезапустите игру": [
    "пробуксовка, мотоцикли. Перезапустіть гру",
    "burnout, motorcycles. Restart the game",
    "Burnout, Motorräder. Starten Sie das Spiel neu",
    "burnout, motocykle. Uruchom grę ponownie",
  ],
  "дрифт и занос, мотоциклы. Перезапустите игру": [
    "дрифт і занос, мотоцикли. Перезапустіть гру",
    "drift and skid, motorcycles. Restart the game",
    "Drift und Schleudern, Motorräder. Starten Sie das Spiel neu",
    "dryf i poślizg, motocykle. Uruchom grę ponownie",
  ],

  /* Мастерская V1 (вкладки «Полоски HP» и «Настройки автомобиля»): подписи, которых в словаре main ещё не было. */
  "Цвета полосы здоровья и брони, броню можно скрыть": [
    "Кольори смужки здоров'я та броні, броню можна сховати",
    "Colours of the health and armour bars; armour can be hidden",
    "Farben der Gesundheits- und Rüstungsleiste; die Rüstung lässt sich ausblenden",
    "Kolory paska zdrowia i pancerza; pancerz można ukryć",
  ],
  "Какой вид у метки HP над игроком": [
    "Який вигляд у мітки HP над гравцем",
    "What the HP tag above the player looks like",
    "Wie die HP-Marke über dem Spieler aussieht",
    "Jak wygląda znacznik HP nad graczem",
  ],
  "Размер, толщина, место над головой, фон и цифры": [
    "Розмір, товщина, місце над головою, тло і цифри",
    "Size, thickness, position above the head, background and numbers",
    "Größe, Dicke, Position über dem Kopf, Hintergrund und Zahlen",
    "Rozmiar, grubość, miejsce nad głową, tło i liczby",
  ],
  "Размер и цифры": [
    "Розмір і цифри",
    "Size and numbers",
    "Größe und Zahlen",
    "Rozmiar i liczby",
  ],
};
