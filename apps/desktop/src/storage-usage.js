/*
 * Учёт занятого места «Хранилища» (16.12.2026, «очень долго грузит хранилище»).
 *
 * Разбор. Прежде каждый ответ `getStorageStatus` и каждый шаг «бюджет хранилища» в установке обходили весь кэш заново:
 * по одному `stat` на файл, подряд (`storage-census.js`). На кэше в десятки тысяч файлов это десятки секунд: шаг
 * «бюджет хранилища» занял 73,8 с из 303,9 (журнал альфы 163, ноутбук, 16.12 00:20), а страница «Хранилище», пока шёл
 * обход, показывала «0 Б». Память размеров держалась 30 с и забывалась после любой правки, то есть после каждой установки.
 *
 * Теперь опись — это то, что держат, а не пересчитывают:
 *  — последняя опись лежит в памяти и в папке данных (`storage-usage.json`): после запуска первый же ответ окну — она,
 *    без обхода;
 *  — снятие единицы вытеснения, очистка загрузок и подрезка памяти сборки поправляют её сами (`withoutUnits`,
 *    `withoutFiles`) — по цифрам самой описи, без обхода; поправка, которую цифрами не доказать (у файла есть место за
 *    пределами единицы), честно помечает опись «уточняется»;
 *  — установка, снятие мода, перенос папки и прочие записи помечают опись «уточняется» (`markDirty`); полный обход идёт
 *    в потоке, в фоне: при запуске, раз в `fullEveryMs`, и один раз после серии правок, когда прошла тишина
 *    (`quietMs`) и не идёт установка;
 *  — обход не стартует из ответа окну и не из установки. Нечего показать вовсе (первый запуск, другая папка кэша) —
 *    ответ ждёт первый обход не дольше, чем позволит вызывающий, и говорит «неизвестно», а не ноль.
 */
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { classify } from "./storage-census.js";

export const USAGE_FORMAT = 2;
export const USAGE_FILE = "storage-usage.json";

const noop = () => {};

export const DEFAULT_SCHEDULE = Object.freeze({
  /* С запуска до первого обхода, если прошлая опись есть; без неё — почти сразу. */
  startupDelayMs: 30_000,
  firstCountDelayMs: 1_500,
  /* Опись моложе этого и без метки «уточняется» запуск не пересчитывает. */
  freshForMs: 30 * 60_000,
  /* Тишина после правок перед обходом и наименьший промежуток между обходами. */
  quietMs: 60_000,
  minGapMs: 5 * 60_000,
  /* Идёт установка — обход ждёт; сбой обхода — повтор. */
  busyRetryMs: 30_000,
  failedRetryMs: 120_000,
  /* Полный обход не реже. */
  fullEveryMs: 6 * 3_600_000,
  saveDelayMs: 400,
});

async function writeAtomically(file, text) {
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(temp, text, "utf8");
  await fs.rename(temp, file);
}

// ---------- поправки описи по её же цифрам ----------

const minusZero = (value, amount) =>
  Math.max(0, (Number(value) || 0) - (Number(amount) || 0));

/**
 * Опись без снятых единиц. Точно, пока у единицы нет файлов с местом за её пределами (`entangled`) и всё в ней своё
 * (`bytes === freeable`); иначе цифры верны с точностью до таких файлов, и опись надо уточнить обходом (`exact: false`).
 */
export function withoutUnits(snapshot, removed) {
  const gone = new Set(removed.map((unit) => unit.path));
  const next = structuredClone(snapshot);
  let exact = true;
  next.units = next.units.filter((unit) => {
    if (!gone.has(unit.path)) return true;
    const row = next.kinds[unit.kind];
    if (row) {
      row.bytes = minusZero(row.bytes, unit.freeable);
      row.freeable = minusZero(row.freeable, unit.freeable);
      row.files = minusZero(row.files, unit.files);
    }
    next.bytes = minusZero(next.bytes, unit.freeable);
    next.sharedWithGame = minusZero(next.sharedWithGame, unit.shared);
    if (unit.entangled > 0 || unit.bytes !== unit.freeable) exact = false;
    return false;
  });
  return { snapshot: next, exact };
}

/**
 * Опись без отдельных файлов кэша: `{ rel, size }` — путь от корня кэша и размер. Файл должен быть без второй ссылки
 * (так и убирает память сборки): тогда у него одно место и снятие точное.
 */
export function withoutFiles(snapshot, root, removed) {
  const next = structuredClone(snapshot);
  let exact = true;
  for (const { rel, size } of removed) {
    const { kind, unit } = classify(String(rel).split(path.sep).join("/"));
    const row = next.kinds[kind];
    if (!row) {
      exact = false;
      continue;
    }
    row.bytes = minusZero(row.bytes, size);
    row.freeable = minusZero(row.freeable, size);
    row.files = minusZero(row.files, 1);
    next.bytes = minusZero(next.bytes, size);
    if (!unit) continue;
    const owner = next.units.find(
      (entry) => entry.path === path.join(root, ...unit.split("/")),
    );
    if (!owner) {
      exact = false;
      continue;
    }
    owner.bytes = minusZero(owner.bytes, size);
    owner.freeable = minusZero(owner.freeable, size);
    owner.files = minusZero(owner.files, 1);
  }
  next.units = next.units.filter((unit) => unit.bytes > 0 || unit.files > 0);
  return { snapshot: next, exact };
}

