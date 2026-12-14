/*
 * Что движок сам писал в записи update.rpf (13.12.2026, проверка «всё стакается»).
 *
 * Основа перебазирования очищается от записей Astral (`direct-base-cleanup.js`), но своей запись признаётся, только если в основе лежит
 * файл текущего слоя. Снятие работы мастерской перематывает архив к копии до неё — а в копии лежит то, что движок собрал тогда: часть
 * каталога, которую с тех пор заменили (прицел редукса под прицелом другого мода) или сняли из-под работы (ядро эффектов под трейсером).
 * Слоя на этих байтах уже нет, очистка считала их чужой правкой, основа их вбирала — и снятая часть возвращалась в игру, а следующая
 * установка той же части упиралась в «В твоей сборке уже изменены файлы игры… Выбери».
 *
 * Поэтому архив помнит, какие байты движок клал в каждую запись (`archive.written`: запись → последние отпечатки). Байты из этого списка
 * в основе — след движка, а не чужая правка: очистка возвращает записи штатный вид из надёжного образца.
 *
 * Записи контейнеров `x64/astral/` не помнятся: они наши по определению, и очистка убирает их и так.
 */
import { ASTRAL_CONTAINER_ROOT } from "./astral-paths.js";

/** Сколько последних отпечатков помнить на запись. */
export const WRITTEN_PER_ENTRY = 4;

const SHA256 = /^[a-f0-9]{64}$/;
const containerPrefix = `${ASTRAL_CONTAINER_ROOT}/`;

/** Запоминает отпечатки операций сборки (`{ entry, action, sha256 }`) в архиве состояния. */
export function noteEngineWritten(archive, operations) {
  if (!archive || !Array.isArray(operations)) return;
  for (const operation of operations) {
    if (!operation || operation.action === "delete") continue;
    const entry = String(operation.entry || "");
    const sha256 = String(operation.sha256 || "").toLowerCase();
    if (
      !entry ||
      !SHA256.test(sha256) ||
      entry.toLowerCase().startsWith(containerPrefix)
    )
      continue;
    const written =
      archive.written && typeof archive.written === "object"
        ? archive.written
        : (archive.written = {});
    const list = (Array.isArray(written[entry]) ? written[entry] : []).filter(
      (item) => item !== sha256,
    );
    list.push(sha256);
    written[entry] = list.slice(-WRITTEN_PER_ENTRY);
  }
}

/** Отпечатки, которые движок писал в запись (пустое множество, если не писал). */
export function engineWrittenOf(archive, entry) {
  const list = archive?.written?.[entry];
  return new Set(
    Array.isArray(list) ? list.map((item) => String(item).toLowerCase()) : [],
  );
}

/** Записи, в которые движок когда-либо писал. */
export function engineWrittenEntries(archive) {
  const written = archive?.written;
  return written && typeof written === "object"
    ? Object.keys(written).filter(
        (entry) => Array.isArray(written[entry]) && written[entry].length,
      )
    : [];
}
