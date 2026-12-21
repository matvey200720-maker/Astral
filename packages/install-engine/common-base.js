/*
 * Файл игры, которого нет в update.rpf, но который игра читает из штатного архива под ним: `common.rpf` или `x64a.rpf` (15.12.2026, разбор
 * `docs/beta/incident-2026-12-15-common-entry-absent.md`; 20.12.2026 — `x64a.rpf`, `docs/beta/incident-2026-12-20-skydome-x64a-absent.md`).
 *
 * `common:/data/X` игра берёт из `common.rpf`; запись `common/data/X` в update.rpf её перекрывает. У штатной игры часть таких файлов лежит в обоих
 * архивах, а у переделанной сборки лишнее из update.rpf бывает убрано — игра при этом работает, читая common.rpf. Пакет каталога просит `replace`,
 * и проверка перед установкой отказывала «В архивах игры нет файла bloodfx.dat», хотя файл в игре есть.
 *
 * То же с текстурами и моделями: `x64a:/textures/skydome.ytd` лежит в `x64a.rpf`, а запись корня `x64/textures/skydome.ytd` в update.rpf его перекрывает
 * (`sky-moon-body.js` кладёт её сам, `Import`, «пурпурная ночь» проверена в сюжете 20.11.2026). В ЧИСТОМ update.rpf такой записи нет, и `replace` графических
 * паков (urban-blues, project-v, network-horizon) на чистой игре отказывал «RPF preflight failed: x64/textures/skydome.ytd» (журнал игрока 20.12.2026, Epic,
 * 1.0.3889). Раньше пак вставал только там, где кто-то уже положил запись в update.rpf.
 *
 * Правило одно на план (`plan-install.js`), сборку (`resource-composition.js`) и очистку основы (`direct-base-cleanup.js`): записи нет в основе
 * update.rpf, но она есть в штатном архиве этой же игры — слой кладёт её новой (`upsert`), а сборщики слоёв-правок берут текст-основу оттуда.
 * Решает проверка архивов, а не список имён: нет файла и в штатном архиве — всё по-прежнему, отказ остаётся. Снятие мода убирает запись (в основе её нет),
 * и игра снова читает штатный архив.
 *
 * Проверка — инструментом основы `entryProbe` (`direct-base-cleanup.js`), который приложение регистрирует при запуске; без него правило молчит.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { ensureStoredFile } from "./chunk-store.js";
import { traceNote } from "./install-trace.js";

export const COMMON_ARCHIVE = "common.rpf";
export const X64A_ARCHIVE = "x64a.rpf";

const UPDATE_ARCHIVE = "update/update.rpf";
/* Реестр пакетов движок собирает сам поверх файла update.rpf: сюда он не приходит. */
const COMPOSED_REGISTRY = "common/data/dlclist.xml";
/* Запись внутри вложенного архива: новый вложенный архив с одним файлом перекрыл бы в игре весь архив штатного. */
const INSIDE_NESTED = /\.rpf(?:\/|$)/;

/*
 * Папки update.rpf, которые перекрывают штатный архив: папка → архив игры и сколько отрезать от пути записи, чтобы получить путь в нём.
 * `x64/textures/…` ↔ `x64a:/textures/…` (так же `combat-decals.js`: `update:/x64/textures/fxdecal.ytd` ↔ `x64a:/textures/fxdecal.ytd`); модели — там же.
 * Остальное под `x64/` (уровни, звук, анимации) лежит в других архивах — их не трогаем, пока не доказано.
 */
const STOCK_FOLDERS = Object.freeze([
  Object.freeze({ folder: "common/", archive: COMMON_ARCHIVE, strip: "common/".length }),
  Object.freeze({ folder: "x64/textures/", archive: X64A_ARCHIVE, strip: "x64/".length }),
  Object.freeze({ folder: "x64/models/", archive: X64A_ARCHIVE, strip: "x64/".length }),
]);

