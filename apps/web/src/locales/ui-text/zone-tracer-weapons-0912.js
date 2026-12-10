/*
 * «Применить» у трассеров без оружия (решение владельца 09.12.2026): трассер без выбранных стволов ничего не ставит, а «Всё оружие» — только явным выбором.
 * Строка просьбы стоит и в отказе «Применить», и в разделе «Оружие» (`{all}` — подпись «Всё оружие» или «Всё остальное»); вторая строка называет трассеры без оружия
 * в итоге установки (`{names}` — «Трассер 2» или «Трассер 2, Трассер 3»). Русская строка → [uk, en, de, pl]; французский — `fr/zone-tracer-weapons-0912.js`.
 */

export const zoneTracerWeapons0912 = {
  "Выберите оружие для трассера — или «{all}»": [
    "Виберіть зброю для трасера — або «{all}»",
    "Pick the weapons for the tracer — or “{all}”",
    "Wählen Sie die Waffen für die Leuchtspur — oder „{all}“",
    "Wybierz broń dla smugi — albo „{all}”",
  ],
  "{names}: оружие не выбрано, в игру не едет": [
    "{names}: зброю не вибрано, у гру не піде",
    "{names}: no weapon selected, nothing goes into the game",
    "{names}: keine Waffe gewählt, geht nicht ins Spiel",
    "{names}: nie wybrano broni, do gry nic nie trafi",
  ],
  /* Подпись кадра игры у трассера и попадания: стрельба без пауз и правки со следующего выстрела (владелец 09.12). */
  "Стреляют без пауз, в темпе ствола, как ролик по кругу. Правки видны сразу — со следующего выстрела.":
    [
      "Стріляють без пауз, у темпі ствола, як ролик по колу. Правки видно одразу — з наступного пострілу.",
      "Shooting never pauses: shots keep the weapon’s tempo, looping like a video. Edits show right away, from the next shot.",
      "Es wird ohne Pause geschossen, im Takt der Waffe, wie ein Video in Endlosschleife. Änderungen sind sofort sichtbar, ab dem nächsten Schuss.",
      "Strzelanie bez przerw, w tempie broni, jak film w pętli. Zmiany widać od razu — od następnego strzału.",
    ],
};
