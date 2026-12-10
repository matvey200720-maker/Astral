/*
 * Профиль Majestic (слово владельца 04.12.2026): клиент Majestic читает `settings.xml` из своей папки
 * (`%APPDATA%\majestic-launcher\Multiplayer\profile`), и пакет настроек ложится в оба места. Отказ главного процесса
 * (`apps/desktop/src/settings-package.js`, `MAJESTIC_SETTINGS_REFUSED`), когда профиль Majestic запись не принял.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-majestic-profile-0412.js`.
 */
export const zoneMajesticProfile0412 = {
  /* Мышь страницы «Графика» (`MouseSection.jsx`): профиль «Документов» записан, профиль Majestic — нет. */
  "В профиль Majestic записать не удалось — там настройки прежние. Закройте Majestic и повторите.": [
    "У профіль Majestic записати не вдалося — там налаштування попередні. Закрийте Majestic і повторіть.",
    "Could not write to the Majestic profile — its settings are unchanged. Close Majestic and try again.",
    "Ins Majestic-Profil konnte nicht geschrieben werden — dort gelten die alten Einstellungen. Schließen Sie Majestic und versuchen Sie es erneut.",
    "Nie udało się zapisać do profilu Majestic — tam ustawienia są bez zmian. Zamknij Majestic i spróbuj ponownie.",
  ],
  "Настройки не установлены: не удалось записать файл в профиль Majestic. Закройте Majestic и повторите.": [
    "Налаштування не встановлено: не вдалося записати файл у профіль Majestic. Закрийте Majestic і повторіть.",
    "Settings were not installed: the file could not be written to the Majestic profile. Close Majestic and try again.",
    "Einstellungen wurden nicht installiert: Die Datei konnte nicht ins Majestic-Profil geschrieben werden. Schließen Sie Majestic und versuchen Sie es erneut.",
    "Ustawienia nie zostały zainstalowane: nie udało się zapisać pliku w profilu Majestic. Zamknij Majestic i spróbuj ponownie.",
  ],
};
