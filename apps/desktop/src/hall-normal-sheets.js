/*
 * Карты нормалей деталей зала арены (03.12.2026, «всё один к одному с игрой»).
 *
 * Конвертер кладёт в GLB только диффуз, а у стен, кирпича, мебели и стекла игра рисует ещё и карту нормалей — рельеф. Пока деталь собирается (рабочая папка жива: исходная модель
 * `.ydr` и словари `.ytd` рядом), по самой модели находятся листы нормалей её материалов — встроенный в `.ydr` главнее словаря, словари — по порядку списка конвертера, как у диффуза.
 * Лист переводится в тот же вид, что даёт читатель игры сценам мастерской (`workshop-textures.js`: `normalMapRgba`, XYZ в RGB), сторона не больше `NORMAL_SIDE`, WebP БЕЗ потерь
 * (сжатие с потерями мнёт наклоны) и ложится в GLB обычным способом glTF: изображение, текстура и `normalTexture` материала. Так лист живёт в кэше зала вместе с деталью, а сцена зала
 * (`arena-hall-scene.js`) берёт его оттуда, не читая ни модели, ни словарей.
 *
 * Только когда сетки GLB и модели совпадают (по порядку, по листу диффуза в имени материала) или лист нормали по диффузу однозначен; иначе — те же байты. Шейдеры «не цвет»
 * (`decal_normal_only`, `decal_spec_only`, `decal_dirt`) не трогаются: в сцену они не идут. Блеск и второй сэмплер нормали у `*_detail` — вне этой доводки.
 */

import fs from "node:fs/promises";

import sharp from "sharp";
import { decodeTextureRef, normalMapRgba, readDrawable, readTextureDictionary } from "@modovik/rage-drawable";
import { inflateRawNode } from "@modovik/rpf7/node";

import { NOT_COLOUR_SHADER } from "./arena-hall-scene.js";
import { paintModelFile } from "./hall-vertex-colour.js";

/** Сторона листа нормали, не больше (диффуз зала остаётся стороной до 1024). */
export const NORMAL_SIDE = 512;

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

const lower = (value) => String(value || "").toLowerCase();

/* Счётчики для замера доводки (мс): чтение модели, разбор словарей, перевод и кодирование листов; сколько деталей и листов. Читает проба, поведения не меняют. */
export const normalStats = { pieces: 0, notModel: 0, withNormals: 0, sheets: 0, modelMs: 0, dictionaryMs: 0, sheetMs: 0, totalMs: 0 };
const clock = () => Number(process.hrtime.bigint() / 1000n) / 1000;
/* Детали, у которых нормаль в модели есть, а в GLB она не легла, и почему (первые 40): для пробы, не для журнала приложения. */
export const normalMisses = [];
const note = (file, why) => {
  if (normalMisses.length < 40) normalMisses.push(`${String(file).split(/[\\/]/).pop()}: ${why}`.slice(0, 600));
};

/* GLB → описание и двоичный кусок (как есть, с добавкой выравнивания). `null` — не GLB конвертера. */
function parseGlb(bytes) {
  if (bytes.length < 20 || bytes.toString("latin1", 0, 4) !== "glTF") return null;
  let json = null;
  let bin = null;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const length = bytes.readUInt32LE(at);
    const type = bytes.readUInt32LE(at + 4);
    if (at + 8 + length > bytes.length) return null;
    const chunk = bytes.subarray(at + 8, at + 8 + length);
    if (type === JSON_CHUNK) json = JSON.parse(chunk.toString("utf8"));
    else if (type === BIN_CHUNK && !bin) bin = chunk;
    at += 8 + length + ((4 - (length % 4)) % 4);
  }
  return json ? { json, bin: bin || Buffer.alloc(0) } : null;
}

const padded = (data, fill) => {
  const rest = (4 - (data.length % 4)) % 4;
  return rest ? Buffer.concat([data, Buffer.alloc(rest, fill)]) : data;
};

/* Описание и двоичный кусок → GLB. */
function buildGlb(json, bin) {
  const text = padded(Buffer.from(JSON.stringify(json), "utf8"), 0x20);
  const data = padded(bin, 0);
  const chunk = (type, body) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(body.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, body]);
  };
  const head = Buffer.alloc(12);
  head.write("glTF", 0, "latin1");
  head.writeUInt32LE(2, 4);
  const out = Buffer.concat([head, chunk(JSON_CHUNK, text), chunk(BIN_CHUNK, data)]);
  out.writeUInt32LE(out.length, 8);
  return out;
}

/* Словари группы деталей: один разбор на список конвертера (`ctx.textures` один на группу), имя → лист (первый по порядку списка) или `null`. */
const dictionaryState = new WeakMap();

