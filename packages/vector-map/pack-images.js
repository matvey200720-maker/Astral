/*
 * Картинки на векторной карте: меши плиток радара с текстурой (логотип автора на большой карте).
 *
 * Плитка `minimap_X_Y.ydd` в основном — треугольники одного цвета, но автор кладёт и квадраты с картинкой: у BUBLIK и VANILLA v2 · GTA 5 RP это `logo_cursed`,
 * 1280×1280 в словаре самой плитки, разрезанный по двум плиткам. Разбор брал у такого меша цвет вершин (белый) и рисовал белый квадрат вместо логотипа (15.12.2026).
 * Теперь меш с текстурой, найденной в словаре плитки, идёт не в цветные группы, а в картинки: треугольник мира + его UV + сама текстура. Рисуются они поверх карты
 * (`paintPackImages`): текстура ложится аффинным преобразованием «точка текстуры → мир» по трём вершинам, треугольник обрезается по контуру.
 *
 * В двоичном виде APG1 картинки — хвост после цветных групп (`IMG1`): читатели старого вида хвост не читают и не замечают.
 */

import { decodeTextureRef } from "@modovik/rage-drawable";

export const IMAGES_MAGIC = 0x31474d49;
/* Большая сторона текстуры на карте: логотип на обложке занимает десятки точек, полный 1280² — лишние мегабайты в заявке окну. */
export const IMAGE_MAX_SIDE = 512;

const cleanName = (name) => String(name || "").toLowerCase();

/** Имя текстуры меша: первая в материале (роль диффузной идёт первой), `null` — меш без текстуры. */
export function meshTextureName(mesh) {
  const named = Object.values(mesh?.material?.textures || {}).find((name) => name);
  return named ? cleanName(named) : null;
}

/** Текстура из словаря плитки: `{ width, height, rgba }` или `null` (нет в словаре, не читается). */
export function embeddedTexture(drawable, name) {
  const ref = (drawable?.embeddedTextures || []).find((texture) => cleanName(texture.name) === name);
  if (!ref) return null;
  try {
    const { width, height, rgba } = decodeTextureRef(ref, { maxSize: IMAGE_MAX_SIDE });
    return { width, height, rgba };
  } catch {
    return null;
  }
}

/** Пустая коллекция картинок разбора: текстуры по имени и группы треугольников. */
export const createImageBucket = () => ({ textures: new Map(), groups: new Map() });

/** Кладёт треугольник меша в коллекцию; `false` — у меша нет читаемой текстуры или UV (рисуется цветом). */
export function addImageTriangle(bucket, drawable, mesh, corners, positions, height) {
  const name = meshTextureName(mesh);
  if (!name || !mesh.uvs) return false;
  let texture = bucket.textures.get(name);
  if (texture === undefined) {
    texture = embeddedTexture(drawable, name);
    bucket.textures.set(name, texture);
  }
  if (!texture) return false;
  const key = `${name}|${height}`;
  let group = bucket.groups.get(key);
  if (!group) {
    group = { texture: name, height, positions: [], uvs: [] };
    bucket.groups.set(key, group);
  }
  group.positions.push(...positions);
  for (const vertex of corners) group.uvs.push(mesh.uvs[vertex * 2], mesh.uvs[vertex * 2 + 1]);
  return true;
}

/** Готовые `images` и `textures` геометрии из коллекции разбора. */
export function imagesOf(bucket) {
  const names = [...bucket.textures].filter(([, texture]) => texture).map(([name]) => name);
  const images = [...bucket.groups.values()]
    .filter((group) => names.includes(group.texture))
    .sort((a, b) => a.height - b.height)
    .map((group) => ({ texture: names.indexOf(group.texture), height: group.height, positions: new Float32Array(group.positions), uvs: new Float32Array(group.uvs) }));
  return { images, textures: names.map((name) => ({ name, ...bucket.textures.get(name) })) };
}

/* --- двоичный хвост --- */

const HEAD = 8;
const TEXTURE_HEAD = 8;
const IMAGE_HEAD = 8;

const imageSize = (image) => IMAGE_HEAD + 4 + image.positions.length * 4 + image.uvs.length * 4;

/** Хвост APG1 с картинками; пустой, если картинок нет. */
export function encodeImagesTail(geometry) {
  const images = geometry?.images || [];
  const textures = geometry?.textures || [];
  if (!images.length) return new Uint8Array(0);
  let size = HEAD + 4;
  for (const texture of textures) size += TEXTURE_HEAD + texture.rgba.length;
  for (const image of images) size += imageSize(image);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let at = 0;
  const u32 = (value) => {
    view.setUint32(at, value, true);
    at += 4;
  };
  const f32 = (value) => {
    view.setFloat32(at, value, true);
    at += 4;
  };
  u32(IMAGES_MAGIC);
  u32(textures.length);
  for (const texture of textures) {
    u32(texture.width);
    u32(texture.height);
    bytes.set(texture.rgba, at);
    at += texture.rgba.length;
  }
  u32(images.length);
  for (const image of images) {
    u32(image.texture);
    f32(image.height);
    u32(image.positions.length);
    for (const value of image.positions) f32(value);
    for (const value of image.uvs) f32(value);
  }
  return bytes.subarray(0, at);
}

