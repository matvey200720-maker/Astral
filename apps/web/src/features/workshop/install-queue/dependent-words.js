/*
 * Слова ступени «пересобираем пакет поверх работы» (22.11.2026). Главный процесс присылает в снимке операции `dependent`: `set` — что пересобирается
 * (vegetation / textures / roads / arenas), `base` — после чего (roads, removal, textures и другие работы), `stage` — build (файлы пакета, доля честная)
 * или write (запись в архив игры, чисел нет). Растительность поверх дорог на сильном ПК — 14 минут из 23: человек должен знать, что идёт, и не закрывать окно.
 *
 * Возвращает русские ключи словаря — переводит тот, кто рисует (`trIn`). Модуль лежит рядом с ленивой строкой очереди, в главный кусок окна не входит.
 */

const LABELS = Object.freeze({
  vegetation: Object.freeze({
    roads: "Пересобираем растительность поверх дорог",
    removal: "Пересобираем растительность без снятых работ",
    other: "Пересобираем растительность поверх новой работы",
  }),
  textures: Object.freeze({
    removal: "Пересобираем ступень текстур без снятых работ",
    other: "Пересобираем ступень текстур поверх новой работы",
  }),
  roads: Object.freeze({
    removal: "Пересобираем дороги без снятых работ",
    other: "Пересобираем дороги поверх новой работы",
  }),
  arenas: Object.freeze({
    other: "Пересобираем арену поверх мода",
  }),
});

/* Место в update.rpf (06.12.2026, `update-room.js` главного процесса): дороги и растительность собираются заново и уезжают в полосы, чтобы
   встала вещь. Своей подсказки и значка нет (слово ведущей) — одна строка в том же ходе, `base: "room"`, при любом наборе. */
export const ROOM_LABEL = "Освобождаю место в архиве игры…";

/** Что делать человеку, пока идёт пересборка. Срока не называем (09.12.2026): «20 минут и больше» было верно для растительности над дорогами на одном ПК, а не для каждой работы; остаток считается по скорости записи (`dependentPoint`). */
export const DEPENDENT_WAIT = "Не закрывайте Astral, пока идёт пересборка";

const STAGE_LINES = Object.freeze({
  build: "Сначала собираем файлы пакета",
  write: "Записываем пакет в архив игры",
});

/** Подпись ступени — русский ключ словаря; незнакомый набор называется общими словами. */
export function dependentLabel(dependent) {
  if (dependent?.base === "room") return ROOM_LABEL;
  const own = LABELS[dependent?.set];
  if (!own) return "Пересобираем пакеты поверх новой работы";
  return own[dependent.base === "removal" ? "removal" : dependent.base === "roads" ? "roads" : "other"] || own.other || own.removal;
}

/** Что идёт внутри ступени — русский ключ словаря. */
export const dependentStageLine = (dependent) => STAGE_LINES[dependent?.stage === "write" ? "write" : "build"];

/* Ступень приходит из главного процесса как есть (`dependent` в снимке операции): всё, что с ней делает окно, — здесь, а не в очереди (запас главного куска окна). */

/** Доля ступени, если она честная (только сборка файлов пакета), иначе `null` — бегущая полоса. */
export const dependentFraction = (dependent) =>
  dependent?.stage !== "write" && Number.isFinite(dependent?.fraction) ? Math.min(1, Math.max(0, dependent.fraction)) : null;

/*
 * Ход ступени по настоящим числам (09.12.2026). Сборка файлов — доля `fraction` (честная, считается по файлам). Запись в архив игры — байты шага движка из снимка операции
 * (`copiedBytes` / `totalBytes`: резервная копия, запись, проверка — у каждого шага свои, при смене шага счёт идёт заново). Раньше у записи полоса была бегущей без чисел, и
 * двадцать минут она выглядела зависшей. `null` — чисел ещё нет (шаг не прислал байтов), тогда полоса бегущая, а не «0 %».
 */
const BUILD_SCALE = 10000;
export function dependentPoint(job) {
  const dependent = job?.dependent;
  if (!dependent) return null;
  if (dependent.stage === "write") {
    const total = Number(job.totalBytes);
    const done = Number(job.copiedBytes);
    return total > 0 && Number.isFinite(done) ? { key: "write", done: Math.min(total, Math.max(0, done)), total } : null;
  }
  const fraction = dependentFraction(dependent);
  return fraction === null ? null : { key: "build", done: Math.round(fraction * BUILD_SCALE), total: BUILD_SCALE };
}

/** Доля 0…1 той же точки; `null` — чисел нет. */
export const dependentShare = (job) => {
  const point = dependentPoint(job);
  return point ? point.done / point.total : null;
};

/** Образцы хода для остатка по скорости: счёт начинается заново, когда сменилась ступень (сборка → запись) или шаг движка (число байт упало или общий размер другой). */
export function dependentTrailAfter(trail, point, at) {
  if (!point) return { key: "", total: 0, samples: [] };
  const samples = Array.isArray(trail?.samples) ? trail.samples : [];
  const last = samples.at(-1);
  const sameStep = trail?.key === point.key && trail?.total === point.total && (!last || point.done >= last.done);
  if (!sameStep) return { key: point.key, total: point.total, samples: [{ t: at, done: point.done }] };
  if (last.done === point.done) return trail;
  /* Окно в 20 с: хватает на остаток, и список не растёт всю запись. */
  const kept = samples.filter((sample, index) => index === samples.length - 1 || at - sample.t < 20000);
  return { key: trail.key, total: trail.total, samples: [...kept, { t: at, done: point.done }] };
}
