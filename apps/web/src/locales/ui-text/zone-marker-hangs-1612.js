/*
 * «Метки зависли» (разбор 16.12.2026): чтение игры, картинки и операции, которые больше не висят до перезапуска приложения.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-marker-hangs-1612.js`. «Прочитать ещё раз» уже есть в словаре.
 */
export const zoneMarkerHangs1612 = {
  /* Имя новой работы «Метки и GPS» по умолчанию; старая запись «Мои метка и GPS» остаётся в zone-auto.js для имён, что уже сохранились. */
  "Моя метка и GPS": [
    "Моя мітка і GPS",
    "My marker and GPS",
    "Meine Markierung und GPS",
    "Mój znacznik i GPS",
  ],
  "игра не ответила вовремя": [
    "гра не відповіла вчасно",
    "the game did not respond in time",
    "das Spiel hat nicht rechtzeitig geantwortet",
    "gra nie odpowiedziała na czas",
  ],
  "Узлы дорог вашей игры не прочитались вовремя — линии по прямой.": [
    "Вузли доріг вашої гри не прочиталися вчасно — лінії по прямій.",
    "The road nodes of your game were not read in time — the lines are straight.",
    "Die Straßenknoten Ihres Spiels wurden nicht rechtzeitig gelesen — die Linien sind gerade.",
    "Węzły dróg twojej gry nie odczytały się na czas — linie są proste.",
  ],
  "Картинка не подготовилась вовремя — выберите её ещё раз": [
    "Зображення не підготувалося вчасно — виберіть його ще раз",
    "The picture was not prepared in time — choose it again",
    "Das Bild wurde nicht rechtzeitig vorbereitet — wählen Sie es noch einmal",
    "Obraz nie przygotował się na czas — wybierz go jeszcze raz",
  ],
  "Не удалось сохранить картинку в хранилище Astral — освободите место на диске и выберите её ещё раз":
    [
      "Не вдалося зберегти зображення у сховищі Astral — звільніть місце на диску й виберіть його ще раз",
      "Could not save the picture to Astral storage — free up disk space and choose it again",
      "Das Bild konnte nicht im Astral-Speicher gesichert werden — schaffen Sie Platz auf dem Datenträger und wählen Sie es noch einmal",
      "Nie udało się zapisać obrazu w magazynie Astral — zwolnij miejsce na dysku i wybierz go jeszcze raz",
    ],
  "Операция слишком долго не отвечает": [
    "Операція надто довго не відповідає",
    "The operation has not responded for too long",
    "Der Vorgang antwortet schon zu lange nicht",
    "Operacja zbyt długo nie odpowiada",
  ],
  "Astral перестал её ждать — перезапускать приложение не нужно. Нажмите «Повторить»; если Мастерская ответит, что ещё применяет изменения, подождите пару минут и повторите. Не помогло — скачайте журнал ({logs}) и приложите его к тикету в поддержку Astral.":
    [
      "Astral припинив її чекати — перезапускати застосунок не потрібно. Натисніть «Повторити»; якщо Майстерня відповість, що ще застосовує зміни, зачекайте кілька хвилин і повторіть. Не допомогло — завантажте журнал ({logs}) і додайте його до тікета в підтримку Astral.",
      "Astral stopped waiting for it — you do not need to restart the app. Press “Retry”; if the Workshop says it is still applying changes, wait a couple of minutes and retry. If that does not help, download the log ({logs}) and attach it to a support ticket to Astral.",
      "Astral wartet nicht mehr darauf — die App muss nicht neu gestartet werden. Klicken Sie auf „Wiederholen“; meldet die Werkstatt, dass sie noch Änderungen anwendet, warten Sie ein paar Minuten und wiederholen Sie es. Hilft das nicht, laden Sie das Protokoll ({logs}) herunter und hängen Sie es an ein Support-Ticket bei Astral an.",
      "Astral przestał na nią czekać — nie trzeba restartować aplikacji. Kliknij „Ponów”; jeśli Warsztat odpowie, że wciąż stosuje zmiany, poczekaj kilka minut i ponów. Jeśli to nie pomoże, pobierz dziennik ({logs}) i dołącz go do zgłoszenia w pomocy technicznej Astral.",
    ],
};
