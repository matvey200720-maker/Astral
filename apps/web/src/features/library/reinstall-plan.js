/*
 * «Переустановить» у строки библиотеки и «Вернуть» на плашке (16.12.2026, владелец: «на случай очищенной
 * GTA не лазить по мастерской, а просто нажать на кнопку»; идея игрока: «чтобы возвращалось всё, и то,
 * что делал в мастерской»).
 *
 * ЕДИНЫЙ ПУТЬ. Работа ставится заново не из редактора, а из того, что Astral сохранил при «Применить»:
 *   • работа-слой и мод каталога — слои движка в его хранилище (`restoreParkedMods`; у видов с записью
 *     переигрывания `engineReplay` — она, `group-two-engine.js`);
 *   • работа нативного хоста (мини-карта, прицел, небо, метки, деревья…) — собранный патч в кэше
 *     (`<кэш>/<семейство>-patches/<id>`, путь лежит в записи установки).
 * Это ровно те байты, что стояли в игре: никаких пересъёмок обложки, текстур и камеры, которые умеет
 * только открытый редактор. Идёт всё это через очередь мастерской (`runBesideWorkshopInstalls`): за идущей
 * записью, строкой «Библиотека · Установка заново» в «Загрузках», с шагами и итогом.
 *
 * Здесь — только чистая часть: что можно переставить, в каком порядке и что сказать по ответу.
 */

/** Причины, по которым строка не переставляется. Слова — `reinstall-copy.js`. */
export const REINSTALL_BLOCKED = Object.freeze({
  /** Работа на сервере FiveM: её ставит экспорт ресурса, а не архив игры. */
  resource: "resource",
  /** У установки нет способа поставить её заново (запись без точки и без мода). */
  record: "record",
  /** Папки патча в записи нет или её больше нет в кэше. */
  noFiles: "no-files",
  /** На строке ничего не стоит. */
  empty: "empty",
});

/**
 * Можно ли поставить установку заново из сохранённого.
 *
 * @param {{ kind?: string, modId?: string, patch?: string }} unit единица полки (`workshop-library.js`)
 * @returns {{ ok: true, via: "engine"|"native" } | { ok: false, reason: string }}
 */
export function reinstallSupport(unit) {
  if (unit?.kind === "mod" && unit.modId) return { ok: true, via: "engine" };
  if (unit?.kind === "native")
    return unit.patch
      ? { ok: true, via: "native" }
      : { ok: false, reason: REINSTALL_BLOCKED.noFiles };
  if (unit?.kind === "resource")
    return { ok: false, reason: REINSTALL_BLOCKED.resource };
  return { ok: false, reason: REINSTALL_BLOCKED.record };
}

/**
 * Что может кнопка у строки: её единицы, годные к переустановке, и причина, если годных нет.
 *
 * @param {object[]} units единицы строки
 * @param {{ gone?: Map<string, string>|Set<string> }} [known] установки, чьих файлов не нашлось в этом сеансе
 * @returns {{ available: boolean, units: object[], reason: string }}
 */
export function rowReinstall(units, { gone = new Set() } = {}) {
  const list = Array.isArray(units) ? units : [];
  if (!list.length)
    return { available: false, units: [], reason: REINSTALL_BLOCKED.empty };
  const usable = [];
  let reason = "";
  for (const unit of list) {
    const support = reinstallSupport(unit);
    if (!support.ok) reason ||= support.reason;
    else if (gone.has(unit.key)) reason ||= REINSTALL_BLOCKED.noFiles;
    else usable.push(unit);
  }
  return {
    available: usable.length > 0,
    units: usable,
    reason: usable.length ? "" : reason,
  };
}

/*
 * Установки, чьих файлов не нашлось (папки патча нет в кэше, слоёв нет в хранилище): кнопка у такой строки
 * не обещает того, чего не сделает, пока человек не поставил работу заново из редактора. Память сеанса:
 * после «Применить» в редакторе запись получает новую точку или мод, и старый ключ уже ничего не значит.
 */
const goneUnits = new Map();

/** Запомнить установки без файлов (`key` единицы полки → причина). */
export function markReinstallGone(keys, reason = REINSTALL_BLOCKED.noFiles) {
  for (const key of keys || []) if (key) goneUnits.set(key, reason);
}

/** Установки без файлов — для `rowReinstall`. */
export const reinstallGone = () => goneUnits;

/** Для тестов и для «поставили заново»: забыть. */
export function forgetReinstallGone(keys = null) {
  if (!keys) goneUnits.clear();
  else for (const key of keys) goneUnits.delete(key);
}

const stamp = (value) => {
  const at = Date.parse(String(value || ""));
  return Number.isFinite(at) ? at : 0;
};

