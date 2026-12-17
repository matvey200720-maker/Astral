/*
 * Облачные шапки автора для кадра неба (владелец 13.11.2026, приёмка 16.12.2026: обложка облаков — небо с облаками автора, а не листы текстур).
 *
 * Шапки игры движок читает из `v_clouds.rpf` в папке игры (`extract-cloud-hats`, `cloud-hats.js`). Здесь тот же ход получает архив автора: он кладётся
 * под своим именем и без изменений во временный `x64b.rpf` по пути игры, и движок выкладывает из него модели и листы так же, как из игры. Имя и длина
 * архива прежние: ключ шифрования у архивов игры выбирается по ним. Папка игры при этом только читается.
 *
 *   • часть несёт архив целиком — в кадре ровно то, что в нём лежит (в игре он заменяет архив облаков целиком);
 *   • часть несёт россыпь моделей и словарей — они встают в архив игры на место одноимённых, как при установке.
 *
 * `changed` — что у автора не так, как в игре, по выложенному: имена моделей и листов. По ним окно выбирает шапку, на которой видна работа автора.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { RPF7_MAGIC, RPF_ENCRYPTION } from "@modovik/rpf7";
import { keysFromDirectory } from "@modovik/rpf7/node";
import { readCloudHatTexture, readCloudHats } from "./cloud-hats.js";
import { gamePartsReader } from "./part-sheets.js";

const BLOCK = 512;
const DIRECTORY = 0x7fffff00;
const RSC7 = 0x37435352;
/* Размер записи в оглавлении — 24 бита. */
const ENTRY_LIMIT = 0xffffff;

const CLOUDS_FILE = "v_clouds.rpf";
const CLOUDS_ENTRY = `levels/gta5/cloudhats/${CLOUDS_FILE}`;

const alignBlock = (size) => Math.ceil(size / BLOCK);
const isResource = (bytes) => bytes.length > 16 && new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true) === RSC7;

/* Дерево из путей: `{ dirs: Map, files: Map }`. */
function treeOf(files) {
  const root = { dirs: new Map(), files: new Map() };
  for (const { path: entry, bytes } of files) {
    const steps = String(entry).split("/");
    const leaf = steps.pop();
    let at = root;
    for (const step of steps) {
      if (!at.dirs.has(step)) at.dirs.set(step, { dirs: new Map(), files: new Map() });
      at = at.dirs.get(step);
    }
    at.files.set(leaf, bytes);
  }
  return root;
}

/* Записи в ширину: у каталога дети лежат подряд. */
function entriesOf(root) {
  const entries = [{ name: "", dir: root }];
  for (let at = 0; at < entries.length; at += 1) {
    const { dir } = entries[at];
    if (!dir) continue;
    const children = [...[...dir.dirs].map(([name, value]) => ({ name, dir: value })), ...[...dir.files].map(([name, bytes]) => ({ name, bytes }))];
    children.sort((left, right) => (left.name < right.name ? -1 : 1));
    entries[at].start = entries.length;
    entries[at].count = children.length;
    entries.push(...children);
  }
  return entries;
}

/**
 * Архив RPF7 с открытым оглавлением из файлов `[{ path, bytes }]`: ресурсы (`RSC7`) — записями ресурсов, прочее — как есть, без сжатия.
 * @returns {Buffer}
 */
export function openArchive(files) {
  const entries = entriesOf(treeOf(files));
  const names = Buffer.from(entries.map(({ name }) => `${name}\0`).join(""), "latin1");
  const namesSize = Math.ceil(names.length / 16) * 16;
  const table = Buffer.alloc(entries.length * 16);
  let block = alignBlock(16 + table.length + namesSize);
  let nameAt = 0;
  const bodies = [];
  entries.forEach((entry, index) => {
    const at = index * 16;
    const { bytes } = entry;
    if (entry.dir) {
      table.writeUInt32LE(nameAt, at);
      table.writeUInt32LE(DIRECTORY, at + 4);
      table.writeUInt32LE(entry.start, at + 8);
      table.writeUInt32LE(entry.count, at + 12);
    } else {
      const resource = isResource(bytes);
      if (resource && bytes.length > ENTRY_LIMIT) throw new RangeError(`${entry.name}: ресурс больше, чем помещается в запись архива.`);
      table.writeUInt16LE(nameAt, at);
      table.writeUIntLE(resource ? bytes.length : 0, at + 2, 3);
      table.writeUIntLE(resource ? block | 0x800000 : block, at + 5, 3);
      if (resource) Buffer.from(bytes.buffer, bytes.byteOffset + 8, 8).copy(table, at + 8);
      else table.writeUInt32LE(bytes.length, at + 8);
      bodies.push({ bytes, offset: block * BLOCK });
      block += alignBlock(bytes.length);
    }
    nameAt += entry.name.length + 1;
  });
  if (nameAt > 0xffff) throw new RangeError("Имён больше, чем помещается в оглавление архива.");
  const out = Buffer.alloc(block * BLOCK);
  out.writeUInt32LE(RPF7_MAGIC, 0);
  out.writeUInt32LE(entries.length, 4);
  out.writeUInt32LE(namesSize, 8);
  out.writeUInt32LE(RPF_ENCRYPTION.OPEN, 12);
  table.copy(out, 16);
  names.copy(out, 16 + table.length);
  for (const { bytes, offset } of bodies) out.set(bytes, offset);
  return out;
}

