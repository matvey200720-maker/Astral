/*
 * Строки очереди мастерской в журнале приложения (16.12.2026).
 *
 * Раньше отказ работы жил только на карточке «Загрузок»: «Операция не удалась. Нажмите «Повторить»…» без причины.
 * В журнале такой отказ не оставлял следа, и по тикету нельзя было сказать, что сломалось (залазы у игрока:
 * главный процесс написал «готово за 140 с», а в окне работа кончилась «Не удалось»; текста не осталось нигде).
 *
 * Пишется тем же мостом окна, что и `writeRagePackLog` (`rage-pack.js`): `writeAppLog`, уровень warn, источник
 * `install`. Одна строка на отказ: работа, редактор и текст, который человек видит в «Подробностях». Личные
 * пути из строки убирает сам журнал. Сбой записи установку не трогает.
 */

import { desktopHost } from "../../../api.js";

/* Длинный ответ движка журналу ни к чему: отказ понятен по первым строкам. */
const DETAIL_LIMIT = 600;

const oneLine = (text, limit) => {
  const flat = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
};

/** Записать строку в журнал приложения; журнала нет (браузер, проверки) или он упал — молчим. */
export function writeInstallLog(message, level = "warn") {
  try {
    const host = desktopHost();
    void Promise.resolve(
      host?.writeAppLog?.({ level, source: "install", message }),
    ).catch(() => {});
  } catch {
    /* журнал недоступен — работа уже идёт своим путём */
  }
}

/** Строка про отказ работы очереди: редактор, название, текст из «Подробностей» и семейство. */
export function queueFailureLine({
  editor = "",
  title = "",
  kind = "",
  detail = "",
}) {
  const name = String(title || "").trim() || "Работа";
  const where = String(editor || "").trim();
  const family = kind ? ` [${kind}]` : "";
  return `Очередь мастерской: работа «${name}»${where ? ` (${where})` : ""} не встала${family}: ${oneLine(detail, DETAIL_LIMIT) || "причина не названа"}`;
}

/** Отказ работы очереди — одна строка warn. */
export function writeQueueFailureLog(job, outcome) {
  writeInstallLog(
    queueFailureLine({
      editor: job?.editor,
      title: job?.title,
      kind: outcome?.failedKind,
      detail: outcome?.failedDetail || outcome?.failed,
    }),
  );
}

/** Работа в игре, но запись о ней не легла в проект — одна строка warn с причиной. */
export function writeRecordLostLog({ title = "", detail = "" }) {
  const name = String(title || "").trim() || "Работа";
  writeInstallLog(
    `Очередь мастерской: работа «${name}» в игре, но запись об установке не сохранилась: ${oneLine(detail, DETAIL_LIMIT) || "причина не названа"}`,
  );
}
