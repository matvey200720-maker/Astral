import * as childProcess from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/*
 * Какой браузер у человека есть и открывается ли в Windows ссылка http (17.12.2026, тикет игрока: окно «Приложение не найдено»
 * поверх входа). Читаем только реестр: ничего не пишем и не меняем, настройки Windows остаются как есть.
 *
 * - `readUrlAssociation` — есть ли у http обработчик. Выбор человека лежит в `...\UrlAssociations\http\UserChoice` (`ProgId`);
 *   у класса этого ProgId должна быть команда запуска. Нет выбора и нет класса `http` — ссылку открыть нечем: проводник
 *   и `ShellExecute` отвечают окном «Приложение не найдено».
 * - `findInstalledBrowsers` — установленные браузеры по `App Paths` (Edge, Chrome, Firefox, Яндекс, Opera и ещё два). Путь
 *   может быть с кириллицей (папка пользователя), поэтому читает PowerShell в UTF-8, а не `reg.exe` в кодировке консоли.
 */

export const URL_CHOICE_KEY =
  "HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice";
const APP_PATHS_KEY = "Software\\Microsoft\\Windows\\CurrentVersion\\App Paths";
const REG_TIMEOUT_MS = 5000;
const SCRIPT_TIMEOUT_MS = 15000;

/* Порядок — порядок попыток: Edge есть в каждой Windows 10/11, дальше то, что чаще стоит у людей. */
export const BROWSERS = Object.freeze([
  { id: "edge", name: "Microsoft Edge", exe: "msedge.exe" },
  { id: "chrome", name: "Google Chrome", exe: "chrome.exe" },
  { id: "firefox", name: "Mozilla Firefox", exe: "firefox.exe" },
  { id: "yandex", name: "Yandex Browser", exe: "browser.exe" },
  { id: "opera", name: "Opera", exe: "opera.exe" },
  { id: "brave", name: "Brave", exe: "brave.exe" },
  { id: "vivaldi", name: "Vivaldi", exe: "vivaldi.exe" },
]);

const POWERSHELL_FIXED_ARGS =
  "-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand".split(
    " ",
  );

/* Запускает программу и отвечает `{ code, stdout }`; код — число (0 — удалось), `null` — не запустилась. Не бросает. */
export function runTool(
  file,
  args,
  { timeout = REG_TIMEOUT_MS, execFile = childProcess.execFile } = {},
) {
  return new Promise((resolve) => {
    try {
      execFile(
        file,
        args,
        { windowsHide: true, timeout, encoding: "utf8" },
        (error, stdout) => {
          if (!error) return resolve({ code: 0, stdout: String(stdout ?? "") });
          resolve({
            code: Number.isInteger(error.code) ? error.code : null,
            stdout: String(stdout ?? ""),
          });
        },
      );
    } catch {
      resolve({ code: null, stdout: "" });
    }
  });
}

/* Строка вывода `reg query`: «    Имя    REG_SZ    значение». Подпись «(По умолчанию)» у каждого языка своя — берём по типу. */
export function parseRegValue(text, name = "") {
  for (const row of String(text ?? "").split(/\r?\n/)) {
    const found = /^\s+(\S.*?)\s{2,}REG_(?:EXPAND_)?SZ\s{2,}(.*?)\s*$/.exec(
      row,
    );
    if (found && (!name || found[1].toLowerCase() === name.toLowerCase()))
      return found[2];
  }
  return "";
}

const PROG_ID = /^[A-Za-z0-9._-]{1,120}$/;

/* Ключ есть (`reg query` вернул 0), нет (1) или не узнать (программа не запустилась, запрет политикой). */
const keyState = (answer) =>
  answer.code === 0 ? "present" : answer.code === 1 ? "absent" : "unknown";

/**
 * Есть ли у ссылок http обработчик. `{ state: "ok" | "missing" | "unknown", progId }`: `missing` — открыть нечем (системное окно
 * «Приложение не найдено»); `unknown` — реестр не прочитался, вести себя как раньше. Не бросает.
 */
