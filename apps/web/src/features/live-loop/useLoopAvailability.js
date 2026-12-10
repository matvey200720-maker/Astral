import { useEffect, useSyncExternalStore } from "react";
import { loopAvailabilitySnapshot, primeLoopAvailability, subscribeLoopAvailability } from "./loop-availability.js";

/**
 * Перерисовывает хозяина, когда стало известно, какие режимы записаны. Манифест читается только хозяином, которому петля нужна (`wanted`: у мода или его части есть режим
 * петли — трассер, попадания, килл-эффект), и один раз за окно (`primeLoopAvailability` держит общий ответ). Карточка звука, ролика, оружия и прочих видов к `/api/fx-loops`
 * не ходит совсем (ворота 05.12: лишний запрос на каждую карточку каталога).
 */
export function useLoopAvailability(wanted = false) {
  useEffect(() => {
    if (wanted) primeLoopAvailability();
  }, [wanted]);
  return useSyncExternalStore(subscribeLoopAvailability, loopAvailabilitySnapshot, loopAvailabilitySnapshot);
}
