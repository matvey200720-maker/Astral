/*
 * Цвет сеток шейдера `cpv_only` в GLB детали зала (30.11.2026).
 *
 * `cpv_only` («цвет по вершинам») — шейдер игры без листов и без цветового параметра (единственный параметр — `useTessellation`): цвет поверхности в игре — цвет вершин.
 * Конвертер кладёт такую сетку в GLB без цвета вершин и без листа, под именем материала `<шейдер>|flat` и с белым множителем, и зал красил её запасным серым
 * (`arena-hall-scene.js: UNKNOWN_COLOUR`) — у арены Majestic две сетки `mj_ma_int3_rm4_circle_seats_a4_decor` (внутренние оболочки камней, 2–36 мм под поверхностью;
 * цвет вершин у обеих один — зелёный). Здесь множитель цвета такого материала становится цветом его вершин из исходной модели — тем, чем её красит игра.
 *
 * Только когда сетки GLB и модели совпадают один к одному (то же число, по порядку те же листы, у крашеной сетки то же число вершин) и цвет вершин у сетки один: свой цвет на каждой вершине
 * сцена зала не несёт, и такая сетка остаётся как была. Компоненты цвета — в порядке хранения в модели, как `COLOR_0` у `@modovik/rage-drawable/glb.js`.
 */

import fs from "node:fs/promises";

import { joaat, readDrawable } from "@modovik/rage-drawable";
import { inflateRawNode } from "@modovik/rpf7/node";

/** Хэш имени шейдера `cpv_only` (имя — из `common.rpf:shaders/db/cpv_only.sps` игры). */
export const CPV_ONLY = joaat("cpv_only");

const JSON_CHUNK = 0x4e4f534a;

/* Один цвет у всех вершин сетки — `[r, g, b, a]` (0…1), иначе `null`. */
function uniformColour(colours) {
  if (!colours || colours.length < 4 || colours.length % 4) return null;
  for (let at = 4; at < colours.length; at += 1) if (Math.abs(colours[at] - colours[at % 4]) > 1e-6) return null;
  return [colours[0], colours[1], colours[2], colours[3]];
}

/* Новый GLB с другим описанием: двоичные куски — те же байты. */
function withJson(bytes, json) {
  let text = Buffer.from(JSON.stringify(json), "utf8");
  const rest = (4 - (text.length % 4)) % 4;
  if (rest) text = Buffer.concat([text, Buffer.alloc(rest, 0x20)]);
  const chunks = [];
  for (let at = 12; at + 8 <= bytes.length; ) {
    const length = bytes.readUInt32LE(at);
    const type = bytes.readUInt32LE(at + 4);
    const end = Math.min(bytes.length, at + 8 + length + ((4 - (length % 4)) % 4));
    if (type !== JSON_CHUNK) chunks.push(bytes.subarray(at, end));
    at = end;
  }
  const head = Buffer.alloc(20);
  head.write("glTF", 0, "latin1");
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(JSON_CHUNK, 16);
  const out = Buffer.concat([head, text, ...chunks]);
  out.writeUInt32LE(out.length, 8);
  return out;
}

/**
 * GLB детали, где материалам сеток `cpv_only` дан цвет их вершин.
 * @param {Uint8Array} glb GLB конвертера
 * @param {Array<{ positions: Float32Array, colours?: Float32Array|null, material?: { shaderHash?: number, textures?: { diffuse?: string } } }>} meshes сетки модели (`readDrawable(...).drawables[0].meshes`), по порядку
 * @returns {{ glb: Buffer, painted: number }} `painted` — сколько сеток получили цвет; 0 — те же байты, что пришли
 */
export function paintVertexColourShaders(glb, meshes) {
  const bytes = Buffer.isBuffer(glb) ? glb : Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength);
  const same = { glb: bytes, painted: 0 };
  if (!Array.isArray(meshes) || !meshes.some((mesh) => mesh?.material?.shaderHash === CPV_ONLY)) return same;
  if (bytes.length < 20 || bytes.toString("latin1", 0, 4) !== "glTF" || bytes.readUInt32LE(16) !== JSON_CHUNK) return same;
  let json;
  try {
    json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"));
  } catch {
    return same;
  }
  const primitives = (json.meshes || []).flatMap((mesh) => mesh?.primitives || []);
  if (primitives.length !== meshes.length) return same;
  /* Сетки по порядку — те же: лист в имени материала конвертера («шейдер|лист») = основной лист сетки модели, у сетки без листа — `flat`.
     Числа вершин у остальных сеток сверять нельзя: конвертер сливает совпавшие вершины (у `circle_seats_a4_decor` 495 → 483). */
  const sheetOf = (primitive) => String(json.materials?.[primitive?.material]?.name || "").split("|").slice(1).join("|").toLowerCase();
  const sheetOfMesh = (mesh) => String(mesh?.material?.textures?.diffuse || "flat").toLowerCase();
  if (primitives.some((primitive, at) => sheetOf(primitive) !== sheetOfMesh(meshes[at]))) return same;
  const vertices = (primitive) => json.accessors?.[primitive?.attributes?.POSITION]?.count;

  const materials = [...(json.materials || [])];
  let painted = 0;
  primitives.forEach((primitive, at) => {
    const mesh = meshes[at];
    const original = materials[primitive.material];
    if (mesh?.material?.shaderHash !== CPV_ONLY || !original || original.pbrMetallicRoughness?.baseColorTexture) return;
    if (vertices(primitive) !== mesh.positions?.length / 3) return;
    const colour = uniformColour(mesh.colours);
    if (!colour) return;
    /* Свой материал на сетку: другие сетки с тем же материалом конвертера не меняются. */
    primitive.material = materials.length;
    materials.push({ ...original, pbrMetallicRoughness: { ...original.pbrMetallicRoughness, baseColorFactor: colour } });
    painted += 1;
  });
  if (!painted) return same;
  return { glb: withJson(bytes, { ...json, materials }), painted };
}

/* Материал без листа под именем-заглушкой конвертера (`<шейдер>|flat`): только у таких GLB есть смысл читать исходную модель. */
function hasFlatMaterial(bytes) {
  try {
    if (bytes.length < 20 || bytes.toString("latin1", 0, 4) !== "glTF" || bytes.readUInt32LE(16) !== JSON_CHUNK) return false;
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"));
    return (json.materials || []).some((material) => /\|flat$/i.test(String(material?.name || "")) && !material?.pbrMetallicRoughness?.baseColorTexture);
  } catch {
    return false;
  }
}

/**
 * Доводка GLB детали зала по её файлу `.ydr` (`createArenaHallProvider({ paintModel })`): GLB без материала-заглушки — те же байты, модель не читается.
 * Модель не прочиталась или не совпала с GLB — те же байты.
 */
export async function paintModelFile(glb, drawablePath) {
  const bytes = Buffer.isBuffer(glb) ? glb : Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength);
  if (!/\.ydr$/i.test(String(drawablePath)) || !hasFlatMaterial(bytes)) return bytes;
  try {
    const drawable = readDrawable(new Uint8Array(await fs.readFile(String(drawablePath))), { inflateRaw: inflateRawNode }).drawables?.[0];
    return paintVertexColourShaders(bytes, drawable?.meshes || []).glb;
  } catch {
    return bytes;
  }
}
