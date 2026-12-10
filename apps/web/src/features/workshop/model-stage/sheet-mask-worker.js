/*
 * Поток масок альфы листов (п.2 ведущей 04.12, `sheet-mask-thread.js`): распаковка WebP и чтение пикселей — не в главном потоке окна. Картинка — тот же вызов
 * `createImageBitmap(blob)` без параметров, что у кадра (`scene-textures.js: decodeSheetBytes`): альфа та же до бита. Пиксели — холст 2D в потоке
 * (`OffscreenCanvas`), маска — по порогу выбора поверхности (`sheet-release.js: alphaMaskOf`). Байты приходят копией (кэш окна их держит), биты маски уходят переносом.
 */

import { alphaMaskOf } from "./sheet-release.js";

const describeFailure = (failure) => String(failure?.message || failure);

/* Пиксели картинки RGBA: холст 2D её размера, картинка в угол, чтение целиком. */
function pixelsOf(bitmap) {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("no-2d");
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
}

/**
 * Одна работа: `{ id, webp }` → `{ reply, transfer }`; `reply` — `{ id, width, height, bits }` или `{ id, error }`. Зависимости подставляет тест:
 * `makeBitmap(blob)`, `pixelsOf(картинка)`.
 */
export async function maskJob(message, deps = {}) {
  const { id, webp } = message || {};
  const makeBitmap = deps.makeBitmap || ((blob) => createImageBitmap(blob));
  const readPixels = deps.pixelsOf || pixelsOf;
  let bitmap = null;
  try {
    bitmap = await makeBitmap(new Blob([webp], { type: "image/webp" }));
    const { width, height } = bitmap;
    const mask = alphaMaskOf(readPixels(bitmap), width, height);
    return {
      reply: { id, width, height, bits: mask.bits },
      transfer: [mask.bits.buffer],
    };
  } catch (failure) {
    return { reply: { id, error: describeFailure(failure) }, transfer: [] };
  } finally {
    bitmap?.close?.();
  }
}

/* Настоящий поток: отвечает на работы и сообщает, умеет ли (`createImageBitmap` и `OffscreenCanvas` есть). */
const scope = globalThis.WorkerGlobalScope;
if (
  typeof scope === "function" &&
  typeof self !== "undefined" &&
  self instanceof scope
) {
  self.onmessage = async ({ data }) => {
    const { reply, transfer } = await maskJob(data);
    self.postMessage(reply, transfer);
  };
  self.postMessage({
    ready: true,
    able:
      typeof createImageBitmap === "function" &&
      typeof OffscreenCanvas === "function",
  });
}
