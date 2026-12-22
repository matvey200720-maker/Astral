/*
 * Сверка папки игры с рабочей игрой (тикет 8, 21.12.2026).
 *
 * Игрок: «копия (Astral)» вылетает на GTA 5 RP через полторы минуты после захода, а рабочая игра той же сборки — нет. Размеры
 * `update.rpf` и `update2.rpf` у обеих одинаковые, моды сняты, и по журналу было не сказать, чем эти две папки различаются.
 * Теперь Astral сам сверяет вторую папку с игрой, которая работает, и пишет в журнал, что отличается: так игроку не надо
 * ничего собирать руками, а следующий разбор начинается с готового списка.
 *
 * Как сверяется файл (по порядку дешёвого к дорогому):
 *   1. тот же файл на диске (жёсткая ссылка: тот же том и номер) — одинаковы по определению, читать нечего;
 *   2. размеры разные — отличаются;
 *   3. размер одинаковый: содержимое читается и сверяется по sha256 только у файлов из `deepFiles` — то, что мог писать Astral
 *      (`update.rpf`, `update2.rpf`, архивы из состояния движка). Остальные игру не читают: совпавшие размер и время правки
 *      считаются «похожими» (`sameByStat`), разное время — «не сверены» (`unchecked`).
 *
 * Читать всю игру нельзя (ревью ведущей 22.12): у «полной копии» и у второй папки, сверяемой с чужой игрой, ссылок нет, и
 * чтение всего того же размера — это две игры, больше 200 ГБ. Поэтому кроме списка есть общий предел на сверку
 * (`readBudgetBytes`, 8 ГБ с обеих сторон; что не влезло — `unchecked` с причиной `budget`), и чтение прерывается,
 * когда `shouldStop` называет причину (запустили игру или клиент сервера): игре диск нужнее.
 *
 * Читает обе папки, ничего в них не пишет. Лишнего не трогает: следы Astral в корне (`.astral*`, метка второй папки,
 * недописанные файлы) в сверку не входят. Грузится по вызову.
 */
import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

import { LINKED_COPY_MARKER } from "./linked-copy.js";

const SKIP = [
  /^\.astral-/i,
  /^\.astral\//i,
  /\.astral-stage-/i,
  /\.astral-parked/i,
  /\.astral-slim\.(?:tmp|old)$/i,
];
/* Время правки у копии и оригинала расходится на секунды (файловые системы округляют по-разному). */
const MTIME_TOLERANCE_MS = 2000;

/** Сколько байт одна сверка читает с обоих дисков вместе; остальное — «не сверены» с причиной `budget`. */
export const DEEP_READ_BUDGET_BYTES = 8e9;
/* Как часто во время чтения спрашивать, не пора ли остановиться. */
const STOP_POLL_MS = 2000;

const relativeOf = (root, file) =>
  path.relative(root, file).split(path.sep).join("/");
const skipped = (relative) =>
  relative.toLowerCase() === LINKED_COPY_MARKER ||
  SKIP.some((rule) => rule.test(relative));

/** Все файлы папки: `Map<относительный путь в нижнем регистре, { relative, size, mtimeMs, dev, ino }>`. */
async function listTree(root, signal) {
  const found = new Map();
  async function walk(folder) {
    signal?.throwIfAborted?.();
    for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      const relative = relativeOf(root, full);
      if (skipped(relative) || entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) {
        const stat = await fs.stat(full, { bigint: true }).catch(() => null);
        if (stat)
          found.set(relative.toLowerCase(), {
            relative,
            size: Number(stat.size),
            mtimeMs: Number(stat.mtimeMs),
            dev: stat.dev,
            ino: stat.ino,
          });
      }
    }
  }
  await walk(root);
  return found;
}

const openStream = (file, signal) =>
  createReadStream(file, {
    highWaterMark: 4 * 1024 * 1024,
    ...(signal ? { signal } : {}),
  });

/* Спрашивает причину остановки не чаще раза в `intervalMs`; с `force` — всегда. Названная причина запоминается. */
function stopCheck(shouldStop, intervalMs) {
  let asked = 0;
  let reason = "";
  return async (force = false) => {
    if (reason || !shouldStop) return reason;
    const now = Date.now();
    if (!force && now - asked < intervalMs) return "";
    asked = now;
    reason = String((await shouldStop()) || "");
    return reason;
  };
}

/* sha256 файла по кускам; `null` — прочитано не до конца: сверку остановили. */
async function sha256Of(file, { openFile, signal, stopped, count }) {
  const hash = createHash("sha256");
  for await (const chunk of openFile(file, signal)) {
    count(chunk.length);
    hash.update(chunk);
    if (await stopped()) return null;
  }
  return hash.digest("hex");
}

const sameFileOnDisk = (a, b) =>
  a.dev === b.dev && a.ino === b.ino && a.ino !== 0n;

