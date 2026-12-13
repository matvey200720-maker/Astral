/*
 * Что редактор NPC поставил в игру (13.12.2026): запись на каждого педа — какие изменения, какой архив-заплатка лёг в
 * `update.rpf` (цель, размер, sha256), какой точкой отката, при какой сборке игры. По записи служба узнаёт «своё»
 * (размер записи в `update.rpf` совпал) и «чужое» (иначе — не трогаем), а окно — что стоит и не устарело ли оно после
 * обновления игры.
 *
 * Файл — `<state>/npc/installed.json`, записи по папке игры (нижний регистр полного пути).
 */

import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { CLIPS_ID } from "./npc-models.js";

const STATE_VERSION = 1;

const stateFile = (stateDir) =>
  path.join(path.resolve(String(stateDir || "")), "npc", "installed.json");
const keyOf = (gameRoot) => path.resolve(String(gameRoot || "")).toLowerCase();

async function readAll(stateDir) {
  const stored = await fs
    .readFile(stateFile(stateDir), "utf8")
    .then(JSON.parse)
    .catch(() => null);
  return stored?.version === STATE_VERSION && stored.games
    ? stored
    : { version: STATE_VERSION, games: {} };
}

/** Записи этой игры: `{ <id педа>: { target, bytes, sha256, options, restorePointId, build, installedAt } }`. */
export async function readInstalled(stateDir, gameRoot) {
  const all = await readAll(stateDir);
  return { ...(all.games[keyOf(gameRoot)]?.models || {}) };
}

/** Записать записи игры целиком (пустой набор убирает игру из файла). Запись — через временный файл и переименование. */
export async function writeInstalled(stateDir, gameRoot, models) {
  const all = await readAll(stateDir);
  const key = keyOf(gameRoot);
  if (Object.keys(models).length) all.games[key] = { models };
  else delete all.games[key];
  const file = stateFile(stateDir);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID().slice(0, 8)}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(all));
  await fs.rename(temporary, file);
}

/**
 * Статус записи по размеру записи в `update.rpf` сейчас: `installed` (наша заплатка на месте), `changed` (по цели лежит что-то
 * другое), `missing` (по цели пусто — её убрали или игру проверили/переустановили).
 */
export function recordStatus(record, overlayBytes) {
  if (overlayBytes === null || overlayBytes === undefined) return "missing";
  return overlayBytes === record.bytes ? "installed" : "changed";
}

/** Слить список педов (`listNpc`) с записями: каждому — `installed: null | { status, options, bytes, installedAt, restorePointId, gameChanged }`. */
export function mergeInstalled(list, records, build) {
  const same = (left, right) =>
    Boolean(left) &&
    Boolean(right) &&
    left.exe === right.exe &&
    left.size === right.size &&
    left.mtimeMs === right.mtimeMs;
  const describe = (record, bytes) =>
    record
      ? {
          status: recordStatus(record, bytes),
          options: record.options,
          bytes: record.bytes,
          installedAt: record.installedAt,
          restorePointId: record.restorePointId || null,
          gameChanged: !same(record.build, build),
        }
      : null;
  return {
    ...list,
    /* Общий архив анимаций — одна запись на всех педов. */
    ...(list.clips
      ? {
          clips: {
            ...list.clips,
            installed: describe(records[CLIPS_ID], list.clips.bytes),
          },
        }
      : {}),
    models: list.models.map((model) => {
      return {
        ...model,
        installed: describe(records[model.id], model.overlay?.bytes),
      };
    }),
  };
}
