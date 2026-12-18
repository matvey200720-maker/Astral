/*
 * Лист цвета своей модели (14.12.2026): картинка основного материала, сжатая до стороны по пределам, в DDS с цепочкой уменьшений.
 *
 * Прототип этапа 1: берётся материал с наибольшим числом треугольников; остальные материалы в лист пока не складываются
 * (атлас — `clothing-combo-atlas.js` уже умеет, подключение — этап 2). Картинку читает `sharp` (размер входа ограничен `limits.js`),
 * уменьшение — до степени двойки не больше `NPC_OUTPUT_LIMITS.texture.max`.
 */

import { encodeDds } from "@modovik/dds";
import { NPC_OUTPUT_LIMITS } from "./limits.js";

const pow2Floor = (n) => 2 ** Math.floor(Math.log2(Math.max(1, n)));

/** Самый «толстый» материал по числу треугольников. */
export function dominantMaterial(materials, triangleMaterials) {
  const counts = new Map();
  for (const index of triangleMaterials)
    counts.set(index, (counts.get(index) ?? 0) + 1);
  let best = 0;
  let bestCount = -1;
  for (const [index, count] of counts)
    if (count > bestCount) [best, bestCount] = [index, count];
  return {
    index: best,
    triangles: bestCount,
    total: triangleMaterials.length,
    others: counts.size - 1,
  };
}

/**
 * DDS листа цвета. `sharp` передаётся снаружи (его грузит вызывающий: в окне Electron он есть, в тестах — нет).
 * Ответ: `{ width, height, format, levels, bytes, source }`.
 */
export async function buildDiffuse({
  material,
  images,
  sharp,
  size = NPC_OUTPUT_LIMITS.texture.default,
}) {
  const side = Math.min(
    NPC_OUTPUT_LIMITS.texture.max,
    Math.max(NPC_OUTPUT_LIMITS.texture.min, pow2Floor(size)),
  );
  let rgba;
  let width = side;
  let height = side;
  let source = "colour";
  const image =
    material?.image >= 0 && images[material.image]
      ? images[material.image]
      : null;
  if (image && sharp) {
    const input = sharp(Buffer.from(image.bytes), {
      limitInputPixels: 120_000_000,
    });
    const meta = await input.metadata();
    width = Math.min(side, pow2Floor(meta.width || side));
    height = Math.min(side, pow2Floor(meta.height || side));
    const raw = await input
      .resize(width, height, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    rgba = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    source = "image";
  } else {
    width = 64;
    height = 64;
    const colour = material?.colour ?? [0.8, 0.8, 0.8, 1];
    rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i += 1)
      rgba.set(
        colour.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255)),
        i * 4,
      );
  }
  let hasAlpha = false;
  for (let i = 3; i < rgba.length; i += 4)
    if (rgba[i] < 250) {
      hasAlpha = true;
      break;
    }
  const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
  const format = hasAlpha ? "DXT5" : "DXT1";
  const bytes = encodeDds({ width, height, format, mipLevels: levels, rgba });
  return { width, height, format, levels, bytes, source, alpha: hasAlpha };
}

const flat = (width, height, colour) => {
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) rgba.set(colour, i * 4);
  return rgba;
};

/**
 * Листы нормали и блеска штатного педа рассчитаны на его же развёртку: на чужую они лягут шумом. Поэтому они заменяются ровными:
 * нормаль — «плоско» (128, 128, 255, замер штатных: 128…129, 127…131, 255), блеск — средний штатный (R 69…71, G 27…28, B 49…55, A 37…51; у головы
 * B 224). Лист 4×4 с цепочкой уменьшений: весит байты, видеокарте хватает.
 */
export const flatNormalDds = () =>
  encodeDds({
    width: 4,
    height: 4,
    format: "DXT1",
    mipLevels: 3,
    rgba: flat(4, 4, [128, 128, 255, 255]),
  });
export const neutralSpecDds = (colour = [70, 28, 52, 44]) =>
  encodeDds({
    width: 4,
    height: 4,
    format: "DXT5",
    mipLevels: 3,
    rgba: flat(4, 4, colour),
  });
