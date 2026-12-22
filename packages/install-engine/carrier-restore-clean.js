/*
 * «Вернуть игру» и носитель `update2.rpf`: копия возврата без записей Astral (тикет 8, журнал игрока 21.12.2026, Astral 1.0.45).
 *
 * Основа носителя — копия живого файла: в момент первой записи (`ensureArchiveResource`) или «как есть» после потери копии (`ensureBaseFile`). Если
 * наши контейнеры `x64/astral/<имя>.rpf` лежали в носителе раньше записи движка (прежняя установка, состояние старше файлов игры), они ушли в основу и
 * в `original`. Очистка основы от `x64/astral` у движка есть для `update.rpf` (`cleanDirectUpdateBase`, `pristine-astral.js`); сирот носителя снимала
 * лишь сборка носителя (`carrier-orphans.js`), то есть следующая установка в update2. «Вернуть игру» сборки не делает: копирует основу целиком, поэтому
 * у игрока после возврата update2.rpf остался в 2 478 985 216 Б (штатный — 503 742 464) с контейнером `astral_maps.rpf`, а игра считалась «без модов».
 * Второй возврат (21:23) считал носитель «уже до Astral» (`reset-plan.js`: живой отпечаток равен копии) и не копировал его вовсе.
 *
 * Копия возврата носителя сверяется по оглавлению: файлы под `x64/astral/` в ней — лишние (в штатной игре их нет, и состояние при возврате пустеет).
 * Что кладётся вместо неё, по порядку:
 *   1. ШТАТНЫЙ файл из папки, с которой сделана вторая папка (метка `astral-linked-copy.json`, `linked-copy.js`): та же сборка игры (`GTA5.exe` бит в бит),
 *      в оглавлении ни одной записи `x64/astral/`. Папка-источник только читается; файл копируется в кэш под защищённое имя, и записи основ носителя
 *      (`base`, `compositionBase`, `original`, `clean`) перепоказываются на него — следующая установка начинает с чистой основы, а прежняя заражённая копия
 *      из кэша уходит (`retireBaselineFiles`).
 *   2. Нет такой папки, она другой сборки или сама не чиста — копия без файлов `x64/astral/`: теми же поиском и операциями удаления, что и в сборке носителя.
 *      Сам вложенный контейнер помощник удалить не умеет (`ENGINE_DELETES_CONTAINERS`): он остаётся пустым и без регистрации.
 * Нечего снимать, поиска нет или ничего не вышло — копия возврата остаётся прежней (возврат — запасной выход и не должен отказывать из-за очистки), причина
 * идёт в журнал.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  ROOT,
  entryKey,
  isRootCarrierTarget,
  listOwnFiles,
  orphanContainers,
} from "./carrier-orphans.js";
import { resolveBaseTools } from "./direct-base-cleanup.js";
import { fingerprintSha256 } from "./file-fingerprint.js";
import { isSelfLinkedCopy, readLinkedCopy } from "./linked-copy.js";
import { resolveInside } from "./manifest.js";
import { noteReconcile } from "./reconcile-report.js";
import { packedManifestPath } from "./chunk-store.js";
import { copyBaseline } from "./storage-state.js";
import { throwIfAborted } from "./runtime-guard.js";

/**
 * Всё, что лежит в архиве под `x64/astral/` (и сами вложенные контейнеры), без состояния и без пометок на основе: для «чистый ли это файл игры».
 * В отличие от `markCarrierOrphans` сбой поиска не прячется за пустым ответом, а бросается: «не прочиталось» не должно выглядеть как «чисто».
 *
 * @returns {Promise<{ entries: string[], truncated: string[] }>} `truncated` — ответы, усечённые пределом помощника (список неполон)
 */
async function listCarrierEntries({
  archiveTarget,
  archivePath,
  gameRoot = null,
  edition = null,
  baseTools = {},
  signal = null,
}) {
  const tools = resolveBaseTools(baseTools);
  if (typeof tools?.entrySearch !== "function")
    throw new Error("поиск по оглавлению архива недоступен");
  throwIfAborted(signal);
  const listed = await listOwnFiles(tools.entrySearch, {
    archivePath,
    archiveTarget,
    edition,
    gameRoot,
    signal,
  });
  return {
    entries: listed.entries
      .map(entryKey)
      .filter((entry) => entry.startsWith(ROOT)),
    truncated: listed.truncated,
  };
}

const CLEAN_DIRECTORY = "restore-clean";
const MOD_ID = "@carried-removal";
const EXECUTABLES = Object.freeze(["GTA5.exe", "GTA5_Enhanced.exe"]);
const exists = (file) =>
  fs.access(file).then(
    () => true,
    () => false,
  );

/* Та же сборка игры: исполняемый файл второй папки (настоящая копия) и источника — бит в бит. Нет пары файлов — «нет». */
async function sameBuild(gameRoot, sourceRoot, signal) {
  for (const name of EXECUTABLES) {
    const left = path.join(gameRoot, name);
    const right = path.join(sourceRoot, name);
    const [a, b] = await Promise.all([
      fs.stat(left).catch(() => null),
      fs.stat(right).catch(() => null),
    ]);
    if (!a?.isFile() || !b?.isFile()) continue;
    throwIfAborted(signal);
    if (a.size !== b.size) return false;
    return (await fingerprintSha256(left)) === (await fingerprintSha256(right));
  }
  return false;
}

