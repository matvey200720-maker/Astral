/*
 * Остаток после «Вернуть GTA V без модов» (решение ведущей 04.12.2026). Копия «до Astral» бывает заражена записями самого Astral; лечение
 * (`pristine-astral.js`) снимает только доказанное. То, чего доказать нечем — плитки карты прежних версий, контейнер радара, фильм острова,
 * кадры погоды старой работы, — остаётся в игре: «свой хвост» по точкам не доказуем (шаги движка не хранят список записей). Молча такое не
 * снимается, но и молчать о нём нельзя: после возврата считается, сколько записей по путям, куда пишут функции Astral (реестр целей записи
 * `astral-write-targets.js`: карта, мини-карта, небо и погода, прицел, оружейные meta, эффекты…), всё ещё не такие, как в защищённой копии
 * игры, и окно говорит об этом одной строкой с группами.
 *
 * Считается только у заражённой копии (лечение что-то сняло или записи Astral в ней известны): чужой мод карты у обычного человека — не повод.
 * Защищённой копии нет или она снята до последнего обновления игры — остаток «не проверен» (`unchecked`), так и говорится. Сбой чтения
 * возврат не обрывает: возврат уже сделан, остаток тогда тоже «не проверен».
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ensureStoredFile, storedFileSize } from "./chunk-store.js";
import { ASTRAL_AUDIT_FORMAT } from "./pristine-baseline.js";
import {
  DIRECT_BASE_TARGET,
  PROTECTED_UPDATE_COPY,
  archiveReader,
  resolveBaseTools,
  takenAfterGameUpdate,
} from "./direct-base-cleanup.js";
import {
  WORLD_MAP_FILE_ENTRIES,
  WORLD_MAP_SEARCH_PREFIXES,
} from "./world-map-manifest-trust.js";

const lowerEntry = (entry) =>
  String(entry || "")
    .replaceAll("\\", "/")
    .toLowerCase();
/* Сам вложенный архив не считается: считаются записи в нём. */
const isContainer = (entry) => entry.endsWith(".rpf");

/**
 * Заражена ли копия, к которой вернули игру: лечение её меняло (сейчас или прежде — `healedFrom`), снять нечем, или записи Astral в ней
 * известны (`carried`), а проверки ещё не было. Проверенная чистая копия (`astralAudit` без `healedFrom`) не заражена.
 */
export function restoreCopyWasInfected({ copy, astral = null } = {}) {
  if (astral && ["healed", "unhealable"].includes(astral.status)) return true;
  if (copy?.healedFrom) return true;
  return (
    Array.isArray(copy?.carried) &&
    copy.carried.length > 0 &&
    copy.astralAudit !== ASTRAL_AUDIT_FORMAT
  );
}

const unchecked = (reason) => ({ status: "unchecked", reason });

/**
 * Записи по путям функций Astral (`astralWriteGroup`) в живом update.rpf, которые не такие, как в защищённой копии игры.
 *
 * @returns {Promise<{ status: "checked", count: number, groups: Record<string, number>, entries: string[] }
 *   | { status: "unchecked", reason: string }>}
 */
export async function restoreResidual({
  target,
  paths,
  targetKey,
  archivePath = path.join(target.gameRoot, ...DIRECT_BASE_TARGET.split("/")),
  baseTools = {},
  signal = null,
}) {
  const tools = resolveBaseTools(baseTools);
  if (!tools || typeof tools.entrySearch !== "function")
    return unchecked("no-helper");
  const protectedCopy = path.join(
    paths.bases,
    targetKey,
    PROTECTED_UPDATE_COPY,
  );
  if ((await storedFileSize(protectedCopy).catch(() => null)) === null)
    return unchecked("no-stock");
  if (!(await takenAfterGameUpdate(protectedCopy, target.gameRoot)))
    return unchecked("stale-stock");
  const work = path.join(
    paths.bases,
    targetKey,
    "update-rebases",
    `.residual-${randomUUID()}`,
  );
  try {
    /* Защищённая копия часто лежит кусками (`stored-copies.js`): поиск помощника читает файл, его сначала собирают. */
    if (!(await ensureStoredFile(protectedCopy, { signal })))
      return unchecked("unreadable");
    await fs.mkdir(work, { recursive: true });
    /* Реестр целей записи нужен только здесь: грузится по вызову, не на старте главного процесса (`tests/main-startup-imports.test.js`). */
    const { ASTRAL_WRITE_ENTRIES, ASTRAL_WRITE_SEARCH, astralWriteGroup } =
      await import("./astral-write-targets.js");
    const names = new Set(
      [...WORLD_MAP_FILE_ENTRIES, ...ASTRAL_WRITE_ENTRIES].map(lowerEntry),
    );
    /* Поиск помощника — по подстроке пути, ~0,15 с на запрос; записей по образцам ~2100 на архив, чтение ~4 с (замер 04.12.2026). */
    const queries = [
      ...new Set([...WORLD_MAP_SEARCH_PREFIXES, ...ASTRAL_WRITE_SEARCH]),
    ];
    for (const archive of [archivePath, protectedCopy])
      for (const query of queries) {
        const found = await tools.entrySearch({
          archivePath: archive,
          query,
          archiveTarget: DIRECT_BASE_TARGET,
          edition: target.edition,
          gameRoot: target.gameRoot,
          signal,
        });
        if (found?.truncated) return unchecked("too-many");
        for (const entry of found || []) {
          const key = lowerEntry(entry);
          if (!isContainer(key) && astralWriteGroup(key)) names.add(key);
        }
      }
    const wanted = [...names].sort();
    const live = archiveReader({ tools, archivePath, target, work, signal });
    const stock = archiveReader({
      tools,
      archivePath: protectedCopy,
      target,
      work,
      signal,
    });
    const inLive = await live.has(wanted);
    const inStock = await stock.has(wanted);
    const both = wanted.filter(
      (entry) => inLive.has(entry) && inStock.has(entry),
    );
    const ours = await live.read(both);
    const theirs = await stock.read(both);
    const entries = wanted.filter((entry) =>
      inLive.has(entry) !== inStock.has(entry)
        ? true
        : inLive.has(entry) &&
          ours.get(entry)?.sha256 !== theirs.get(entry)?.sha256,
    );
    const groups = {};
    for (const entry of entries) {
      const group = astralWriteGroup(entry);
      groups[group] = (groups[group] || 0) + 1;
    }
    return { status: "checked", count: entries.length, groups, entries };
  } catch (error) {
    if (!signal?.aborted)
      console.warn(
        `[astral-engine] Остаток после возврата не проверен: ${error?.message || error}`,
      );
    return unchecked("unreadable");
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}
