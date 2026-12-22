/*
 * Слова установки мини-карты со старой таблицей значков (21.12.2026, тикет «Majestic: пропали значки на карте паузы»,
 * `apps/desktop/src/minimap-old-blips-install.js`): главный процесс шлёт русскую строку полем `notice` строки установки, окно
 * переводит её по этому словарю. Русская строка → [uk, en, de, pl]; французский — `fr/zone-minimap-old-blips-2112.js`.
 */
export const zoneMinimapOldBlips2112 = {
  "В этой мини-карте нет картинок для части новых значков на карте — они не покажутся. Остальные значки добавлены.":
    [
      "У цій міні-карті немає зображень для частини нових значків на карті — вони не покажуться. Решту значків додано.",
      "This minimap has no pictures for some of the new map icons, so they will not show. The other icons were added.",
      "Dieser Minimap fehlen die Bilder für einen Teil der neuen Kartensymbole, sie werden nicht angezeigt. Die übrigen Symbole wurden hinzugefügt.",
      "W tej minimapie brakuje obrazków dla części nowych ikon na mapie — nie będą widoczne. Pozostałe ikony zostały dodane.",
    ],
  "Эта мини-карта сделана под старую игру: новые значки на карте с ней не покажутся.":
    [
      "Ця міні-карта зроблена під стару гру: нові значки на карті з нею не покажуться.",
      "This minimap was made for an older game version: the new map icons will not show with it.",
      "Diese Minimap wurde für eine ältere Spielversion gemacht: die neuen Kartensymbole werden mit ihr nicht angezeigt.",
      "Ta minimapa została zrobiona pod starą wersję gry: nowe ikony na mapie z nią się nie pokażą.",
    ],
  "Новые значки на карте не добавлены: не нашлась штатная мини-карта игры. Проверь файлы игры в Steam и поставь эту мини-карту заново.":
    [
      "Нові значки на карті не додано: не знайшлася штатна міні-карта гри. Перевір файли гри в Steam і постав цю міні-карту заново.",
      "The new map icons were not added: the stock game minimap was not found. Verify the game files in Steam and install this minimap again.",
      "Die neuen Kartensymbole wurden nicht hinzugefügt: die Original-Minimap des Spiels wurde nicht gefunden. Prüfe die Spieldateien in Steam und installiere diese Minimap erneut.",
      "Nowe ikony na mapie nie zostały dodane: nie znaleziono oryginalnej minimapy gry. Sprawdź pliki gry w Steam i zainstaluj tę minimapę ponownie.",
    ],
};
