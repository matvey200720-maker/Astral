import path from "node:path";
import * as childProcess from "node:child_process";
import { appLog } from "./app-log.js";
import os from "node:os";
import * as nodeCrypto from "node:crypto";
import fs from "node:fs";

export const READY_FLAG = "--astral-ready-file=";
export const ELEVATED_FLAG = "--astral-elevated";

// Запуск без окна (установка ветки): повышать такой процесс не нужно.
const HEADLESS_FLAG = "--install-channel";
const BLOCKING_FLAGS = [ELEVATED_FLAG, HEADLESS_FLAG];

// Сроки ожиданий, мс: готовность окна, шаг опроса, согласие на повышение.
const WAIT = { ready: 120000, poll: 200, consent: 600000 };

export const POWERSHELL_FIXED_ARGS = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand".split(" ");

// Ответ в UTF-8: иначе кириллица в причине портится.
export const SCRIPT_OPEN = ["$ErrorActionPreference = 'Stop'", "try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding($false) } catch {}", "try {"];
export const SCRIPT_CLOSE = [
  "} catch {",
  "  $e = $_.Exception; $code = 0",
  "  while ($e) { if ($e.NativeErrorCode) { $code = $e.NativeErrorCode }; $e = $e.InnerException }",
  "  if ($code -eq 1223) { Write-Output 'declined' } else { Write-Output ('error=' + $_.Exception.Message) }",
  "}",
];

// Записи журнала: уровень задаётся один раз, источник всегда один.
const recordAs = (level) => (message, detail = "") =>
  appLog.record({ level, source: "elevation", message, detail });
export const journal = { warn: recordAs("warn"), info: recordAs("info") };

// Выполняет действие; true, если оно не бросило.
function attempt(action) {
  let finished = true;
  try {
    action();
  } catch {
    finished = false;
  }
  return finished;
}

export const psQuote = (value) => ["'", String(value).replaceAll("'", "''"), "'"].join("");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Процесс с правами из обычного не открыть, но он существует.
function processAlive(pid) {
  let failed = false;
  let failure;
  try {
    process.kill(pid, 0);
  } catch (caught) {
    failed = true;
    failure = caught;
  }
  return !failed || failure?.code === "EPERM";
}

export function shouldElevate({ platform = process.platform, ...rest } = {}) {
  const { isPackaged = false } = rest;
  const { env = process.env, argv = process.argv } = rest;
  if (!(platform === "win32" && Boolean(isPackaged))) return false;
  if (env.ASTRAL_NO_ELEVATE === "1") return false;
  return BLOCKING_FLAGS.every((flag) => !argv.includes(flag));
}

export const isElevated = ({ run = childProcess.execFileSync } = {}) => {
  const probe = { stdio: "ignore", windowsHide: true, timeout: 5000 };
  return attempt(() => run("fltmc", [], probe));
};

// Черты перед кавычкой удваиваются и получают ещё одну; черты в самом конце — только удваиваются.
export function quoteWindowsArgument(value) {
  const text = String(value);
  const needsQuotes = text === "" || /[\s\x22]/.test(text);
  if (!needsQuotes) return text;
  const doubled = text.replace(/(\\*)\x22/g, '$1$1\\"').replace(/(\\*)$/, "$1$1");
  return `"${doubled}"`;
}

export function runAsScript({ exe, ...rest }) {
  const { args, cwd, wait = false } = rest;
  const argLine = args.map(quoteWindowsArgument).join(" ");
  const startWords = [
    "Start-Process",
    `-FilePath ${psQuote(exe)}`,
    ...(argLine ? [`-ArgumentList ${psQuote(argLine)}`] : []),
    `-WorkingDirectory ${psQuote(cwd)}`,
    "-Verb RunAs",
    "-PassThru",
    ...(wait ? ["-Wait"] : []),
  ];
  const [label, answer] = wait ? ["exit=", "$p.ExitCode"] : ["pid=", "$p.Id"];
  const lines = [].concat(
    SCRIPT_OPEN,
    `  $p = ${startWords.join(" ")}`,
    `  Write-Output ('${label}' + ${answer})`,
    SCRIPT_CLOSE,
  );
  return lines.join("\n");
}

export const firstFilledLine = (raw) =>
  raw
    .split(/\r?\n/)
    .map((row) => row.trim())
    .find((row) => row !== "") ?? "";

const OUTPUT_SHAPES = [
  { pattern: /^pid=(\d+)$/, make: ([, digits]) => ({ outcome: "started", pid: Number(digits) }) },
  { pattern: /^exit=(-?\d+)$/, make: ([, digits]) => ({ outcome: "exited", code: Number(digits) }) },
  { pattern: /^declined$/, make: () => ({ outcome: "declined" }) },
];