async function fromDictionaries(textures, name) {
  if (!Array.isArray(textures) || !textures.length) return null;
  let state = dictionaryState.get(textures);
  if (!state) {
    state = { next: 0, maps: [], found: new Map() };
    dictionaryState.set(textures, state);
  }
  if (state.found.has(name)) return state.found.get(name);
  for (let at = 0; at < textures.length; at += 1) {
    if (at >= state.next) {
      let map = new Map();
      const began = clock();
      try {
        for (const ref of readTextureDictionary(new Uint8Array(await fs.readFile(String(textures[at]))), { inflateRaw: inflateRawNode }))
          if (!map.has(lower(ref.name))) map.set(lower(ref.name), ref);
      } catch {
        map = new Map();
      }
      normalStats.dictionaryMs += clock() - began;
      state.maps[at] = map;
      state.next = at + 1;
    }
    const ref = state.maps[at].get(name);
    if (ref) {
      state.found.set(name, ref);
      return ref;
    }
  }
  state.found.set(name, null);
  return null;
}

/* Лист нормали в виде, который ждёт кадр: XYZ в RGB, не больше `NORMAL_SIDE`, WebP без потерь (как у читателя игры: `removeAlpha`, `lossless`, `effort: 4`). */
async function normalSheet(ref) {
  const began = clock();
  try {
    return await normalSheetOf(ref);
  } finally {
    normalStats.sheetMs += clock() - began;
    normalStats.sheets += 1;
  }
}

async function normalSheetOf(ref) {
  const level = decodeTextureRef(ref, { maxSize: NORMAL_SIDE });
  const rgba = normalMapRgba(level.rgba, ref.format);
  let image = sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), { raw: { width: level.width, height: level.height, channels: 4 } }).removeAlpha();
  /* У листа без уменьшенных уровней сторона может остаться больше предела. */
  if (Math.max(level.width, level.height) > NORMAL_SIDE) image = image.resize({ width: NORMAL_SIDE, height: NORMAL_SIDE, fit: "inside", withoutEnlargement: true });
  return image.webp({ lossless: true, effort: 4 }).toBuffer();
}

/* Лист диффуза в имени материала конвертера («шейдер|лист»), у сетки без листа — `flat`. */
const sheetOfPrimitive = (json, primitive) => lower(String(json.materials?.[primitive?.material]?.name || "").split("|").slice(1).join("|"));
const sheetOfMesh = (mesh) => lower(mesh?.material?.textures?.diffuse || "flat");

/**
 * Какой лист нормали у каждого примитива GLB: массив имён (строчные) или `null`, по номеру примитива.
 * Сетки по порядку те же — берётся нормаль своей сетки; иначе — нормаль по листу диффуза, если у всех сеток с этим диффузом она одна.
 */
export function normalNames(json, meshes) {
  const primitives = (json.meshes || []).flatMap((mesh) => mesh?.primitives || []);
  const wanted = (mesh) => {
    const name = lower(mesh?.material?.textures?.normal);
    return name && !NOT_COLOUR_SHADER.test(lower(mesh?.material?.shader)) ? name : null;
  };
  if (primitives.length === meshes.length && primitives.every((primitive, at) => sheetOfPrimitive(json, primitive) === sheetOfMesh(meshes[at])))
    return primitives.map((_, at) => wanted(meshes[at]));
  const byDiffuse = new Map();
  for (const mesh of meshes) {
    const diffuse = sheetOfMesh(mesh);
    const name = wanted(mesh);
    const known = byDiffuse.get(diffuse);
    byDiffuse.set(diffuse, known === undefined ? name : known === name ? name : null);
  }
  return primitives.map((primitive) => byDiffuse.get(sheetOfPrimitive(json, primitive)) ?? null);
}

/**
 * GLB детали с картами нормалей материалов (`normalTexture` у материала, лист — WebP без потерь в двоичном куске).
 * @param {Buffer|Uint8Array} glb GLB конвертера (или уже доведённый)
 * @param {string} drawablePath файл модели `.ydr` или `.yft`
 * @param {{ textures?: string[], drawable?: object }} [context] словари группы (`.ytd`), в порядке списка конвертера; `drawable` — разобранная модель вместо чтения файла
 * @returns {Promise<Buffer>} те же байты, если нормалей нет или модель не совпала
 */
