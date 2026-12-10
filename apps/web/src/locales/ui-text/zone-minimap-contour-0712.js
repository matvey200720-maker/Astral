/*
 * Зона «Форма мини-карты и полосы по контуру» (заказ владельца 07.12.2026): скругление карты до круга, структура
 * «По контуру карты» — кольца, половинки, одна полоса, охват и зазоры.
 * Русская строка → [uk, en, de, pl]. Французский — `fr/zone-minimap-contour-0712.js`.
 */
export const zoneMinimapContour0712 = {
  /* Структура «По контуру карты» */
  "По контуру карты": [
    "По контуру карти",
    "Along the map edge",
    "Entlang des Kartenrands",
    "Wzdłuż krawędzi mapy",
  ],
  "Вдоль края карты: кольца, половинки или одна полоса": [
    "Уздовж краю карти: кільця, половинки або одна смуга",
    "Along the map edge: rings, halves or one band",
    "Am Kartenrand entlang: Ringe, Hälften oder ein Band",
    "Wzdłuż krawędzi mapy: pierścienie, połówki lub jeden pasek",
  ],
  Половинки: ["Половинки", "Halves", "Hälften", "Połówki"],
  "Вид полос": ["Вигляд смуг", "Bar style", "Leistenart", "Rodzaj pasków"],
  Охват: ["Охоплення", "Coverage", "Umfang", "Zasięg"],
  "Изменён охват полос по контуру": [
    "Змінено охоплення смуг по контуру",
    "Changed the coverage of the edge bars",
    "Umfang der Randleisten geändert",
    "Zmieniono zasięg pasków wzdłuż krawędzi",
  ],
  "Полосы по контуру": [
    "Смуги по контуру",
    "Edge bars",
    "Randleisten",
    "Paski wzdłuż krawędzi",
  ],
  "Зазор от карты": [
    "Відступ від карти",
    "Gap from the map",
    "Abstand zur Karte",
    "Odstęp od mapy",
  ],
  "Зазор между полосами": [
    "Відступ між смугами",
    "Gap between bars",
    "Abstand zwischen den Leisten",
    "Odstęp między paskami",
  ],
  "Изменён зазор полос от карты": [
    "Змінено відступ смуг від карти",
    "Changed the gap between the bars and the map",
    "Abstand der Leisten zur Karte geändert",
    "Zmieniono odstęp pasków od mapy",
  ],
  "Изменён зазор между полосами": [
    "Змінено відступ між смугами",
    "Changed the gap between bars",
    "Abstand zwischen den Leisten geändert",
    "Zmieniono odstęp między paskami",
  ],
  "Мигать при малом HP": [
    "Блимати при малому HP",
    "Blink at low HP",
    "Bei wenig HP blinken",
    "Migaj przy niskim HP",
  ],
  "Анимированная заливка идёт вдоль прямой полосы: на ленте по контуру она ровного цвета — так же и в игре.":
    [
      "Анімована заливка йде вздовж прямої смуги: на стрічці по контуру вона рівного кольору — так само і в грі.",
      "Animated fills run along a straight bar: on the edge band they show as a solid colour, the same as in the game.",
      "Animierte Füllungen laufen entlang einer geraden Leiste: auf dem Randband sind sie einfarbig, genau wie im Spiel.",
      "Animowane wypełnienie biegnie wzdłuż prostego paska: na wstędze wzdłuż krawędzi ma jednolity kolor, tak samo jak w grze.",
    ],
  "HP — у карты, броня — снаружи. Обе ленты идут по всему охвату, заливка — слева направо через низ.":
    [
      "HP — біля карти, броня — зовні. Обидві стрічки йдуть по всьому охопленню, заливка — зліва направо через низ.",
      "HP next to the map, armour outside. Both bands span the whole coverage and fill from left to right through the bottom.",
      "HP an der Karte, Panzerung außen. Beide Bänder laufen über den ganzen Umfang und füllen sich von links nach rechts über die Unterseite.",
      "HP przy mapie, pancerz na zewnątrz. Obie wstęgi biegną przez cały zasięg i wypełniają się od lewej do prawej przez dół.",
    ],
  "HP — левая половина, броня — правая. Ленты растут от середины низа вверх; охват — от одного низа до почти полного круга.":
    [
      "HP — ліва половина, броня — права. Стрічки ростуть від середини низу вгору; охоплення — від самого низу до майже повного кола.",
      "HP is the left half, armour the right. The bands grow upward from the middle of the bottom; coverage goes from the bottom only to almost a full circle.",
      "HP ist die linke Hälfte, Panzerung die rechte. Die Bänder wachsen von der Mitte unten nach oben; der Umfang reicht von nur unten bis fast zum vollen Kreis.",
      "HP to lewa połowa, pancerz — prawa. Wstęgi rosną od środka dołu w górę; zasięg — od samego dołu do prawie pełnego koła.",
    ],
  "Одна сплошная лента: сначала HP, за ним броня. Если выключить полосу брони, вся лента — HP.":
    [
      "Одна суцільна стрічка: спершу HP, за ним броня. Якщо вимкнути смугу броні, уся стрічка — HP.",
      "One continuous band: HP first, then armour. Turn the armour bar off and the whole band is HP.",
      "Ein durchgehendes Band: zuerst HP, dann Panzerung. Ist die Panzerungsleiste aus, ist das ganze Band HP.",
      "Jedna ciągła wstęga: najpierw HP, potem pancerz. Po wyłączeniu paska pancerza cała wstęga to HP.",
    ],

  /* Форма карты («Рамка») */
  "Форма карты": ["Форма карти", "Map shape", "Kartenform", "Kształt mapy"],
  "Карта стала круглой": [
    "Карта стала круглою",
    "The map is now round",
    "Die Karte ist jetzt rund",
    "Mapa jest teraz okrągła",
  ],
  "Изменено скругление карты": [
    "Змінено заокруглення карти",
    "Changed the map rounding",
    "Abrundung der Karte geändert",
    "Zmieniono zaokrąglenie mapy",
  ],
  "Карта снова прямоугольная": [
    "Карта знову прямокутна",
    "The map is rectangular again",
    "Die Karte ist wieder rechteckig",
    "Mapa znów jest prostokątna",
  ],
  "0 % — прямоугольник, как в игре; 50 % — полукруглые края; 100 % — круг. HP и броню можно пустить по краю: «Линии HP» → «По контуру карты».":
    [
      "0 % — прямокутник, як у грі; 50 % — напівкруглі краї; 100 % — коло. HP і броню можна пустити по краю: «Лінії HP» → «По контуру карти».",
      "0 % is a rectangle, as in the game; 50 % gives semicircular ends; 100 % is a circle. HP and armour can run along the edge: “HP bars” → “Along the map edge”.",
      "0 % ist ein Rechteck wie im Spiel; 50 % ergibt halbrunde Enden; 100 % ist ein Kreis. HP und Panzerung können am Rand entlanglaufen: „HP-Leisten“ → „Entlang des Kartenrands“.",
      "0% to prostokąt, jak w grze; 50% — półokrągłe brzegi; 100% — koło. HP i pancerz mogą biec wzdłuż krawędzi: „Paski HP” → „Wzdłuż krawędzi mapy”.",
    ],
  "У скруглённой карты обводка идёт по всей форме, без выбора сторон.": [
    "У заокругленої карти обведення йде по всій формі, без вибору сторін.",
    "On a rounded map the outline follows the whole shape; sides can't be chosen.",
    "Bei einer abgerundeten Karte läuft die Umrandung um die ganze Form, ohne Wahl der Seiten.",
    "Przy zaokrąglonej mapie obrys biegnie wzdłuż całego kształtu, bez wyboru stron.",
  ],
  "У скруглённой и круглой карты край в игре чёткий, ореола нет.": [
    "У заокругленої та круглої карти край у грі чіткий, ореолу немає.",
    "A rounded or round map has a sharp edge in the game, with no halo.",
    "Eine abgerundete oder runde Karte hat im Spiel einen scharfen Rand ohne Schein.",
    "Zaokrąglona i okrągła mapa ma w grze ostrą krawędź, bez poświaty.",
  ],
};
