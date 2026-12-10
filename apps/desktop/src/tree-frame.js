/*
 * Дерево кадра плитки «Деревья»: модель из игры игрока одним GLB.
 *
 * Деревья игры — `.ydr` (чаще) и `.yft`; листва — карточки с вырезом по
 * прозрачности листа, кора — обычные поверхности. Здесь модель читается
 * ближним уровнем (`readDrawable`), листы берутся из самой модели или из
 * словаря рядом (`<имя словаря>.ytd` в той же папке архива), и всё складывается в
 * GLB (`writeGlb`): листва — с вырезом (`MASK`), кора — непрозрачная.
 * Теневая сетка `trees_shadow_proxy` в кадр не идёт — игра рисует её только в
 * карту теней. Вершины переведены в оси игры (Z вверх, `axes.js`): в них же
 * лежат точки кроны из описи и рой листьев кадра.
 *
 * Только чтение: ничего в игру не пишется и на диск не кладётся.
 */

import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import { inflateResource } from "@modovik/native-rs";
import { openResourceWith } from "@modovik/ypt/resource-core";
import { writeGlb } from "@modovik/rage-drawable/glb";
import { keysFromDirectory } from "@modovik/rpf7/node";
import {
  decodeTextureRef,
  readDrawable,
  readTextureDictionary,
} from "@modovik/rage-drawable";
import TREE_SET from "@modovik/tree-fx/tree-set.js";
import { gamePositions } from "@modovik/tree-fx/axes.js";
import {
  isLeafMaterial,
  isShadowOnlyMaterial,
} from "@modovik/tree-fx/leaf-materials.js";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";
import { createGameReader } from "./optimization-layers.js";

const SHEET_MAX_SIZE = 1024;
const GLB_LIMIT_BYTES = 32 * 1024 * 1024;
const LEAF_CUTOFF = 0.4;
const MODEL_NAME = /^[a-z0-9_]{1,64}$/;

const REASON_NO_GAME = "Подключите GTA V: дерево кадра берётся из вашей игры.";
const REASON_NO_TREE = "Этого дерева нет в вашей игре.";
const REASON_NOTHING =
  "У этого дерева нет видимой модели — в кадре его не показать.";
const REASON_TOO_BIG = "Дерево из игры слишком велико для кадра.";

const unavailable = (reason) => ({ status: "unavailable", reason });
const inflateRaw = (bytes, size) => inflateResource(bytes, size);
const viewOf = ({ buffer, byteOffset, byteLength }) =>
  new Uint8Array(buffer, byteOffset, byteLength);

const defaultTools = () => ({
  archiveSupport: provisionArchiveSupport,
  openGame: async (gameRoot, keys) =>
    createGameReader(gameRoot, await keysFromDirectory(keys || "")),
});

/** Папка архива модели: `x64f.rpf:levels/…/v_bush.rpf` из адреса файла. */
const folderOf = (address) => address.slice(0, address.lastIndexOf("/"));

const diffuseName = (material) =>
  String(
    material?.textures?.diffuse?.name ?? material?.textures?.diffuse ?? "",
  ).toLowerCase();

/* Лист в PNG (листва — с прозрачностью) или JPEG (кора, без неё). */
async function encodeSheet(decoded, withAlpha) {
  const { rgba, width, height } = decoded;
  const pixels = sharp(
    Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength),
    {
      raw: { width, height, channels: 4 },
    },
  );
  const encoded = await (
    withAlpha
      ? pixels.png({ compressionLevel: 8 })
      : pixels.removeAlpha().jpeg({ quality: 88 })
  ).toBuffer();
  return {
    bytes: new Uint8Array(
      encoded.buffer,
      encoded.byteOffset,
      encoded.byteLength,
    ),
    mimeType: withAlpha ? "image/png" : "image/jpeg",
  };
}

