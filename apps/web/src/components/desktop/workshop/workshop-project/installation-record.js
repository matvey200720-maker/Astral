/*
 * Запись об установке в списке установок проекта: только то, что нужно окну.
 *
 * Зачем (16.12.2026, залазы у игрока на 0.9.0-beta.163: «Применение» красное при удачной записи в игру).
 * Ответ движка у части установок (`installPackage` → `transact`) — не «что поставили», а ВСЁ состояние
 * движка: `schemaVersion, mode, targets, restorePoints, installed, lastTransaction`. Задача очереди
 * разворачивала его в запись (`{ ...installed, … }`), и копия состояния ложилась в `localStorage` окна,
 * в каждую запись `installations` проекта (до десяти на проект). Состояние растёт с каждой работой и
 * каждой точкой отката игрока: на пустой фикстуре с одной работой это 16 тысяч знаков вместо 1,8
 * у сводки, у игрока — сотни тысяч. Квота хранилища окна общая, и после череды работ записать в неё
 * ещё одну установку уже нечем: `QuotaExceededError` ронял работу, которая в игре уже стояла.
 *
 * Состояние движка окну не нужно и читать его с записи никто не должен: оно живёт в главном процессе.
 * Узнаём его по форме (`targets` — объект и рядом `restorePoints` или `schemaVersion`), а не по одному
 * имени: у записей других видов поле `targets` бывает и списком имён.
 */

export const ENGINE_STATE_KEYS = Object.freeze([
  "schemaVersion",
  "mode",
  "targets",
  "restorePoints",
  "installed",
  "lastTransaction",
]);

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Несёт ли запись состояние движка (`transact` вернул его целиком). */
export function carriesEngineState(record) {
  return (
    isObject(record) &&
    isObject(record.targets) &&
    ("restorePoints" in record || "schemaVersion" in record)
  );
}

/** Запись без состояния движка; запись без него возвращается как есть (тем же объектом). */
export function compactInstallation(record) {
  if (!carriesEngineState(record)) return record;
  const kept = { ...record };
  for (const key of ENGINE_STATE_KEYS) delete kept[key];
  return kept;
}

/** Список установок без состояния движка; нечего убирать — тот же массив. */
export function compactInstallations(list) {
  if (!Array.isArray(list) || !list.some(carriesEngineState)) return list;
  return list.map(compactInstallation);
}

/** Проект с убранным из его установок состоянием движка; нечего убирать — тот же проект. */
export function compactProjectInstallations(project) {
  if (!isObject(project)) return project;
  const installations = compactInstallations(project.installations);
  return installations === project.installations
    ? project
    : { ...project, installations };
}