/**
 * Штатный файл носителя из папки, с которой сделана вторая папка игры (только чтение). `null` — такого файла нет или ему нельзя верить: нет метки второй
 * папки, метка указывает на саму папку, файла нет, это ссылка, сборка игры другая (`GTA5.exe` отличается), оглавление не прочиталось, усечено или несёт
 * записи `x64/astral/`.
 *
 * @returns {Promise<null | { path: string, size: number, root: string }>}
 */
export async function findStockCarrierSource({
  gameRoot,
  relativePath,
  edition = null,
  baseTools = {},
  signal = null,
}) {
  if (!gameRoot || !isRootCarrierTarget(relativePath)) return null;
  const marker = await readLinkedCopy(gameRoot);
  if (!marker?.source || isSelfLinkedCopy(gameRoot, marker)) return null;
  const root = path.resolve(String(marker.source));
  let file;
  try {
    file = resolveInside(root, relativePath);
  } catch {
    return null;
  }
  const stat = await fs.lstat(file).catch(() => null);
  if (!stat?.isFile() || stat.isSymbolicLink() || stat.size < 16) return null;
  if (!(await sameBuild(path.resolve(gameRoot), root, signal))) return null;
  const listed = await listCarrierEntries({
    archiveTarget: relativePath,
    archivePath: file,
    gameRoot,
    edition,
    baseTools,
    signal,
  });
  if (listed.truncated.length || listed.entries.length) return null;
  return { path: file, size: stat.size, root };
}

/* Файл — в кэш основ под своим отпечатком: `restore-clean/<sha256>.rpf`. Временный файл рядом, потом rename; тот же отпечаток уже лежит — берётся он. */
async function intoCache({ from, paths, targetKey, signal }) {
  const directory = path.join(paths.bases, targetKey, CLEAN_DIRECTORY);
  await fs.mkdir(directory, { recursive: true });
  const stage = path.join(directory, `.astral-${randomUUID()}.stage`);
  try {
    throwIfAborted(signal);
    await fs.copyFile(from, stage, fs.constants.COPYFILE_EXCL);
    const sha256 = await fingerprintSha256(stage);
    const output = path.join(directory, `${sha256}.rpf`);
    if (await exists(output)) await fs.rm(stage, { force: true });
    else await fs.rename(stage, output);
    return { sourcePath: output, sha256 };
  } catch (error) {
    await fs.rm(stage, { force: true }).catch(() => {});
    throw error;
  }
}

/**
 * @param {object} options
 * @param {string} options.relativePath архив игры (`update/update2.rpf`)
 * @param {{ sourcePath: string, sha256?: string }} options.source копия возврата, как её назвал `resolveBaselineSource`
 * @param {object} [options.target] цель движка: в неё пишется строка «Что Astral исправил сам»
 * @returns {Promise<null | { sourcePath: string, sha256: string, removed: string[], containers: string[], via: "stock-source" | "cleaned" }>} `null` — копия чистая,
 *   чистить нечем или не вышло
 */
