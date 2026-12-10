/*
 * Память основы ядер частиц: «как в игре» кладёт ядро штатными байтами.
 *
 * Помощник, снимая наши клоны, пересобирает ядро заново: по смыслу оно то же,
 * по байтам — нет (порядок и выравнивание ресурса другие), и проверка файлов
 * видела бы «изменённое». Поэтому перед первой записью в ядро мы помним его
 * байты, а когда наших записей в ядре не осталось и в игре лежит ровно то, что
 * записали мы, — кладём эти байты обратно как есть.
 *
 * Память — по хешам: каждая наша запись помнит хеш своей основы, основа лежит
 * копией под своим хешем. Ядро, которое с тех пор тронул кто-то другой (фонари,
 * чужой мод, проверка файлов в Steam), хешем не узнаётся — его по-прежнему
 * пересобирает помощник, сняв только клоны Astral.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

const VERSION = 1;
/* Сколько наших записей на файл помнить: столько версий может вернуться в игру перемоткой из библиотеки. */
const PRODUCED_LIMIT = 6;

export const sha256 = (value) =>
  createHash("sha256").update(value).digest("hex");
const gameKey = (gameRoot) =>
  sha256(path.resolve(gameRoot).toLowerCase()).slice(0, 16);

/** Открыть память семейства (`family` — папка в состоянии приложения) для игры. */
export async function openCoreBases(stateDir, gameRoot, family) {
  const directory = path.join(
    stateDir || os.tmpdir(),
    family,
    gameKey(gameRoot),
  );
  let meta = null;
  try {
    meta = JSON.parse(
      await fs.readFile(path.join(directory, "base.json"), "utf8"),
    );
  } catch {
    meta = null;
  }
  if (
    meta?.version !== VERSION ||
    !meta.files ||
    typeof meta.files !== "object"
  )
    meta = { version: VERSION, files: {} };
  return { directory, meta };
}

const blobPath = (store, hash) =>
  path.join(store.directory, "blobs", `${hash}.bin`);

async function readBlob(store, hash) {
  const bytes = await fs.readFile(blobPath(store, hash)).catch(() => null);
  return bytes && sha256(bytes) === hash ? bytes : null;
}

async function writeBlob(store, hash, bytes) {
  await fs.mkdir(path.dirname(blobPath(store, hash)), { recursive: true });
  await fs
    .writeFile(blobPath(store, hash), bytes, { flag: "wx" })
    .catch((error) => {
      if (error?.code !== "EEXIST") throw error;
    });
}

/**
 * Штатные байты ядра, из которого собрано то, что лежит в игре сейчас: ядро в
 * игре — ровно то, что записали мы (хеш в памяти), и копия основы цела.
 * Иначе `null`.
 */
export async function knownCoreBase(store, entry, live) {
  const liveSha = sha256(live);
  const hit = (store.meta.files[entry]?.produced || []).find(
    ([written]) => written === liveSha,
  );
  if (!hit) return null;
  const bytes = await readBlob(store, hit[1]);
  return bytes ? { bytes, sha256: hit[1] } : null;
}

/**
 * Что запомнить после записи ядра. `ours` — в ядре, из которого собирали,
 * уже были наши клоны; `known` — его основа, если мы её помним; `liveFile` —
 * файл ядра, из которого собирали (сам становится основой, если нашего в нём
 * не было). Возвращает запись для `commitCoreBases` или `null`.
 */
export function coreBaseNote({ entry, live, liveFile, ours, known, written }) {
  if (!ours)
    return {
      entry,
      written: sha256(written),
      base: sha256(live),
      blobFile: liveFile,
    };
  if (known) return { entry, written: sha256(written), base: known.sha256 };
  return null;
}

const remember = (list, written, base) =>
  [...(list || []).filter(([item]) => item !== written), [written, base]].slice(
    -PRODUCED_LIMIT,
  );

/**
 * Запомнить поставленное. Вызывается после того, как патч встал, пока файлы
 * ядер, из которых собирали, ещё не убраны: сбой записи памяти не делает
 * установку отказом — следующее «как в игре» тогда пересоберёт ядро.
 */
export async function commitCoreBases(store, pending) {
  for (const { entry, written, base, blobFile } of pending) {
    if (blobFile) {
      const bytes = await fs.readFile(blobFile).catch(() => null);
      if (!bytes || sha256(bytes) !== base) continue;
      await writeBlob(store, base, bytes);
    }
    const record = store.meta.files[entry] || { base, produced: [] };
    record.produced = remember(record.produced, written, base);
    store.meta.files[entry] = record;
  }
  /* Копии, на которые больше ничто не ссылается, уходят. */
  const keep = new Set();
  for (const record of Object.values(store.meta.files))
    for (const [, base] of record.produced || []) keep.add(base);
  const blobs = path.join(store.directory, "blobs");
  for (const name of await fs.readdir(blobs).catch(() => [])) {
    const hash = name.replace(/\.bin$/, "");
    if (!keep.has(hash))
      await fs.rm(path.join(blobs, name), { force: true }).catch(() => {});
  }
  await fs.mkdir(store.directory, { recursive: true });
  const target = path.join(store.directory, "base.json");
  const staged = `${target}.${randomUUID()}.tmp`;
  await fs.writeFile(
    staged,
    `${JSON.stringify({ ...store.meta, updatedAt: new Date().toISOString() }, null, 2)}\n`,
  );
  await fs.rename(staged, target);
}
