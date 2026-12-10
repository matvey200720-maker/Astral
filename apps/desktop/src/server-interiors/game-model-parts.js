/*
 * «Интерьеры серверов», объекты из игры (28.11.2026, int-models, этап 3б): предпросмотр штатной модели игры по имени.
 *
 * Окну для кадра нужны сетка и лист модели, а берёт их главный процесс из игры человека: имя → адрес модели по оглавлению игры (`game.modelAt`), байты —
 * читателем игры, сетки и диффузные листы — тем же разбором, что кадр интерьера (`readDrawable`, `diffuseOf`, `decodeTextureRef`). Отдаётся не готовая
 * сцена, а сырые части: окно собирает из них одну сетку и один лист тем же сборщиком, что у модели из файла (`mergeModelParts` окна), поэтому слои, ручки и
 * отмена у такого объекта общие со своими. Ручка — добавочная ветка запроса сцены (`project-interiors/scene.js`: поле `gameModel` вместо интерьера).
 *
 * Ответ: `{ scene: null, gameModel: { found, reason?, parts, materials, bounds, vertices, triangles } }`.
 *   parts[]     — `{ positions, normals, uvs, indices, material }` (оси разбора `rage-drawable`: Y вверх, как у моделей файла; индекс листа в `materials`);
 *   materials[] — `{ name, width, height, rgba }` (`rgba` — `Uint8Array`) или `null`, если листа нет (ровный серый);
 *   bounds      — `{ min, max }` по вершинам в тех же осях (Y вверх): окно берёт из них длинную сторону для размера, а середину переводит в оси игры (Z вверх).
 * Модель без граней или тяжелее предела (`PLACE_MODEL_MAX_VERTICES`) — `found: true, reason: "tooBig" | "empty"`: окно говорит словами.
 */

import path from "node:path";
import { keysFromDirectory } from "@modovik/rpf7/node";
import {
  decodeTextureRef,
  readDrawable,
  readTextureDictionary,
} from "@modovik/rage-drawable";
import { openResourceWith } from "@modovik/ypt/resource-core";
import {
  PLACE_MODEL_MAX_TRIANGLES,
  PLACE_MODEL_MAX_VERTICES,
} from "@modovik/climb-contract/recolor/place-models";
import { GAME_OBJECT_ARCHETYPE } from "@modovik/climb-contract/recolor/server-interiors/work-game-objects";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "../loader-provisioner.js";
import { inflateRaw } from "../recolor-sheets.js";
import { diffuseOf } from "../recolor-shops-scene.js";
import { openGameNames } from "../project-interiors/game-names.js";
import { joaat } from "../project-interiors/meta.js";

/* Лист предпросмотра — не больше этой стороны: в атласе окна клетка 1024 / сетка, а детали штатного предмета на глаз не теряются. */
export const GAME_MODEL_SHEET_SIDE = 512;
const MAX_RESOURCE_BYTES = 64 * 1024 * 1024;

const stemOf = (address) =>
  String(address)
    .slice(String(address).lastIndexOf("/") + 1)
    .replace(/\.[^.]+$/, "");

/**
 * Части и листы из разобранной модели. `drawable` — первый `drawables[]` `readDrawable`; `textureOf(имя)` — `{ width, height, rgba }` или `null` (лист не нашёлся).
 * Чистая функция: тесты кормят её выдуманной моделью.
 */
export function gameModelParts(drawable, textureOf) {
  const parts = [];
  const materials = [];
  const slotOf = new Map();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let vertices = 0;
  let triangles = 0;
  for (const mesh of drawable?.meshes || []) {
    if (!mesh.positions?.length || !mesh.indices?.length) continue;
    const count = mesh.positions.length / 3;
    vertices += count;
    triangles += Math.floor(mesh.indices.length / 3);
    for (let at = 0; at < mesh.positions.length; at += 3)
      for (let axis = 0; axis < 3; axis += 1) {
        const value = mesh.positions[at + axis];
        if (value < min[axis]) min[axis] = value;
        if (value > max[axis]) max[axis] = value;
      }
    const name = String(diffuseOf(mesh.material) || "").toLowerCase();
    if (!slotOf.has(name)) {
      slotOf.set(name, materials.length);
      const sheet = name ? textureOf(name) : null;
      materials.push(
        sheet ? { name, ...sheet } : { name, width: 0, height: 0, rgba: null },
      );
    }
    parts.push({
      positions: Float32Array.from(mesh.positions),
      normals:
        mesh.normals?.length === mesh.positions.length
          ? Float32Array.from(mesh.normals)
          : new Float32Array(mesh.positions.length)
              .fill(0)
              .map((_, at) => (at % 3 === 2 ? 1 : 0)),
      uvs: mesh.uvs?.length === count * 2 ? Float32Array.from(mesh.uvs) : null,
      indices: Uint32Array.from(mesh.indices),
      material: slotOf.get(name),
    });
  }
  if (!vertices || !triangles) return { reason: "empty" };
  if (
    vertices > PLACE_MODEL_MAX_VERTICES ||
    triangles > PLACE_MODEL_MAX_TRIANGLES
  )
    return { reason: "tooBig", vertices, triangles };
  return { parts, materials, bounds: { min, max }, vertices, triangles };
}