/** Ключ работы хоста в ответе главного процесса (`library-reinstall.js`: `remap`). */
export const nativeKeyOf = (item) =>
  item?.restorePointId || item?.key || item?.patch || "";

/**
 * Шаги возврата в том порядке, в каком вещи ставились: мод, поставленный позже работы, встаёт после неё и
 * остаётся сверху («новый мод старше», 18.11.2026); при равенстве времени — сначала моды, как было всегда.
 *
 * @param {{
 *   engine?: Array<{ modId: string, installedAt?: string }>,
 *   natives?: Array<{ restorePointId?: string, patch: string, key?: string, name?: string, installedAt?: string }>,
 *   all?: boolean,
 * }} input `all` — вернуть всё снятое: движку остаётся и то, о чём окно не знает
 * @returns {Array<{ kind: "mods", modIds: string[]|null } | { kind: "native" }>}
 */
export function reinstallSteps({
  engine = [],
  natives = [],
  all = false,
} = {}) {
  /* Окно не знает, какие моды движок держит снятыми: все сразу и первыми — как было до порядка по времени. */
  if (all && !engine.length)
    return [{ kind: "mods", modIds: null }, ...natives.map(nativeStep)];
  const items = [
    ...engine.map((item, index) => ({
      type: "mods",
      at: stamp(item.installedAt),
      order: index,
      item,
    })),
    ...natives.map((item, index) => ({
      type: "native",
      at: stamp(item.installedAt),
      order: engine.length + index,
      item,
    })),
  ].sort(
    (a, b) =>
      a.at - b.at ||
      (a.type === b.type ? a.order - b.order : a.type === "mods" ? -1 : 1),
  );
  const steps = [];
  for (const entry of items) {
    if (entry.type === "native") {
      steps.push(nativeStep(entry.item));
      continue;
    }
    const last = steps.at(-1);
    if (last?.kind === "mods" && last.modIds)
      last.modIds.push(entry.item.modId);
    else steps.push({ kind: "mods", modIds: [entry.item.modId] });
  }
  /* Возвращали всё: что движок помнит снятым сверх названного, встаёт последним. Работ нет — один шаг «все». */
  if (all) {
    if (!natives.length) return [{ kind: "mods", modIds: null }];
    steps.push({ kind: "mods", modIds: null });
  }
  return steps;
}

function nativeStep(item) {
  return {
    kind: "native",
    restorePointId: item.restorePointId || "",
    patch: item.patch,
    key: item.key || "",
    name: item.name || "",
  };
}

/**
 * Итог по ответу главного процесса: что встало, что нет и почему.
 *
 * @param {object} result ответ `reinstallAfterRestore`
 * @param {{ steps: object[], modName?: (modId: string) => string, workNames?: Map<string, string> }} context
 *   `steps` — что просили; `modName` — имя мода каталога; `workNames` — имена работ по `modId`
 * @returns {{
 *   restored: Array<{ kind: "mod"|"native", key: string, name: string }>,
 *   failed: Array<{ kind: "mod"|"native", key: string, name: string, work: boolean, reason: "files"|"failed"|"lost", message?: string }>,
 *   skipped: Array<{ key: string, name: string }>,
 * }}
 */
export function reinstallOutcome(
  result,
  { steps = [], modName = () => "", workNames = new Map() } = {},
) {
  const nameOfMod = (modId) => workNames.get(modId) || modName(modId) || "";
  const asked = new Map(
    steps
      .filter((step) => step.kind === "native")
      .map((step) => [nativeKeyOf(step), step.name || ""]),
  );
  const restored = [
    ...(result?.mods?.restored || []).map((modId) => ({
      kind: "mod",
      key: modId,
      name: nameOfMod(modId),
    })),
    ...Object.keys(result?.natives?.remap || {}).map((key) => ({
      kind: "native",
      key,
      name: asked.get(key) || "",
    })),
  ];
  const failed = [
    ...(result?.mods?.lost || []).map((modId) => ({
      kind: "mod",
      key: modId,
      name: nameOfMod(modId),
      reason: "lost",
      work: workNames.has(modId),
    })),
    ...(result?.natives?.failed || []).map((item) => ({
      kind: "native",
      work: true,
      key: nativeKeyOf(item),
      unitKey: item.key || "",
      name: item.name || asked.get(nativeKeyOf(item)) || "",
      reason: item.reason === "patch-missing" ? "files" : "failed",
      ...(item.message ? { message: String(item.message) } : {}),
    })),
  ];
  const skipped = (result?.mods?.skipped || []).map((modId) => ({
    key: modId,
    name: nameOfMod(modId),
  }));
  return { restored, failed, skipped };
}
