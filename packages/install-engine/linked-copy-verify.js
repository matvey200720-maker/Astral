/*
 * Сверка самих файлов второй папки с оригиналом для «Обновить» (20.12.2026): `damaged` — файлы, которых во второй папке
 * нет, и те, что должны быть ссылкой на нынешний файл оригинала, а лежат другим файлом (ссылку подменили, папку собрали
 * старой версией, файл сняли вручную); `updateMissing` — нет своего update.rpf (его не трогаем: вместо него — «Собрать
 * заново»). Мелкие файлы-копии с отличиями — не повод: в них Astral и сам пишет (паки одежды), а OpenIV правит на месте.
 * Грузится по вызову из `inspectLinkedCopy(…, { verify: true })`, на старте главного процесса не нужен.
 */
import fs from "node:fs/promises";
import path from "node:path";

/* Номера файлов — `bigint`: у NTFS они 64-битные. */
const statBig = (file) => fs.stat(file, { bigint: true }).catch(() => null);

export async function verifyOwnFiles(
  root,
  marker,
  originalFiles,
  report,
  alwaysCopySet,
) {
  const settled = new Set(
    [...report.changed, ...report.added, ...report.removed].map((relative) =>
      relative.toLowerCase(),
    ),
  );
  const current = new Map(
    originalFiles.map((file) => [file.relative.toLowerCase(), file]),
  );
  const damaged = [];
  let updateMissing = false;
  for (const before of marker.files) {
    const key = before.relative.toLowerCase();
    const original = current.get(key);
    if (!original || settled.has(key)) continue;
    const own = await statBig(path.join(root, ...before.relative.split("/")));
    const alwaysCopy = alwaysCopySet.has(key);
    if (!own) {
      if (alwaysCopy) updateMissing = true;
      else damaged.push(original.relative);
      continue;
    }
    if (alwaysCopy || before.kind !== "link") continue;
    const theirs = await statBig(
      path.join(marker.source, ...original.relative.split("/")),
    );
    if (theirs && own.dev === theirs.dev && own.ino !== theirs.ino)
      damaged.push(original.relative);
  }
  return { damaged, updateMissing };
}