/** Листы: встроенные в модель сильнее словаря рядом. */
function sheetsOf(drawable, dictionaries) {
  const sheets = new Map();
  const add = (list) => {
    for (const ref of list || []) {
      const key = String(ref?.name || "").toLowerCase();
      if (key && !sheets.has(key)) sheets.set(key, ref);
    }
  };
  add(drawable.embeddedTextures);
  for (const bytes of dictionaries) {
    try {
      add(readTextureDictionary(openResourceWith(bytes, inflateRaw)));
    } catch {
      /* словарь не читается — берём остальные */
    }
  }
  return sheets;
}

/**
 * GLB дерева из разобранной модели. `drawable` — `readDrawable(...).drawables[0]`,
 * `dictionaries` — байты словарей рядом. Возвращает `{ glb, leaf, bark, skipped }`:
 * сколько сеток листвы и коры в кадре и сколько теневых пропущено.
 */
export async function buildTreeFrameGlb(
  drawable,
  dictionaries = [],
  { name = "tree" } = {},
) {
  const sheets = sheetsOf(drawable, dictionaries);
  const materials = [];
  const images = [];
  const slots = new Map();
  const imageSlots = new Map();
  const imageOf = async (sheet, withAlpha) => {
    const key = `${sheet}|${withAlpha}`;
    if (imageSlots.has(key)) return imageSlots.get(key);
    let slot = null;
    try {
      const ref = sheets.get(sheet);
      const decoded =
        ref?.complete === false
          ? null
          : decodeTextureRef(ref, { maxSize: SHEET_MAX_SIZE });
      if (decoded?.rgba)
        slot = images.push(await encodeSheet(decoded, withAlpha)) - 1;
    } catch {
      slot = null;
    }
    imageSlots.set(key, slot);
    return slot;
  };
  const meshes = [];
  const count = { leaf: 0, bark: 0, skipped: 0 };
  for (const mesh of drawable.meshes || []) {
    const material =
      mesh.material || drawable.materials?.[mesh.shaderIndex] || null;
    if (isShadowOnlyMaterial(material)) {
      count.skipped += 1;
      continue;
    }
    const leaf = isLeafMaterial(material);
    const sheet = diffuseName(material);
    const key = `${leaf ? "leaf" : "bark"}|${sheet}`;
    if (!slots.has(key)) {
      const image = sheet ? await imageOf(sheet, leaf) : null;
      slots.set(
        key,
        materials.push({
          name: sheet || (leaf ? "leaves" : "bark"),
          ...(image === null ? {} : { baseColorTexture: image }),
          ...(image === null
            ? {
                baseColorFactor: leaf
                  ? [0.22, 0.4, 0.16, 1]
                  : [0.3, 0.22, 0.16, 1],
              }
            : {}),
          ...(leaf ? { alphaMode: "mask", alphaCutoff: LEAF_CUTOFF } : {}),
          doubleSided: leaf,
          extras: { role: leaf ? "leaf" : "bark", textured: image !== null },
        }) - 1,
      );
    }
    count[leaf ? "leaf" : "bark"] += 1;
    meshes.push({
      name: leaf ? "leaf" : "bark",
      positions: gamePositions(mesh.positions),
      ...(mesh.normals ? { normals: gamePositions(mesh.normals) } : {}),
      ...(mesh.uvs ? { uvs: mesh.uvs } : {}),
      indices: mesh.indices,
      material: slots.get(key),
    });
  }
  if (!meshes.length) return null;
  return { glb: writeGlb({ meshes, materials, images, name }), ...count };
}

/*
 * Материал для окна — то, что читают отборы дерева (`tree-fx/bark.js`,
 * `leaf-materials.js`): хеш и имя шейдера, файл шейдера (по ним узнаётся декаль:
 * без `shader` и `shaderFile` она не исключалась бы, если у неё нет blend),
 * вырез и имя листа. Листы и лишнее в ответ не идут.
 */
