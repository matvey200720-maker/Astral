/*
 * Самостоятельная докачка (02.12.2026): строка «Загрузок», остановленная обрывом связи или сбоем сервера, продолжается сама —
 * `features/downloads/auto-resume-copy.js`. Русская строка → [uk, en, de, pl]; французский — `fr/zone-download-autoresume-0212.js`.
 * «секунд» склоняется по формам «категория:слово|…» (`Intl.PluralRules` языка окна).
 */
export const zoneDownloadAutoresume0212 = {
  "Связь прервалась": ["Зв’язок перервався", "Connection lost", "Verbindung unterbrochen", "Połączenie zostało przerwane"],
  "Нет связи — продолжу сам": [
    "Немає зв’язку — продовжу сам",
    "No connection — I’ll keep going on my own",
    "Keine Verbindung — ich mache selbst weiter",
    "Brak połączenia — kontynuuję sam",
  ],
  "Загрузка продолжится сама с того места, где оборвалась, как только вернётся связь.":
    [
      "Завантаження продовжиться саме з того місця, де обірвалося, щойно повернеться зв’язок.",
      "The download will resume on its own from where it stopped as soon as the connection is back.",
      "Der Download wird von selbst an der Stelle fortgesetzt, an der er abgebrochen ist, sobald die Verbindung wieder da ist.",
      "Pobieranie wznowi się samo od miejsca przerwania, gdy tylko wróci połączenie.",
    ],
  "Следующая попытка через {time}": [
    "Наступна спроба через {time}",
    "Next attempt in {time}",
    "Nächster Versuch in {time}",
    "Następna próba za {time}",
  ],
  "Пробую снова…": [
    "Пробую знову…",
    "Trying again…",
    "Neuer Versuch …",
    "Próbuję ponownie…",
  ],
  "Повторить сейчас": [
    "Повторити зараз",
    "Retry now",
    "Jetzt erneut versuchen",
    "Ponów teraz",
  ],
  "Повторить сейчас: {name}": [
    "Повторити зараз: {name}",
    "Retry now: {name}",
    "Jetzt erneut versuchen: {name}",
    "Ponów teraz: {name}",
  ],
  "{name}: нет связи — продолжу сам, когда она вернётся": [
    "{name}: немає зв’язку — продовжу сам, коли він повернеться",
    "{name}: no connection — I’ll continue on my own when it’s back",
    "{name}: keine Verbindung — ich mache selbst weiter, sobald sie zurück ist",
    "{name}: brak połączenia — wznowię sam, gdy wróci",
  ],
  "one:секунду|few:секунды|many:секунд|other:секунды": [
    "one:секунду|few:секунди|many:секунд|other:секунди",
    "one:second|other:seconds",
    "one:Sekunde|other:Sekunden",
    "one:sekundę|few:sekundy|many:sekund|other:sekundy",
  ],
};