export function parseRunAsOutput(text) {
  const line = firstFilledLine(text ? String(text) : "");
  for (const { pattern, make } of OUTPUT_SHAPES) {
    const found = pattern.exec(line);
    if (found) return make(found);
  }
  const reason = line.replace(/^error=/, "");
  return Object.assign({ outcome: "failed" }, { error: reason || "no output" });
}

export function startElevated({ exe, ...rest } = {}) {
  const { args = [], cwd = process.cwd(), wait = false } = rest;
  const { runFile = childProcess.execFile } = rest;
  // Сценарий и его кодировка готовы до обещания: плохие аргументы бросают сразу.
  const encoded = Buffer.from(runAsScript({ exe, args, cwd, wait }), "utf16le").toString("base64");

  const answerTo = (deliver) => (error, stdout) => {
    const failedOutright = error && !stdout;
    deliver(failedOutright ? { outcome: "failed", error: String(error.message || error) } : parseRunAsOutput(stdout));
  };
  return new Promise((deliver) => {
    runFile("powershell.exe", POWERSHELL_FIXED_ARGS.concat(encoded), { windowsHide: true, timeout: WAIT.consent }, answerTo(deliver));
  });
}

export function waitForReady({ readyFile, ...rest } = {}) {
  const { pid, timeoutMs = WAIT.ready, pollMs = WAIT.poll } = rest;
  const { exists = fs.existsSync, alive = processAlive } = rest;
  const { now = Date.now, sleep = pause } = rest;
  const deadline = now() + timeoutMs;

  // Один круг опроса: итог либо null (ждать дальше).
  const verdictNow = () => {
    if (exists(readyFile)) return "ready";
    if (!pid || alive(pid)) return now() >= deadline ? "timeout" : null;
    return exists(readyFile) ? "ready" : "exited";
  };

  return (async () => {
    for (;;) {
      const verdict = verdictNow();
      if (verdict !== null) return verdict;
      await sleep(pollMs);
    }
  })();
}

const readyFileIn = (dir) => path.join(dir, `astral-elevated-${nodeCrypto.randomBytes(6).toString("hex")}.ready`);
const dropFile = (file) => fs.rmSync(file, { force: true });

// Просит запустить копию с правами и ждёт, пока она покажет окно; true — окно открыто, этот процесс можно закрывать.
async function handOver({ start, wait, remove, execPath, argv, tmpdir }) {
  const readyFile = readyFileIn(tmpdir);
  const launched = await start({
    exe: execPath,
    args: [...argv.slice(1), ELEVATED_FLAG, READY_FLAG + readyFile],
    cwd: process.cwd(),
  });
  if (launched.outcome !== "started") {
    journal.warn(
      `Запуск от имени администратора не вышел (${launched.outcome}), Astral работает без прав`,
      launched.error || "",
    );
    return false;
  }

  const verdict = await wait({ readyFile, pid: launched.pid });
  remove(readyFile);
  if (verdict === "exited") journal.warn("Повышенный запуск вышел до окна, Astral продолжает без прав");
  return verdict !== "exited";
}

export const takeOverElevated = async (app, deps = {}) => {
  const { platform = process.platform, env = process.env } = deps;
  const { argv = process.argv, execPath = process.execPath } = deps;
  const { checkElevated = isElevated, start = startElevated, wait = waitForReady } = deps;
  const { tmpdir = os.tmpdir(), remove = dropFile } = deps;

  const allowed = shouldElevate({ platform, isPackaged: Boolean(app?.isPackaged), env, argv });
  if (!allowed || checkElevated()) return false;

  const handedOver = await handOver({ start, wait, remove, execPath, argv, tmpdir });
  if (handedOver) app.exit(0);
  return handedOver;
};

const isReadyMarker = (item) => item.startsWith(READY_FLAG);

export const markElevatedReady = ({ argv = process.argv, ...rest } = {}) => {
  const { write = fs.writeFileSync } = rest;
  const marker = argv.find(isReadyMarker);
  return Boolean(marker) && attempt(() => write(marker.slice(READY_FLAG.length), String(process.pid)));
};

// Ответ проверки хранится как есть; пустая память — только null.
const checkMemory = { verdict: null };

export const runningElevated = ({ platform = process.platform, ...rest } = {}) => {
  const { argv = process.argv, check = isElevated } = rest;
  if (platform === "win32" && !argv.includes(ELEVATED_FLAG)) {
    checkMemory.verdict = checkMemory.verdict === null ? check() : checkMemory.verdict;
    return checkMemory.verdict;
  }
  return platform === "win32";
};

/* Открытие ссылок (`openUrl`, адрес-посредник, запасные браузеры) живёт в `link-open.js` и грузится по первому открытию:
   статическим `import` оно перебирало потолок исходников старта. */
export const openUrl = async (...args) => (await import("./link-open.js")).openUrl(...args);
