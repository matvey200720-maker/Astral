/*
 * Руки у заменёнки-верха (10.12.2026, к 1.0.31, жалоба владельца «пропали руки»). Строки появляются в трёх местах:
 * - итог установки (`install-words.js` → `armsWords`);
 * - «Стоит в игре» на карточке мода с кнопкой «Переставить» (`ModPlaced.jsx`);
 * - подпись плитки «Библиотеки» (`clothing-placements.js`).
 * Порядок переводов: uk, en, de, pl; французский — `fr/zone-wear-arms-1031.js`.
 */
export const zoneWearArms1031 = {
  "«{item}»: в игре пропадут предплечья — игра ставит под эту вещь торс с закрытыми руками, и между рукавом и кистью останется голая полоса около {cm} см. Поставьте вещь на другое место: в окне «Установить» только подходящие.":
    [
      "«{item}»: у грі зникнуть передпліччя — гра ставить під цю річ торс із закритими руками, і між рукавом і кистю залишиться гола смуга близько {cm} см. Поставте річ на інше місце: у вікні «Встановити» лише відповідні.",
      "“{item}”: the forearms will vanish in game — the game puts a torso with covered arms under this item, leaving a bare strip of about {cm} cm between sleeve and hand. Put the item on another spot: the “Install” window only lists suitable ones.",
      "„{item}“: Im Spiel verschwinden die Unterarme — das Spiel setzt unter dieses Teil einen Torso mit verdeckten Armen, und zwischen Ärmel und Hand bleibt ein nackter Streifen von etwa {cm} cm. Setzen Sie das Teil auf einen anderen Platz: Im Fenster „Installieren“ stehen nur passende.",
      "„{item}”: w grze znikną przedramiona — gra podkłada pod tę rzecz tors z zakrytymi rękami, a między rękawem a dłonią zostanie goły pas około {cm} cm. Załóż rzecz na inne miejsce: w oknie „Zainstaluj” są tylko pasujące.",
    ],
  "«{item}»: торс игры под этой вещью неизвестен. Если в игре пропадут предплечья, поставьте вещь на другое место.":
    [
      "«{item}»: торс гри під цією річчю невідомий. Якщо в грі зникнуть передпліччя, поставте річ на інше місце.",
      "“{item}”: the game's torso under this item is unknown. If the forearms vanish in game, put the item on another spot.",
      "„{item}“: Der Torso des Spiels unter diesem Teil ist unbekannt. Wenn im Spiel die Unterarme verschwinden, setzen Sie das Teil auf einen anderen Platz.",
      "„{item}”: tors gry pod tą rzeczą jest nieznany. Jeśli w grze znikną przedramiona, załóż rzecz na inne miejsce.",
    ],
  "На этом месте в игре пропадают предплечья: игра ставит под эту вещь торс с закрытыми руками, и между рукавом и кистью голая полоса около {cm} см. Переставьте вещь на подходящее место, а эту заменёнку снимите в «Библиотеке».":
    [
      "На цьому місці в грі зникають передпліччя: гра ставить під цю річ торс із закритими руками, і між рукавом і кистю гола смуга близько {cm} см. Переставте річ на відповідне місце, а цю заміну зніміть у «Бібліотеці».",
      "On this spot the forearms vanish in game: the game puts a torso with covered arms under this item, leaving a bare strip of about {cm} cm between sleeve and hand. Move the item to a suitable spot and remove this replacement in the “Library”.",
      "An diesem Platz verschwinden im Spiel die Unterarme: Das Spiel setzt unter dieses Teil einen Torso mit verdeckten Armen, und zwischen Ärmel und Hand bleibt ein nackter Streifen von etwa {cm} cm. Setzen Sie das Teil auf einen passenden Platz um und entfernen Sie diesen Ersatz in der „Bibliothek“.",
      "Na tym miejscu w grze znikają przedramiona: gra podkłada pod tę rzecz tors z zakrytymi rękami, a między rękawem a dłonią jest goły pas około {cm} cm. Przenieś rzecz na pasujące miejsce, a ten zamiennik usuń w „Bibliotece”.",
    ],
  "Торс игры под этой вещью неизвестен. Если в игре пропали предплечья, переставьте вещь на другое место.":
    [
      "Торс гри під цією річчю невідомий. Якщо в грі зникли передпліччя, переставте річ на інше місце.",
      "The game's torso under this item is unknown. If the forearms vanished in game, move the item to another spot.",
      "Der Torso des Spiels unter diesem Teil ist unbekannt. Wenn im Spiel die Unterarme fehlen, setzen Sie das Teil auf einen anderen Platz um.",
      "Tors gry pod tą rzeczą jest nieznany. Jeśli w grze zniknęły przedramiona, przenieś rzecz na inne miejsce.",
    ],
  "Переставить на подходящее место": [
    "Переставити на відповідне місце",
    "Move to a suitable spot",
    "Auf passenden Platz umsetzen",
    "Przenieś na pasujące miejsce",
  ],
  "руки в игре пропадут": [
    "руки в грі зникнуть",
    "arms vanish in game",
    "Arme verschwinden im Spiel",
    "ręce znikną w grze",
  ],
};