/** Опись после переноса кэша: пути единиц лежат под новым корнем, цифры те же (пока обход не уточнит). */
export function movedRoot(snapshot, from, to) {
  const oldRoot = path.resolve(from).toLowerCase();
  const next = structuredClone(snapshot);
  for (const unit of next.units) {
    const here = path.resolve(unit.path);
    if (
      here.toLowerCase() === oldRoot ||
      here.toLowerCase().startsWith(oldRoot + path.sep)
    ) {
      unit.path = path.join(to, here.slice(oldRoot.length));
    }
  }
  return { snapshot: next, exact: false };
}

// ---------- прошлая опись с диска ----------

function sensible(parsed) {
  const snapshot = parsed?.snapshot;
  const rows = snapshot?.kinds;
  return (
    parsed?.format === USAGE_FORMAT &&
    typeof parsed.key === "string" &&
    typeof snapshot?.bytes === "number" &&
    rows !== null &&
    typeof rows === "object" &&
    Array.isArray(snapshot.units)
  );
}

function loadHeld(file) {
  if (!file) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!sensible(parsed)) return null;
    return {
      key: parsed.key,
      takenAt: Number(parsed.takenAt) || 0,
      snapshot: parsed.snapshot,
      dirty: parsed.dirty === true,
    };
  } catch {
    return null;
  }
}

// ---------- сам учёт ----------

/**
 * @param {object} options
 * @param {string|null} options.file    где хранить опись на диске (`null` — только в памяти)
 * @param {(input) => Promise<object>} options.count   полный обход (`censusAstral`), по-хорошему в потоке
 * @param {() => Promise<{ key: string, input: object }>} options.source   что и где считать сейчас
 * @param {() => boolean} [options.busy]   идёт установка или запись — фоновый обход ждёт
 * @param {(reason: string) => void} [options.changed]   опись или метка «уточняется» сменились
 * @param {(reason: string) => void} [options.fresh]   обход закончился: самое время привести кэш к бюджету
 */
