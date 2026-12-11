import { useEffect, useRef } from "react";

import { useWorkshopDoneRevision } from "./useWorkshopDoneRevision.js";

/*
 * Список установленного в оболочке перечитывается, когда работа мастерской дошла до конца (сценарий в окне Electron, 11.12.2026: склейка одежды
 * встала в игру, а «Библиотека» показывала «В игре пока ничего нет», пока окно не перезагрузишь).
 *
 * Работа мастерской пишет в игру свою запись движка (`local-clothing-replace-…` у склейки), а список `installed` оболочки читается из профиля
 * движка только после установок каталога и снятий из «Библиотеки». Карточки одежды «Библиотеки» (`clothing-placements.js`) строятся по этому
 * списку — без перечитывания поставленная из мастерской вещь там не появлялась. Перечитываем на каждой новой готовой работе, один раз:
 * уход строки из очереди через несколько секунд подпись тоже меняет, но новой готовой работы в ней нет.
 */
export function useInstalledAfterWorkshop(sync, enabled = true) {
  const done = useWorkshopDoneRevision();
  const seen = useRef(new Set());
  useEffect(() => {
    const fresh = done
      .split("|")
      .filter((entry) => entry && !seen.current.has(entry));
    fresh.forEach((entry) => seen.current.add(entry));
    if (enabled && fresh.length)
      Promise.resolve()
        .then(sync)
        .catch(() => {});
  }, [done, enabled, sync]);
}
