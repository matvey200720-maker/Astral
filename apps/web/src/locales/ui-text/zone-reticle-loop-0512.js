/*
 * Петля прицела «Анимация» (05.12.2026): подпись состояния «нацелен» (остальные слова петли — «Обычный», «Попадание», «Снайперка», «Хевик», «Обычный прицел», «Анимация», «Прицел» —
 * уже в словаре). Русская строка → [uk, en, de, pl]; французский — `fr/zone-reticle-loop-0512.js`.
 */
export const zoneReticleLoop0512 = {
  Нацелен: ["Наведено", "On target", "Anvisiert", "Namierzony"],
  /* Мини-карта поверх живой прогулки из игры (`MinimapView`, пункт вида карты, 06.12.2026). */
  "На кадре игры": ["На кадрі гри", "In game", "Im Spiel", "W grze"],
  /* Подпись обложки таймцикла, у которого автор нарочно убрал облака (`cover-stage.js: CLOUDS_OFF_CAPTION`, корень `cloudkeyframes.xml` без «<»), 05.12.2026. */
  "Автор убрал облака": ["Автор прибрав хмари", "The author removed the clouds", "Der Autor hat die Wolken entfernt", "Autor usunął chmury"],
  /* Петля «Анимация» отказалась (`SkyLoopView`, `ReticleLoopView`): слова вместо пустого кадра, вкладки окна остаются. */
  "Анимацию суток не собрать: файлы игры или части не прочитались": [
    "Анімацію доби не зібрати: файли гри або частини не прочиталися",
    "Can't build the day animation: the game or part files couldn't be read",
    "Tagesanimation nicht möglich: Spiel- oder Teildateien nicht lesbar",
    "Nie da się złożyć animacji doby: nie odczytano plików gry lub części",
  ],
  "Анимацию прицела не собрать: файл прицела не прочитался": [
    "Анімацію прицілу не зібрати: файл прицілу не прочитався",
    "Can't build the crosshair animation: the crosshair file couldn't be read",
    "Fadenkreuz-Animation nicht möglich: Fadenkreuzdatei nicht lesbar",
    "Nie da się złożyć animacji celownika: nie odczytano pliku celownika",
  ],
};
