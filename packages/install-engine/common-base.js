/*
 * Файл игры, которого нет в update.rpf, но который игра читает из common.rpf (15.12.2026, разбор
 * `docs/beta/incident-2026-12-15-common-entry-absent.md`).
 *
 * `common:/data/X` игра берёт из `common.rpf`; запись `common/data/X` в update.rpf её перекрывает. У штатной игры часть таких файлов лежит в обоих
 * архивах, а у переделанной сборки лишнее из update.rpf бывает убрано — игра при этом работает, читая common.rpf. Пакет каталога просит `replace`,
 * и проверка перед установкой отказывала «В архивах игры нет файла bloodfx.dat», хотя файл в игре есть.
 *
 * Правило одно на план (`plan-install.js`), сборку (`resource-composition.js`) и очистку основы (`direct-base-cleanup.js`): записи нет в основе
 * update.rpf, но она есть в common.rpf этой же игры — слой кладёт её новой (`upsert`), а сборщики слоёв-правок берут текст-основу из common.rpf.
 * Решает проверка архивов, а не список имён: нет файла и в common.rpf — всё по-прежнему, отказ остаётся. Снятие мода убирает запись (в основе её нет),
 * и игра снова читает common.rpf.
 *
 * Проверка — инструментом основы `entryProbe` (`direct-base-cleanup.js`), который приложение регистрирует при запуске; без него правило молчит.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { ensureStoredFile } from "./chunk-store.js";
import { traceNote } from "./install-trace.js";

export const COMMON_ARCHIVE = "common.rpf";

const UPDATE_ARCHIVE = "update/update.rpf";
const COMMON_FOLDER = "common/";
/* Реестр пакетов движок собирает сам поверх файла update.rpf: сюда он не приходит. */
const COMPOSED_REGISTRY = "common/data/dlclist.xml";
/* Запись внутри вложенного архива: новый вложенный архив с одним файлом перекрыл бы в игре весь архив common.rpf. */
const INSIDE_NESTED = /\.rpf(?:\/|$)/;

const canonical = (entry) => String(entry ?? "").replaceAll("\\", "/").replace(/^\/+/, "").toLowerCase();

/** Путь той же записи внутри common.rpf (`data/effects/bloodfx.dat`) или `null`: запись не из `common/` update.rpf. */
export function commonEntryOf(archiveTarget, entry) {
  if (canonical(archiveTarget) !== UPDATE_ARCHIVE) return null;
  const name = canonical(entry);
  if (!name.startsWith(COMMON_FOLDER) || name === COMPOSED_REGISTRY || INSIDE_NESTED.test(name)) return null;
  return name.slice(COMMON_FOLDER.length) || null;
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
 * Записи, которых нет в основе update.rpf, а в common.rpf игры они есть.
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
  const wanted = new Map();
  for (const entry of entries || []) if (commonEntryOf(archiveTarget, entry)) wanted.set(entry, canonical(entry));
  if (!wanted.size || !baseArchive || !gameRoot || typeof tools?.entryProbe !== "function") return found;
  const commonArchive = path.join(gameRoot, COMMON_ARCHIVE);
  const common = await fs.stat(commonArchive).catch(() => null);
  if (!common?.isFile()) return found;
  const request = { entryProbe: tools.entryProbe, edition, gameRoot, signal };
  try {
    if (!(await ensureStoredFile(baseArchive, { signal }))) return found;
    const inBase = await presentIn({ ...request, archivePath: baseArchive, archiveTarget, entries: [...new Set(wanted.values())] });
    for (const entry of carried) inBase.delete(canonical(entry));
    const absent = [...new Set(wanted.values())].filter((entry) => !inBase.has(entry));
    if (!absent.length) return found;
    const inner = (entry) => entry.slice(COMMON_FOLDER.length);
    const inCommon = await presentIn({ ...request, archivePath: commonArchive, archiveTarget: COMMON_ARCHIVE, entries: absent.map(inner) });
    for (const [entry, name] of wanted)
      if (!inBase.has(name) && inCommon.has(inner(name))) found.set(entry, { archivePath: commonArchive, archiveTarget: COMMON_ARCHIVE, entry: inner(name) });
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") throw error;
    /* Проверить не вышло — правило не применяется, отказ (если он будет) остаётся прежним. */
    traceNote("common.rpf не сверен", String(error?.message || error).slice(0, 200));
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
  const records = Object.entries(archive?.entries || {}).filter(([entry, record]) => commonEntryOf(archiveTarget, entry) && asksBase(record?.layers?.at(-1)));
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
  if (found.size) traceNote("основа из common.rpf", [...found.keys()].sort().join(", "));
  return found;
}
