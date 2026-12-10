/*
 * Семейство «game-trimmed» (`utils/installFailure.js`): в архиве игры нет целой папки — чужая урезанная сборка выбросила
 * мини-карту (`scaleform_minimap.rpf`) или звуки (`x64/audio`) из update.rpf (журнал тестера 27.11.2026). Главный процесс
 * отказывает с меткой `ASTRAL_GAME_TRIMMED archive=… part=…` (`apps/desktop/src/game-trimmed.js`), окно говорит словами.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-game-trimmed-2811.js`.
 */
export const zoneGameTrimmed2811 = {
  "Файлы игры в {archive} заменены урезанной сборкой": [
    "Файли гри в {archive} замінено урізаною збіркою",
    "The game files in {archive} were replaced by a trimmed-down mod pack",
    "Die Spieldateien in {archive} wurden durch ein abgespecktes Mod-Paket ersetzt",
    "Pliki gry w {archive} zastąpiła okrojona paczka",
  ],
  "В {archive} вашей игры нет мини-карты игры: файлы игры заменены урезанной сборкой":
    [
      "У {archive} вашої гри немає мінікарти гри: файли гри замінено урізаною збіркою",
      "Your game’s {archive} has no game minimap: the game files were replaced by a trimmed-down mod pack",
      "In {archive} deines Spiels fehlt die Minikarte des Spiels: Die Spieldateien wurden durch ein abgespecktes Mod-Paket ersetzt",
      "W {archive} twojej gry nie ma minimapy gry: pliki gry zastąpiła okrojona paczka",
    ],
  "В {archive} вашей игры нет звуков игры: файлы игры заменены урезанной сборкой":
    [
      "У {archive} вашої гри немає звуків гри: файли гри замінено урізаною збіркою",
      "Your game’s {archive} has no game sounds: the game files were replaced by a trimmed-down mod pack",
      "In {archive} deines Spiels fehlen die Sounds des Spiels: Die Spieldateien wurden durch ein abgespecktes Mod-Paket ersetzt",
      "W {archive} twojej gry nie ma dźwięków gry: pliki gry zastąpiła okrojona paczka",
    ],
  "В {archive} вашей игры нет папки {part}: файлы игры заменены урезанной сборкой":
    [
      "У {archive} вашої гри немає теки {part}: файли гри замінено урізаною збіркою",
      "Your game’s {archive} has no {part} folder: the game files were replaced by a trimmed-down mod pack",
      "In {archive} deines Spiels fehlt der Ordner {part}: Die Spieldateien wurden durch ein abgespecktes Mod-Paket ersetzt",
      "W {archive} twojej gry nie ma folderu {part}: pliki gry zastąpiła okrojona paczka",
    ],
  "Astral собирает своё поверх штатных файлов игры, а в этой сборке их нет. Верните оригинальные файлы проверкой целостности игры: {verify} Моды из update.rpf при этом пропадут — потом поставьте нужное через Astral. Остальное в Astral работает и без этого. В игру ничего не записано.":
    [
      "Astral збирає своє поверх штатних файлів гри, а в цій збірці їх немає. Поверніть оригінальні файли перевіркою цілісності гри: {verify} Моди з update.rpf при цьому зникнуть — потім поставте потрібне через Astral. Решта в Astral працює і без цього. У гру нічого не записано.",
      "Astral builds its changes on top of the stock game files, and this mod pack doesn’t have them. Restore the original files by verifying the game: {verify} Mods inside update.rpf will be removed — then install what you need through Astral. Everything else in Astral works without this. Nothing was written to the game.",
      "Astral baut seine Änderungen auf den Original-Spieldateien auf, und in diesem Mod-Paket fehlen sie. Stelle die Originaldateien wieder her, indem du das Spiel überprüfst: {verify} Mods in update.rpf gehen dabei verloren — installiere danach das Gewünschte über Astral. Alles andere in Astral funktioniert auch ohne das. Im Spiel wurde nichts verändert.",
      "Astral buduje swoje zmiany na oryginalnych plikach gry, a w tej paczce ich nie ma. Przywróć oryginalne pliki, weryfikując grę: {verify} Mody w update.rpf zostaną przy tym usunięte — potem zainstaluj potrzebne rzeczy przez Astral. Reszta Astral działa i bez tego. Nic nie zostało zapisane w grze.",
    ],
};
