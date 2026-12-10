/*
 * «Интерьеры серверов», свои новые объекты (28.11.2026, int-models): отказы и пометки установки (`apps/desktop/src/server-interiors/place-models.js`,
 * строки с `{n}` — те же, что в `INTERIOR_MODELS_REFUSALS` и `INTERIOR_MODELS_NOTES`) и слова панели (`features/workshop/server-interiors/models/`).
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-server-interiors-models-2811.js`.
 */

export const zoneServerInteriorsModels2811 = {
  "Свои объекты интерьера «{0}» сейчас не ставятся: на Majestic они идут только в Astral Alpha (или выключены аварийным выключателем) — объекты не записаны.":
    [
      "Власні об’єкти інтер’єру «{0}» зараз не ставляться: на Majestic вони йдуть лише в Astral Alpha (або вимкнені аварійним вимикачем) — об’єкти не записано.",
      "Own objects of the interior “{0}” are not installed right now: on Majestic they only go into Astral Alpha (or are turned off by the emergency switch) — the objects were not written.",
      "Eigene Objekte des Innenraums „{0}“ werden gerade nicht installiert: Auf Majestic gehen sie nur in Astral Alpha (oder sind per Notschalter aus) — die Objekte wurden nicht geschrieben.",
      "Własne obiekty wnętrza „{0}” nie są teraz instalowane: na Majestic idą tylko do Astral Alpha (albo są wyłączone awaryjnym przełącznikiem) — obiekty nie zostały zapisane.",
    ],
  "У интерьера «{0}» {1} своих объектов, а ставится не больше {2}: уберите лишние.":
    [
      "В інтер’єру «{0}» {1} власних об’єктів, а ставиться не більше {2}: приберіть зайві.",
      "The interior “{0}” has {1} own objects, but at most {2} are installed: remove the extra ones.",
      "Der Innenraum „{0}“ hat {1} eigene Objekte, installiert werden höchstens {2}: Entferne die überzähligen.",
      "Wnętrze „{0}” ma {1} własnych obiektów, a instaluje się najwyżej {2}: usuń nadmiarowe.",
    ],
  "Помещения «{0}» нет в интерьере «{1}»: объект стоит в помещении другой версии пака — переставьте его в нужное помещение.":
    [
      "Приміщення «{0}» немає в інтер’єрі «{1}»: об’єкт стоїть у приміщенні іншої версії паку — переставте його в потрібне приміщення.",
      "There is no room “{0}” in the interior “{1}”: the object sits in a room from another pack version — move it into a current room.",
      "Den Raum „{0}“ gibt es im Innenraum „{1}“ nicht: Das Objekt steht in einem Raum einer anderen Paketversion — setze es in einen aktuellen Raum.",
      "We wnętrzu „{1}” nie ma pomieszczenia „{0}”: obiekt stoi w pomieszczeniu z innej wersji paczki — przenieś go do aktualnego pomieszczenia.",
    ],
  "Типов помещения «{0}» нет среди файлов интерьера «{1}»: объект некуда дописать.":
    [
      "Типів приміщення «{0}» немає серед файлів інтер’єру «{1}»: об’єкт нікуди дописати.",
      "There are no room types “{0}” among the files of the interior “{1}”: there is nowhere to append the object.",
      "Die Raumtypen „{0}“ fehlen unter den Dateien des Innenraums „{1}“: Das Objekt kann nirgends angehängt werden.",
      "Wśród plików wnętrza „{1}” nie ma typów pomieszczenia „{0}”: obiektu nie ma gdzie dopisać.",
    ],
  "Файл помещения «{0}» интерьера «{1}» с объектами вышел {2} МБ — больше предела в {3} МБ: уберите часть объектов или сделайте их проще.":
    [
      "Файл приміщення «{0}» інтер’єру «{1}» з об’єктами вийшов {2} МБ — більше за ліміт у {3} МБ: приберіть частину об’єктів або зробіть їх простішими.",
      "The room file “{0}” of the interior “{1}” with objects came out at {2} MB — over the {3} MB limit: remove some objects or make them simpler.",
      "Die Raumdatei „{0}“ des Innenraums „{1}“ mit Objekten ist {2} MB groß — über der Grenze von {3} MB: Entferne einige Objekte oder vereinfache sie.",
      "Plik pomieszczenia „{0}” wnętrza „{1}” z obiektami wyszedł {2} MB — ponad limit {3} MB: usuń część obiektów albo uprość je.",
    ],
  "Модель объекта «{0}» интерьера «{1}» вышла {2} МБ — больше предела в {3} МБ: сделайте её проще.":
    [
      "Модель об’єкта «{0}» інтер’єру «{1}» вийшла {2} МБ — більше за ліміт у {3} МБ: зробіть її простішою.",
      "The model of the object “{0}” of the interior “{1}” came out at {2} MB — over the {3} MB limit: make it simpler.",
      "Das Modell des Objekts „{0}“ des Innenraums „{1}“ ist {2} MB groß — über der Grenze von {3} MB: Vereinfache es.",
      "Model obiektu „{0}” wnętrza „{1}” wyszedł {2} MB — ponad limit {3} MB: uprość go.",
    ],
  "Файл помещения «{0}» интерьера «{1}» после записи объектов изменился не только дописанными сущностями — такой файл сервер не примет, объекты не записаны.":
    [
      "Файл приміщення «{0}» інтер’єру «{1}» після запису об’єктів змінився не лише дописаними сутностями — такий файл сервер не прийме, об’єкти не записано.",
      "The room file “{0}” of the interior “{1}” changed after writing the objects in more than the appended entities — the server would not accept such a file, the objects were not written.",
      "Die Raumdatei „{0}“ des Innenraums „{1}“ hat sich nach dem Schreiben der Objekte nicht nur um die angehängten Entitäten geändert — der Server würde diese Datei nicht annehmen, die Objekte wurden nicht geschrieben.",
      "Plik pomieszczenia „{0}” wnętrza „{1}” po zapisie obiektów zmienił się nie tylko o dopisane encje — serwer takiego pliku nie przyjmie, obiekty nie zostały zapisane.",
    ],
  "Объект «{0}» интерьера «{1}» после записи не там, где задано, или не встал в помещение — объекты не записаны.":
    [
      "Об’єкт «{0}» інтер’єру «{1}» після запису не там, де задано, або не став у приміщення — об’єкти не записано.",
      "The object “{0}” of the interior “{1}” is not where it was set after writing, or did not land in the room — the objects were not written.",
      "Das Objekt „{0}“ des Innenraums „{1}“ steht nach dem Schreiben nicht dort, wo es gesetzt wurde, oder ist nicht im Raum gelandet — die Objekte wurden nicht geschrieben.",
      "Obiekt „{0}” wnętrza „{1}” po zapisie jest nie tam, gdzie go ustawiono, albo nie trafił do pomieszczenia — obiekty nie zostały zapisane.",
    ],
  "Сборка объектов интерьера «{0}» вернула лишний файл «{1}» — такой файл в интерьер сервера не кладётся.":
    [
      "Збірка об’єктів інтер’єру «{0}» повернула зайвий файл «{1}» — такий файл в інтер’єр сервера не кладеться.",
      "Building the objects of the interior “{0}” returned an extra file “{1}” — such a file is not put into a server interior.",
      "Beim Bauen der Objekte des Innenraums „{0}“ kam eine überzählige Datei „{1}“ heraus — so eine Datei kommt nicht in einen Server-Innenraum.",
      "Budowa obiektów wnętrza „{0}” zwróciła zbędny plik „{1}” — takiego pliku nie wkłada się do wnętrza serwera.",
    ],
  "Снаружи свои объекты пока не ставятся: объектов снаружи у интерьера «{0}» — {1}, они остались в работе, но в игру не поехали.":
    [
      "Ззовні власні об’єкти поки не ставляться: об’єктів ззовні в інтер’єру «{0}» — {1}, вони лишилися в роботі, але в гру не поїхали.",
      "Own objects outside are not installed yet: the interior “{0}” has {1} outside, they stay in the work but did not go into the game.",
      "Eigene Objekte außen werden noch nicht installiert: Der Innenraum „{0}“ hat {1} außen, sie bleiben in der Arbeit, gingen aber nicht ins Spiel.",
      "Własne obiekty na zewnątrz nie są jeszcze instalowane: wnętrze „{0}” ma ich na zewnątrz {1}, zostały w pracy, ale do gry nie pojechały.",
    ],
  "Объект «{0}» интерьера «{1}» не записан: у его помещения нет места в сцене.":
    [
      "Об’єкт «{0}» інтер’єру «{1}» не записано: у його приміщення немає місця в сцені.",
      "The object “{0}” of the interior “{1}” was not written: its room has no place in the scene.",
      "Das Objekt „{0}“ des Innenraums „{1}“ wurde nicht geschrieben: Sein Raum hat keinen Platz in der Szene.",
      "Obiekt „{0}” wnętrza „{1}” nie został zapisany: jego pomieszczenie nie ma miejsca w scenie.",
    ],
  "Сцены интерьера нет — свои объекты сюда не поставить.": [
    "Сцени інтер’єру немає — власні об’єкти сюди не поставити.",
    "There is no interior scene — own objects cannot be placed here.",
    "Es gibt keine Szene des Innenraums — eigene Objekte lassen sich hier nicht setzen.",
    "Nie ma sceny wnętrza — własnych obiektów tu nie postawisz.",
  ],
  "Снаружи свои объекты пока не ставятся: добавьте их внутри помещения.": [
    "Ззовні власні об’єкти поки не ставляться: додайте їх усередині приміщення.",
    "Own objects outside are not installed yet: add them inside a room.",
    "Eigene Objekte außen werden noch nicht installiert: Füge sie innerhalb eines Raums hinzu.",
    "Własne obiekty na zewnątrz nie są jeszcze instalowane: dodaj je wewnątrz pomieszczenia.",
  ],
  "Выберите помещение: объект встаёт в него.": [
    "Виберіть приміщення: об’єкт стає в нього.",
    "Pick a room: the object goes into it.",
    "Wähle einen Raum: Das Objekt kommt in ihn.",
    "Wybierz pomieszczenie: obiekt trafia do niego.",
  ],
  "Свои объекты в этом проекте пока не ставятся.": [
    "Власні об’єкти в цьому проєкті поки не ставляться.",
    "Own objects are not installed for this project yet.",
    "Eigene Objekte werden für dieses Projekt noch nicht installiert.",
    "Własne obiekty w tym projekcie nie są jeszcze instalowane.",
  ],
  "В интерьере сервера гифка стоит картинкой: движения и смены кадров в игру не ставятся":
    [
      "В інтер’єрі сервера гіфка стоїть картинкою: рух і зміна кадрів у гру не ставляться",
      "In a server interior a GIF stands as a picture: motion and frame changes are not installed into the game",
      "In einem Server-Innenraum steht ein GIF als Bild: Bewegung und Bildwechsel werden nicht ins Spiel übernommen",
      "We wnętrzu serwera gif stoi jako obrazek: ruch i zmiana klatek nie trafiają do gry",
    ],
  "В интерьере сервера объект стоит на месте: движения и смены кадров в игру не ставятся.":
    [
      "В інтер’єрі сервера об’єкт стоїть на місці: рух і зміна кадрів у гру не ставляться.",
      "In a server interior the object stands still: motion and frame changes are not installed into the game.",
      "In einem Server-Innenraum steht das Objekt still: Bewegung und Bildwechsel werden nicht ins Spiel übernommen.",
      "We wnętrzu serwera obiekt stoi w miejscu: ruch i zmiana klatek nie trafiają do gry.",
    ],
  "Добавьте модель или картинку справа — она встанет на поверхность под прицелом. Тяните её мышью, крутите кольцом: в игре объект стоит на месте":
    [
      "Додайте модель або картинку праворуч — вона стане на поверхню під прицілом. Тягніть її мишею, крутіть кільцем: у грі об’єкт стоїть на місці",
      "Add a model or a picture on the right — it lands on the surface under the crosshair. Drag it with the mouse, turn it with the ring: in the game the object stands still",
      "Füge rechts ein Modell oder ein Bild hinzu — es landet auf der Fläche unter dem Fadenkreuz. Zieh es mit der Maus, dreh es mit dem Ring: Im Spiel steht das Objekt still",
      "Dodaj model lub obrazek po prawej — stanie na powierzchni pod celownikiem. Przeciągaj go myszą, obracaj pierścieniem: w grze obiekt stoi w miejscu",
    ],
  "в этом интерьере": [
    "у цьому інтер’єрі",
    "in this interior",
    "in diesem Innenraum",
    "w tym wnętrzu",
  ],
  "У интерьера «{0}» {1} объектов из игры, а ставится не больше {2}: уберите лишние.":
    [
      "В інтер’єру «{0}» {1} об’єктів із гри, а ставиться не більше {2}: приберіть зайві.",
      "The interior “{0}” has {1} objects from the game, but at most {2} are installed: remove the extra ones.",
      "Der Innenraum „{0}“ hat {1} Objekte aus dem Spiel, installiert werden höchstens {2}: Entferne die überzähligen.",
      "Wnętrze „{0}” ma {1} obiektów z gry, a instaluje się najwyżej {2}: usuń nadmiarowe.",
    ],
  "Модели «{0}» из объектов интерьера «{1}» нет в вашей игре: проверьте имя — объект не записан.":
    [
      "Моделі «{0}» з об’єктів інтер’єру «{1}» немає у вашій грі: перевірте назву — об’єкт не записано.",
      "The model “{0}” from the objects of the interior “{1}” is not in your game: check the name — the object was not written.",
      "Das Modell „{0}“ aus den Objekten des Innenraums „{1}“ gibt es in deinem Spiel nicht: Prüfe den Namen — das Objekt wurde nicht geschrieben.",
      "Modelu „{0}” z obiektów wnętrza „{1}” nie ma w twojej grze: sprawdź nazwę — obiekt nie został zapisany.",
    ],
  "Объект из игры «{0}» интерьера «{1}» после записи не там, где задано, или не встал в помещение — объекты не записаны.":
    [
      "Об’єкт із гри «{0}» інтер’єру «{1}» після запису не там, де задано, або не став у приміщення — об’єкти не записано.",
      "The object from the game “{0}” of the interior “{1}” is not where it was set after writing, or did not land in the room — the objects were not written.",
      "Das Objekt aus dem Spiel „{0}“ des Innenraums „{1}“ steht nach dem Schreiben nicht dort, wo es gesetzt wurde, oder ist nicht im Raum gelandet — die Objekte wurden nicht geschrieben.",
      "Obiekt z gry „{0}” wnętrza „{1}” po zapisie jest nie tam, gdzie go ustawiono, albo nie trafił do pomieszczenia — obiekty nie zostały zapisane.",
    ],
  "Свои объекты интерьера: {0} из {1}. Размер — от 0,1 до 40 м.": [
    "Власні об’єкти інтер’єру: {0} з {1}. Розмір — від 0,1 до 40 м.",
    "Own objects of the interior: {0} of {1}. Size — from 0.1 to 40 m.",
    "Eigene Objekte des Innenraums: {0} von {1}. Größe — von 0,1 bis 40 m.",
    "Własne obiekty wnętrza: {0} z {1}. Rozmiar — od 0,1 do 40 m.",
  ],
  "Предел назван потому, что каждый объект — отдельная модель в файле игры: чем их больше, тем дольше игра грузит помещение.":
    [
      "Ліміт названо тому, що кожен об’єкт — окрема модель у файлі гри: чим їх більше, тим довше гра вантажить приміщення.",
      "The limit is there because each object is a separate model in a game file: the more of them, the longer the game takes to load the room.",
      "Die Grenze gibt es, weil jedes Objekt ein eigenes Modell in einer Spieldatei ist: Je mehr es sind, desto länger lädt das Spiel den Raum.",
      "Limit jest dlatego, że każdy obiekt to osobny model w pliku gry: im ich więcej, tym dłużej gra wczytuje pomieszczenie.",
    ],
  "Экспериментально: на Majestic объект ставится способом арены — своей моделью и сущностью помещения. В игре ещё не проверено.":
    [
      "Експериментально: на Majestic об’єкт ставиться способом арени — власною моделлю та сутністю приміщення. У грі ще не перевірено.",
      "Experimental: on Majestic the object is installed the arena way — its own model and a room entity. Not yet checked in the game.",
      "Experimentell: Auf Majestic wird das Objekt auf Arena-Art installiert — als eigenes Modell und Raum-Entität. Im Spiel noch nicht geprüft.",
      "Eksperymentalnie: na Majestic obiekt instaluje się sposobem areny — własnym modelem i encją pomieszczenia. W grze jeszcze niesprawdzone.",
    ],
  "Модель из игры": [
    "Модель із гри",
    "Model from the game",
    "Modell aus dem Spiel",
    "Model z gry",
  ],
  "Имя модели, например prop_beer_bottle": [
    "Назва моделі, наприклад prop_beer_bottle",
    "Model name, e.g. prop_beer_bottle",
    "Modellname, z. B. prop_beer_bottle",
    "Nazwa modelu, np. prop_beer_bottle",
  ],
  "Добавить из игры": [
    "Додати з гри",
    "Add from the game",
    "Aus dem Spiel hinzufügen",
    "Dodaj z gry",
  ],
  "Имя штатной модели игры": [
    "Назва штатної моделі гри",
    "Name of a stock game model",
    "Name eines Standardmodells des Spiels",
    "Nazwa standardowego modelu gry",
  ],
  "Штатная модель встаёт настоящей: её размер, облик и текстуры — как в игре. Размер не меняется.":
    [
      "Штатна модель стає справжньою: її розмір, вигляд і текстури — як у грі. Розмір не змінюється.",
      "A stock model is placed as it is: its size, look and textures are the game's. The size does not change.",
      "Ein Standardmodell wird so gesetzt, wie es ist: Größe, Aussehen und Texturen sind die des Spiels. Die Größe ändert sich nicht.",
      "Standardowy model staje taki, jaki jest: jego rozmiar, wygląd i tekstury są z gry. Rozmiar się nie zmienia.",
    ],
  "Непрозрачность, свечение и дальность видимости тоже не меняются.": [
    "Непрозорість, сяйво та дальність видимості теж не змінюються.",
    "Opacity, glow and view distance do not change either.",
    "Deckkraft, Leuchten und Sichtweite ändern sich ebenfalls nicht.",
    "Krycie, poświata i zasięg widoczności też się nie zmieniają.",
  ],
  "место, наклон, имя": [
    "місце, нахил, ім'я",
    "position, tilt, name",
    "Ort, Neigung, Name",
    "miejsce, pochylenie, nazwa",
  ],
  "Имя модели: латинские буквы, цифры и «_», не больше 64 знаков.": [
    "Назва моделі: латинські літери, цифри та «_», не більше 64 знаків.",
    "Model name: Latin letters, digits and “_”, up to 64 characters.",
    "Modellname: lateinische Buchstaben, Ziffern und „_“, höchstens 64 Zeichen.",
    "Nazwa modelu: litery łacińskie, cyfry i „_”, najwyżej 64 znaki.",
  ],
  "Такой модели нет в вашей игре: проверьте имя.": [
    "Такої моделі немає у вашій грі: перевірте назву.",
    "There is no such model in your game: check the name.",
    "Dieses Modell gibt es in deinem Spiel nicht: Prüfe den Namen.",
    "Takiego modelu nie ma w twojej grze: sprawdź nazwę.",
  ],
  "Подключите GTA V: штатные модели берутся из вашей игры.": [
    "Підключіть GTA V: штатні моделі беруться з вашої гри.",
    "Connect GTA V: stock models are taken from your game.",
    "Verbinde GTA V: Standardmodelle werden aus deinem Spiel genommen.",
    "Połącz GTA V: standardowe modele są brane z twojej gry.",
  ],
  "Модель слишком подробная для предпросмотра в окне — выберите попроще.": [
    "Модель надто детальна для попереднього перегляду у вікні — виберіть простішу.",
    "The model is too detailed for the preview in the window — pick a simpler one.",
    "Das Modell ist für die Vorschau im Fenster zu detailliert — wähle ein einfacheres.",
    "Model jest zbyt szczegółowy do podglądu w oknie — wybierz prostszy.",
  ],
  "У этой модели нет граней — в окне её не показать.": [
    "У цієї моделі немає граней — у вікні її не показати.",
    "This model has no faces — it cannot be shown in the window.",
    "Dieses Modell hat keine Flächen — es lässt sich im Fenster nicht zeigen.",
    "Ten model nie ma ścian — w oknie go nie pokażemy.",
  ],
  "Модель меньше 10 см или больше 40 м — в окне её не показать.": [
    "Модель менша за 10 см або більша за 40 м — у вікні її не показати.",
    "The model is smaller than 10 cm or larger than 40 m — it cannot be shown in the window.",
    "Das Modell ist kleiner als 10 cm oder größer als 40 m — es lässt sich im Fenster nicht zeigen.",
    "Model jest mniejszy niż 10 cm lub większy niż 40 m — w oknie go nie pokażemy.",
  ],
  "Не удалось получить модель из игры — повторите.": [
    "Не вдалося отримати модель із гри — повторіть.",
    "Could not get the model from the game — try again.",
    "Das Modell konnte nicht aus dem Spiel geholt werden — versuche es noch einmal.",
    "Nie udało się pobrać modelu z gry — spróbuj ponownie.",
  ],
  "Лист модели не нарисовать в этом окне.": [
    "Лист моделі не намалювати в цьому вікні.",
    "The model sheet cannot be drawn in this window.",
    "Das Modellblatt lässt sich in diesem Fenster nicht zeichnen.",
    "Arkusza modelu nie da się narysować w tym oknie.",
  ],
  "Объектов из игры в списке: {0}.": [
    "Об’єктів із гри у списку: {0}.",
    "Objects from the game in the list: {0}.",
    "Objekte aus dem Spiel in der Liste: {0}.",
    "Obiektów z gry na liście: {0}.",
  ],
  "В списке уже {0} объектов — больше не поставить: уберите лишние.": [
    "У списку вже {0} об’єктів — більше не поставити: приберіть зайві.",
    "The list already has {0} objects — no more can be placed: remove the extra ones.",
    "In der Liste sind schon {0} Objekte — mehr lassen sich nicht setzen: Entferne die überzähligen.",
    "Na liście jest już {0} obiektów — więcej nie postawisz: usuń nadmiarowe.",
  ],
};
