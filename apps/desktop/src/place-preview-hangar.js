import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import * as hangarProps from "./hangar-stock-props.js";
import { FILL_GAME } from "./mod-model-scene.js";
import { modPlaceScene, placedModModels } from "./mod-place-scene.js";
import { gameBytesOf } from "./part-sheets.js";
import * as isolation from "./place-isolation.js";
import * as interiorsMeta from "./project-interiors/meta.js";

/*
 * Ангар автора для предпросмотра мест (WP5, P2, 28.11.2026): сцена «ангар автора» — модели автора на местах штатного ангара, вещи ангара из игры — собирается в нити теми же шагами и теми же
 * функциями, что печь обложек (`part-covers.js: HANGAR_STEPS`, `hangarGear`), только без съёмки кадра: окно получает сцену ARS1 и листы автора и рисует кадр `hangar-inside` само.
 *
 * Дубль `part-covers.js: hangarGear / gameNames` (около 30 строк): печь зовёт нить листов через главный поток, здесь мы уже в нити и читаем игру напрямую; убрать дубль после согласования
 * с владельцем `part-covers.js` (вынести общую `buildHangarPlace(job)`). Подсказку адресов листов штатного ангара (`hangarHint`) главный процесс из папки веб-ресурсов не читает — её присылает окно.
 *
 * Запрос: `{ files: [{ name, path }], hint: [{ game, texture }], root, keysDirectory }`. Ответ: `{ scene: ArrayBuffer, sheets: [{ key, bytes: ArrayBuffer }] (только листы автора),
 * game: [{ game, texture }] (листы игры, которые окно читает само), frame: "hangar-inside", models, placed, sceneBytes }` или `null`, если на местах ангара моделей автора нет.
 */

export const HANGAR_FRAME = "hangar-inside";

const exactBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/** Подсказка «имя листа → адрес словаря» из записей штатной сцены ангара, что прислало окно: первая запись имени побеждает (как `hangarHint`). */
export function hintOf(entries) {
  const hint = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry?.game || !entry?.texture) continue;
    const key = String(entry.texture).toLowerCase();
    if (key && !hint.has(key)) hint.set(key, String(entry.game));
  }
  return hint;
}

// Словарь имён игры: sheetAt(txd) или null, если любой шаг цепочки отказал (дубль part-covers.js gameNames).
const gameNames = (source) =>
  import("@modovik/rpf7/node")
    .then(({ keysFromDirectory }) => keysFromDirectory(source.keys))
    .then(async (keys) => {
      const { openGameNames } = await import("./project-interiors/game-names.js");
      const cacheFile = path.join(os.tmpdir(), "astral-cover-game-names.json");
      return openGameNames(source.root, { keys, cacheFile });
    })
    .then((names) => (txd) => names.sheetAt(isolation.joaatName(txd)))
    .catch(() => null);

// Вещи игры в ангаре: подсказка листов, опись места, словарь имён, вещи (дубль part-covers.js hangarGear).
export async function hangarGear(source, hangar, hint) {
  const plan = await isolation.readPlaceIsolation("hangar");
  const sheetAt = await gameNames(source);
  const read = (at) => gameBytesOf({ root: source.root, keysDirectory: source.keys, at });
  const { centre, boxes } = hangar;
  const props = { plan, centre, box: boxes.interior, read, readMap: interiorsMeta.readMapData, sheetAt };
  const extras = await hangarProps.hangarStockProps(props).catch(() => []);
  return { stock: { read, hint, fallback: FILL_GAME }, extras };
}

/**
 * Сцена ангара автора. `deps` — подмена для проверок: `gear(source, hangar, hint)`, `inventory`.
 * Без игры (`root` пусто) вещей игры нет — как у печи без источника листов.
 */
export async function hangarPlace({ files = [], hint = [], root = "", keysDirectory = "" } = {}, deps = {}) {
  const inventory = deps.inventory || (await import("@modovik/climb-contract/recolor/hangar")).HANGAR_INVENTORY;
  const hangar = inventory.hangar;
  const places = hangar.placements || [];
  const models = [];
  for (const file of files) {
    if (!/\.ydr$/i.test(String(file?.name || ""))) continue;
    const raw = await fs.readFile(file.path).catch(() => null);
    if (raw?.length) models.push({ name: String(file.name), bytes: new Uint8Array(raw) });
  }
  if (!placedModModels(places, models).length) return null;
  const source = root ? { root, keys: keysDirectory } : null;
  const gear = source ? await (deps.gear || hangarGear)(source, hangar, hintOf(hint)) : { stock: null, extras: [] };
  const scene = await modPlaceScene({ placements: [...places, ...gear.extras], files: models, centre: hangar.centre, stock: gear.stock });
  if (!scene) return null;
  return {
    scene: exactBuffer(scene.bytes),
    sheets: scene.sheets.filter((sheet) => sheet?.bytes?.length).map((sheet) => ({ key: sheet.key, bytes: exactBuffer(sheet.bytes) })),
    game: scene.game,
    frame: HANGAR_FRAME,
    models: models.length,
    placed: places.length,
  };
}
