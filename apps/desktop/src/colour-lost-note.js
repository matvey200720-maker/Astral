/*
 * Строка журнала о подмене расцветки вещи каталога (09.12.2026, «Кепка брендовая с козырьком назад», «Венок из перьев»: плитка белая, модель чёрная).
 * Читатель модели (`catalogColourPicture`, `clothing-models.js`) называет подмену: `{ letter, why }`; здесь она превращается в строку журнала,
 * чтобы разбор жалобы видел причину в «Логах», а не гадал. Имя вещи — id её пакета, без имён людей и путей.
 */

const WHY = Object.freeze({
  "no-file": "в пакете нет файла этой расцветки",
  stub: "файл расцветки признан заглушкой-шахматкой",
  unreadable: "файл расцветки не прочитался",
  unsupported: "модель собрана запасным способом, он берёт первую расцветку",
});

/** Одна строка: `{ id, letter, why }` → текст. */
export const colourLostLine = ({ id, letter, why }) =>
  `Расцветка ${String(letter || "?")} вещи ${String(id || "?")}: ${WHY[why] || String(why || "причина неизвестна")} — на модели показана другая расцветка.`;

/** Записывает в журнал по строке на расцветку; `journal` — `{ level, source, message }` → запись. Ничего не бросает: журнал не должен ломать чтение модели. */
export function noteColourLost(journal, lost) {
  if (typeof journal !== "function") return;
  for (const entry of Array.isArray(lost) ? lost : lost ? [lost] : []) {
    try {
      journal({
        level: "warn",
        source: "workshop",
        message: colourLostLine(entry),
      });
    } catch {
      /* журнал недоступен — модель всё равно отдаётся */
    }
  }
}
