/*
 * Отказ установки пака звуков «не удалось сверить размер звукового банка со слотом памяти» (29.11.2026, тикет 1.0.12): раньше текст был
 * «Помощник не назвал размер собранного банка … слот сверить нечем» — человеку непонятный. Семейство `sound-slot-unmeasured` из
 * `utils/installFailure.js`; вставка `{logs}` — именованная, подставляет `failureWords`. Русская строка → [uk, en, de, pl];
 * французский — в `fr/zone-sound-slot-unmeasured-2911.js`.
 */

export const zoneSoundSlotUnmeasured2911 = {
  "Не удалось проверить, помещается ли пак звуков в память игры": [
    "Не вдалося перевірити, чи вміщується пак звуків у пам’ять гри",
    "Could not check whether the sound pack fits into the game’s memory",
    "Es konnte nicht geprüft werden, ob das Soundpaket in den Spielspeicher passt",
    "Nie udało się sprawdzić, czy pakiet dźwięków mieści się w pamięci gry",
  ],
  "Astral не стал записывать звуки, чтобы не уронить игру: размер собранного звукового банка выяснить не вышло. В игру ничего не записано. Нажмите «Повторить»; если снова так — снимите пак звуков и поставьте его заново. Не помогло — скачайте журнал ({logs}) и приложите его к тикету в поддержку Astral.":
    [
      "Astral не став записувати звуки, щоб не впустити гру: розмір зібраного звукового банку з’ясувати не вдалося. У гру нічого не записано. Натисніть «Повторити»; якщо знову так — зніміть пак звуків і поставте його знову. Не допомогло — завантажте журнал ({logs}) і додайте його до тікета в підтримку Astral.",
      "Astral did not write the sounds so the game would not crash: the size of the built sound bank could not be determined. Nothing was written to the game. Press “Retry”; if it happens again, remove the sound pack and install it again. If that does not help, download the log ({logs}) and attach it to a support ticket.",
      "Astral hat die Sounds nicht geschrieben, damit das Spiel nicht abstürzt: Die Größe der erstellten Sound-Bank ließ sich nicht ermitteln. Ins Spiel wurde nichts geschrieben. Klicke auf „Wiederholen“; tritt es wieder auf, entferne das Soundpaket und installiere es erneut. Hilft das nicht, lade das Protokoll herunter ({logs}) und hänge es an ein Support-Ticket.",
      "Astral nie zapisał dźwięków, żeby nie wywrócić gry: nie udało się ustalić rozmiaru zbudowanego banku dźwięków. Do gry nic nie zapisano. Naciśnij „Ponów”; jeśli znów tak będzie, usuń pakiet dźwięków i zainstaluj go ponownie. Jeśli to nie pomoże, pobierz dziennik ({logs}) i dołącz go do zgłoszenia do wsparcia Astral.",
    ],
};