const baseName = (value) => String(value || "").replaceAll("\\", "/").split("/").pop();
const lowerKeys = (object) => new Map(Object.entries(object || {}).map(([key, value]) => [key.toLowerCase(), value]));
const digest = (bytes) => createHash("sha256").update(new Uint8Array(bytes)).digest("hex");

/* Имена того, что у автора есть и чего в игре нет либо оно там другое. `same(имя, свое, игры)` — сверка одной пары. */
async function changedNames(own, stock, same) {
  const game = lowerKeys(stock);
  const changed = [];
  for (const [name, value] of lowerKeys(own)) if (!game.has(name) || !(await same(name, value, game.get(name)))) changed.push(name);
  return changed.sort();
}

/* Архив облаков игры: обновление главнее базового — тот же порядок, что у движка. */
const STOCK_PLACES = Object.freeze([`update/update.rpf:x64/${CLOUDS_ENTRY}`, `x64b.rpf:${CLOUDS_ENTRY}`]);

/** Файлы архива облаков игры: `[{ name, bytes }]`. Нет ни одного — ошибка. */
async function stockCloudFiles({ gameRoot, keys }) {
  const reader = gamePartsReader(gameRoot, await keysFromDirectory(keys));
  try {
    for (const place of STOCK_PLACES) {
      const found = await reader.list(place).catch(() => []);
      if (!found.length) continue;
      const files = [];
      for (const address of found) files.push({ name: baseName(address), bytes: await reader.read(address) });
      return files;
    }
  } finally {
    await reader.close();
  }
  throw new Error(`в архивах игры нет ${CLOUDS_ENTRY}`);
}

/* Архив, который увидит игра: целиком от автора либо игровой, в котором файлы автора встали на место одноимённых. */
async function installedClouds(files, game, stockFiles) {
  const whole = files.find((file) => baseName(file.name).toLowerCase() === CLOUDS_FILE);
  if (whole) return whole.bytes;
  const merged = new Map();
  for (const { name, bytes } of [...(await stockFiles(game)), ...files]) merged.set(baseName(name).toLowerCase(), bytes);
  return openArchive([...merged].map(([name, bytes]) => ({ path: name, bytes })));
}

/**
 * Шапки автора: `{ answer, texture(name), close() }`. `answer` — ответ `readCloudHats` (опись, купол игры) и `changed: { drawables, sheets }`.
 * `files` — файлы облаков части `[{ name, bytes }]`: архив `v_clouds.rpf` целиком или россыпь; `game` — `{ gameRoot, keys, strictSources }` игры.
 * Временная папка — `<stateDir>/author-clouds/<номер>`, её убирает `close()`.
 */
export async function openAuthorClouds({ files, game, stateDir, context, tools = {} }) {
  const inner = await installedClouds(files, game, tools.stockFiles || stockCloudFiles);
  const home = path.join(stateDir, "author-clouds", digest(inner).slice(0, 16));
  const mod = { gameRoot: path.join(home, "game"), keys: game.keys };
  const modState = path.join(home, "state");
  const close = () => fs.rm(home, { recursive: true, force: true });
  try {
    await close();
    await fs.mkdir(mod.gameRoot, { recursive: true });
    /* Движок узнаёт папку игры по имени программы; здесь это пустой файл, запускать в нём нечего. */
    await fs.writeFile(path.join(mod.gameRoot, "GTA5.exe"), "");
    await fs.writeFile(path.join(mod.gameRoot, "x64b.rpf"), openArchive([{ path: CLOUDS_ENTRY, bytes: inner }]));
    const own = (await readCloudHats(mod, context, modState, tools)).manifest;
    const stock = await readCloudHats(game, context, stateDir, tools);
    const sheetOf = (input, state) => (name) => readCloudHatTexture({ ...input, name }, context, state);
    const ownSheet = sheetOf(mod, modState);
    const gameSheet = sheetOf(game, stateDir);
    const changed = {
      drawables: await changedNames(own.drawables, stock.manifest.drawables, (_name, mine, theirs) => JSON.stringify(mine) === JSON.stringify(theirs)),
      sheets: await changedNames(own.textures, stock.manifest.textures, async (name) => digest(await ownSheet(name)) === digest(await gameSheet(name))),
    };
    return { answer: { source: "author", manifest: own, skyDome: stock.skyDome, changed }, texture: ownSheet, close };
  } catch (error) {
    await close();
    throw error;
  }
}
