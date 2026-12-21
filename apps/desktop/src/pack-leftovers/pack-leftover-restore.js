/*
 * Возврат паков второй папки к штатным: пак, изменённый без записи в состоянии, заменяется ссылкой на оригинал (или его копией, как при сборке второй папки).
 *
 * Пишет только во вторую папку Astral (`astral-linked-copy.json` в корне): моды Astral ставит только в неё, а оригинал проверяет и возвращает магазин или лаунчер Rockstar, поэтому из оригинала
 * берутся байты, а в оригинал не пишется ничего. Паку из оригинала верят, только если он сам совпал с описью штатной игры (`checkPackFile` → `stock`); без описи оригинал — единственный эталон,
 * и тогда верят ему, как верит вторая папка вообще (`linked-copy.js`).
 *
 * Как заменяется файл (так же, как `placeFile` второй папки): новый файл — под временным именем рядом (`*.astral-stage-*`), его проверка, и только потом `rename` поверх. Прежний пак:
 *  - небольшой (до `KEEP_REPLACED_MAX_BYTES`) — копия остаётся в `backupRoot/<время>/…`: это может оказаться правка человека (OpenIV), а не остаток Astral, и без копии её не вернуть;
 *  - крупный — не копируется (во второй папке такие лежат жёсткой ссылкой на оригинал, а ссылка байт не теряет; разорванную копию того же размера Astral пересобирает сам).
 * Любой сбой оставляет прежний пак на месте: временный файл убирается.
 *
 * Метка второй папки (`marker.files`) после замены описывает файл так, как он лежит теперь, иначе «Обновить вторую папку» сочла бы пак расхождением с оригиналом.
 */

import fs from "node:fs/promises";
import path from "node:path";
import {
  LINKED_COPY_MARKER,
  LINKED_COPY_SMALL_BYTES,
  isSelfLinkedCopy,
  readLinkedCopy,
} from "@modovik/install-engine/linked-copy.js";
import { HEAD_BYTES } from "../stock-reset/stock-manifest.js";
import { hashFile } from "../stock-reset/stock-scan.js";
import {
  FULL_CHECK_MAX_BYTES,
  PACK_FILE,
  checkPackFile,
  packNameOf,
} from "./pack-leftover-scan.js";

export const KEEP_REPLACED_MAX_BYTES = 128 * 1024 * 1024;

