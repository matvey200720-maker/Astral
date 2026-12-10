import { useEffect, useState, useSyncExternalStore } from "react";
import { autoResume } from "./auto-resume.js";

/**
 * Сколько секунд до следующей попытки у строки `row` (ноль — идёт сейчас) или `null`, если строка сама не повторяется
 * (не сетевой отказ, окно в 30 минут вышло, расписания ещё нет). Секунды тикают раз в секунду, пока ждём.
 */
export function useAutoResumeSeconds(row) {
  const dueAt = useSyncExternalStore(autoResume.subscribe, () =>
    row?.failed?.kind === "network" ? autoResume.dueAt(row.queueId) : null,
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (dueAt === null) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [dueAt]);
  return dueAt === null ? null : Math.max(0, Math.ceil((dueAt - now) / 1000));
}
