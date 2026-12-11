/*
 * Общий лист склейки (`clothing-combo.js`): листы деталей — из их файлов (лист цвета — из словаря расцветки,
 * нормали и блеск — из встроенного словаря модели или словаря расцветки), каждый в свою клетку, и сжатие
 * в DDS. Чистая функция «байты → байты»: её считает поток-работник (`heavy-work-jobs.js`, «combo-atlas»),
 * главный процесс Electron пиксели не крутит.
 */

import { encodeDds } from "@modovik/dds";
import { inflateRawNode } from "@modovik/rpf7/node";
import {
  decodeTextureRef,
  joaat,
  readDrawable,
  readTextureDictionary,
} from "@modovik/rage-drawable";
import {
  COMBO_FLAT_NORMAL,
  comboNormalToGameLayout,
  comboUvShift,
  composeComboAtlas,
} from "@modovik/clothing/combo";

const BUMP = joaat("bumpsampler");
const SPEC = joaat("specsampler");

const bytesOf = (value) =>
  value instanceof Uint8Array
    ? value
    : value
      ? new Uint8Array(
          value.buffer || value,
          value.byteOffset || 0,
          value.byteLength ?? value.length,
        )
      : null;

/* Листы цвета с альфой: у них лист склейки — DXT5, иначе DXT1 (альфа вещи переезжает как была). */
const ALPHA_FORMATS = new Set([
  "DXT3",
  "DXT5",
  "BC7",
  "A8R8G8B8",
  "A8B8G8R8",
  "A8",
]);

/*
 * Что склейке нужно знать о модели детали (разбор — в потоке, «combo-part»): сдвиг развёртки в плитку 0…1
 * (null — лист повторяется, в клетку не ложится), листы нормалей и блеска её шейдеров по числу вершин
 * (в общий лист идёт самый весомый, остальные — в отчёт), сетки без весов на корне и встроенные листы.
 */
export function comboPartInfoJob({ bytes, colour = null }) {
  const model = readDrawable(bytesOf(bytes), {
    inflateRaw: inflateRawNode,
    kind: "ydd",
    skin: true,
  });
  const meshes = model.drawables.flatMap((drawable) => drawable.meshes || []);
  let length = 0;
  for (const mesh of meshes) length += mesh.uvs?.length || 0;
  const uvs = new Float32Array(length);
  let at = 0;
  for (const mesh of meshes)
    if (mesh.uvs?.length) {
      uvs.set(mesh.uvs, at);
      at += mesh.uvs.length;
    }
  const ranked = (hash) => {
    const weight = new Map();
    for (const mesh of meshes) {
      const name = mesh.material?.samplers?.find(
        (sampler) => sampler.sampler >>> 0 === hash >>> 0,
      )?.texture;
      if (name)
        weight.set(
          name,
          (weight.get(name) || 0) + (mesh.positions?.length || 0) / 3,
        );
    }
    return [...weight.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name);
  };
  /* Лист расцветки: единственный лист словаря, а если их несколько — самый крупный (его рисует игра). */
  let sheet = null;
  if (colour) {
    const list = readTextureDictionary(bytesOf(colour), {
      inflateRaw: inflateRawNode,
    });
    const largest = [...list].sort(
      (a, b) => b.width * b.height - a.width * a.height,
    )[0];
    if (largest)
      sheet = {
        name: largest.name,
        width: largest.width,
        height: largest.height,
        format: largest.format,
        count: list.length,
      };
  }
  return {
    uvShift: comboUvShift(uvs),
    colour: sheet,
    /* Палитровый шейдер (`ped_palette` и родня): альфа листа — номер цвета в палитре, а не цвет. Ужатие в клетку
       смешало бы соседние номера (чужой цвет на границах) — такую деталь склейка не берёт. */
    palette: meshes.some((mesh) =>
      /palette/i.test(String(mesh.material?.shader || "")),
    ),
    /* Номера костей жёстких сеток (у сетки на корне — 0): модель «на кости» хост переводит из осей кости сам. */
    rigidBones: [
      ...new Set(
        meshes
          .filter((mesh) => !mesh.skinned && mesh.boneIndex != null)
          .map((mesh) => mesh.boneIndex),
      ),
    ],
    normals: ranked(BUMP),
    specs: ranked(SPEC),
    meshes: meshes.length,
    vertices: meshes.reduce(
      (sum, mesh) => sum + (mesh.positions?.length || 0) / 3,
      0,
    ),
    unskinned: meshes.filter(
      (mesh) => !mesh.skin && (mesh.boneIndex == null || mesh.boneIndex === 0),
    ).length,
    embedded: model.drawables.flatMap((drawable) =>
      (drawable.embeddedTextures || []).map((texture) => texture.name),
    ),
  };
}