const lower = (value) => String(value || "").toLowerCase();
const posix = (value) =>
  String(value || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");
const inGame = (root, relativePath) =>
  path.join(root, ...posix(relativePath).split("/"));
const stampOf = (date) => date.toISOString().replace(/[:.]/g, "-");

async function writeMarker(root, marker) {
  const file = path.join(root, LINKED_COPY_MARKER);
  const staged = `${file}.astral-stage-${process.pid}`;
  await fs.writeFile(staged, JSON.stringify(marker, null, 2));
  await fs.rename(staged, file);
}

/** Копия прежнего пака в `backupRoot/<сессия>/<путь пака>`; пак крупнее потолка не копируется. */
async function keepReplaced({ live, relativePath, backupRoot, session, size }) {
  if (!backupRoot || size > KEEP_REPLACED_MAX_BYTES) return null;
  const to = path.join(backupRoot, session, ...posix(relativePath).split("/"));
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(live, to);
  return to;
}

/**
 * @param {object} input
 * @param {string} input.gameRoot вторая папка Astral
 * @param {string[]} input.packs пути паков от папки игры (`update/x64/dlcpacks/…/dlc.rpf`)
 * @param {object|null} [input.manifest] опись штатной игры (проверка источника и результата)
 * @param {string|null} [input.backupRoot] куда класть копии прежних небольших паков
 * @returns {Promise<{ restored: object[], failed: object[], skipped: object[] }>}
 *   `restored[i]`: `{ path, name, how: "link"|"copy", kept }`; `failed[i]` и `skipped[i]`: `{ path, name, reason }`
 *   (`skipped`: `not-a-pack` | `no-second-folder` | `original-not-stock` | `no-original`; `failed`: `place` | `verify`)
 */
export async function restorePackLeftovers({
  gameRoot,
  packs,
  manifest = null,
  backupRoot = null,
  now = () => new Date(),
  fullMax = FULL_CHECK_MAX_BYTES,
  memo = new Map(),
}) {
  const root = path.resolve(String(gameRoot || ""));
  const restored = [];
  const failed = [];
  const skipped = [];
  const marker = await readLinkedCopy(root);
  const wanted = [...new Set((packs || []).map(posix))];
  const skip = (relativePath, reason) =>
    skipped.push({
      path: relativePath,
      name: packNameOf(relativePath),
      reason,
    });
  /* Только вторая папка Astral: у игры без метки оригинала нет, а в папку магазина Astral эти паки не пишет. */
  if (!marker || isSelfLinkedCopy(root, marker) || !marker.source) {
    for (const relativePath of wanted) skip(relativePath, "no-second-folder");
    return { restored, failed, skipped };
  }
  const original = path.resolve(marker.source);
  const headBytes = manifest?.headBytes || HEAD_BYTES;
  const stockOf = new Map(
    (manifest?.files || [])
      .filter((item) => PACK_FILE.test(item.path))
      .map((item) => [lower(item.path), item]),
  );
  const session = stampOf(now());
  let markerChanged = false;

  for (const relativePath of wanted) {
    if (!PACK_FILE.test(relativePath)) {
      skip(relativePath, "not-a-pack");
      continue;
    }
    const name = packNameOf(relativePath);
    const live = inGame(root, relativePath);
    const from = inGame(original, relativePath);
    const expected = stockOf.get(lower(relativePath)) || null;
    const fromStat = await fs.stat(from).catch(() => null);
    if (!fromStat?.isFile()) {
      skip(relativePath, "no-original");
      continue;
    }
    /* Источник — только штатный пак: опись есть — по ней, иначе — как есть (оригинал и есть эталон второй папки). */
    if (expected) {
      const source = await checkPackFile(from, expected, {
        headBytes,
        fullMax,
        memo,
      });
      if (source.verdict !== "stock") {
        skip(relativePath, "original-not-stock");
        continue;
      }
    }
    const kind =
      marker.mode === "copy" ||
      fromStat.size < (Number(marker.smallBytes) || LINKED_COPY_SMALL_BYTES)
        ? "copy"
        : "link";
    const temp = `${live}.astral-stage-${process.pid}-${Date.now().toString(36)}`;
    try {
      await fs.mkdir(path.dirname(live), { recursive: true });
      if (kind === "link") await fs.link(from, temp);
      else await fs.copyFile(from, temp);
      /* Проверка до подмены: копия — тот же sha256, что у источника (и у описи); ссылка — тот же файл. */
      if (kind === "copy") {
        const [sourceSum, tempSum] = [
          await hashFile(from),
          await hashFile(temp),
        ];
        if (
          sourceSum !== tempSum ||
          (expected && lower(tempSum) !== lower(expected.sha256))
        )
          throw Object.assign(new Error("копия не совпала с источником"), {
            astral: "verify",
          });
      } else {
        const [a, b] = [await fs.stat(from), await fs.stat(temp)];
        if (a.ino !== b.ino)
          throw Object.assign(new Error("ссылка не на тот файл"), {
            astral: "verify",
          });
      }
      const before = await fs.stat(live).catch(() => null);
      const kept = before?.isFile()
        ? await keepReplaced({
            live,
            relativePath,
            backupRoot,
            session,
            size: before.size,
          })
        : null;
      await fs.rename(temp, live);
      /* Итог — по самому файлу в игре, а не по тому, что мы собирались положить. */
      if (expected) {
        const after = await checkPackFile(live, expected, {
          headBytes,
          fullMax,
          memo: new Map(),
        });
        if (after.verdict !== "stock")
          throw Object.assign(new Error("после замены пак не штатный"), {
            astral: "verify",
          });
      } else if (
        kind === "copy" &&
        (await hashFile(live)) !== (await hashFile(from))
      )
        throw Object.assign(new Error("после замены пак не равен оригиналу"), {
          astral: "verify",
        });
      const entry = {
        relative: relativePath,
        size: fromStat.size,
        ino: fromStat.ino,
        mtimeMs: Math.round(fromStat.mtimeMs),
        kind,
      };
      const files = Array.isArray(marker.files)
        ? marker.files
        : (marker.files = []);
      const index = files.findIndex(
        (item) => lower(item.relative) === lower(relativePath),
      );
      if (index >= 0) files[index] = entry;
      else files.push(entry);
      markerChanged = true;
      restored.push({ path: relativePath, name, how: kind, kept });
    } catch (error) {
      await fs.rm(temp, { force: true }).catch(() => {});
      failed.push({
        path: relativePath,
        name,
        reason: error?.astral || "place",
        detail: String(error?.message || error).slice(0, 200),
      });
    }
  }
  if (markerChanged)
    await writeMarker(root, { ...marker, syncedAt: now().toISOString() }).catch(
      () => {},
    );
  return { restored, failed, skipped };
}
