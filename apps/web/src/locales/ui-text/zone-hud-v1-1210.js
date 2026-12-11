/*
 * Вид V1 для HUD-редакторов мастерской (мини-карта, большая карта, прицел, снайперский прицел, полоска HP; `claude/design-v1-hud`,
 * только альфа), 10.12.2026. Русская строка → [uk, en, de, pl]; французский — `fr/zone-hud-v1-1210.js`. Строки самих блоков V1 — в
 * `zone-workshop-v1-core-1012.js`.
 */
export const zoneHudV11210 = {
  /* Полоска HP */
  Да: ["Так", "Yes", "Ja", "Tak"],
  "HP и броня одной строкой: 100  100.": [
    "HP і броня одним рядком: 100  100.",
    "HP and armour on one line: 100  100.",
    "HP und Rüstung in einer Zeile: 100  100.",
    "HP i pancerz w jednym wierszu: 100  100.",
  ],
  "Один вид на HP и броню": [
    "Один вигляд на HP і броню",
    "One look for HP and armour",
    "Eine Ansicht für HP und Rüstung",
    "Jeden widok dla HP i pancerza",
  ],
  "4 вида": ["4 вигляди", "4 looks", "4 Ansichten", "4 widoki"],
  "Один цвет на HP и броню": [
    "Один колір на HP і броню",
    "One colour for HP and armour",
    "Eine Farbe für HP und Rüstung",
    "Jeden kolor dla HP i pancerza",
  ],
  "Цвет HP и брони": [
    "Колір HP і броні",
    "HP and armour colour",
    "Farbe von HP und Rüstung",
    "Kolor HP i pancerza",
  ],
  "Обе части одним цветом; вернуть белую и #2F5C73 — «⋯» у каждой строки или «Вернуть всё».":
    [
      "Обидві частини одним кольором; повернути білу та #2F5C73 — «⋯» біля кожного рядка або «Повернути все».",
      "Both parts in one colour; to bring back white and #2F5C73 use “⋯” on each row or “Restore all”.",
      "Beide Teile in einer Farbe; Weiß und #2F5C73 gibt es über „⋯“ an jeder Zeile oder „Alles zurücksetzen“ zurück.",
      "Obie części jednym kolorem; białą i #2F5C73 przywrócisz przez „⋯” przy każdym wierszu lub „Przywróć wszystko”.",
    ],
  "Полоска — одно HP, даже когда у игрока есть броня. Вернуть броню — глаз в строке.":
    [
      "Смужка — лише HP, навіть коли в гравця є броня. Повернути броню — око в рядку.",
      "The bar shows HP only, even when the player has armour. To bring armour back use the eye in the row.",
      "Der Balken zeigt nur HP, auch wenn der Spieler Rüstung hat. Rüstung wieder anzeigen: das Auge in der Zeile.",
      "Pasek pokazuje tylko HP, nawet gdy gracz ma pancerz. Aby przywrócić pancerz, użyj oka w wierszu.",
    ],
  "Один размер на всю метку": [
    "Один розмір на всю мітку",
    "One size for the whole tag",
    "Eine Größe für das ganze Label",
    "Jeden rozmiar dla całej etykiety",
  ],
  "Размер меняет всю метку разом: полоски, цифры и фон. Толщина, место и цифры — ниже.":
    [
      "Розмір змінює всю мітку одразу: смужки, цифри та тло. Товщина, місце та цифри — нижче.",
      "Size changes the whole tag at once: bars, digits and background. Thickness, position and digits are below.",
      "Die Größe ändert das ganze Label auf einmal: Balken, Ziffern und Hintergrund. Dicke, Position und Ziffern folgen darunter.",
      "Rozmiar zmienia całą etykietę naraz: paski, cyfry i tło. Grubość, miejsce i cyfry są niżej.",
    ],
  "3 — как в игре": [
    "3 — як у грі",
    "3 — as in the game",
    "3 — wie im Spiel",
    "3 — jak w grze",
  ],
  "Толщина — у видов с полосой: «Полоска» и «Цифры в полоске».": [
    "Товщина — у виглядів зі смужкою: «Смужка» та «Цифри в смужці».",
    "Thickness applies to looks with a bar: “Bar” and “Digits in the bar”.",
    "Die Dicke gibt es bei Ansichten mit Balken: „Balken“ und „Ziffern im Balken“.",
    "Grubość dotyczy widoków z paskiem: „Pasek” i „Cyfry w pasku”.",
  ],
  "Что такое точки": [
    "Що таке точки",
    "What the points are",
    "Was die Punkte sind",
    "Czym są punkty",
  ],
  "с тенью": ["з тінню", "with shadow", "mit Schatten", "z cieniem"],
  "У этого вида цифр нет": [
    "У цього вигляду цифр немає",
    "This look has no digits",
    "Diese Ansicht hat keine Ziffern",
    "Ten widok nie ma cyfr",
  ],
  /* «Шрифты» на строках V1 (перепись v1-core 11.12). */
  "Текст игры": ["Текст гри", "Game text", "Spieltext", "Tekst gry"],
  "Другие источники": [
    "Інші джерела",
    "Other sources",
    "Andere Quellen",
    "Inne źródła",
  ],
  "Свой файл шрифта убран": [
    "Свій файл шрифту прибрано",
    "Your font file removed",
    "Eigene Schriftdatei entfernt",
    "Własny plik czcionki usunięty",
  ],
  "Русских букв в шрифте {0}: остальные останутся буквами игры.": [
    "Російських літер у шрифті {0}: решта залишаться літерами гри.",
    "Russian letters in the font: {0}. The rest stay as the game's letters.",
    "Russische Buchstaben in der Schrift: {0}. Die übrigen bleiben Buchstaben des Spiels.",
    "Rosyjskich liter w czcionce: {0}. Pozostałe zostaną literami gry.",
  ],
};
