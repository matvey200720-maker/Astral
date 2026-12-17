/*
 * Вещи комнаты, которые автор положил в другую часть того же редукса (SMOG KILLA, 16.12.2026): комната Ammu-Nation лежит в «Магазинах», а автоматы
 * `prop_vend_soda_01/02`, `prop_vend_snak_01` с его листами — в «Арене». Печь видела только файлы своей части и ставила в комнату штатные автоматы игры.
 * Комната называет вещи хешами имён; по ним у соседних частей берутся модели и словари с тем же именем (и словари высокого качества `имя+hidr.ytd`).
 */

import fs from "node:fs/promises";
import path from "node:path";
import { joaatName } from "./place-isolation.js";

const MODEL_OR_SHEET = /\.(ydr|yft|ydd|ytd)$/i;
const QUALITY_SUFFIX = /\+hi(dr|fr)?$/;

/** Взятое у соседей не больше этого (байт): вещи комнаты весят единицы мегабайт, остальное — чужая часть целиком. */
export const ROOM_BORROWED_BYTES = 96 * 1024 * 1024;

const readJson = (file) => fs.readFile(file, "utf8").then(JSON.parse, () => null);
const lastName = (record) => path.basename(String(record?.entry || record?.target || "").replaceAll("\\", "/")).toLowerCase();

/** Хеш вещи по имени файла: `prop_atm_02+hidr.ytd` — словарь вещи `prop_atm_02`. */
export const thingHash = (name) => joaatName(String(name).toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(QUALITY_SUFFIX, "")) >>> 0;

/**
 * Файлы вещей из других частей того же редукса: `[{ name, bytes }]`. Имя, что встретилось раньше, не повторяется.
 * @param {object} options
 * @param {Iterable<number>} options.hashes хеши имён вещей комнаты, которых нет среди файлов части
 * @param {string} options.directory папка части
 * @param {() => Promise<[string, string][]>} options.everySibling все части партии: `[id, папка]`
 * @param {number} [options.limit] предел байт; что не влезло, не берётся
 */
export async function siblingRoomFiles({ hashes, directory, everySibling, limit = ROOM_BORROWED_BYTES }) {
  const wanted = new Set([...hashes].map((hash) => hash >>> 0));
  if (!wanted.size || typeof everySibling !== "function") return [];
  const own = await readJson(path.join(directory, "part.json"));
  if (!own?.redux) return [];
  const found = new Map();
  let spent = 0;
  for (const [, home] of await everySibling()) {
    const root = path.resolve(home);
    if (root === path.resolve(directory)) continue;
    if ((await readJson(path.join(root, "part.json")))?.redux !== own.redux) continue;
    const spec = await readJson(path.join(root, "mod.json"));
    for (const record of spec?.files || []) {
      const name = lastName(record);
      if (!record?.source || found.has(name) || !MODEL_OR_SHEET.test(name) || !wanted.has(thingHash(name))) continue;
      const file = path.resolve(root, record.source);
      if (!file.startsWith(root + path.sep)) continue;
      const bytes = await fs.readFile(file).catch(() => null);
      if (!bytes?.length || spent + bytes.length > limit) continue;
      spent += bytes.length;
      found.set(name, { name, bytes: new Uint8Array(bytes) });
    }
  }
  return [...found.values()];
}
