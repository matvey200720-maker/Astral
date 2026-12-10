/*
 * Своя картинка вместо луны: файл человека → пиксели → хранилище окна (27.11.2026).
 *
 * Окно само разбирает PNG, JPG или WebP (`createImageBitmap`, холст), уменьшает до `IMAGE_SOURCE_MAX` по большей стороне и держит пиксели в хранилище
 * мастерской (`workshop-assets.js`, IndexedDB) под ключом `sky-image:<sha256>`. В виде (`look.moonBody.image`) лежит только ссылка: sha256 пикселей
 * и размер. Пиксели едут в главный процесс вместе с «Применить» (`skyImagesForApply`, base64 — по каналу идёт JSON) и сверяются там с ссылкой.
 * Главный процесс файлов человека не читает: картинка не уходит никуда, кроме листа луны в его же игре.
 */

import {
  IMAGE_FILE_MAX_BYTES,
  IMAGE_SOURCE_MAX,
  normalizeImageSource,
  skyImageHashInput,
} from "@modovik/timecycle";
import { tr } from "../../../locales/ui.js";
import {
  getWorkshopAsset,
  putWorkshopAsset,
  workshopAssetKey,
  workshopBlobBytes,
} from "../../../components/desktop/workshop/workshop-assets.js";

const PROJECT = "sky-image";
export const SKY_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";

const begins = (bytes, signature) =>
  signature.every((value, index) => bytes[index] === value);

/** Что за картинка по первым байтам файла: `png`, `jpeg`, `webp` или `null` — расширение и тип от браузера не доверяются. */
export function skyImageKind(bytes) {
  if (begins(bytes, [0x89, 0x50, 0x4e, 0x47])) return "png";
  if (begins(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (
    begins(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "webp";
  return null;
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

const newCanvas = (width, height) => {
  if (typeof OffscreenCanvas === "function")
    return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/** Размер после уменьшения: большая сторона — не больше предела, пропорции целы, меньше одного пикселя не бывает. */
export function fittedSize(width, height, limit = IMAGE_SOURCE_MAX) {
  const scale = Math.min(1, limit / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Файл → пиксели `{ width, height, rgba }` (прямая прозрачность). Большие картинки уменьшаются вдвое за шаг, а не за один раз: так мелкие детали
 * не рвутся, и лист в игре (128×128) получается из чистого исходника.
 */
export async function decodeSkyImage(file) {
  if (Number(file?.size || 0) > IMAGE_FILE_MAX_BYTES)
    throw new Error(tr("Файл больше 12 МБ"));
  const bytes = await workshopBlobBytes(file);
  if (!skyImageKind(bytes)) throw new Error(tr("Это не PNG, JPG или WebP"));
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes]), {
      imageOrientation: "from-image",
    });
  } catch {
    throw new Error(
      tr("Не удалось прочитать картинку: файл повреждён или слишком велик"),
    );
  }
  try {
    const target = fittedSize(bitmap.width, bitmap.height);
    let current = bitmap;
    let width = bitmap.width;
    let height = bitmap.height;
    /* Вдвое за шаг, пока до цели больше двух раз. */
    while (width > target.width * 2 || height > target.height * 2) {
      const nextWidth = Math.max(target.width, Math.ceil(width / 2));
      const nextHeight = Math.max(target.height, Math.ceil(height / 2));
      const step = newCanvas(nextWidth, nextHeight);
      const context = step.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(current, 0, 0, nextWidth, nextHeight);
      if (current !== bitmap) current.close?.();
      current = step.transferToImageBitmap
        ? step.transferToImageBitmap()
        : step;
      width = nextWidth;
      height = nextHeight;
    }
    const last = newCanvas(target.width, target.height);
    const context = last.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(current, 0, 0, target.width, target.height);
    if (current !== bitmap) current.close?.();
    const pixels = context.getImageData(0, 0, target.width, target.height);
    const source = normalizeImageSource({
      width: pixels.width,
      height: pixels.height,
      rgba: pixels.data,
    });
    if (!source)
      throw new Error(
        tr("Не удалось прочитать картинку: файл повреждён или слишком велик"),
      );
    return source;
  } finally {
    bitmap.close?.();
  }
}

/** Ссылка на картинку для вида: sha256 пикселей и размер. */
export async function skyImageRef(source) {
  return {
    id: await sha256Hex(skyImageHashInput(source)),
    width: source.width,
    height: source.height,
  };
}

/** Запомнить пиксели в хранилище окна; ответ — ссылка для вида. */
export async function rememberSkyImage(source) {
  const ref = await skyImageRef(source);
  await putWorkshopAsset(
    workshopAssetKey(PROJECT, ref.id),
    new Blob([skyImageHashInput(source)], { type: "application/octet-stream" }),
  );
  return ref;
}

/** Пиксели по ссылке из хранилища; нет или не сошлось с ссылкой — `null` (картинку надо выбрать заново). */
export async function loadSkyImage(ref) {
  if (!ref?.id) return null;
  let blob;
  try {
    blob = await getWorkshopAsset(workshopAssetKey(PROJECT, ref.id));
  } catch {
    return null;
  }
  if (!blob) return null;
  const bytes = await workshopBlobBytes(blob);
  if (bytes.length < 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const source = normalizeImageSource({
    width: view.getUint32(0, true),
    height: view.getUint32(4, true),
    rgba: bytes.subarray(8),
  });
  if (!source || source.width !== ref.width || source.height !== ref.height)
    return null;
  return source;
}

async function toBase64(bytes) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () =>
      resolve(
        String(reader.result).slice(String(reader.result).indexOf(",") + 1),
      );
    reader.readAsDataURL(new Blob([bytes]));
  });
}

/**
 * Что дописать к запросу «Применить»: пиксели картинки вида в base64 (`{ [id]: { width, height, rgbaBase64 } }`). Нет картинки в виде — пусто;
 * в хранилище её не нашлось — пусто же, и главный процесс отказывает словами («выберите её заново»), ничего не ставя.
 */
export async function skyImagesForApply(moonBody) {
  if (moonBody?.kind !== "image" || !moonBody.image?.id) return {};
  const source = await loadSkyImage(moonBody.image);
  if (!source) return {};
  return {
    [moonBody.image.id]: {
      width: source.width,
      height: source.height,
      rgbaBase64: await toBase64(source.rgba),
    },
  };
}
