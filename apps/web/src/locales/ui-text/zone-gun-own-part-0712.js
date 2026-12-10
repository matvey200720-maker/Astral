/*
 * Своя модель на стволе (задача 4 владельца 07.12.2026): ручки в кадре, «Приклеивать к поверхности», наклон, крен, сдвиг,
 * «Копировать» (Ctrl+D) и отказы словами (KTX2, вершины, нет файла модели). «Размер», «Наклон», «Копировать» и « мм»
 * уже есть в словаре. Русская строка → [uk, en, de, pl]; французский — `fr/zone-gun-own-part-0712.js`.
 */

export const zoneGunOwnPart0712 = {
  Двигать: ["Рухати", "Move", "Verschieben", "Przesuń"],
  Вращать: ["Обертати", "Rotate", "Drehen", "Obracaj"],
  Крен: ["Крен", "Roll", "Rollen", "Przechył"],
  "Ручки в кадре": [
    "Маніпулятори в кадрі",
    "Handles in the view",
    "Griffe im Bild",
    "Uchwyty w kadrze",
  ],
  "Приклеивать к поверхности": [
    "Приклеювати до поверхні",
    "Stick to the surface",
    "An der Oberfläche haften",
    "Przyklejaj do powierzchni",
  ],
  "Модель стоит на стволе: щелчок, перетаскивание и стрелки ставят её на поверхность.":
    [
      "Модель стоїть на стволі: клацання, перетягування і стрілки ставлять її на поверхню.",
      "The model sits on the weapon: clicking, dragging and the arrows place it on the surface.",
      "Das Modell sitzt auf der Waffe: Klicken, Ziehen und die Pfeile setzen es auf die Oberfläche.",
      "Model stoi na broni: kliknięcie, przeciąganie i strzałki stawiają go na powierzchni.",
    ],
  "Свободно: модель можно поднять над стволом — стрелками в кадре или сдвигом ниже.":
    [
      "Вільно: модель можна підняти над стволом — стрілками в кадрі або зсувом нижче.",
      "Free: the model can be lifted above the weapon — with the arrows in the view or the offset below.",
      "Frei: Das Modell lässt sich über die Waffe anheben — mit den Pfeilen im Bild oder dem Versatz unten.",
      "Swobodnie: model można unieść nad broń — strzałkami w kadrze lub przesunięciem niżej.",
    ],
  "Сдвиг вдоль ствола": [
    "Зсув уздовж ствола",
    "Offset along the barrel",
    "Versatz entlang des Laufs",
    "Przesunięcie wzdłuż lufy",
  ],
  "Сдвиг вверх": [
    "Зсув угору",
    "Offset up",
    "Versatz nach oben",
    "Przesunięcie w górę",
  ],
  "Сдвиг вбок": [
    "Зсув убік",
    "Offset sideways",
    "Versatz zur Seite",
    "Przesunięcie w bok",
  ],
  "Тащи модель по {dat} или стрелками в кадре. Q и E — повернуть, Ctrl+D — копия, Delete — снять.":
    [
      "Тягни модель по {dat} або стрілками в кадрі. Q і E — повернути, Ctrl+D — копія, Delete — зняти.",
      "Drag the model over the {dat} or with the arrows in the view. Q and E — rotate, Ctrl+D — copy, Delete — remove.",
      "Ziehen Sie das Modell über {dat} oder mit den Pfeilen im Bild. Q und E — drehen, Strg+D — Kopie, Entf — entfernen.",
      "Przeciągnij model po {dat} lub strzałkami w kadrze. Q i E — obróć, Ctrl+D — kopia, Delete — zdejmij.",
    ],
  "Копия рядом — Ctrl+D": [
    "Копія поруч — Ctrl+D",
    "A copy next to it — Ctrl+D",
    "Eine Kopie daneben — Strg+D",
    "Kopia obok — Ctrl+D",
  ],
  "Здесь нет поверхности ствола — выключи «Приклеивать к поверхности», чтобы поставить модель в воздухе":
    [
      "Тут немає поверхні ствола — вимкни «Приклеювати до поверхні», щоб поставити модель у повітрі",
      "There is no weapon surface here — turn off “Stick to the surface” to place the model in the air",
      "Hier ist keine Waffenoberfläche — schalten Sie „An der Oberfläche haften“ aus, um das Modell in der Luft zu platzieren",
      "Tu nie ma powierzchni broni — wyłącz „Przyklejaj do powierzchni”, aby postawić model w powietrzu",
    ],
  "Модель в руке — ткни в {acc}, куда её поставить": [
    "Модель у руці — клацни по {acc}, куди її поставити",
    "The model is in hand — click the {acc} where to place it",
    "Das Modell ist in der Hand — klicken Sie auf {acc}, wohin es soll",
    "Model w ręce — kliknij {acc}, gdzie go postawić",
  ],
  "Файла своей модели на стволе нет на этом компьютере — в игру она не встанет. Выбери её и нажми «Другая модель», чтобы принести .glb заново.":
    [
      "Файлу своєї моделі на стволі немає на цьому комп'ютері — у гру вона не стане. Вибери її і натисни «Інша модель», щоб принести .glb знову.",
      "The file of your own model on the weapon is not on this computer — it won't make it into the game. Select it and press “Another model” to bring the .glb again.",
      "Die Datei Ihres eigenen Modells an der Waffe ist nicht auf diesem Computer — ins Spiel kommt es nicht. Wählen Sie es aus und klicken Sie auf „Anderes Modell“, um die .glb erneut zu laden.",
      "Pliku własnego modelu na broni nie ma na tym komputerze — do gry nie trafi. Wybierz go i naciśnij „Inny model”, aby wczytać .glb ponownie.",
    ],
  "Картинки модели сжаты в KTX2 (Basis) — Astral их не читает. Сохрани .glb с картинками PNG или JPEG.":
    [
      "Картинки моделі стиснуті в KTX2 (Basis) — Astral їх не читає. Збережи .glb з картинками PNG або JPEG.",
      "The model's images are compressed as KTX2 (Basis) — Astral can't read them. Save the .glb with PNG or JPEG images.",
      "Die Bilder des Modells sind als KTX2 (Basis) komprimiert — Astral kann sie nicht lesen. Speichern Sie die .glb mit PNG- oder JPEG-Bildern.",
      "Obrazy modelu są skompresowane w KTX2 (Basis) — Astral ich nie czyta. Zapisz .glb z obrazami PNG lub JPEG.",
    ],
  "У модели {n} вершин даже после сварки — больше {limit}: на стволе она не встанет. Упрости её в редакторе (Blender: Decimate).":
    [
      "У моделі {n} вершин навіть після зварювання — більше {limit}: на стволі вона не стане. Спрости її в редакторі (Blender: Decimate).",
      "The model has {n} vertices even after welding — more than {limit}: it won't fit on the weapon. Simplify it in an editor (Blender: Decimate).",
      "Das Modell hat selbst nach dem Verschweißen {n} Eckpunkte — mehr als {limit}: an der Waffe passt es nicht. Vereinfachen Sie es im Editor (Blender: Decimate).",
      "Model ma {n} wierzchołków nawet po zgrzaniu — więcej niż {limit}: nie stanie na broni. Uprość go w edytorze (Blender: Decimate).",
    ],
};
