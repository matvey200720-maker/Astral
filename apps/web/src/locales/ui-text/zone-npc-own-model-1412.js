/*
 * «NPC» → «Своя модель» (14.12.2026): `.glb` игрока подгоняется под штатного NPC. Выбор файла, отказы по кодам, рост, контур и
 * отчёт «что Astral поправил» (`features/workshop/npc-editor/own-model-text.js`, `NpcOwnModel.jsx`).
 * Русская строка → [uk, en, de, pl]. Французский — `fr/zone-npc-own-model-1412.js`.
 */

export const zoneNpcOwnModel1412 = {
  "NPC ставятся только в Astral Desktop — перезапустите приложение, если оно уже открыто.":
    [
      "NPC встановлюються лише в Astral Desktop — перезапустіть застосунок, якщо його вже відкрито.",
      "NPCs can only be installed in Astral Desktop — restart the app if it is already open.",
      "NPCs lassen sich nur in Astral Desktop installieren – starten Sie die App neu, falls sie schon geöffnet ist.",
      "NPC można instalować tylko w Astral Desktop — uruchom aplikację ponownie, jeśli jest już otwarta.",
    ],
  "Это не модель .glb или файл повреждён. Сохраните её как «glTF Binary (.glb)».":
    [
      "Це не модель .glb або файл пошкоджено. Збережіть її як «glTF Binary (.glb)».",
      "This is not a .glb model, or the file is damaged. Save it as “glTF Binary (.glb)”.",
      "Das ist kein .glb-Modell oder die Datei ist beschädigt. Speichern Sie es als „glTF Binary (.glb)“.",
      "To nie jest model .glb albo plik jest uszkodzony. Zapisz go jako „glTF Binary (.glb)”.",
    ],
  "Модель старой версии glTF. Пересохраните её как glTF 2 (.glb).": [
    "Модель старої версії glTF. Збережіть її знову як glTF 2 (.glb).",
    "The model uses an old glTF version. Re-save it as glTF 2 (.glb).",
    "Das Modell nutzt eine alte glTF-Version. Speichern Sie es erneut als glTF 2 (.glb).",
    "Model ma starą wersję glTF. Zapisz go ponownie jako glTF 2 (.glb).",
  ],
  "Модель сжата (Draco или meshopt). Сохраните .glb без сжатия: в Blender снимите галочку «Compression».":
    [
      "Модель стиснута (Draco або meshopt). Збережіть .glb без стиснення: у Blender зніміть позначку «Compression».",
      "The model is compressed (Draco or meshopt). Save the .glb without compression: in Blender, untick “Compression”.",
      "Das Modell ist komprimiert (Draco oder meshopt). Speichern Sie die .glb ohne Kompression: Deaktivieren Sie in Blender „Compression“.",
      "Model jest skompresowany (Draco lub meshopt). Zapisz .glb bez kompresji: w Blenderze odznacz „Compression”.",
    ],
  "Картинки лежат отдельными файлами. Сохраните модель одним .glb с картинками внутри.":
    [
      "Картинки лежать окремими файлами. Збережіть модель одним .glb із картинками всередині.",
      "The images are separate files. Save the model as a single .glb with the images inside.",
      "Die Bilder liegen als separate Dateien vor. Speichern Sie das Modell als einzelne .glb mit eingebetteten Bildern.",
      "Obrazy leżą w osobnych plikach. Zapisz model jako jeden plik .glb z obrazami w środku.",
    ],
  "Модель слишком тяжёлая: в ней слишком много точек или слишком большие картинки.":
    [
      "Модель надто важка: у ній забагато точок або надто великі картинки.",
      "The model is too heavy: it has too many points or the images are too large.",
      "Das Modell ist zu schwer: Es hat zu viele Punkte oder zu große Bilder.",
      "Model jest zbyt ciężki: ma za dużo punktów albo zbyt duże obrazy.",
    ],
  "В модели больше {0} треугольников. Упростите её в редакторе и попробуйте снова.":
    [
      "У моделі понад {0} трикутників. Спростіть її в редакторі й спробуйте ще раз.",
      "The model has more than {0} triangles. Simplify it in an editor and try again.",
      "Das Modell hat mehr als {0} Dreiecke. Vereinfachen Sie es in einem Editor und versuchen Sie es erneut.",
      "Model ma ponad {0} trójkątów. Uprość go w edytorze i spróbuj ponownie.",
    ],
  "У модели нет высоты: она плоская или пустая.": [
    "У моделі немає висоти: вона пласка або порожня.",
    "The model has no height: it is flat or empty.",
    "Das Modell hat keine Höhe: Es ist flach oder leer.",
    "Model nie ma wysokości: jest płaski lub pusty.",
  ],
  "Модель не удалось упростить до нужного размера: слишком много мелких деталей. Объедините или уберите лишние части.":
    [
      "Модель не вдалося спростити до потрібного розміру: забагато дрібних деталей. Об’єднайте або приберіть зайві частини.",
      "The model could not be simplified to the required size: too many small details. Merge or remove extra parts.",
      "Das Modell ließ sich nicht auf die nötige Größe vereinfachen: zu viele kleine Details. Fassen Sie überflüssige Teile zusammen oder entfernen Sie sie.",
      "Nie udało się uprościć modelu do wymaganego rozmiaru: zbyt wiele drobnych detali. Połącz lub usuń zbędne części.",
    ],
  "В файлах игры не нашёлся скелет этого NPC: подгонять не по чему.": [
    "У файлах гри не знайшлося скелета цього NPC: підганяти нема за чим.",
    "This NPC’s skeleton was not found in the game files, so there is nothing to fit the model to.",
    "Das Skelett dieses NPC wurde in den Spieldateien nicht gefunden – es gibt nichts, woran man das Modell anpassen könnte.",
    "W plikach gry nie znaleziono szkieletu tego NPC, więc nie ma do czego dopasować modelu.",
  ],
  "Нужен файл .glb. Другие форматы (.fbx, .obj, .gltf) пересохраните в Blender как «glTF Binary (.glb)».":
    [
      "Потрібен файл .glb. Інші формати (.fbx, .obj, .gltf) збережіть у Blender як «glTF Binary (.glb)».",
      "A .glb file is required. Re-save other formats (.fbx, .obj, .gltf) in Blender as “glTF Binary (.glb)”.",
      "Es wird eine .glb-Datei benötigt. Speichern Sie andere Formate (.fbx, .obj, .gltf) in Blender als „glTF Binary (.glb)“.",
      "Potrzebny jest plik .glb. Inne formaty (.fbx, .obj, .gltf) zapisz w Blenderze jako „glTF Binary (.glb)”.",
    ],
  "Файл больше {0} МБ. Уменьшите картинки в модели и попробуйте снова.": [
    "Файл більший за {0} МБ. Зменшіть картинки в моделі й спробуйте ще раз.",
    "The file is larger than {0} MB. Reduce the images in the model and try again.",
    "Die Datei ist größer als {0} MB. Verkleinern Sie die Bilder im Modell und versuchen Sie es erneut.",
    "Plik jest większy niż {0} MB. Zmniejsz obrazy w modelu i spróbuj ponownie.",
  ],
  "Файл не открылся. Проверьте, что он на месте и не занят другой программой.":
    [
      "Файл не відкрився. Перевірте, що він на місці й не зайнятий іншою програмою.",
      "The file did not open. Check that it is still there and not in use by another program.",
      "Die Datei ließ sich nicht öffnen. Prüfen Sie, ob sie noch vorhanden ist und nicht von einem anderen Programm verwendet wird.",
      "Nie udało się otworzyć pliku. Sprawdź, czy nadal istnieje i nie jest używany przez inny program.",
    ],
  "Модель уже подгоняется. Дождитесь конца или отмените.": [
    "Модель уже підганяється. Дочекайтеся кінця або скасуйте.",
    "The model is already being fitted. Wait for it to finish or cancel.",
    "Das Modell wird bereits angepasst. Warten Sie, bis es fertig ist, oder brechen Sie ab.",
    "Model jest już dopasowywany. Poczekaj na koniec albo anuluj.",
  ],
  "Сначала выберите файл модели.": [
    "Спершу виберіть файл моделі.",
    "Choose a model file first.",
    "Wählen Sie zuerst eine Modelldatei aus.",
    "Najpierw wybierz plik modelu.",
  ],
  "Не удалось прочитать этого NPC из файлов игры. Проверьте, что GTA V Legacy подключена.":
    [
      "Не вдалося прочитати цього NPC з файлів гри. Перевірте, що GTA V Legacy підключено.",
      "Could not read this NPC from the game files. Check that GTA V Legacy is connected.",
      "Dieser NPC konnte nicht aus den Spieldateien gelesen werden. Prüfen Sie, ob GTA V Legacy verbunden ist.",
      "Nie udało się odczytać tego NPC z plików gry. Sprawdź, czy GTA V Legacy jest podłączona.",
    ],
  "GTA V Legacy пока не подключена.": [
    "GTA V Legacy поки не підключено.",
    "GTA V Legacy is not connected yet.",
    "GTA V Legacy ist noch nicht verbunden.",
    "GTA V Legacy nie jest jeszcze podłączona.",
  ],
  "Этого NPC нет в списке.": [
    "Цього NPC немає в списку.",
    "This NPC is not in the list.",
    "Dieser NPC steht nicht in der Liste.",
    "Tego NPC nie ma na liście.",
  ],
  "Не получилось подогнать модель. Попробуйте другой файл или пересохраните этот.":
    [
      "Не вдалося підігнати модель. Спробуйте інший файл або збережіть цей заново.",
      "Could not fit the model. Try another file or re-save this one.",
      "Das Modell ließ sich nicht anpassen. Versuchen Sie eine andere Datei oder speichern Sie diese neu.",
      "Nie udało się dopasować modelu. Spróbuj innego pliku albo zapisz ten ponownie.",
    ],
  "Повернули модель: её «вверх» и «вперёд» были направлены иначе.": [
    "Повернули модель: її «вгору» і «вперед» були спрямовані інакше.",
    "Rotated the model: its “up” and “forward” pointed elsewhere.",
    "Modell gedreht: Seine Achsen „oben“ und „vorn“ zeigten woanders hin.",
    "Obrócono model: jego „góra” i „przód” były skierowane inaczej.",
  ],
  "Размер подогнан под штатного NPC: масштаб ×{0}.": [
    "Розмір підігнано під штатного NPC: масштаб ×{0}.",
    "Size fitted to the stock NPC: scale ×{0}.",
    "Größe an den Standard-NPC angepasst: Maßstab ×{0}.",
    "Rozmiar dopasowano do standardowego NPC: skala ×{0}.",
  ],
  "Рост ограничен: от {0} до {1} % роста штатного NPC.": [
    "Зріст обмежено: від {0} до {1} % зросту штатного NPC.",
    "Height limited to {0}–{1} % of the stock NPC’s height.",
    "Körpergröße begrenzt: {0}–{1} % der Größe des Standard-NPC.",
    "Wzrost ograniczono: od {0} do {1} % wzrostu standardowego NPC.",
  ],
  "Упростили сетку: {0} → {1} треугольников.": [
    "Спростили сітку: {0} → {1} трикутників.",
    "Simplified the mesh: {0} → {1} triangles.",
    "Netz vereinfacht: {0} → {1} Dreiecke.",
    "Uproszczono siatkę: {0} → {1} trójkątów.",
  ],
  "Скелет модели перенесён на скелет штатного NPC.": [
    "Скелет моделі перенесено на скелет штатного NPC.",
    "The model’s skeleton was mapped onto the stock NPC’s skeleton.",
    "Das Skelett des Modells wurde auf das Skelett des Standard-NPC übertragen.",
    "Szkielet modelu przeniesiono na szkielet standardowego NPC.",
  ],
  "Скелет модели не похож на человеческий: привязку к костям NPC посчитали по форме.":
    [
      "Скелет моделі не схожий на людський: прив’язку до кісток NPC порахували за формою.",
      "The model’s skeleton does not look human: bone weights were computed from the shape.",
      "Das Skelett des Modells wirkt nicht menschlich: Die Knochengewichte wurden aus der Form berechnet.",
      "Szkielet modelu nie wygląda na ludzki: wagi kości obliczono na podstawie kształtu.",
    ],
  "У модели нет скелета: привязку к костям NPC посчитали сами.": [
    "У моделі немає скелета: прив’язку до кісток NPC порахували самі.",
    "The model has no skeleton: Astral computed the bone weights itself.",
    "Das Modell hat kein Skelett: Astral hat die Knochengewichte selbst berechnet.",
    "Model nie ma szkieletu: Astral sam obliczył wagi kości.",
  ],
  "Руки опустили до позы штатного NPC.": [
    "Руки опустили до пози штатного NPC.",
    "Lowered the arms to the stock NPC’s pose.",
    "Arme auf die Haltung des Standard-NPC abgesenkt.",
    "Opuszczono ręce do pozy standardowego NPC.",
  ],
  "Анимации из файла не используются: NPC двигается штатно.": [
    "Анімації з файлу не використовуються: NPC рухається штатно.",
    "Animations from the file are not used: the NPC moves as usual.",
    "Animationen aus der Datei werden nicht verwendet: Der NPC bewegt sich wie gewohnt.",
    "Animacje z pliku nie są używane: NPC porusza się standardowo.",
  ],
  "Формы лица (блендшейпы) из файла не используются.": [
    "Форми обличчя (блендшейпи) з файлу не використовуються.",
    "Face shapes (blend shapes) from the file are not used.",
    "Gesichtsformen (Blendshapes) aus der Datei werden nicht verwendet.",
    "Kształty twarzy (blendshape’y) z pliku nie są używane.",
  ],
  "Сдвиг и поворот картинок из файла не учитываются.": [
    "Зсув і поворот картинок із файлу не враховуються.",
    "Image offset and rotation from the file are ignored.",
    "Verschiebung und Drehung der Bilder aus der Datei werden ignoriert.",
    "Przesunięcie i obrót obrazów z pliku są pomijane.",
  ],
  "Отменить подгонку": [
    "Скасувати підгонку",
    "Cancel fitting",
    "Anpassung abbrechen",
    "Anuluj dopasowanie",
  ],
  "Выбрать другой файл .glb…": [
    "Вибрати інший файл .glb…",
    "Choose another .glb file…",
    "Andere .glb-Datei wählen …",
    "Wybierz inny plik .glb…",
  ],
  "Выбрать файл .glb…": [
    "Вибрати файл .glb…",
    "Choose a .glb file…",
    "Eine .glb-Datei wählen …",
    "Wybierz plik .glb…",
  ],
  "Подгоняем модель под штатного NPC…": [
    "Підганяємо модель під штатного NPC…",
    "Fitting the model to the stock NPC…",
    "Modell wird an den Standard-NPC angepasst …",
    "Dopasowujemy model do standardowego NPC…",
  ],
  Рост: ["Зріст", "Height", "Größe", "Wzrost"],
  "100 % — как у штатного NPC": [
    "100 % — як у штатного NPC",
    "100 % — same as the stock NPC",
    "100 % – wie beim Standard-NPC",
    "100 % — jak u standardowego NPC",
  ],
  "Что Astral поправил": [
    "Що Astral виправив",
    "What Astral adjusted",
    "Was Astral angepasst hat",
    "Co Astral poprawił",
  ],
  "Модель подгоняется под рост, скелет и детализацию штатного NPC. Анимации и поведение NPC остаются штатными. Плащи, юбки и длинные волосы не двигаются сами: они едут вместе с телом.":
    [
      "Модель підганяється під зріст, скелет і деталізацію штатного NPC. Анімації та поведінка NPC залишаються штатними. Плащі, спідниці й довге волосся не рухаються самі: вони їдуть разом із тілом.",
      "The model is fitted to the stock NPC’s height, skeleton and level of detail. NPC animations and behaviour stay stock. Capes, skirts and long hair do not move on their own: they follow the body.",
      "Das Modell wird an Größe, Skelett und Detailgrad des Standard-NPC angepasst. Animationen und Verhalten des NPC bleiben unverändert. Umhänge, Röcke und lange Haare bewegen sich nicht von selbst: Sie folgen dem Körper.",
      "Model jest dopasowywany do wzrostu, szkieletu i poziomu szczegółowości standardowego NPC. Animacje i zachowanie NPC pozostają standardowe. Peleryny, spódnice i długie włosy nie poruszają się same: podążają za ciałem.",
    ],
  "Файл остаётся только на вашем ПК и никуда не отправляется.": [
    "Файл залишається лише на вашому ПК і нікуди не надсилається.",
    "The file stays on your PC only and is never uploaded.",
    "Die Datei bleibt nur auf Ihrem PC und wird nirgendwohin gesendet.",
    "Plik zostaje tylko na Twoim komputerze i nigdzie nie jest wysyłany.",
  ],
  "Пока модель можно подогнать и посмотреть. Установка в игру появится после проверки в игре.":
    [
      "Поки що модель можна підігнати й подивитися. Встановлення в гру з’явиться після перевірки в грі.",
      "For now you can fit the model and preview it. Installing into the game will arrive after in-game testing.",
      "Vorerst lässt sich das Modell anpassen und ansehen. Die Installation im Spiel folgt nach dem Test im Spiel.",
      "Na razie model można dopasować i obejrzeć. Instalacja w grze pojawi się po sprawdzeniu w grze.",
    ],
  "Контур модели рядом с контуром штатного NPC": [
    "Контур моделі поруч із контуром штатного NPC",
    "Model outline next to the stock NPC outline",
    "Umriss des Modells neben dem Umriss des Standard-NPC",
    "Kontur modelu obok konturu standardowego NPC",
  ],
  "Штатный NPC": [
    "Штатний NPC",
    "Stock NPC",
    "Standard-NPC",
    "Standardowy NPC",
  ],
  "Ваша модель": ["Ваша модель", "Your model", "Ihr Modell", "Twój model"],
  "Ваш .glb вместо этого NPC": [
    "Ваш .glb замість цього NPC",
    "Your .glb instead of this NPC",
    "Ihre .glb statt dieses NPC",
    "Twój .glb zamiast tego NPC",
  ],
  "Файлов этого NPC нет в вашей игре.": [
    "Файлів цього NPC немає у вашій грі.",
    "This NPC’s files are not in your game.",
    "Die Dateien dieses NPC sind in Ihrem Spiel nicht vorhanden.",
    "Plików tego NPC nie ma w Twojej grze.",
  ],
  "Такой модели нет в архиве этого NPC.": [
    "Такої моделі немає в архіві цього NPC.",
    "There is no such model in this NPC’s archive.",
    "Ein solches Modell gibt es im Archiv dieses NPC nicht.",
    "Takiego modelu nie ma w archiwum tego NPC.",
  ],
  "В модели этого NPC не нашлось тела.": [
    "У моделі цього NPC не знайшлося тіла.",
    "No body was found in this NPC’s model.",
    "Im Modell dieses NPC wurde kein Körper gefunden.",
    "W modelu tego NPC nie znaleziono ciała.",
  ],
  "Эта анимация не подходит этому NPC.": [
    "Ця анімація не підходить цьому NPC.",
    "This animation does not fit this NPC.",
    "Diese Animation passt nicht zu diesem NPC.",
    "Ta animacja nie pasuje do tego NPC.",
  ],
  "NPC ставятся только в GTA V Legacy.": [
    "NPC ставляться лише в GTA V Legacy.",
    "NPCs can only be installed in GTA V Legacy.",
    "NPCs lassen sich nur in GTA V Legacy installieren.",
    "NPC można instalować tylko w GTA V Legacy.",
  ],
  "В папке игры нет GTA5.exe: сборку игры определить нечем.": [
    "У папці гри немає GTA5.exe: збірку гри визначити нічим.",
    "There is no GTA5.exe in the game folder, so the game version cannot be determined.",
    "Im Spielordner fehlt die GTA5.exe, die Spielversion lässt sich nicht bestimmen.",
    "W folderze gry brakuje GTA5.exe, więc nie da się ustalić wersji gry.",
  ],
  "В update.rpf на этом месте уже лежит чужая заплатка, скорее всего из обновления игры. Редактор NPC её не затрёт: проверьте файлы игры и повторите.":
    [
      "В update.rpf на цьому місці вже лежить чужа латка, імовірно з оновлення гри. Редактор NPC її не затре: перевірте файли гри й повторіть.",
      "update.rpf already holds someone else’s patch at this spot, most likely from a game update. The NPC editor will not overwrite it: check the game files and try again.",
      "In der update.rpf liegt an dieser Stelle bereits ein fremder Patch, vermutlich aus einem Spiel-Update. Der NPC-Editor überschreibt ihn nicht: Prüfen Sie die Spieldateien und versuchen Sie es erneut.",
      "W update.rpf w tym miejscu leży już cudza łatka, prawdopodobnie z aktualizacji gry. Edytor NPC jej nie nadpisze: sprawdź pliki gry i spróbuj ponownie.",
    ],
  "На диске игры мало места: нужно около {0} МБ, свободно {1} МБ.": [
    "На диску гри мало місця: потрібно близько {0} МБ, вільно {1} МБ.",
    "Not enough space on the game drive: about {0} MB needed, {1} MB free.",
    "Auf dem Spiellaufwerk ist zu wenig Platz: etwa {0} MB nötig, {1} MB frei.",
    "Na dysku z grą brakuje miejsca: potrzeba około {0} MB, wolne jest {1} MB.",
  ],
  "На диске игры мало места. Освободите место и попробуйте ещё раз.": [
    "На диску гри мало місця. Звільніть місце й спробуйте ще раз.",
    "There is not enough space on the game drive. Free up some space and try again.",
    "Auf dem Spiellaufwerk ist zu wenig Platz. Schaffen Sie Platz und versuchen Sie es erneut.",
    "Na dysku z grą brakuje miejsca. Zwolnij miejsce i spróbuj ponownie.",
  ],
  "План NPC устарел — нажмите «Применить» ещё раз.": [
    "План NPC застарів — натисніть «Застосувати» ще раз.",
    "The NPC plan is out of date. Press “Apply” again.",
    "Der NPC-Plan ist veraltet. Klicken Sie erneut auf „Anwenden“.",
    "Plan NPC jest nieaktualny — kliknij „Zastosuj” jeszcze raz.",
  ],
  "Игра обновилась после того, как заплатки были собраны. Нажмите «Применить» ещё раз: заплатки соберутся из новых файлов.":
    [
      "Гра оновилася після того, як латки було зібрано. Натисніть «Застосувати» ще раз: латки зберуться з нових файлів.",
      "The game was updated after the patches were built. Press “Apply” again: the patches will be rebuilt from the new files.",
      "Das Spiel wurde aktualisiert, nachdem die Patches erstellt wurden. Klicken Sie erneut auf „Anwenden“: Die Patches werden aus den neuen Dateien neu erstellt.",
      "Gra zaktualizowała się po zbudowaniu łatek. Kliknij „Zastosuj” jeszcze raz: łatki zostaną zbudowane z nowych plików.",
    ],
  "Файл заплатки изменился после сборки — нажмите «Применить» ещё раз.": [
    "Файл латки змінився після збирання — натисніть «Застосувати» ще раз.",
    "The patch file changed after it was built. Press “Apply” again.",
    "Die Patch-Datei hat sich nach dem Erstellen geändert. Klicken Sie erneut auf „Anwenden“.",
    "Plik łatki zmienił się po zbudowaniu — kliknij „Zastosuj” jeszcze raz.",
  ],
  "Нечего менять: у NPC нет изменений.": [
    "Нічого змінювати: у NPC немає змін.",
    "Nothing to change: the NPCs have no edits.",
    "Nichts zu ändern: Die NPCs haben keine Änderungen.",
    "Nie ma co zmieniać: NPC nie mają zmian.",
  ],
  "Эта модель не подходит этому NPC. Выберите другую.": [
    "Ця модель не підходить цьому NPC. Виберіть іншу.",
    "This model does not fit this NPC. Pick another one.",
    "Dieses Modell passt nicht zu diesem NPC. Wählen Sie ein anderes.",
    "Ten model nie pasuje do tego NPC. Wybierz inny.",
  ],
  "Не удалось открыть архив игры с этим NPC. Проверьте файлы игры.": [
    "Не вдалося відкрити архів гри з цим NPC. Перевірте файли гри.",
    "The game archive with this NPC could not be opened. Check the game files.",
    "Das Spielarchiv mit diesem NPC ließ sich nicht öffnen. Prüfen Sie die Spieldateien.",
    "Nie udało się otworzyć archiwum gry z tym NPC. Sprawdź pliki gry.",
  ],
  "У этой модели нет цветовых листов тела, которые можно перекрасить.": [
    "У цієї моделі немає кольорових аркушів тіла, які можна перефарбувати.",
    "This model has no body colour sheets that can be recoloured.",
    "Dieses Modell hat keine Körperfarbtexturen, die sich umfärben ließen.",
    "Ten model nie ma arkuszy koloru ciała, które można przemalować.",
  ],
  "Этой модели нельзя дать прозрачность.": [
    "Цій моделі не можна надати прозорість.",
    "This model cannot be made transparent.",
    "Dieses Modell lässt sich nicht transparent machen.",
    "Temu modelowi nie można nadać przezroczystości.",
  ],
  "Надпись не легла на модель. Проверьте текст и модель.": [
    "Напис не ліг на модель. Перевірте текст і модель.",
    "The label could not be placed on the model. Check the text and the model.",
    "Die Beschriftung ließ sich nicht auf das Modell setzen. Prüfen Sie Text und Modell.",
    "Nie udało się nanieść napisu na model. Sprawdź tekst i model.",
  ],
  "Путь заплатки недопустим. Нажмите «Применить» ещё раз.": [
    "Шлях латки недопустимий. Натисніть «Застосувати» ще раз.",
    "The patch path is not allowed. Press “Apply” again.",
    "Der Patch-Pfad ist nicht zulässig. Klicken Sie erneut auf „Anwenden“.",
    "Ścieżka łatki jest niedozwolona — kliknij „Zastosuj” jeszcze raz.",
  ],
  "Раскладка этого NPC устроена иначе, чем ждёт Astral. Файлы игры не тронуты.":
    [
      "Розкладка цього NPC влаштована інакше, ніж чекає Astral. Файли гри не змінено.",
      "This NPC’s component layout is structured differently than Astral expects. The game files were not touched.",
      "Der Komponentenaufbau dieses NPC unterscheidet sich von dem, was Astral erwartet. Die Spieldateien wurden nicht angetastet.",
      "Układ komponentów tego NPC jest inny, niż oczekuje Astral. Pliki gry nie zostały ruszone.",
    ],
  "Не удалось поставить NPC в игру. Попробуйте ещё раз.": [
    "Не вдалося поставити NPC у гру. Спробуйте ще раз.",
    "The NPC could not be installed in the game. Try again.",
    "Der NPC ließ sich nicht im Spiel installieren. Versuchen Sie es erneut.",
    "Nie udało się zainstalować NPC w grze. Spróbuj ponownie.",
  ],
  "Не удалось убрать NPC из игры. Попробуйте ещё раз.": [
    "Не вдалося прибрати NPC з гри. Спробуйте ще раз.",
    "The NPC could not be removed from the game. Try again.",
    "Der NPC ließ sich nicht aus dem Spiel entfernen. Versuchen Sie es erneut.",
    "Nie udało się usunąć NPC z gry. Spróbuj ponownie.",
  ],
};