/** Читает хвост с позиции `from`: `{ images, textures }`; нет хвоста или он битый — пусто. */
export function decodeImagesTail(bytes, from) {
  const none = { images: [], textures: [] };
  if (bytes.length - from < HEAD) return none;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = from;
  const u32 = () => {
    const value = view.getUint32(at, true);
    at += 4;
    return value;
  };
  const f32 = () => {
    const value = view.getFloat32(at, true);
    at += 4;
    return value;
  };
  if (u32() !== IMAGES_MAGIC) return none;
  const textures = [];
  for (let left = u32(); left > 0; left -= 1) {
    if (bytes.length - at < TEXTURE_HEAD) return none;
    const width = u32();
    const height = u32();
    const length = width * height * 4;
    if (!length || bytes.length - at < length) return none;
    textures.push({ width, height, rgba: bytes.slice(at, at + length) });
    at += length;
  }
  const images = [];
  if (bytes.length - at < 4) return none;
  for (let left = u32(); left > 0; left -= 1) {
    if (bytes.length - at < IMAGE_HEAD + 4) return none;
    const texture = u32();
    const height = f32();
    const count = u32();
    if (texture >= textures.length || count % 6 !== 0 || bytes.length - at < count * 8) return none;
    const positions = Float32Array.from({ length: count }, f32);
    const uvs = Float32Array.from({ length: count }, f32);
    images.push({ texture, height, positions, uvs });
  }
  return { images, textures };
}

/* --- рисование --- */

const textureCanvases = new WeakMap();

function canvasOf(texture, createCanvas) {
  const known = textureCanvases.get(texture);
  if (known) return known;
  const canvas = createCanvas(texture.width, texture.height);
  const context = canvas.getContext("2d");
  context.putImageData(new ImageData(new Uint8ClampedArray(texture.rgba), texture.width, texture.height), 0, 0);
  textureCanvases.set(texture, canvas);
  return canvas;
}

/**
 * Аффинное преобразование «точка текстуры → точка мира» по треугольнику: `[a, b, e, c, d, f]`, где X = a·tx + b·ty + e, Y = c·tx + d·ty + f; `null` для вырожденного.
 * `world` и `texel` — по три пары.
 */
export function textureToWorld(world, texel) {
  const [t0, t1, t2] = texel;
  const det = (t1[0] - t0[0]) * (t2[1] - t0[1]) - (t2[0] - t0[0]) * (t1[1] - t0[1]);
  if (Math.abs(det) < 1e-9) return null;
  const solve = (axis) => {
    const d1 = world[1][axis] - world[0][axis];
    const d2 = world[2][axis] - world[0][axis];
    const a = (d1 * (t2[1] - t0[1]) - d2 * (t1[1] - t0[1])) / det;
    const b = (d2 * (t1[0] - t0[0]) - d1 * (t2[0] - t0[0])) / det;
    return [a, b, world[0][axis] - a * t0[0] - b * t0[1]];
  };
  return [...solve(0), ...solve(1)];
}

/** Рисует картинки геометрии в `context`: `world` — мировой прямоугольник холста (`x0, x1, y0, y1`, y0 — верх), `createCanvas(w, h)` — холст для текстуры. */
export function paintPackImages(context, geometry, { world, width, createCanvas }) {
  const scale = width / (world.x1 - world.x0);
  for (const image of geometry?.images || []) {
    const texture = geometry.textures?.[image.texture];
    if (!texture) continue;
    const source = canvasOf(texture, createCanvas);
    for (let at = 0; at + 5 < image.positions.length; at += 6) {
      const corners = [0, 2, 4].map((offset) => [image.positions[at + offset], image.positions[at + offset + 1]]);
      const texels = [0, 2, 4].map((offset) => [image.uvs[at + offset] * texture.width, image.uvs[at + offset + 1] * texture.height]);
      const map = textureToWorld(corners, texels);
      if (!map) continue;
      const [a, b, e, c, d, f] = map;
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.beginPath();
      corners.forEach(([x, y], k) => context[k ? "lineTo" : "moveTo"]((x - world.x0) * scale, (world.y0 - y) * scale));
      context.closePath();
      context.clip();
      context.imageSmoothingEnabled = true;
      context.setTransform(scale * a, -scale * c, scale * b, -scale * d, scale * (e - world.x0), scale * (world.y0 - f));
      context.drawImage(source, 0, 0);
      context.restore();
    }
  }
}
