/*
 * Руки под вещью в окне «Установить» верха (09.12.2026, владелец: «в игре у вещи пропадают предплечья»): игра ставит под каждый верх свой торс, у длинного рукава он без рук, и короткий рукав
 * на его месте оставляет руку голой. Окно прячет такие места и говорит, что и почему (`ClothingTorsoNotes.jsx`). Порядок переводов: uk, en, de, pl; французский — `fr/zone-wear-torso-0912.js`.
 */
export const zoneWearTorso0912 = {
  "Крой этой вещи: {model}. Ставь её на вещь с таким же рукавом — иначе в игре пропадут предплечья.":
    [
      "Крій цієї речі: {model}. Став її на річ із таким самим рукавом — інакше в грі зникнуть передпліччя.",
      "This item's cut: {model}. Put it over an item with the same sleeve, or the forearms will vanish in game.",
      "Schnitt dieses Teils: {model}. Setze es auf ein Teil mit gleichem Ärmel, sonst verschwinden im Spiel die Unterarme.",
      "Krój tej rzeczy: {model}. Zakładaj ją na rzecz z takim samym rękawem — inaczej w grze znikną przedramiona.",
    ],
  "Из них {count} — из-за рук: у твоей вещи {model}, а игра ставит под них торс с закрытыми руками — предплечья пропадут.":
    [
      "З них {count} — через руки: у твоєї речі {model}, а гра ставить під них торс із закритими руками — передпліччя зникнуть.",
      "{count} of them because of the arms (your item: {model}): the game puts a torso with covered arms under them, so the forearms would vanish.",
      "Davon {count} wegen der Arme (Dein Teil: {model}): Das Spiel setzt darunter einen Torso mit verdeckten Armen — die Unterarme würden verschwinden.",
      "Z tego {count} przez ręce (Twoja rzecz: {model}): gra podkłada pod nie tors z zakrytymi rękami — przedramiona znikną.",
    ],
  "Не проверено вещей: {count}. Торс игры под ними неизвестен, и твоя вещь на них может остаться без предплечий — посмотри в игре.":
    [
      "Не перевірено речей: {count}. Торс гри під ними невідомий, і твоя річ на них може лишитися без передпліч — перевір у грі.",
      "Not checked: {count} items. The game's torso under them is unknown, so your item may lose its forearms there — check in game.",
      "Nicht geprüft: {count} Teile. Der Torso des Spiels darunter ist unbekannt, dein Teil kann dort die Unterarme verlieren — prüfe es im Spiel.",
      "Nie sprawdzono: {count} rzeczy. Tors gry pod nimi jest nieznany, więc Twoja rzecz może tam stracić przedramiona — sprawdź w grze.",
    ],
  "У {count} из них торс не прочитан, а оценён по рукаву самой вещи игры: у вещей базовой игры магазинной меты нет.":
    [
      "У {count} із них торс не прочитано, а оцінено за рукавом самої речі гри: у речей базової гри магазинної мети немає.",
      "For {count} of them the torso is not read but estimated from the sleeve of the game item itself: base-game items have no shop meta.",
      "Bei {count} davon ist der Torso nicht ausgelesen, sondern anhand des Ärmels des Spielteils geschätzt: Teile des Basisspiels haben keine Shop-Meta.",
      "U {count} z nich tors nie został odczytany, lecz oszacowany po rękawie samej rzeczy z gry: rzeczy z podstawowej gry nie mają meta sklepu.",
    ],
  "Выбрано место с неизвестным торсом: у твоей вещи {model}, и предплечья на нём могут пропасть. Посмотри в игре или выбери место с известным торсом.":
    [
      "Вибрано місце з невідомим торсом: у твоєї речі {model}, і передпліччя на ньому можуть зникнути. Перевір у грі або вибери місце з відомим торсом.",
      "The chosen spot has an unknown torso (your item: {model}): the forearms may vanish on it. Check in game or pick a spot with a known torso.",
      "Der gewählte Platz hat einen unbekannten Torso (Dein Teil: {model}): Die Unterarme können dort verschwinden. Prüfe es im Spiel oder wähle einen Platz mit bekanntem Torso.",
      "Wybrane miejsce ma nieznany tors (Twoja rzecz: {model}): przedramiona mogą tam zniknąć. Sprawdź w grze albo wybierz miejsce ze znanym torsem.",
    ],
};