export function createUsageLedger({
  file = null,
  count,
  source,
  busy = () => false,
  changed = noop,
  fresh = noop,
  log = noop,
  now = Date.now,
  schedule = {},
  write = writeAtomically,
}) {
  const plan = { ...DEFAULT_SCHEDULE, ...schedule };
  let held = loadHeld(file);
  let flight = null;
  let generation = 0;
  let lastStart = 0;
  let quiet = null;
  let first = null;
  let periodic = null;
  let saver = null;
  let saving = Promise.resolve();

  const timer = (fn, ms) => {
    const handle = setTimeout(fn, ms);
    handle.unref?.();
    return handle;
  };

  function read(key) {
    const usable = held !== null && held.key === key;
    return {
      known: usable,
      snapshot: usable ? held.snapshot : null,
      takenAt: usable ? held.takenAt : null,
      refining: flight !== null || (usable && held.dirty),
    };
  }

  // ---- диск ----

  function save() {
    if (!file || held === null) return saving;
    const text = JSON.stringify({
      format: USAGE_FORMAT,
      key: held.key,
      takenAt: held.takenAt,
      dirty: held.dirty,
      snapshot: held.snapshot,
    });
    saving = saving
      .then(() => write(file, text))
      .catch((error) =>
        log({
          level: "warn",
          message: `Опись «Хранилища» не записана: ${error?.message || error}`,
        }),
      );
    return saving;
  }

  function scheduleSave() {
    if (!file || saver !== null) return;
    saver = timer(() => {
      saver = null;
      void save();
    }, plan.saveDelayMs);
  }

  /** Дождаться записи на диск (проверки, выход). */
  async function flush() {
    if (saver !== null) {
      clearTimeout(saver);
      saver = null;
      void save();
    }
    await saving;
  }

  // ---- обход ----

  function adopt(key, snapshot, startedAt, reason) {
    held = { key, takenAt: now(), snapshot, dirty: generation !== startedAt };
    if (held.dirty) {
      armQuiet();
    } else if (quiet !== null) {
      clearTimeout(quiet);
      quiet = null;
    }
    scheduleSave();
    fresh(reason);
  }

  function refresh(reason = "manual") {
    if (flight !== null) return flight.promise;
    const job = (async () => {
      const { key, input } = await source();
      const startedAt = generation;
      lastStart = now();
      const snapshot = await count(input);
      adopt(key, snapshot, startedAt, reason);
      /* Полный обход записывается сразу и в самом обходе: тот, кто его ждал, не оставляет за собой отложенной записи. */
      await flush();
      return snapshot;
    })();
    const entry = { promise: job, reason };
    flight = entry;
    const finish = () => {
      if (flight === entry) flight = null;
      changed("count");
    };
    job.then(finish, (error) => {
      log({
        level: "warn",
        message: `Обход «Хранилища» не вышел: ${error?.message || error}`,
      });
      finish();
      armQuiet(plan.failedRetryMs);
    });
    changed("counting");
    return job;
  }

  /** Свежий обход, начатый после этого вызова (идущий мог начаться раньше и не знать о недавних записях). */
  async function recount(reason = "recount") {
    if (flight !== null) await flight.promise.then(noop, noop);
    return refresh(reason);
  }

  function armQuiet(ms = plan.quietMs) {
    if (quiet !== null) clearTimeout(quiet);
    quiet = timer(fire, ms);
  }

  function fire() {
    quiet = null;
    if (flight !== null) return;
    if (busy()) {
      armQuiet(plan.busyRetryMs);
      return;
    }
    const wait = lastStart + plan.minGapMs - now();
    if (held !== null && wait > 0) {
      armQuiet(wait);
      return;
    }
    refresh("quiet").catch(noop);
  }

  /**
   * Запись изменила кэш, а насколько — не знаем: опись помечается «уточняется», обход пойдёт после тишины.
   * `soonMs` — не ждать полной тишины (человек сам нажал и ждёт цифру).
   */
  function markDirty(reason = "change", { soonMs = null } = {}) {
    generation += 1;
    const wasClean = held !== null && !held.dirty;
    if (held !== null) held.dirty = true;
    armQuiet(soonMs ?? plan.quietMs);
    if (wasClean) {
      scheduleSave();
      changed(reason);
    }
  }

  /** Поправка по цифрам: `derive(snapshot) → { snapshot, exact }`. Нет описи под этим ключом — поправлять нечего. */
  function apply(key, derive, reason = "adjust") {
    if (held === null || held.key !== key) return false;
    const result = derive(held.snapshot);
    if (!result) return false;
    generation += 1;
    held = {
      ...held,
      snapshot: result.snapshot,
      dirty: held.dirty || !result.exact,
    };
    if (!result.exact) armQuiet();
    scheduleSave();
    changed(reason);
    return true;
  }

  /** Кэш переехал: опись остаётся показанной (с пометкой), а новый обход стартует сразу. */
  function rekey(newKey, derive = null) {
    if (held === null) return false;
    const result = derive ? derive(held.snapshot) : { snapshot: held.snapshot };
    generation += 1;
    held = {
      key: newKey,
      takenAt: held.takenAt,
      snapshot: result.snapshot,
      dirty: true,
    };
    scheduleSave();
    changed("moved");
    return true;
  }

  const sleeper = (ms) => {
    let handle;
    const promise = new Promise((resolve) => {
      handle = setTimeout(resolve, ms);
    });
    return { promise, cancel: () => clearTimeout(handle) };
  };

  /**
   * Опись под этим ключом: есть — сразу. Нет — начинается обход и ответ ждёт его не дольше `waitMs`
   * (`Infinity` — до конца). Не дождались — `known: false`, а не нули.
   */
  async function ensure(key, { waitMs = 0, reason = "need" } = {}) {
    for (let tries = 0; tries < 2 && !read(key).known; tries += 1) {
      const job = refresh(reason).catch(noop);
      if (!(waitMs > 0)) break;
      if (waitMs === Infinity) {
        await job;
        continue;
      }
      const wait = sleeper(waitMs);
      await Promise.race([job, wait.promise]);
      wait.cancel();
      break;
    }
    return read(key);
  }

  // ---- расписание ----

  function tick(reason) {
    if (flight !== null) return;
    if (busy()) {
      first = timer(() => tick(reason), plan.busyRetryMs);
      return;
    }
    refresh(reason).catch(noop);
  }

  /** Запуск приложения: обход через `startupDelayMs` (без прошлой описи — почти сразу) и дальше раз в `fullEveryMs`. */
  function start() {
    stop();
    const young =
      held !== null && !held.dirty && now() - held.takenAt < plan.freshForMs;
    if (!young)
      first = timer(
        () => tick("startup"),
        held === null ? plan.firstCountDelayMs : plan.startupDelayMs,
      );
    periodic = setInterval(() => tick("periodic"), plan.fullEveryMs);
    periodic.unref?.();
  }

  function stop() {
    for (const handle of [quiet, first, saver])
      if (handle !== null) clearTimeout(handle);
    quiet = first = saver = null;
    if (periodic !== null) clearInterval(periodic);
    periodic = null;
  }

  return {
    read,
    ensure,
    refresh,
    recount,
    markDirty,
    apply,
    rekey,
    start,
    stop,
    flush,
    /** Кончился ли идущий обход (проверки). */
    idle: () =>
      flight === null ? Promise.resolve() : flight.promise.then(noop, noop),
    counting: () => flight !== null,
  };
}
