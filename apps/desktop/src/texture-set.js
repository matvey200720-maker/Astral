/* Словарь текстур (`.ytd`) сразу в точках RGBA — рисовальщикам обложек, которым нужны сами картинки (`texture-sheet-cover.js`). */

import { inflateRawNode } from "@modovik/rpf7/node";
import { decodeTextureRef, readTextureDictionary } from "@modovik/rage-drawable";

/** Листы словаря; словарь не читается — пусто. */
function refsOf(bytes) {
  if (!bytes?.length) return [];
  try {
    return readTextureDictionary(new Uint8Array(bytes), { inflateRaw: inflateRawNode });
  } catch {
    return [];
  }
}

/** Лист в точках: `{ width, height, data }` или `null`, если формат не читается. */
function pixelsOf(ref) {
  try {
    const { width, height, rgba } = decodeTextureRef(ref, { maxSize: 4096 });
    return { width, height, data: Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength) };
  } catch {
    return null;
  }
}

/** Листы словаря в точках: `[{ name, width, height, format, pixels }]`; лист, что не раскодировался, в ответ не попадает. */
export function decodedSet(bytes) {
  return refsOf(bytes).flatMap((ref) => {
    const pixels = pixelsOf(ref);
    return pixels ? [{ name: ref.name, width: ref.width, height: ref.height, format: ref.format || "", pixels }] : [];
  });
}
