/*
 * Сбои диска в журнале Windows (25.11.2026). `iaStorVD` 129 — драйвер сбросил устройство, `disk` 153 — операцию с
 * диском пришлось повторить. После таких записей диск минутами отвечает с задержками, и писать в это время гигабайты —
 * путь к зависшему компьютеру. Рядом с датчиком занятости (`disk-sensor.js`) это второй взгляд на тот же диск:
 * занятость говорит, сколько на нём работы, журнал — справляется ли он. Тяжёлый писатель спрашивает перед очередным
 * большим куском работы и, если за последние 10 минут были такие записи, ждёт.
 *
 * Журнал System читает `wevtutil` (есть в каждой Windows, права администратора не нужны): один запрос, одна самая
 * свежая запись. Нет такого драйвера — записей нет. Не Windows, нет утилиты, журнал не отдали или ответ не разобрался —
 * тоже «сбоев нет»: там, где проверка не работает, она не мешает.
 */

import { execFile as nodeExecFile } from "node:child_process";
import path from "node:path";

export const DISK_FAULT_WINDOW_MS = 10 * 60 * 1000;
/** Через сколько переспросить журнал, пока идёт пауза. */
export const DISK_FAULT_RECHECK_MS = 30_000;
export const DISK_FAULT_EVENTS = Object.freeze([
  Object.freeze({ provider: "iaStorVD", id: 129 }),
  Object.freeze({ provider: "disk", id: 153 }),
]);
const QUERY_TIMEOUT_MS = 10_000;

/** Запрос журнала: только наши записи не старше окна. */
export function diskFaultQuery(windowMs = DISK_FAULT_WINDOW_MS) {
  const sources = DISK_FAULT_EVENTS.map(
    ({ provider, id }) => `(Provider[@Name='${provider}'] and EventID=${id})`,
  ).join(" or ");
  return `*[System[(${sources}) and TimeCreated[timediff(@SystemTime) <= ${Math.round(windowMs)}]]]`;
}

const isFault = (provider, id) =>
  DISK_FAULT_EVENTS.some(
    (event) => event.id === id && event.provider.toLowerCase() === String(provider || "").toLowerCase(),
  );

/** Ответ `wevtutil … /f:xml` → `[{ provider, id, at }]` в порядке ответа; чужое и неразборчивое пропускается. */
export function parseDiskFaults(xml) {
  const faults = [];
  for (const [block] of String(xml || "").matchAll(/<Event[\s>][\s\S]*?<\/Event>/g)) {
    const provider = /<Provider\s+Name=['"]([^'"]+)['"]/.exec(block)?.[1];
    const id = Number(/<EventID(?:\s[^>]*)?>(\d+)<\/EventID>/.exec(block)?.[1]);
    const at = Date.parse(/<TimeCreated\s+SystemTime=['"]([^'"]+)['"]/.exec(block)?.[1] || "");
    if (isFault(provider, id) && Number.isFinite(at)) faults.push({ provider, id, at });
  }
  return faults;
}

/**
 * Самый свежий сбой за окно — `{ provider, id, at }` — или `null`. Источник событий — запуск `wevtutil`: в тестах
 * подставляются `execFile` и `platform`.
 */
export function recentDiskFault({
  windowMs = DISK_FAULT_WINDOW_MS,
  platform = process.platform,
  execFile = nodeExecFile,
  systemRoot = process.env.SystemRoot,
  timeoutMs = QUERY_TIMEOUT_MS,
} = {}) {
  if (platform !== "win32") return Promise.resolve(null);
  const tool = path.win32.join(systemRoot || "C:\\Windows", "System32", "wevtutil.exe");
  const args = ["qe", "System", `/q:${diskFaultQuery(windowMs)}`, "/c:1", "/rd:true", "/f:xml"];
  return new Promise((resolve) => {
    try {
      execFile(tool, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (error, stdout) => {
        resolve(error ? null : parseDiskFaults(stdout)[0] || null);
      });
    } catch {
      resolve(null);
    }
  });
}

function pause(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done, { once: true });
  });
}

/**
 * Дождаться, пока за окно не окажется ни одного сбоя. `true` — можно писать, `false` — ожидание отменили (`signal`).
 * `onWait(fault)` зовётся перед каждой передышкой. Источник, что упал сам, считается тишиной.
 */
export async function waitForQuietDisk({
  check = recentDiskFault,
  signal = null,
  onWait = null,
  recheckMs = DISK_FAULT_RECHECK_MS,
  sleep = pause,
} = {}) {
  for (;;) {
    if (signal?.aborted) return false;
    const fault = await Promise.resolve()
      .then(() => check())
      .catch(() => null);
    if (signal?.aborted) return false;
    if (!fault) return true;
    onWait?.(fault);
    await sleep(recheckMs, signal);
  }
}