export async function addNormalSheets(glb, drawablePath, context = {}) {
  const bytes = Buffer.isBuffer(glb) ? glb : Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength);
  /* Модель зала — `.ydr` или `.yft` (предмет-фрагмент: автомат, урна, ноутбук); `readDrawable` читает обе. */
  if (!/\.(ydr|yft)$/i.test(String(drawablePath))) {
    normalStats.notModel += 1;
    return bytes;
  }
  const began = clock();
  normalStats.pieces += 1;
  try {
    const parsed = parseGlb(bytes);
    if (!parsed) return bytes;
    const { json, bin } = parsed;
    /* `context.drawable` — уже разобранная модель (проверки подменяют чтение файла). */
    const readBegan = clock();
    const drawable = context.drawable || readDrawable(new Uint8Array(await fs.readFile(String(drawablePath))), { inflateRaw: inflateRawNode }).drawables?.[0];
    normalStats.modelMs += clock() - readBegan;
    const meshes = drawable?.meshes || [];
    if (!meshes.some((mesh) => mesh?.material?.textures?.normal)) return bytes;
    const names = normalNames(json, meshes);
    if (!names.some(Boolean)) {
      note(drawablePath, `no-match: сеток модели ${meshes.length}, примитивов ${(json.meshes || []).flatMap((mesh) => mesh?.primitives || []).length}; модель ${meshes.map((mesh) => `${mesh?.material?.shader}/${mesh?.material?.textures?.diffuse || "-"}/${mesh?.material?.textures?.normal || "-"}`).join(" ")}; GLB ${(json.materials || []).map((material) => material.name).join(" ")}`);
      return bytes;
    }

    const embedded = new Map((drawable.embeddedTextures || []).map((ref) => [lower(ref.name), ref]));
    /* Лист по имени: один раз на деталь. */
    const sheets = new Map();
    const sheetOf = async (name) => {
      if (!sheets.has(name)) {
        let found = null;
        try {
          const ref = embedded.get(name) || (await fromDictionaries(context.textures, name));
          found = ref ? await normalSheet(ref) : null;
        } catch {
          found = null;
        }
        sheets.set(name, found);
      }
      return sheets.get(name);
    };

    const primitives = (json.meshes || []).flatMap((mesh) => mesh?.primitives || []);
    const wantedBy = new Map();
    for (let at = 0; at < primitives.length; at += 1) {
      const material = primitives[at].material;
      const list = wantedBy.get(material) || [];
      list.push(names[at] ? (await sheetOf(names[at])) && names[at] : null);
      wantedBy.set(material, list);
    }
    if (![...wantedBy.values()].some((list) => list.some(Boolean))) {
      note(drawablePath, `not-found: ${[...new Set(names.filter(Boolean))].join(",")}; словарей ${context.textures?.length ?? 0}`);
      return bytes;
    }

    const out = { ...json, images: [...(json.images || [])], textures: [...(json.textures || [])], bufferViews: [...(json.bufferViews || [])], materials: [...(json.materials || [])] };
    const chunks = [padded(bin, 0)];
    let offset = chunks[0].length;
    const imageOf = new Map();
    const textureOf = (name) => {
      if (!imageOf.has(name)) {
        const data = padded(sheets.get(name), 0);
        out.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: sheets.get(name).length });
        out.images.push({ bufferView: out.bufferViews.length - 1, mimeType: "image/webp" });
        out.textures.push({ source: out.images.length - 1 });
        imageOf.set(name, out.textures.length - 1);
        chunks.push(data);
        offset += data.length;
      }
      return imageOf.get(name);
    };
    /* Материал, которым пользуются сетки с разными нормалями (или одна без неё), делится: оригинал остаётся тем, что был, копия — со своей нормалью. */
    const clones = new Map();
    primitives.forEach((primitive, at) => {
      const material = primitive.material;
      const name = names[at] && sheets.get(names[at]) ? names[at] : null;
      if (!name || !out.materials[material]) return;
      const list = wantedBy.get(material);
      if (list.every((item) => item === name)) {
        out.materials[material] = { ...out.materials[material], normalTexture: { index: textureOf(name) } };
        return;
      }
      const key = `${material}|${name}`;
      if (!clones.has(key)) {
        clones.set(key, out.materials.length);
        out.materials.push({ ...out.materials[material], normalTexture: { index: textureOf(name) } });
      }
      primitive.material = clones.get(key);
    });
    if (!imageOf.size) return bytes;
    normalStats.withNormals += 1;
    out.buffers = [{ ...(json.buffers?.[0] || {}), byteLength: offset }];
    return buildGlb(out, Buffer.concat(chunks));
  } catch {
    return bytes;
  } finally {
    normalStats.totalMs += clock() - began;
  }
}

/**
 * Доводка GLB детали зала целиком (`createArenaHallProvider({ paintModel })`): цвет сеток `cpv_only` (`hall-vertex-colour.js`), потом карты нормалей.
 * `context` — `{ textures }`, словари группы деталей, как у конвертера.
 */
export async function paintHallModel(glb, drawablePath, context = {}) {
  const painted = await paintModelFile(glb, drawablePath);
  return addNormalSheets(painted, drawablePath, context);
}