const canonical = (entry) => String(entry ?? "").replaceAll("\\", "/").replace(/^\/+/, "").toLowerCase();

/**
 * Где та же запись у штатного архива: `{ archive: "x64a.rpf", entry: "textures/skydome.ytd" }` или `null` — запись не из перекрывающей папки update.rpf.
 *
 * @param {string} archiveTarget цель пакета (правило — только для `update/update.rpf`)
 * @param {string} entry запись update.rpf (`x64/textures/skydome.ytd`)
 */
export function stockEntryOf(archiveTarget, entry) {
  if (canonical(archiveTarget) !== UPDATE_ARCHIVE) return null;
  const name = canonical(entry);
  if (name === COMPOSED_REGISTRY || INSIDE_NESTED.test(name)) return null;
  const rule = STOCK_FOLDERS.find((item) => name.startsWith(item.folder));
  const inner = rule ? name.slice(rule.strip) : "";
  return rule && inner && !inner.endsWith("/") ? { archive: rule.archive, entry: inner } : null;
}

/** Путь той же записи внутри common.rpf (`data/effects/bloodfx.dat`) или `null`: запись не из `common/` update.rpf. */
export function commonEntryOf(archiveTarget, entry) {
  const where = stockEntryOf(archiveTarget, entry);
  return where?.archive === COMMON_ARCHIVE ? where.entry : null;
}

/*
 * Ответы проверки по архиву, пока файл тот же (путь, размер, время): одну основу за установку спрашивают план и сборка, а каждый вопрос — открытие
 * двухгигабайтного архива. Помнятся последние несколько архивов.
 */
const MEMO_LIMIT = 8;
const answers = new Map();

async function memoOf(file) {
  const stat = await fs.stat(file);
  const key = `${path.resolve(file).toLowerCase()}|${stat.size}|${stat.mtimeMs}`;
  const known = answers.get(key) || new Map();
  answers.delete(key);
  answers.set(key, known);
  while (answers.size > MEMO_LIMIT) answers.delete(answers.keys().next().value);
  return known;
}

/** Какие из записей лежат в архиве: множество строчных путей. */
async function presentIn({ archivePath, archiveTarget, entries, entryProbe, edition, gameRoot, signal }) {
  const known = await memoOf(archivePath);
  const unknown = entries.filter((entry) => !known.has(entry));
  if (unknown.length) {
    const found = new Set([...(await entryProbe({ archivePath, entries: unknown, archiveTarget, edition, gameRoot, signal }))].map(canonical));
    for (const entry of unknown) known.set(entry, found.has(entry));
  }
  return new Set(entries.filter((entry) => known.get(entry)));
}

/**
 * Записи, которых нет в основе update.rpf, а в штатном архиве игры (`common.rpf`, `x64a.rpf`) они есть.
 *
 * @param {object} options
 * @param {string} options.archiveTarget цель пакета (правило — только для `update/update.rpf`)
 * @param {string} options.baseArchive архив-основа, с которой сверяется пакет
 * @param {string[]} options.entries записи под вопросом
 * @param {Iterable<string>} [options.carried] записи, которые основа несёт от прежней установки движка: в игре их не было
 * @param {string} options.gameRoot папка игры
 * @param {{ entryProbe?: Function } | null} options.tools инструменты основы (`resolveBaseTools`)
 * @returns {Promise<Map<string, { archivePath: string, archiveTarget: string, entry: string }>>} запись (как передана) → откуда брать её текст-основу;
 *   пусто — правило ни к чему не подошло или проверить нечем (тогда всё идёт, как без него)
 */
