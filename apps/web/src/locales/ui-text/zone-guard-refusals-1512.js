/*
 * Отказы общего предохранителя записи (`apps/desktop/src/legacy-runtime-guard.js`, 15.12.2026): папка игры не подтверждена,
 * установка пропала, редактор работает только в GTA V Legacy. Главный процесс пишет русский текст, окно узнаёт его семейством
 * `game-unconfirmed` / `legacy-only` (`utils/installFailure.js`) и показывает эти слова на языке человека.
 * Русская строка → [uk, en, de, pl]. Французский — `fr/zone-guard-refusals-1512.js`.
 */

export const zoneGuardRefusals1512 = {
  "Astral не подтвердил установку GTA V": [
    "Astral не підтвердив установку GTA V",
    "Astral could not confirm the GTA V installation",
    "Astral konnte die GTA-V-Installation nicht bestätigen",
    "Astral nie potwierdził instalacji GTA V",
  ],
  "Это работает только в GTA V Legacy": [
    "Це працює лише в GTA V Legacy",
    "This only works in GTA V Legacy",
    "Das funktioniert nur in GTA V Legacy",
    "To działa tylko w GTA V Legacy",
  ],
  "Выбранная папка — другое издание игры (например, GTA V Enhanced). Откройте Настройки → GTA V, выберите папку GTA V Legacy и нажмите «Повторить».":
    [
      "Вибрана тека — інше видання гри (наприклад, GTA V Enhanced). Відкрийте Налаштування → GTA V, виберіть теку GTA V Legacy і натисніть «Повторити».",
      "The selected folder is a different edition of the game (for example, GTA V Enhanced). Open Settings → GTA V, choose the GTA V Legacy folder and press “Retry”.",
      "Der gewählte Ordner gehört zu einer anderen Edition des Spiels (zum Beispiel GTA V Enhanced). Öffne Einstellungen → GTA V, wähle den Ordner von GTA V Legacy und drücke „Wiederholen“.",
      "Wybrany folder to inna edycja gry (na przykład GTA V Enhanced). Otwórz Ustawienia → GTA V, wybierz folder GTA V Legacy i naciśnij „Ponów”.",
    ],
};