const plainMaterial = (material) =>
  material && {
    name: material.name,
    shaderHash: material.shaderHash,
    ...(material.shader === undefined ? {} : { shader: material.shader }),
    ...(material.shaderFile === undefined
      ? {}
      : { shaderFile: material.shaderFile }),
    alphaMode: material.alphaMode,
    textures: { diffuse: diffuseName(material) },
  };

/*
 * Модель для гирлянды кадра (`garland-preview.js`): сетки как у читалки (Y вверх)
 * и их материалы. Плоский разбор не беднее полного: кроме собственного
 * материала сетки идут список материалов модели и номер материала у каждой
 * сетки — отборы берут материал и по номеру, и из самой сетки.
 */
export function plainDrawable(drawable) {
  return {
    ...(Array.isArray(drawable.materials)
      ? { materials: drawable.materials.map(plainMaterial) }
      : {}),
    meshes: (drawable.meshes || []).map((mesh) => {
      const material =
        mesh.material || drawable.materials?.[mesh.shaderIndex] || null;
      return {
        /* Копии на своих буферах: через IPC иначе поехал бы весь буфер читалки. */
        positions: mesh.positions.slice(),
        indices: mesh.indices.slice(),
        ...(mesh.shaderIndex === undefined
          ? {}
          : { shaderIndex: mesh.shaderIndex }),
        material: plainMaterial(material),
      };
    }),
  };
}

/**
 * Дерево кадра: `({ gameRoot, model, keys? }, context, stateDir)` → `{ status: "ready", glb, tree }`
 * или `{ status: "unavailable", reason }`. `tree` — `{ model, leaf, bark,
 * skipped }`. `tools` — подмена чтения игры для теста.
 */
export async function readTreeFrame(input, _context, stateDir, tools = {}) {
  const t = { ...defaultTools(), ...tools };
  const root = String(input?.gameRoot || "").trim();
  if (!root || !path.isAbsolute(root)) return unavailable(REASON_NO_GAME);
  const model = String(input?.model || "").toLowerCase();
  const tree = MODEL_NAME.test(model)
    ? TREE_SET.trees.find((item) => item.model === model)
    : null;
  if (!tree) return unavailable(REASON_NO_TREE);
  const keys = await archiveKeysDirectory({
    keys: input?.keys,
    stateDir,
    provision: t.archiveSupport,
  });
  const game = await t.openGame(path.resolve(root), keys);
  try {
    const entry = await game.read(tree.file).catch(() => null);
    if (!entry) return unavailable(REASON_NO_TREE);
    const kind = tree.kind === "yft" ? "yft" : "ydr";
    const { drawables } = readDrawable(viewOf(entry), {
      inflateRaw: zlib.inflateRawSync,
      kind,
    });
    const drawable = drawables[0];
    if (!drawable) return unavailable(REASON_NOTHING);
    const dictionaries = [];
    if (tree.txd) {
      const folder = folderOf(tree.file);
      for (const at of [
        `${folder}/${tree.txd}.ytd`,
        `${folder}/${tree.txd}+hidr.ytd`,
      ]) {
        const found = await game.read(at).catch(() => null);
        if (found) dictionaries.push(viewOf(found));
      }
    }
    const built = await buildTreeFrameGlb(drawable, dictionaries, {
      name: model,
    });
    if (!built) return unavailable(REASON_NOTHING);
    if (built.glb.byteLength > GLB_LIMIT_BYTES)
      return unavailable(REASON_TOO_BIG);
    const { buffer, byteOffset, byteLength } = built.glb;
    return {
      status: "ready",
      glb: buffer.slice(byteOffset, byteOffset + byteLength),
      /* Разбор модели для гирлянды кадра: сетки в осях читалки и материалы без листов. */
      drawable: plainDrawable(drawable),
      tree: {
        model,
        leaf: built.leaf,
        bark: built.bark,
        skipped: built.skipped,
      },
    };
  } finally {
    await game.close?.();
  }
}
