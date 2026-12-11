/*
 * Ход комплекта на самой кнопке (правка 9, слово владельца 10.12.2026: «нажал установить — пошла анимация там, где
 * установить; написано „идёт установка“, и оно заполняется»). Комплект ставится не одной работой, а вещью за вещью
 * (`installOutfit` в `GunStudio.jsx`, скрытая студия на каждую), и у кнопки «Установить комплект» нет своего ключа
 * очереди. Его задания — те, что встали в очередь после нажатия: запоминаем, какие строки очереди уже были, и
 * считаем общую долю по новым. Очередь установок не меняется.
 *
 * `meter` — то же устройство, что у «Применить» (`useWorkshopApplyButton`): `read()` отдаёт `null` (ничего не идёт),
 * `-1` (готовим вещи / ждём своей очереди — бегущая полоса), `0…99` (доля), `100` (всё встало).
 */
import {
  subscribeWorkshopInstalls,
  workshopInstallShare,
  workshopInstallsSnapshot,
} from "../../../../../features/workshop/install-queue/queue.js";

const live = (job) => job.status === "queued" || job.status === "running";
/* Пока вещи встают — свои строки те, которых не было до нажатия; встали — ровно их список (`ids`): следующая установка
   из правки к комплекту уже не относится. */
const mineOf = (run) => (job) =>
  run.ids ? run.ids.has(job.id) : !run.before.has(job.id);

/** Строки очереди, которые уже были до нажатия: их ход к комплекту не относится. */
export function outfitQueueMark() {
  return new Set((workshopInstallsSnapshot().jobs || []).map((job) => job.id));
}

/** Все вещи комплекта в очереди: дальше считаем только их строки. */
export function outfitSettled(run) {
  const jobs = workshopInstallsSnapshot().jobs || [];
  return {
    before: run.before,
    ids: new Set(jobs.filter(mineOf(run)).map((job) => job.id)),
    preparing: false,
  };
}

/**
 * Доля комплекта: `run` — `{ before: Set<id>, ids?: Set<id>, preparing: boolean }` (`preparing` — вещи ещё
 * запекаются и встают в очередь по одной), `jobs` — строки очереди.
 */
export function outfitShare(run, jobs) {
  if (!run) return null;
  const own = (jobs || []).filter(
    (job) => mineOf(run)(job) && job.operation !== "remove",
  );
  if (!own.length) return run.preparing ? -1 : null;
  if (run.preparing || own.some(live)) {
    if (own.every((job) => job.status === "queued")) return -1;
    const sum = own.reduce(
      (total, job) =>
        total +
        (job.status === "done" ? 1 : live(job) ? workshopInstallShare(job) : 0),
      0,
    );
    return Math.min(99, Math.floor((sum / own.length) * 100));
  }
  return own.some((job) => job.status === "done") ? 100 : null;
}

/** Отказ комплекта: строки «не встали» — по вещам, через запятую (пусто — отказа нет). */
export function outfitFailure(run, jobs) {
  if (!run || run.preparing) return "";
  const own = (jobs || []).filter(mineOf(run));
  if (own.some(live)) return "";
  return own
    .filter((job) => job.status === "failed")
    .map((job) => job.error || "")
    .filter(Boolean)
    .join(" · ");
}

/** Устройство для кнопки: подписка на очередь и чтение доли этого комплекта. */
export function outfitMeter(run, translate) {
  return {
    subscribe: subscribeWorkshopInstalls,
    read: () => outfitShare(run, workshopInstallsSnapshot().jobs),
    readFailure: () => outfitFailure(run, workshopInstallsSnapshot().jobs),
    readFailureDetail: () => "",
    busy: translate("Идёт установка…"),
    done: translate("Установлено"),
    detailsHint: translate("Подробности — в «Загрузках»"),
    queuedHint: translate(
      "В очереди: начнётся сама, как только закончится текущая установка",
    ),
    failedLabel: translate("Не удалось"),
  };
}