export async function commonBaseEntries({ archiveTarget, baseArchive, entries, carried = [], gameRoot, edition = null, tools = null, signal = null }) {
  const found = new Map();
  /* запись (как передана) → строчный путь в update.rpf и штатный архив, где игра её читает. */
  const wanted = new Map();
  for (const entry of entries || []) {
    const where = stockEntryOf(archiveTarget, entry);
    if (where) wanted.set(entry, { name: canonical(entry), ...where });
  }
  if (!wanted.size || !baseArchive || !gameRoot || typeof tools?.entryProbe !== "function") return found;
  /* Штатный архив есть в папке игры — иначе спрашивать не у кого (у части папок `x64a.rpf` нет вовсе). */
  const archives = new Map();
  for (const archive of new Set([...wanted.values()].map((item) => item.archive))) {
    const archivePath = path.join(gameRoot, archive);
    const stat = await fs.stat(archivePath).catch(() => null);
    if (stat?.isFile()) archives.set(archive, archivePath);
  }
  for (const [entry, item] of wanted) if (!archives.has(item.archive)) wanted.delete(entry);
  if (!wanted.size) return found;
  const request = { entryProbe: tools.entryProbe, edition, gameRoot, signal };
  try {
    if (!(await ensureStoredFile(baseArchive, { signal }))) return found;
    const inBase = await presentIn({ ...request, archivePath: baseArchive, archiveTarget, entries: [...new Set([...wanted.values()].map((item) => item.name))] });
    for (const entry of carried) inBase.delete(canonical(entry));
    const absent = [...wanted].filter(([, item]) => !inBase.has(item.name));
    for (const [archive, archivePath] of archives) {
      const here = absent.filter(([, item]) => item.archive === archive);
      if (!here.length) continue;
      const inStock = await presentIn({ ...request, archivePath, archiveTarget: archive, entries: [...new Set(here.map(([, item]) => item.entry))] });
      for (const [entry, item] of here) if (inStock.has(item.entry)) found.set(entry, { archivePath, archiveTarget: archive, entry: item.entry });
    }
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") throw error;
    /* Проверить не вышло — правило не применяется, отказ (если он будет) остаётся прежним. */
    traceNote("штатный архив не сверен", String(error?.message || error).slice(0, 200));
    return new Map();
  }
  return found;
}

/*
 * Записи архива состояния, о которых надо спросить: верхний слой кладёт файл целиком заменой (`replace`) или собирается поверх файла основы (`merge`).
 * Слой, который сам просит `upsert` или `import`, ложится и без файла в основе.
 */
const asksBase = (top) => Boolean(top) && top.action !== "delete" && (Boolean(top.merge) || (top.action || "replace") === "replace" || top.overCommon === true);

/**
 * То же для записей архива состояния: ответ `commonBaseEntries` и отметка на слоях.
 *
 * Слой над такой записью — добавление, а не замена: действие в состоянии становится `upsert`, а `overCommon` помнит, что в архиве игры записи не было.
 * По ним очистка основы (`direct-base-cleanup.js`) и перебазирование (`direct-update-rebase.js`) знают: прежнего вида у записи нет, со снятием мода она
 * уходит, а не «возвращается». Запись появилась в основе (проверка файлов вернула штатный архив) — отметка снимается.
 */
export async function settleCommonBase({ archive, archiveTarget, compositionBase, gameRoot, edition, tools, signal = null }) {
  const records = Object.entries(archive?.entries || {}).filter(([entry, record]) => stockEntryOf(archiveTarget, entry) && asksBase(record?.layers?.at(-1)));
  if (!records.length || !compositionBase?.path) return new Map();
  const found = await commonBaseEntries({
    archiveTarget,
    baseArchive: compositionBase.path,
    entries: records.map(([entry]) => entry),
    carried: compositionBase.carried || [],
    gameRoot,
    edition,
    tools,
    signal,
  });
  for (const [entry, record] of records)
    for (const layer of record.layers) {
      if (layer.action === "delete") continue;
      if (!found.has(entry)) {
        delete layer.overCommon;
        continue;
      }
      layer.overCommon = true;
      if ((layer.action || "replace") === "replace") layer.action = "upsert";
    }
  if (found.size) traceNote("основа из штатного архива", [...found.keys()].sort().join(", "));
  return found;
}