/**
 * Сверка `folder` (например, вторая папка) с `reference` (рабочая игра). `deepFiles` — относительные пути, содержимое которых
 * читают при равном размере, в порядке важности; пусто — не читать ничего. `readBudgetBytes` — предел чтения с обеих сторон
 * вместе. `shouldStop` — асинхронно называет причину остановки или пустую строку. `openFile` — чем читать файл (для проверок
 * подставной счётчик). Ответ:
 *   `files` — сколько файлов в `folder`; `linked` — тот же файл на диске, что и у рабочей игры; `sameByStat` — размер и время
 *   совпали (содержимое не читалось); `hashedSame` — прочитаны и совпали; `readBytes` — сколько прочитано; `differing` —
 *   отличаются (`reason`: `size` | `content`); `unchecked` — содержимое не проверено (`reason`: `time` — размер тот же, время
 *   другое; `budget` — не влезло в предел; `stopped` — не успели); `stopped` — причина остановки или пусто;
 *   `onlyInFolder` / `onlyInReference` — файл есть только с одной стороны.
 */
export async function compareGameFolders({
  folder,
  reference,
  deepFiles = [],
  readBudgetBytes = DEEP_READ_BUDGET_BYTES,
  shouldStop = null,
  stopPollMs = STOP_POLL_MS,
  openFile = openStream,
  signal = null,
  onProgress = null,
} = {}) {
  const started = Date.now();
  const stopped = stopCheck(shouldStop, stopPollMs);
  const report = {
    folder: path.resolve(folder),
    reference: path.resolve(reference),
    files: 0,
    referenceFiles: 0,
    linked: 0,
    sameByStat: 0,
    hashedSame: 0,
    readBytes: 0,
    differing: [],
    unchecked: [],
    onlyInFolder: [],
    onlyInReference: [],
    stopped: "",
    ms: 0,
  };
  report.stopped = await stopped(true);
  if (report.stopped) return report;
  const [own, other] = await Promise.all([
    listTree(report.folder, signal),
    listTree(report.reference, signal),
  ]);
  report.files = own.size;
  report.referenceFiles = other.size;
  const priority = new Map(
    deepFiles.map((relative, index) => [
      String(relative).replaceAll("\\", "/").toLowerCase(),
      index,
    ]),
  );
  /* Размер и ссылки — без чтения; кого читать, складывается в очередь и читается потом, по важности. */
  const deep = [];
  const byStat = ({ mine, theirs }) => {
    if (Math.abs(mine.mtimeMs - theirs.mtimeMs) <= MTIME_TOLERANCE_MS)
      report.sameByStat += 1;
    else
      report.unchecked.push({
        relative: mine.relative,
        reason: "time",
        size: mine.size,
        mtimeMs: mine.mtimeMs,
        referenceMtimeMs: theirs.mtimeMs,
      });
  };
  for (const [key, mine] of [...own].sort(([a], [b]) => (a < b ? -1 : 1))) {
    signal?.throwIfAborted?.();
    const theirs = other.get(key);
    if (!theirs) {
      report.onlyInFolder.push({ relative: mine.relative, size: mine.size });
      continue;
    }
    other.delete(key);
    if (sameFileOnDisk(mine, theirs)) {
      report.linked += 1;
      continue;
    }
    if (mine.size !== theirs.size) {
      report.differing.push({
        relative: mine.relative,
        reason: "size",
        size: mine.size,
        referenceSize: theirs.size,
      });
      continue;
    }
    if (priority.has(key)) deep.push({ key, mine, theirs });
    else byStat({ mine, theirs });
  }
  deep.sort((a, b) => priority.get(a.key) - priority.get(b.key));
  let left = Math.max(0, Number(readBudgetBytes) || 0);
  const notRead = (item, reason) =>
    report.unchecked.push({
      relative: item.mine.relative,
      reason,
      size: item.mine.size,
    });
  for (const item of deep) {
    signal?.throwIfAborted?.();
    if (!report.stopped) report.stopped = await stopped(true);
    if (report.stopped) {
      notRead(item, "stopped");
      continue;
    }
    if (item.mine.size * 2 > left) {
      notRead(item, "budget");
      continue;
    }
    left -= item.mine.size * 2;
    onProgress?.({ relative: item.mine.relative, size: item.mine.size });
    const options = {
      openFile,
      signal,
      stopped,
      count: (bytes) => {
        report.readBytes += bytes;
      },
    };
    const mineSha = await sha256Of(
      path.join(report.folder, ...item.mine.relative.split("/")),
      options,
    );
    const theirSha =
      mineSha === null
        ? null
        : await sha256Of(
            path.join(report.reference, ...item.theirs.relative.split("/")),
            options,
          );
    if (mineSha === null || theirSha === null) {
      report.stopped = await stopped();
      notRead(item, "stopped");
    } else if (mineSha === theirSha) report.hashedSame += 1;
    else
      report.differing.push({
        relative: item.mine.relative,
        reason: "content",
        size: item.mine.size,
        referenceSize: item.theirs.size,
      });
  }
  for (const theirs of [...other.values()].sort((a, b) =>
    a.relative < b.relative ? -1 : 1,
  ))
    report.onlyInReference.push({
      relative: theirs.relative,
      size: theirs.size,
    });
  report.ms = Date.now() - started;
  return report;
}
