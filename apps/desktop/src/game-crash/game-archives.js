/*
 * Какие архивы игры менялись перед падением (09.12.2026, падение GTA 5 RP после большой установки): по журналу RAGE MP виноватый файл не назвать (в стеке модули клиента),
 * зато видно, КАКИЕ архивы Astral пересобрал незадолго до падения и насколько они выросли — это то, что поддержка сверяет с проверенными наборами.
 *
 * Только чтение: имена, размеры и время изменения `.rpf` в `update/`, `update/x64/dlcpacks/<пакет>/` и `x64/audio/sfx/`; содержимое архивов не читается.
 */
import fs from "node:fs/promises";
import path from "node:path";

const HOUR_MS = 3600 * 1000;
/** Окно «перед падением»: файл, изменённый раньше, чем за двое суток, к падению отношения не имеет. */
export const ARCHIVES_WITHIN_MS = 48 * HOUR_MS;
/** Файл, изменённый позже падения (чуть позже — часы расходятся), к нему не относится. */
const AFTER_SLACK_MS = 2 * 60 * 1000;
export const ARCHIVES_LISTED = 12;
const BACKUP_NAME = /(?:backup|\.original|\.bak|_store)/i;

const clock = (ms) =>
  `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")}Z`;
const sizeText = (bytes) =>
  bytes >= 1024 * 1024 * 1024
    ? `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
    : `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;

async function rpfIn(dir, relative, fsImpl) {
  let names = [];
  try {
    names = await fsImpl.readdir(dir);
  } catch {
    return [];
  }
  const rows = [];
  for (const name of names) {
    if (!/\.rpf$/i.test(name) || BACKUP_NAME.test(name)) continue;
    try {
      const info = await fsImpl.stat(path.join(dir, name));
      if (info.isFile())
        rows.push({
          rel: `${relative}/${name}`,
          size: info.size,
          mtimeMs: info.mtimeMs,
        });
    } catch {
      // файл исчез или занят
    }
  }
  return rows;
}

/**
 * Строки «архив · размер · время» по папкам игры `gameRoots`: изменённые не раньше чем за двое суток до `t` и не позже чем через две минуты после; свежие (ближе к падению) первыми.
 * Пусто — Astral архивы игры перед падением не менял (или папок игры нет).
 */
export async function readRecentArchiveWrites({
  gameRoots = [],
  t,
  withinMs = ARCHIVES_WITHIN_MS,
  limit = ARCHIVES_LISTED,
  fsImpl = fs,
} = {}) {
  if (!Number.isFinite(t)) return [];
  const roots = [...new Set(gameRoots.filter(Boolean).map(String))].slice(0, 3);
  const lines = [];
  for (const root of roots) {
    const rows = [];
    rows.push(...(await rpfIn(path.join(root, "update"), "update", fsImpl)));
    rows.push(
      ...(await rpfIn(
        path.join(root, "x64", "audio", "sfx"),
        "x64/audio/sfx",
        fsImpl,
      )),
    );
    let packs = [];
    try {
      packs = await fsImpl.readdir(
        path.join(root, "update", "x64", "dlcpacks"),
      );
    } catch {
      packs = [];
    }
    for (const pack of packs)
      rows.push(
        ...(await rpfIn(
          path.join(root, "update", "x64", "dlcpacks", pack),
          `update/x64/dlcpacks/${pack}`,
          fsImpl,
        )),
      );
    const near = rows
      .filter(
        (row) =>
          row.mtimeMs >= t - withinMs && row.mtimeMs <= t + AFTER_SLACK_MS,
      )
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    const label = roots.length > 1 ? `${path.win32.basename(root)}: ` : "";
    for (const row of near)
      lines.push(
        `${label}${row.rel} · ${sizeText(row.size)} · ${clock(row.mtimeMs)}`,
      );
  }
  return lines.slice(0, limit);
}