export async function cleanCarrierRestoreCopy({
  relativePath,
  source,
  paths,
  targetKey,
  target = null,
  edition = null,
  gameRoot = null,
  baseTools = {},
  signal = null,
  log = (message) => console.warn(message),
}) {
  if (!isRootCarrierTarget(relativePath) || !source?.sourcePath) return null;
  const tools = resolveBaseTools(baseTools);
  if (typeof tools?.entrySearch !== "function") return null;
  try {
    /* Записей состояния нет (при возврате оно пустеет): своего в копии нет ничего, любой файл под `x64/astral/` — лишний.
       Сбой поиска бросается (в отличие от `markCarrierOrphans`): «не прочиталось» не должно выглядеть как «чисто». */
    const listed = await listCarrierEntries({
      archiveTarget: relativePath,
      archivePath: source.sourcePath,
      gameRoot,
      edition,
      baseTools,
      signal,
    });
    const orphans = listed.entries
      .filter((entry) => !entry.endsWith(".rpf"))
      .sort();
    /* Есть ли в копии хоть что-то от Astral, считая пустые оболочки контейнеров: штатный файл заменяет и их. */
    if (!listed.entries.length) return null;
    const containers = orphanContainers(orphans);
    const noted = () => {
      if (target)
        noteReconcile(target, {
          kind: "astral-traces-removed",
          archive: relativePath,
          containers,
          dlcs: [],
        });
    };
    /* 1. Штатный файл из папки-источника. Любой отказ здесь — не конец: ниже очистка. */
    try {
      const stock = await findStockCarrierSource({
        gameRoot,
        relativePath,
        edition,
        baseTools,
        signal,
      });
      if (stock) {
        const placed = await intoCache({
          from: stock.path,
          paths,
          targetKey,
          signal,
        });
        noted();
        log(
          `[astral-engine] Копия возврата ${relativePath} несла ${orphans.length} файлов Astral (${containers.join(", ") || "без контейнера"}): вместо неё положен штатный ${path.basename(stock.path)} из папки, с которой сделана вторая папка.`,
        );
        return {
          ...placed,
          removed: orphans,
          containers,
          via: "stock-source",
        };
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      log(
        `[astral-engine] Штатный ${relativePath} из папки-источника не взят: ${error?.message || error}. Копия возврата очищается по оглавлению.`,
      );
    }
    /* 2. Копия без файлов `x64/astral/`. Одни оболочки без файлов — снимать нечего, штатного файла нет. */
    if (!orphans.length) return null;
    const directory = path.join(paths.bases, targetKey, CLEAN_DIRECTORY);
    await fs.mkdir(directory, { recursive: true });
    const stage = path.join(directory, `.astral-${randomUUID()}.stage`);
    try {
      await tools.rpfComposer({
        baseArchive: source.sourcePath,
        outputArchive: stage,
        archiveTarget: relativePath,
        edition,
        gameRoot,
        operations: orphans.map((entry) => ({
          entry,
          action: "delete",
          allowDelete: true,
          allowMissing: true,
          modId: MOD_ID,
        })),
        allowDeletes: true,
        signal,
      });
      const stat = await fs.lstat(stage);
      if (!stat.isFile() || stat.size < 16)
        throw new Error(`помощник создал некорректный архив: ${relativePath}`);
      const sha256 = await fingerprintSha256(stage);
      const output = path.join(directory, `${sha256}.rpf`);
      if (await exists(output)) await fs.rm(stage, { force: true });
      else await fs.rename(stage, output);
      noted();
      return {
        sourcePath: output,
        sha256,
        removed: orphans,
        containers,
        via: "cleaned",
      };
    } catch (error) {
      await fs.rm(stage, { force: true }).catch(() => {});
      throw error;
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    log(
      `[astral-engine] Копию возврата ${relativePath} от записей Astral не очистили, возврат идёт с прежней: ${error?.message || error}`,
    );
    return null;
  }
}

/**
 * Основы носителя — на чистую копию: те же поля и та же форма, что у первой записи (`ensureArchiveResource`). `pristine`, если он был, — тоже: возврат
 * берёт его раньше `original` (`originalRestoreBaseline`). Возвращает пути прежних копий (для `retireBaselineFiles` после подмены).
 */
export function rebaseCarrierResource(resource, copy) {
  const old = [
    resource.base,
    resource.compositionBase,
    resource.original,
    resource.clean,
    resource.pristine,
  ]
    .map((item) => item?.path)
    .filter(Boolean);
  const base = {
    exists: true,
    path: copy.sourcePath,
    sha256: copy.sha256,
    verified: true,
  };
  resource.base = base;
  resource.compositionBase = { ...base };
  resource.original = copyBaseline(base);
  resource.clean = { ...copyBaseline(base), verified: false };
  if (resource.pristine?.exists) resource.pristine = copyBaseline(base);
  return [...new Set(old)];
}

/* Копия возврата носителя без записей Astral: основа в состоянии уже чистая (прежние пути — в `retired`), ответ — новая копия. */
export async function restoreCarrierSource({ resource, retired, ...input }) {
  const cleaned = await cleanCarrierRestoreCopy(input);
  if (!cleaned) return null;
  retired.push(...rebaseCarrierResource(resource, cleaned));
  return { sourcePath: cleaned.sourcePath, sha256: cleaned.sha256 };
}

/* Пути копий основ, на которые ещё ссылается состояние. */
function referencedBasePaths(state) {
  const used = new Set();
  for (const target of Object.values(state?.targets || {}))
    for (const resource of Object.values(target?.resources || {}))
      for (const field of [
        "base",
        "compositionBase",
        "original",
        "clean",
        "pristine",
      ])
        if (resource?.[field]?.path)
          used.add(path.resolve(resource[field].path).toLowerCase());
  return used;
}

/**
 * Прежние заражённые копии основ уходят из кэша после подмены: имя `*.original.rpf` под уборку кэша не подходит (`cache-housekeeping.js`), и копия в 2,4 ГБ
 * жила бы вечно. Только то, что лежит в кэше основ и больше ни на что не указывает; сбой удаления — не ошибка.
 */
export async function retireBaselineFiles({ state, oldPaths, paths }) {
  const used = referencedBasePaths(state);
  const root = path.resolve(paths.bases).toLowerCase();
  const gone = [];
  for (const old of oldPaths || []) {
    const full = path.resolve(old);
    const key = full.toLowerCase();
    if (used.has(key) || !key.startsWith(`${root}${path.sep}`.toLowerCase()))
      continue;
    await fs.rm(full, { force: true }).catch(() => {});
    await fs.rm(packedManifestPath(full), { force: true }).catch(() => {});
    gone.push(full);
  }
  return gone;
}
