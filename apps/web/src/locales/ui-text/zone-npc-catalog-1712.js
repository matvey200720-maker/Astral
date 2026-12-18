/*
 * «NPC» (17.12.2026): любой человек-NPC игры вместо двух проверенных, «Своя модель» — часть редактора и ставится в игру. Список
 * «Какой NPC», три режима «Модель игры», отчёт про одну картинку цвета и отказы установки своей модели
 * (`features/workshop/npc-editor/NpcLayersV1.jsx`, `NpcOwnModel.jsx`, `own-model-text.js`, `npc-install-text.js`).
 * Русская строка → [uk, en, de, pl]. Французский — `fr/zone-npc-catalog-1712.js`.
 */

export const zoneNpcCatalog1712 = {
  "Найти NPC": ["Знайти NPC", "Find an NPC", "NPC suchen", "Znajdź NPC"],
  "NPC игры": ["NPC гри", "NPCs of the game", "NPCs des Spiels", "NPC w grze"],
  "Такого NPC нет в списке": [
    "Такого NPC немає в списку",
    "No such NPC in the list",
    "Dieser NPC steht nicht in der Liste",
    "Nie ma takiego NPC na liście",
  ],
  "Для этого NPC в игре нет подходящих моделей": [
    "Для цього NPC у грі немає відповідних моделей",
    "The game has no suitable models for this NPC",
    "Für diesen NPC gibt es im Spiel keine passenden Modelle",
    "W grze nie ma pasujących modeli dla tego NPC",
  ],
  "NPC: своя модель": [
    "NPC: власна модель",
    "NPC: custom model",
    "NPC: eigenes Modell",
    "NPC: własny model",
  ],
  "Файл модели забыт: выберите .glb заново, иначе она в игру не встанет.": [
    "Файл моделі забуто: оберіть .glb знову, інакше вона в гру не стане.",
    "The model file is no longer loaded: choose the .glb again, or the model will not go into the game.",
    "Die Modelldatei ist nicht mehr geladen: Wählen Sie die .glb erneut aus, sonst kommt das Modell nicht ins Spiel.",
    "Plik modelu został zapomniany: wybierz .glb ponownie, inaczej model nie trafi do gry.",
  ],
  "Модель встанет в игру кнопкой «Применить» вместе с остальными правками. Цвет она возьмёт с одной картинки, вид NPC закрепится.":
    [
      "Модель стане в гру кнопкою «Застосувати» разом з рештою правок. Колір вона візьме з однієї картинки, вигляд NPC закріпиться.",
      "The model goes into the game with the “Apply” button together with your other changes. It takes its colour from a single image, and the NPC’s look gets pinned.",
      "Das Modell kommt mit der Schaltfläche „Anwenden“ zusammen mit Ihren übrigen Änderungen ins Spiel. Die Farbe stammt aus einem einzigen Bild, das Aussehen des NPC wird festgehalten.",
      "Model trafi do gry przyciskiem „Zastosuj” razem z pozostałymi zmianami. Kolor weźmie z jednego obrazu, a wygląd NPC zostanie przypięty.",
    ],
  "В игре у модели будет одна картинка цвета: остальные материалы файла в неё не вошли.":
    [
      "У грі модель матиме одну картинку кольору: решта матеріалів файлу в неї не ввійшла.",
      "In the game the model will have a single colour image: the other materials of the file are not included in it.",
      "Im Spiel hat das Modell nur ein Farbbild: die übrigen Materialien der Datei sind darin nicht enthalten.",
      "W grze model będzie miał jeden obraz koloru: pozostałe materiały z pliku się w nim nie znalazły.",
    ],
  "Своя модель не подготовлена: выберите файл .glb заново.": [
    "Власну модель не підготовлено: оберіть файл .glb знову.",
    "The custom model is not prepared: choose the .glb file again.",
    "Das eigene Modell ist nicht vorbereitet: Wählen Sie die .glb-Datei erneut aus.",
    "Własny model nie jest przygotowany: wybierz plik .glb ponownie.",
  ],
  "Вместо NPC встаёт либо своя модель, либо модель игры.": [
    "Замість NPC стає або власна модель, або модель гри.",
    "Either a custom model or a game model takes the NPC’s place, not both.",
    "An die Stelle des NPC tritt entweder ein eigenes Modell oder ein Spielmodell.",
    "W miejsce NPC wchodzi albo własny model, albo model z gry.",
  ],
  "Не получилось собрать свою модель для игры. Попробуйте другой файл.": [
    "Не вдалося зібрати власну модель для гри. Спробуйте інший файл.",
    "Could not build the custom model for the game. Try another file.",
    "Das eigene Modell konnte nicht für das Spiel gebaut werden. Versuchen Sie eine andere Datei.",
    "Nie udało się zbudować własnego modelu dla gry. Spróbuj innego pliku.",
  ],
};