/** Описания листов файла: `ytd` — словарь, `ydd` — встроенный словарь модели. */
function texturesOf(source) {
  const bytes = bytesOf(source.bytes);
  if (source.kind === "ydd")
    return readDrawable(bytes, {
      inflateRaw: inflateRawNode,
      kind: "ydd",
    }).drawables.flatMap((drawable) => drawable.embeddedTextures || []);
  return readTextureDictionary(bytes, { inflateRaw: inflateRawNode });
}

/**
 * Лист детали: по имени (без регистра) или единственный лист словаря расцветки. Ступень мипа — первая, что не больше
 * двух клеток: выборка на клетку сжимает не больше чем вдвое.
 */
function decodePart(source, inner) {
  if (!source) return null;
  if (source.kind === "rgba")
    return {
      width: source.width,
      height: source.height,
      rgba: bytesOf(source.rgba),
      format: source.format || null,
      name: null,
    };
  for (const candidate of [
    source,
    ...(source.fallback ? [source.fallback] : []),
  ]) {
    const list = texturesOf(candidate);
    const wanted = String(candidate.name || "").toLowerCase();
    const ref = wanted
      ? list.find((texture) => texture.name.toLowerCase() === wanted)
      : list.length === 1
        ? list[0]
        : null;
    if (!ref) continue;
    const decoded = decodeTextureRef(ref, { maxSize: inner * 2 });
    return {
      width: decoded.width,
      height: decoded.height,
      rgba: decoded.rgba,
      format: ref.format,
      name: ref.name,
    };
  }
  return null;
}

/**
 * @param {{ layout: object, kind: "diffuse"|"normal"|"spec", sources: Array<{ kind: "ytd"|"ydd", bytes: Uint8Array, name?: string, fallback?: object } | null> }} job
 * @returns {{ dds: Uint8Array, format: string, width: number, height: number, levels: number, found: boolean[], formats: (string|null)[] }}
 */
export function comboAtlasJob({ layout, kind, sources }) {
  const inner = layout.cell - 2 * layout.gutter;
  const images = sources.map((source) => decodePart(source, inner));
  const prepared = images.map((image) =>
    image && kind === "normal"
      ? { ...image, rgba: comboNormalToGameLayout(image.rgba, image.format) }
      : image,
  );
  const fill = kind === "normal" ? COMBO_FLAT_NORMAL : [0, 0, 0, 255];
  const atlas = composeComboAtlas(layout, prepared, fill);
  /* Нормали — DXT1, как листы нормалей одежды игры (X в красном, альфа не нужна); цвет — DXT1, если у деталей нет альфы. */
  const format =
    kind === "normal" ||
    (kind === "diffuse" &&
      !images.some((image) => image && ALPHA_FORMATS.has(image.format)))
      ? "DXT1"
      : "DXT5";
  const dds = encodeDds({
    width: atlas.width,
    height: atlas.height,
    format,
    mipLevels: layout.levels,
    rgba: new Uint8ClampedArray(
      atlas.rgba.buffer,
      atlas.rgba.byteOffset,
      atlas.rgba.length,
    ),
  });
  return {
    dds,
    format,
    width: atlas.width,
    height: atlas.height,
    levels: layout.levels,
    found: images.map(Boolean),
    formats: images.map((image) => image?.format ?? null),
    names: images.map((image) => image?.name ?? null),
  };
}
