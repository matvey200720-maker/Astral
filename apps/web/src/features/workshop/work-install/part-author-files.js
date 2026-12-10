/*
 * Нетронутые файлы автора части для установки работы («большой режим», 01.12.2026).
 *
 * Работа, открытая из части каталога (мини-карта, таймцикл), хранит ссылку на часть (`works/part-origin.js`). В «Применить» окно
 * передаёт только эту ссылку (`partOrigin`: мод, часть, версия): разрешение облака, проверку подписи и версии и чтение файлов автора
 * делает главный процесс сам (`apps/desktop/src/part-author-source.js`), файлы автора через окно не ходят. Что окно прислало бы
 * сверх ссылки, главный процесс выбрасывает.
 *
 * Версия пакета другая — ставится только проект, со строкой «Файлы автора обновились — откройте часть заново»: чужую версию
 * молча не кладём (разрешение версию не принимает, сервер отдаёт только текущую). Локальный пакет окно читает без проверки
 * подписи, поэтому его файлы в большой режим не идут. Старые работы без ссылки ставятся, как раньше, одним проектом.
 */

import { tr } from "../../../locales/ui.js";
import { normalizePartOrigin } from "../works/part-origin.js";

const OUTDATED = "Файлы автора обновились — откройте часть заново.";
const NOT_CHECKED = "Файлы части не проверены — поставлен только проект.";
const WRITTEN = "Вместе с проектом поставлены файлы автора: {0}";
const OVERRIDDEN = "Ваши правки важнее файлов автора: {0}";
const SKIPPED = "Файлы автора не на своём месте, пропущены: {0}";

/*
 * Исходы чтения файлов автора приходят от главного процесса КОДОМ (`apps/desktop/src/part-author-source.js`, `AUTHOR_OUTCOME_CODES`),
 * текст на шести языках — отсюда, по словарю: код → строка словаря. Подробность отказа (`КОД: подробность`) встаёт в `{0}`.
 */
export const AUTHOR_OUTCOME_WORDS = Object.freeze({
  PART_VERSION: OUTDATED,
  PART_SIGNATURE: "Цифровая подпись пакета части недействительна — файлы автора не поставлены.",
  PART_READ_FAILED: "Файлы автора не прочитались: {0}",
  PART_FILE_BROKEN: "Файл автора не читается: {0}",
});

const fill = (text, value) => tr(text).replace("{0}", () => value);

const OUTCOME_CODE = /\b(PART_SIGNATURE|PART_READ_FAILED|PART_FILE_BROKEN)\b(?::\s*([\s\S]*))?/;

/** Отказ главного процесса с кодом исхода — ошибкой на языке окна; чужую ошибку возвращает как есть. */
export function translateAuthorFailure(error) {
  const found = OUTCOME_CODE.exec(String(error?.message || ""));
  if (!found) return error;
  return new Error(fill(AUTHOR_OUTCOME_WORDS[found[1]], (found[2] || "").trim()));
}

/** Обёртка вызова установки: отказ с кодом исхода переводится. */
export const withAuthorFailure = (promise) =>
  Promise.resolve(promise).catch((error) => {
    throw translateAuthorFailure(error);
  });

/**
 * Что добавить в запрос «Применить»: ссылка на часть. Без ссылки — ничего (работа ставится одним проектом).
 * `tolerant` — пересборка при запуске: сбой чтения не отказ, файлы автора с первой установки в архиве уже лежат.
 */
export function authorFilesRequest(origin, { tolerant = false } = {}) {
  const link = normalizePartOrigin(origin);
  if (!link) return {};
  return { partOrigin: link, ...(tolerant ? { authorTolerant: true } : {}) };
}

/** Проект килл-эффекта из записи его установки или `null`: ключи этого эффекта ложатся поверх файлов автора таймцикла. */
export function killEffectFromRecord(record) {
  const state = record?.installedState;
  if (!state) return null;
  try {
    const parsed = typeof state === "string" ? JSON.parse(state) : state;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Слово окна про исход чтения файлов автора (`status` из ответа главного процесса). */
const STATUS_WORDS = { outdated: OUTDATED, local: NOT_CHECKED };

/** Строка итога: что из файлов автора ушло, что уступило правкам, что не подошло, и слово про версию или проверку. Пусто — нечего сказать. */
export function authorFilesNote(report) {
  const list = (names) => (Array.isArray(names) ? names.join(", ") : "");
  const parts = [
    report?.written?.length ? fill(WRITTEN, list(report.written)) : "",
    report?.overridden?.length ? fill(OVERRIDDEN, list(report.overridden)) : "",
    report?.skipped?.length ? fill(SKIPPED, list(report.skipped)) : "",
    STATUS_WORDS[report?.status] ? tr(STATUS_WORDS[report.status]) : "",
  ];
  return parts.filter(Boolean).join(". ");
}

/** К итогу установки дописать строку про файлы автора. */
export const withAuthorNote = (text, note) => (note ? `${text}. ${note}` : text);
