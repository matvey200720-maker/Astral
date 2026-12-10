/*
 * Поток покраски листов: эффект цвета, своя картинка по местам и цвет по поверхностям. Растр листа и пиксели картинки читаются из `ImageBitmap` один раз на ключ и лежат
 * здесь, дальше приходят только задания. Ответ — готовая картинка листа, `missing` — пиксели ключа уже вытеснены и нужны заново.
 */

import { SHEET_PLATE_SIDE } from "@modovik/climb-contract/recolor/majestic-sheets";
import { paintSurface } from "@modovik/climb-contract/recolor/server-interiors/surface-mask";
import { paintSheetEffect } from "./server-interiors-sheet-effect.js";
import { placeSheetPicture } from "./server-interiors-sheet-places.js";

const sheets = new Map();
const pictures = new Map();

function readPixels(bitmap) {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  const { data, width, height } = context.getImageData(
    0,
    0,
    bitmap.width,
    bitmap.height,
  );
  bitmap.close();
  return { data, width, height };
}

/* Порядок записи — старшинство: взятое переезжает в конец, лишнее уходит с начала. */
function keep(shelf, key, value, limit) {
  shelf.delete(key);
  shelf.set(key, value);
  for (const oldest of shelf.keys()) {
    if (shelf.size <= limit) break;
    shelf.delete(oldest);
  }
}

const bytesOf = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function paint(sheet, job, picture) {
  /* Маленький лист — ровным цветом, как у установки; остальное — тон по светотени, как цвет листа целиком в кадре. */
  if (job.kind === "surface") {
    const flat = job.flat || Math.max(sheet.width, sheet.height) <= SHEET_PLATE_SIDE;
    return paintSurface(sheet.data, sheet.width, sheet.height, flat ? { flat: bytesOf(job.colour) } : { tint: job.colour }, job.islands);
  }
  if (job.kind === "places")
    return placeSheetPicture(
      sheet.data,
      sheet.width,
      sheet.height,
      { rgba: picture.data, width: picture.width, height: picture.height },
      job.fit,
      job.islands,
    );
  return paintSheetEffect(sheet.data, sheet.width, sheet.height, job.effect);
}

self.onmessage = async ({ data }) => {
  const { id, key, bitmap, job, picture: bytes } = data;
  try {
    const sheet = bitmap ? readPixels(bitmap) : sheets.get(key);
    if (sheet) keep(sheets, key, sheet, 24);
    const placing = job.kind === "places";
    let picture = null;
    if (placing)
      picture = bytes ? readPixels(bytes) : pictures.get(job.picture);
    if (picture) keep(pictures, job.picture, picture, 4);
    if (!sheet || (placing && !picture)) {
      self.postMessage({ id, missing: true });
      return;
    }
    const painted = paint(sheet, job, picture);
    const image = await createImageBitmap(
      new ImageData(painted, sheet.width, sheet.height),
      { premultiplyAlpha: "none", colorSpaceConversion: "none" },
    );
    self.postMessage({ id, image }, [image]);
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
