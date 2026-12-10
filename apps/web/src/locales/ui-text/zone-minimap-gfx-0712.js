/*
 * Мини-карта «как в игре» (07.12.2026): `minimap.gfx` автора проигрывается сам (`MinimapGfxLive`, `MinimapView`). «Как в игре» уже в словаре.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-minimap-gfx-0712.js`.
 */
export const zoneMinimapGfx0712 = {
  "Мигание полосы здоровья": ["Блимання смуги здоров'я", "Health bar flashing", "Blinkende Lebensleiste", "Miganie paska zdrowia"],
  "Файл minimap.gfx мода, как его проигрывает игра": [
    "Файл minimap.gfx мода, як його програє гра",
    "The mod's minimap.gfx, played the way the game plays it",
    "Die minimap.gfx des Mods, so abgespielt wie im Spiel",
    "Plik minimap.gfx moda odtwarzany tak jak w grze",
  ],
  /* Прицел «как в игре» (07.12.2026, шаг 2): `hud_reticle.gfx` автора (`ReticleGfxLive`, `ReticleView`). */
  "Файл hud_reticle.gfx мода, как его проигрывает игра": [
    "Файл hud_reticle.gfx мода, як його програє гра",
    "The mod's hud_reticle.gfx, played the way the game plays it",
    "Die hud_reticle.gfx des Mods, so abgespielt wie im Spiel",
    "Plik hud_reticle.gfx moda odtwarzany tak jak w grze",
  ],
  /* Снайперская часть мода без своей оптики (`part-workshop.js`, PART_SAME_SCOPE). */
  "Оптика этого мода — как в игре: снайперский прицел мод не меняет.": [
    "Оптика цього моду — як у грі: снайперський приціл мод не змінює.",
    "This mod's scope is the same as in the game: the mod does not change the sniper reticle.",
    "Das Zielfernrohr dieses Mods ist wie im Spiel: Der Mod ändert das Scharfschützenvisier nicht.",
    "Luneta tego moda jest taka jak w grze: mod nie zmienia celownika snajperskiego.",
  ],
  /* Установка оптики автора отдельно от обычного прицела: отказы главного процесса (`install-queue/tasks/reticle-sniper-words.js`). */
  "Оптику из локального пакета не поставить: его подпись не проверена. Откройте часть из каталога.": [
    "Оптику з локального пакета не поставити: його підпис не перевірено. Відкрийте частину з каталогу.",
    "A scope from a local package can't be installed: its signature hasn't been checked. Open the part from the catalog.",
    "Ein Zielfernrohr aus einem lokalen Paket lässt sich nicht installieren: Seine Signatur ist nicht geprüft. Öffnen Sie den Teil aus dem Katalog.",
    "Lunety z lokalnego pakietu nie da się zainstalować: jego podpis nie został sprawdzony. Otwórz część z katalogu.",
  ],
  "Файл оптики автора не найден — откройте часть «Прицел на снайперку» в каталоге заново.": [
    "Файл оптики автора не знайдено — відкрийте частину «Приціл на снайперку» в каталозі знову.",
    "The author's scope file was not found — open the “Sniper scope” part in the catalog again.",
    "Die Zielfernrohr-Datei des Autors wurde nicht gefunden – öffnen Sie den Teil „Zielfernrohr“ im Katalog erneut.",
    "Nie znaleziono pliku lunety autora — otwórz ponownie część „Luneta snajperska” w katalogu.",
  ],
  "Оптику этого мода не перенести в прицел: её кадры устроены иначе, чем ждёт Astral. Файлы игры не тронуты.": [
    "Оптику цього моду не перенести в приціл: її кадри влаштовані інакше, ніж очікує Astral. Файли гри не змінено.",
    "This mod's scope can't be moved into the crosshair: its frames are laid out differently than Astral expects. Game files were not touched.",
    "Das Zielfernrohr dieses Mods lässt sich nicht ins Fadenkreuz übernehmen: Seine Bilder sind anders aufgebaut, als Astral erwartet. Die Spieldateien wurden nicht verändert.",
    "Lunety tego moda nie da się przenieść do celownika: jej klatki są ułożone inaczej, niż oczekuje Astral. Pliki gry nie zostały zmienione.",
  ],
  /* Оптика автора в мастерской прицела (`reticle/SniperAuthorScope.jsx`): ползунков нет, в кадре файл автора. */
  "Оптика автора": ["Оптика автора", "Author's scope", "Zielfernrohr des Autors", "Luneta autora"],
  "Оптика автора мода ставится как в его файле, настроек у неё нет. Обычный прицел остаётся тот, что стоит в игре.": [
    "Оптика автора моду ставиться як у його файлі, налаштувань у неї немає. Звичайний приціл лишається той, що стоїть у грі.",
    "The mod author's scope is installed exactly as in their file and has no settings. Your regular crosshair stays the one installed in the game.",
    "Das Zielfernrohr des Mod-Autors wird genau wie in seiner Datei installiert und hat keine Einstellungen. Das normale Fadenkreuz bleibt das, das im Spiel installiert ist.",
    "Luneta autora moda instaluje się dokładnie tak jak w jego pliku i nie ma ustawień. Zwykły celownik zostaje ten, który jest zainstalowany w grze.",
  ],
  "Оптику автора не показать, файл части не загрузился.": [
    "Оптику автора не показати, файл частини не завантажився.",
    "The author's scope can't be shown: the part file didn't load.",
    "Das Zielfernrohr des Autors lässt sich nicht anzeigen: Die Datei des Teils wurde nicht geladen.",
    "Nie można pokazać lunety autora: plik części się nie wczytał.",
  ],
  "Оптика из hud_reticle.gfx мода, как её проигрывает игра": [
    "Оптика з hud_reticle.gfx моду, як її програє гра",
    "The scope from the mod's hud_reticle.gfx, played the way the game plays it",
    "Das Zielfernrohr aus der hud_reticle.gfx des Mods, so abgespielt wie im Spiel",
    "Luneta z pliku hud_reticle.gfx moda odtwarzana tak jak w grze",
  ],
};
