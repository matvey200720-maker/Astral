/*
 * Зона «Вылет при выстреле» (владелец, 27.11.2026): пузыри, сердечки, звёзды,
 * конфетти, снежинки, фейерверк и своя картинка, что вылетают из ствола на
 * каждый выстрел рядом со вспышкой. Инструмент «Вылет» в «Огне и взрывах»,
 * кадр «Вспышки выстрелов», подписи договора (`@modovik/ptfx-studio/
 * muzzle-burst.js`) и сообщения о нагрузке.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-muzzle-burst-2711.js`.
 */

export const zoneMuzzleBurst2711 = {
  /* --- инструмент и пояснение --- */
  Вылет: ["Виліт", "Burst", "Ausstoß", "Wylot"],
  "Что вылетает из ствола при выстреле": [
    "Що вилітає зі ствола при пострілі",
    "What flies out of the barrel on each shot",
    "Was bei jedem Schuss aus dem Lauf fliegt",
    "Co wylatuje z lufy przy strzale",
  ],
  "Пузыри, сердечки, звёзды, конфетти, снежинки или своя картинка — на каждый выстрел, зажал спуск — поток":
    [
      "Бульбашки, сердечка, зірки, конфеті, сніжинки або своя картинка — на кожен постріл, затиснув спуск — потік",
      "Bubbles, hearts, stars, confetti, snowflakes or your own picture — on every shot, hold the trigger for a stream",
      "Blasen, Herzchen, Sterne, Konfetti, Schneeflocken oder ein eigenes Bild — bei jedem Schuss, bei gedrücktem Abzug ein Strom",
      "Bąbelki, serduszka, gwiazdy, konfetti, płatki śniegu lub własny obrazek — przy każdym strzale, przy wciśniętym spuście — strumień",
    ],
  "Наборы вылета": [
    "Набори вильоту",
    "Burst sets",
    "Ausstoß-Sets",
    "Zestawy wylotu",
  ],

  /* --- готовые наборы --- */
  Пузыри: ["Бульбашки", "Bubbles", "Blasen", "Bąbelki"],
  "Прозрачные пузыри всплывают и лопаются в конце.": [
    "Прозорі бульбашки спливають і лопаються наприкінці.",
    "Clear bubbles float up and pop at the end.",
    "Durchsichtige Blasen steigen auf und platzen am Ende.",
    "Przezroczyste bąbelki unoszą się i pękają na końcu.",
  ],
  "Искры-фейерверк": [
    "Іскри-феєрверк",
    "Firework sparks",
    "Feuerwerksfunken",
    "Iskry-fajerwerk",
  ],
  "Разноцветные искры веером улетают вверх.": [
    "Різнокольорові іскри віялом летять угору.",
    "Multicolour sparks fan out upward.",
    "Bunte Funken fächern sich nach oben auf.",
    "Kolorowe iskry rozlatują się wachlarzem w górę.",
  ],
  "Цветные клочки кружатся в воздухе.": [
    "Кольорові клаптики кружляють у повітрі.",
    "Coloured scraps swirl through the air.",
    "Bunte Schnipsel wirbeln durch die Luft.",
    "Kolorowe skrawki wirują w powietrzu.",
  ],
  "Сердечки взлетают над стволом.": [
    "Сердечка злітають над стволом.",
    "Hearts float up above the barrel.",
    "Herzchen steigen über dem Lauf auf.",
    "Serduszka unoszą się nad lufą.",
  ],
  "Звёзды вылетают и гаснут.": [
    "Зірки вилітають і гаснуть.",
    "Stars fly out and fade.",
    "Sterne fliegen heraus und verblassen.",
    "Gwiazdy wylatują i gasną.",
  ],
  "Снежинки кружатся в воздухе.": [
    "Сніжинки кружляють у повітрі.",
    "Snowflakes swirl through the air.",
    "Schneeflocken wirbeln durch die Luft.",
    "Płatki śniegu wirują w powietrzu.",
  ],
  "Светящиеся шарики разлетаются и гаснут.": [
    "Світні кульки розлітаються і гаснуть.",
    "Glowing orbs scatter and fade.",
    "Leuchtende Kugeln fliegen auseinander und verblassen.",
    "Świecące kulki rozlatują się i gasną.",
  ],
  "Ваш рисунок вылетает вместо частиц.": [
    "Ваш малюнок вилітає замість частинок.",
    "Your picture flies out instead of particles.",
    "Ihr Bild fliegt anstelle der Partikel heraus.",
    "Twój obrazek wylatuje zamiast cząsteczek.",
  ],
  "Без картинки вылет не встанет: выберите PNG, JPG или WEBP — она станет частицей.":
    [
      "Без картинки виліт не встане: виберіть PNG, JPG або WEBP — вона стане частинкою.",
      "Without a picture the burst won't install: choose a PNG, JPG or WEBP — it becomes the particle.",
      "Ohne Bild wird der Ausstoß nicht installiert: Wählen Sie PNG, JPG oder WEBP — es wird zum Partikel.",
      "Bez obrazka wylot się nie zainstaluje: wybierz PNG, JPG lub WEBP — stanie się cząsteczką.",
    ],
  "Выберите картинку для вылета — без неё он не встанет.": [
    "Виберіть картинку для вильоту — без неї він не встане.",
    "Choose a picture for the burst — it won't install without one.",
    "Wählen Sie ein Bild für den Ausstoß — ohne es wird er nicht installiert.",
    "Wybierz obrazek do wylotu — bez niego się nie zainstaluje.",
  ],
  "у вылета нет картинки — выберите её": [
    "у вильоту немає картинки — виберіть її",
    "the burst has no picture — choose one",
    "der Ausstoß hat kein Bild — wählen Sie eines",
    "wylot nie ma obrazka — wybierz go",
  ],

  /* --- как вылетает --- */
  "Как вылетает": [
    "Як вилітає",
    "How it flies out",
    "Wie es ausgestoßen wird",
    "Jak wylatuje",
  ],
  "Вместе со вспышкой": [
    "Разом зі спалахом",
    "With the flash",
    "Mit dem Mündungsfeuer",
    "Razem z błyskiem",
  ],
  "Вместо вспышки": [
    "Замість спалаху",
    "Instead of the flash",
    "Statt des Mündungsfeuers",
    "Zamiast błysku",
  ],
  "Вспышка как есть, а рядом вылетают частицы.": [
    "Спалах як є, а поруч вилітають частинки.",
    "The flash stays as is, and particles fly out beside it.",
    "Das Mündungsfeuer bleibt, daneben fliegen Partikel heraus.",
    "Błysk zostaje bez zmian, a obok wylatują cząsteczki.",
  ],
  "Вместо огня у дула вылетают только частицы.": [
    "Замість вогню біля дула вилітають лише частинки.",
    "Only particles fly out at the muzzle instead of fire.",
    "Statt Feuer an der Mündung fliegen nur Partikel heraus.",
    "Zamiast ognia przy lufie wylatują tylko cząsteczki.",
  ],
  Вперёд: ["Вперед", "Forward", "Nach vorn", "Do przodu"],
  Веером: ["Віялом", "Fan", "Fächer", "Wachlarzem"],
  "«Вверх» уносит частицы к небу при любом наклоне ствола, «Вперёд» — вдоль ствола. Чем больше «Скорость», тем выше они поднимаются.":
    [
      "«Вгору» несе частинки до неба за будь-якого нахилу ствола, «Вперед» — уздовж ствола. Чим більша «Швидкість», тим вище вони здіймаються.",
      "“Up” carries the particles to the sky at any barrel angle, “Forward” goes along the barrel. The higher the “Speed”, the higher they rise.",
      "„Nach oben“ trägt die Partikel bei jedem Laufwinkel zum Himmel, „Nach vorn“ geht entlang des Laufs. Je höher die „Geschwindigkeit“, desto höher steigen sie.",
      "„W górę” unosi cząsteczki ku niebu przy każdym nachyleniu lufy, „Do przodu” leci wzdłuż lufy. Im większa „Prędkość”, tym wyżej się wznoszą.",
    ],
  "Сколько за выстрел": [
    "Скільки за постріл",
    "Per shot",
    "Pro Schuss",
    "Na strzał",
  ],
  "Сколько живёт": ["Скільки живе", "Lifetime", "Lebensdauer", "Czas życia"],

  /* --- нагрузка: честно про скорострельный ствол --- */
  "В воздухе около {alive} частиц при {rate} выстр./с": [
    "У повітрі близько {alive} частинок при {rate} пострілів/с",
    "About {alive} particles in the air at {rate} shots/s",
    "Etwa {alive} Partikel in der Luft bei {rate} Schuss/s",
    "W powietrzu około {alive} cząsteczek przy {rate} strz./s",
  ],
  "темп ствола установка прочитает из игры": [
    "темп ствола встановлення прочитає з гри",
    "the installer will read the weapon's rate from the game",
    "die Installation liest das Tempo der Waffe aus dem Spiel",
    "instalator odczyta tempo broni z gry",
  ],
  "Слишком много для такого темпа: установка ужмёт до {count} шт. за выстрел и {life} с жизни — больше {cap} частиц игре не нужно.":
    [
      "Забагато для такого темпу: встановлення зменшить до {count} шт. за постріл і {life} с життя — більше {cap} частинок грі не потрібно.",
      "Too much for this rate: the installer will cut it to {count} per shot and {life} s of life — the game doesn't need more than {cap} particles.",
      "Zu viel für dieses Tempo: Die Installation kürzt auf {count} pro Schuss und {life} s Lebensdauer — mehr als {cap} Partikel braucht das Spiel nicht.",
      "Za dużo przy tym tempie: instalator zmniejszy do {count} szt. na strzał i {life} s życia — więcej niż {cap} cząsteczek gra nie potrzebuje.",
    ],
  "Этот набор тяжёл для такого темпа даже в минимуме — возьмите набор полегче или меньше стволов.":
    [
      "Цей набір важкий для такого темпу навіть у мінімумі — візьміть легший набір або менше стволів.",
      "This set is too heavy for this rate even at the minimum — pick a lighter set or fewer weapons.",
      "Dieses Set ist für dieses Tempo selbst im Minimum zu schwer — nehmen Sie ein leichteres Set oder weniger Waffen.",
      "Ten zestaw jest za ciężki przy tym tempie nawet w minimum — wybierz lżejszy zestaw lub mniej broni.",
    ],

  "У части выбранных стволов вспышка занимает все места правила игры — вылет «вместе» там не встанет, вспышка останется без него: выберите «Вместо вспышки».":
    [
      "У частини вибраних стволів спалах займає всі місця правила гри — виліт «разом» там не встане, спалах залишиться без нього: виберіть «Замість спалаху».",
      "On some of the selected weapons the flash takes every slot of the game rule — the burst “with the flash” won't install there and the flash stays without it: choose “Instead of the flash”.",
      "Bei einem Teil der gewählten Waffen belegt das Mündungsfeuer alle Plätze der Spielregel — der Ausstoß „mit dem Mündungsfeuer“ wird dort nicht installiert, das Mündungsfeuer bleibt ohne ihn: Wählen Sie „Statt des Mündungsfeuers“.",
      "Przy części wybranej broni błysk zajmuje wszystkie miejsca reguły gry — wylot „razem z błyskiem” się tam nie zainstaluje, błysk zostanie bez niego: wybierz „Zamiast błysku”.",
    ],
  "Число — оценка по таблице окна; итог установка считает по файлам вашей игры.":
    [
      "Число — оцінка за таблицею вікна; підсумок встановлення рахує за файлами вашої гри.",
      "The number is an estimate from the window's table; the installer works out the final figure from your game files.",
      "Die Zahl ist eine Schätzung nach der Tabelle des Fensters; das Endergebnis berechnet die Installation aus den Dateien Ihres Spiels.",
      "Liczba to szacunek według tabeli okna; wynik końcowy instalator liczy z plików Twojej gry.",
    ],

  /* --- стволы --- */
  "Для каких стволов": [
    "Для яких стволів",
    "For which weapons",
    "Für welche Waffen",
    "Dla jakiej broni",
  ],
  "Снять со всех": [
    "Зняти з усіх",
    "Clear all",
    "Von allen entfernen",
    "Zdejmij ze wszystkich",
  ],
  "{rate} выстр./с": [
    "{rate} пострілів/с",
    "{rate} shots/s",
    "{rate} Schuss/s",
    "{rate} strz./s",
  ],
  "Стволов с вылетом: {count}. У остальных — штатная вспышка.": [
    "Стволів з вильотом: {count}. В інших — штатний спалах.",
    "Weapons with a burst: {count}. The rest keep the stock flash.",
    "Waffen mit Ausstoß: {count}. Die übrigen behalten das Standard-Mündungsfeuer.",
    "Broni z wylotem: {count}. Pozostałe mają standardowy błysk.",
  ],
  "Ни у одного ствола вылета нет — отметьте, на каких он будет.": [
    "Жоден ствол не має вильоту — позначте, на яких він буде.",
    "No weapon has a burst yet — tick the ones that get it.",
    "Keine Waffe hat einen Ausstoß — markieren Sie, welche ihn bekommen.",
    "Żadna broń nie ma wylotu — zaznacz, które go dostaną.",
  ],

  /* --- цвет и честность --- */
  "Цвет вылета": [
    "Колір вильоту",
    "Burst colour",
    "Ausstoßfarbe",
    "Kolor wylotu",
  ],
  Два: ["Два", "Two", "Zwei", "Dwa"],
  "Цвет набора — как задуман в игре.": [
    "Колір набору — як задумано в грі.",
    "The set's colour — as designed in the game.",
    "Die Farbe des Sets — wie im Spiel vorgesehen.",
    "Kolor zestawu — tak, jak zaprojektowano w grze.",
  ],
  "Эффект видите только вы: он ставится в ваши файлы игры, а у других игроков на сервере остаются обычные вспышки.":
    [
      "Ефект бачите лише ви: він ставиться у ваші файли гри, а в інших гравців на сервері лишаються звичайні спалахи.",
      "Only you see this effect: it is installed into your own game files, and other players on the server keep their normal flashes.",
      "Den Effekt sehen nur Sie: Er wird in Ihre Spieldateien installiert, bei anderen Spielern auf dem Server bleibt das normale Mündungsfeuer.",
      "Efekt widzisz tylko ty: instaluje się w twoich plikach gry, a inni gracze na serwerze mają zwykłe błyski.",
    ],
  " · с вылетом «{0}»": [
    " · з вильотом «{0}»",
    " · with the “{0}” burst",
    " · mit Ausstoß „{0}“",
    " · z wylotem „{0}”",
  ],
  /* Вспышка и вылет — под один потолок частиц (27.11.2026). */
  "станет около {after}": [
    "стане близько {after}",
    "will be about {after}",
    "wird etwa {after}",
    "będzie około {after}",
  ],
  "вспышка {flash} + вылет {burst}": [
    "спалах {flash} + виліт {burst}",
    "flash {flash} + burst {burst}",
    "Mündungsfeuer {flash} + Ausstoß {burst}",
    "błysk {flash} + wylot {burst}",
  ],
  "Слишком много для такого темпа: установка ужмёт число частиц вспышки до ×{count} — больше {cap} частиц игре не нужно.":
    [
      "Забагато для такого темпу: встановлення зменшить кількість частинок спалаху до ×{count} — понад {cap} частинок грі не потрібно.",
      "Too much for this fire rate: the install will cut the flash particle count to ×{count} — the game does not need more than {cap} particles.",
      "Zu viel für diese Schussfolge: Die Installation kürzt die Partikelzahl des Mündungsfeuers auf ×{count} – mehr als {cap} Partikel braucht das Spiel nicht.",
      "Za dużo przy takim tempie: instalacja zmniejszy liczbę cząsteczek błysku do ×{count} — grze nie trzeba więcej niż {cap} cząsteczek.",
    ],
  "Эта пара «форма + ствол» тяжела даже в минимуме: установка её пропустит, у ствола останется штатная вспышка. Стволы: {weapons}. Выберите форму полегче или другой ствол.":
    [
      "Ця пара «форма + ствол» важка навіть у мінімумі: встановлення її пропустить, у ствола лишиться штатний спалах. Стволи: {weapons}. Виберіть легшу форму або інший ствол.",
      "This “shape + weapon” pair is too heavy even at the minimum: the install will skip it and the weapon keeps its stock flash. Weapons: {weapons}. Pick a lighter shape or another weapon.",
      "Dieses Paar „Form + Waffe“ ist selbst im Minimum zu schwer: Die Installation überspringt es, die Waffe behält das Standard-Mündungsfeuer. Waffen: {weapons}. Wählen Sie eine leichtere Form oder eine andere Waffe.",
      "Ta para „kształt + broń” jest zbyt ciężka nawet w minimum: instalacja ją pominie, a broń zachowa standardowy błysk. Bronie: {weapons}. Wybierz lżejszy kształt lub inną broń.",
    ],
  "Сколько частиц даёт эта форма вспышки, посчитать нечем: в нагрузку она не вошла.":
    [
      "Скільки частинок дає ця форма спалаху, порахувати нічим: у навантаження вона не ввійшла.",
      "How many particles this flash shape gives cannot be worked out: it is not part of the load.",
      "Wie viele Partikel diese Mündungsfeuer-Form liefert, lässt sich nicht berechnen: Sie ist nicht in der Last enthalten.",
      "Ile cząsteczek daje ten kształt błysku, nie da się policzyć: nie wchodzi do obciążenia.",
    ],
};