/**
 * Запрос окна `{ gameModel: <имя>, gameRoot, keys }` → ответ (см. шапку). `tools.openGame(gameRoot, keys)` — аренда читателя игры (`leaseGameReader`),
 * `tools.archiveSupport` — ключи чтения архивов; подмены — для тестов (`tools.openNames`).
 */
export async function readGameModelParts(input, stateDir, tools = {}) {
  const name = String(input?.gameModel || "")
    .trim()
    .toLowerCase();
  if (!GAME_OBJECT_ARCHETYPE.test(name))
    return { scene: null, gameModel: { found: false, reason: "name" } };
  const gameRoot = String(input?.gameRoot || "").trim();
  if (!gameRoot || !path.isAbsolute(gameRoot))
    return {
      scene: null,
      needsGame: true,
      reason: "Подключите GTA V: штатные модели берутся из вашей игры.",
    };
  const keysDirectory = await archiveKeysDirectory({
    keys: input?.keys,
    stateDir,
    provision: tools.archiveSupport || provisionArchiveSupport,
  });
  const keys = keysDirectory
    ? await keysFromDirectory(keysDirectory).catch(() => null)
    : null;
  const names = await (tools.openNames || openGameNames)(gameRoot, {
    keys,
    cacheFile: path.join(stateDir, "project-interiors", "game-names.json"),
  }).catch(() => null);
  if (!names)
    return {
      scene: null,
      needsGame: true,
      reason: "Подключите GTA V: штатные модели берутся из вашей игры.",
    };
  const address = names.modelAt(joaat(name) >>> 0);
  if (!address)
    return { scene: null, gameModel: { found: false, reason: "absent" } };
  const reader = await tools.openGame(gameRoot, keys);
  try {
    const bytes = await reader.read(address);
    if (!bytes || bytes.length > MAX_RESOURCE_BYTES)
      return { scene: null, gameModel: { found: false, reason: "unreadable" } };
    const drawable = readDrawable(
      openResourceWith(new Uint8Array(bytes), inflateRaw),
      {
        inflateRaw,
        kind: address.split(".").pop(),
      },
    ).drawables[0];
    /* Листы: сама модель → словарь с именем модели → словарь по имени файла (как ищет игра). */
    const dictionaries = new Map();
    const refsAt = async (at) => {
      if (!at) return [];
      if (!dictionaries.has(at)) {
        dictionaries.set(
          at,
          (async () => {
            const data = await reader.read(at).catch(() => null);
            if (!data || data.length > MAX_RESOURCE_BYTES) return [];
            try {
              return readTextureDictionary(
                openResourceWith(new Uint8Array(data), inflateRaw),
              );
            } catch {
              return [];
            }
          })(),
        );
      }
      return dictionaries.get(at);
    };
    const embedded = drawable?.embeddedTextures || [];
    const tables = [
      embedded,
      await refsAt(names.sheetAt(joaat(name) >>> 0)),
      await refsAt(names.sheetAt(joaat(stemOf(address)) >>> 0)),
    ];
    const textureOf = (textureName) => {
      for (const refs of tables) {
        const ref = refs.find(
          (item) => String(item.name).toLowerCase() === textureName,
        );
        if (!ref) continue;
        try {
          const decoded = decodeTextureRef(ref, {
            maxSize: GAME_MODEL_SHEET_SIDE,
          });
          return {
            width: decoded.width,
            height: decoded.height,
            rgba: new Uint8Array(decoded.rgba),
          };
        } catch {
          return null;
        }
      }
      return null;
    };
    const built = gameModelParts(drawable, textureOf);
    if (built.reason)
      return { scene: null, gameModel: { found: true, ...built } };
    return { scene: null, gameModel: { found: true, name, address, ...built } };
  } finally {
    await reader.close?.();
  }
}
