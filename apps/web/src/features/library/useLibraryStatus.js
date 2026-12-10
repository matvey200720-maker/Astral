import { useEffect, useState } from "react";
import { getLibraryStatus } from "../../api.js";
import {
  readWorkshopInstallUnits,
  reconcileWorkshopInstallRecords,
} from "../../workshop-library.js";
import { restoreWorkshopRecords } from "./restore-records.js";

/*
 * Стоит ли установленное в игре на самом деле (`getLibraryStatus`): библиотека держит ответ, мастерская только сверяет им точки работ.
 *
 * Проверка идёт в фоне и экран не держит: полка рисуется сразу, а предупреждение появляется, если архив игры оказался не тем, что оставил Astral. Перепроверяется там же, где
 * меняются отметки: после установки, снятия и закрытия редактора (`refreshKey`).
 *
 * Работа стоит в игре, а записи у окна нет (хранилище окна чистили, «Деревья» и «Интерьеры серверов» раньше записи в реестр не клали; арена 09.12.2026: «Как в игре → Применить»
 * серая): запись восстанавливается по следам (`restore-records.js`) и в библиотеке, и при открытии мастерской или редактора — открытый редактор узнаёт о ней по событию.
 */
export function useLibraryStatus({
  isLibrary,
  gameTargetId,
  onLibraryStatus,
  setInstallUnits,
  refreshKey,
}) {
  const [libraryStatus, setLibraryStatus] = useState(null);
  useEffect(() => {
    /* Мастерская сверяет точки работ тоже: ушедшие с проверкой файлов игры работы не должны значиться стоящими в игре (задача 2 ТЗ 10.10.2026). */
    if (!isLibrary && (!gameTargetId || !onLibraryStatus)) return undefined;
    let cancelled = false;
    getLibraryStatus({ targetId: gameTargetId || "" })
      .then((status) => {
        if (cancelled) return;
        onLibraryStatus?.(status);
        /* Записи, чьи точки переставила корзина, а ответ до окна не дошёл, находят свою точку по патчу. */
        const reconciled = isLibrary
          ? reconcileWorkshopInstallRecords(
              globalThis.localStorage,
              status?.native?.items,
            )
          : false;
        const restored = restoreWorkshopRecords(
          globalThis.localStorage,
          status,
        );
        if (!isLibrary) return;
        setLibraryStatus(status || null);
        if (reconciled || restored.length)
          setInstallUnits(readWorkshopInstallUnits());
      })
      .catch(() => {
        if (!cancelled && isLibrary) setLibraryStatus(null);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `setInstallUnits` — состояние страницы, `refreshKey` собирает всё, что перезапрашивает ответ
  }, [isLibrary, gameTargetId, onLibraryStatus, refreshKey]);
  return libraryStatus;
}