export async function readUrlAssociation({
  run = runTool,
  platform = process.platform,
} = {}) {
  if (platform !== "win32") return { state: "unknown", progId: "" };
  const choice = await run("reg.exe", [
    "query",
    URL_CHOICE_KEY,
    "/v",
    "ProgId",
  ]);
  const choiceState = keyState(choice);
  if (choiceState === "unknown") return { state: "unknown", progId: "" };

  const progId =
    choiceState === "present" ? parseRegValue(choice.stdout, "ProgId") : "";
  if (progId && !PROG_ID.test(progId)) return { state: "unknown", progId: "" };
  /* Выбор человека указывает на класс; без выбора Windows берёт общий класс `http`. */
  const handlerClass = progId || "http";
  const command = await run("reg.exe", [
    "query",
    `HKCR\\${handlerClass}\\shell\\open\\command`,
    "/ve",
  ]);
  const state = { present: "ok", absent: "missing", unknown: "unknown" }[
    keyState(command)
  ];
  return { state, progId };
}

/* Сценарий: для каждого браузера первый существующий файл из App Paths (свой пользователь, вся машина, 32-битный вид). */
export function installedBrowsersScript(browsers = BROWSERS) {
  const names = browsers
    .map((browser) => `@('${browser.id}','${browser.exe}')`)
    .join(",");
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding($false) } catch {}",
    `$roots = @('HKCU:\\${APP_PATHS_KEY}','HKLM:\\${APP_PATHS_KEY}','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths')`,
    `foreach ($b in @(${names})) {`,
    "  foreach ($r in $roots) {",
    "    $v = (Get-ItemProperty -LiteralPath (Join-Path $r $b[1])).'(default)'",
    "    if (-not $v) { continue }",
    "    $v = [Environment]::ExpandEnvironmentVariables(([string]$v).Trim().Trim('\"'))",
    "    if (Test-Path -LiteralPath $v -PathType Leaf) { Write-Output ($b[0] + '|' + $v); break }",
    "  }",
    "}",
  ].join("\n");
}

/* Вывод сценария: строки `id|путь`. Чужое и повторы отбрасываются, порядок — как в таблице браузеров. */
export function parseInstalledBrowsers(text, browsers = BROWSERS) {
  const found = new Map();
  for (const row of String(text ?? "").split(/\r?\n/)) {
    const cut = row.indexOf("|");
    if (cut < 1) continue;
    const id = row.slice(0, cut).trim();
    const exe = row.slice(cut + 1).trim();
    if (exe && path.win32.isAbsolute(exe) && !found.has(id)) found.set(id, exe);
  }
  return browsers
    .filter((browser) => found.has(browser.id))
    .map((browser) => ({ ...browser, exe: found.get(browser.id) }));
}

/* Edge стоит в каждой Windows 10/11: если реестр не прочитался, берём его по обычным путям. */
export function edgeByKnownPaths({
  env = process.env,
  exists = fs.existsSync,
} = {}) {
  const roots = [
    env["ProgramFiles(x86)"],
    env.ProgramFiles,
    env.ProgramW6432,
  ].filter(Boolean);
  const edge = BROWSERS[0];
  for (const root of roots) {
    const exe = path.win32.join(
      root,
      "Microsoft",
      "Edge",
      "Application",
      edge.exe,
    );
    if (exists(exe)) return { ...edge, exe };
  }
  return null;
}

/**
 * Установленные браузеры, в порядке попыток: `[{ id, name, exe }]`. Пусто — ни одного не нашли. Не бросает.
 */
export async function findInstalledBrowsers({
  run = runTool,
  platform = process.platform,
  env = process.env,
  exists = fs.existsSync,
} = {}) {
  if (platform !== "win32") return [];
  const encoded = Buffer.from(installedBrowsersScript(), "utf16le").toString(
    "base64",
  );
  const answer = await run(
    "powershell.exe",
    POWERSHELL_FIXED_ARGS.concat(encoded),
    { timeout: SCRIPT_TIMEOUT_MS },
  );
  const listed = parseInstalledBrowsers(answer.stdout).filter((browser) =>
    exists(browser.exe),
  );
  if (listed.some((browser) => browser.id === "edge")) return listed;
  const edge = edgeByKnownPaths({ env, exists });
  return edge ? [edge, ...listed] : listed;
}
