/*
 * Что ещё запущено из папки `app\`, когда лаунчер уходит ради обновления.
 *
 * Хелпер ждёт выхода только главного процесса, а разовая команда `astral-engine.exe` живёт своей
 * жизнью и доделывает начатое ещё минуты. Windows не даёт переименовать папку с запущенным файлом:
 * 31.10.2026 хелпер прождал 28 с и показал «Закройте Astral», хотя окна уже не было. Такой процесс
 * работает только на этот запуск лаунчера, его результат всё равно некому принять, поэтому снимаем.
 */
import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const SCRIPT = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$roots = @($env:ASTRAL_SWEEP_ROOT -split '[|]' | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\\') + '\\' })
$self = [int]$env:ASTRAL_SWEEP_SELF
$found = Get-CimInstance Win32_Process | Where-Object {
  $image = $_.ExecutablePath
  $_.ProcessId -ne $self -and $image -and @($roots | Where-Object { $image.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) }).Count -gt 0
}
foreach ($item in $found) {
  $stopped = $true
  try { Stop-Process -Id $item.ProcessId -Force -ErrorAction Stop } catch { $stopped = $false }
  Write-Output ('{0} {1} {2}' -f $item.ProcessId, $(if ($stopped) { 'stopped' } else { 'denied' }), $item.Name)
}
`;

/** Строки вида `4404 stopped astral-engine.exe` → записи. */
export function parseSweep(output) {
  const rows = [];
  for (const line of String(output ?? "").split(/\r?\n/)) {
    const match = /^(\d+) (stopped|denied) (.+)$/.exec(line.trim());
    if (match) rows.push({ pid: Number(match[1]), stopped: match[2] === "stopped", name: match[3] });
  }
  return rows;
}

/* Прежние и брошенные копии приложения в корне установки: из них ничего законно не работает. Процесс, который
 * пережил прошлую замену, уезжает вместе с `app` в `app.old` и держит его файлы до следующего обновления
 * (10.12.2026: «remove stale app.old … app.asar … being used by another process»). */
const STALE_APP_DIR = /^app\.(?:old(?:-[1-9])?|new|bad)$/i;

/** Папки прежних копий приложения в корне установки, которые есть на диске. */
export function staleAppDirs(root, { list = (dir) => readdirSync(dir, { withFileTypes: true }) } = {}) {
  if (!root) return [];
  try {
    return list(root)
      .filter((entry) => entry.isDirectory() && STALE_APP_DIR.test(entry.name))
      .map((entry) => path.join(root, entry.name));
  } catch {
    return [];
  }
}

/**
 * Снять всё, что запущено из `appDir` (или из любой папки `dirs`), кроме самого лаунчера. Сбой не мешает выходу: `[]`.
 * Пути — одной переменной окружения через `|` (в пути Windows его не бывает). Срок — 20 с: на медленном ПК
 * PowerShell с `Get-CimInstance` поднимается дольше прежних 8 с, и тогда не снималось ничего.
 */
export function stopLeftoverProcesses({
  appDir,
  dirs = appDir ? [appDir] : [],
  selfPid = process.pid,
  platform = process.platform,
  run = execFile,
  env = process.env,
  timeoutMs = 20_000,
} = {}) {
  const wanted = dirs.filter(Boolean).map((dir) => path.resolve(dir));
  if (platform !== "win32" || wanted.length === 0) return Promise.resolve([]);
  return new Promise((resolve) => {
    run(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", SCRIPT],
      {
        windowsHide: true,
        timeout: timeoutMs,
        encoding: "utf8",
        /* Путь — переменной окружения: в нём кириллица и пробелы. */
        env: { ...env, ASTRAL_SWEEP_ROOT: wanted.join("|"), ASTRAL_SWEEP_SELF: String(selfPid) },
      },
      (_error, stdout) => resolve(parseSweep(stdout)),
    );
  });
}
