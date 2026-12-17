import { useEffect, useRef } from "react";
import { useDoneLog } from "../downloads/done-log.js";
import {
  subscribeWorkshopInstalls,
  workshopInstallsWriting,
} from "../workshop/install-queue/queue.js";

/*
 * «Установка закончилась» — второе место плашки «игра запущена не из папки с модами» (`LauncherPathNotice.jsx`): после установки
 * лаунчеры Majestic и RAGE могут смотреть не на вторую папку, и поставленное в игре не появится. Сигналов два: очередь каталога
 * записала удавшуюся операцию (`done-log.js`) и запись работ мастерской закончилась (`queue.js: workshopInstallsWriting` стало
 * ложью). Первая отрисовка сигналом не считается: записи за сегодня уже лежат в журнале.
 */
export function useInstallSettled(onSettled) {
  /* Работы мастерской в журнале не считаются: их конец даёт второй сигнал ниже (`workshopInstallsWriting`), а не вторая запись. */
  const doneCount = useDoneLog().filter(
    (entry) => entry.meta?.source !== "workshop",
  ).length;
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    onSettled();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- только новая запись журнала
  }, [doneCount]);
  useEffect(() => {
    let writing = workshopInstallsWriting();
    return subscribeWorkshopInstalls(() => {
      const now = workshopInstallsWriting();
      if (writing && !now) onSettled();
      writing = now;
    });
  }, [onSettled]);
}
