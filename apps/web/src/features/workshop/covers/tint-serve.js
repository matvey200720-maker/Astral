/*
 * Ход потока подкраски штатных обложек по работе (`tint-cover.js`, 10.12.2026). Перекраска кадра 320×200 — 20–50 мс счёта по пикселям: в окне
 * это длинная задача на каждую плитку «Сборок» и «Библиотеки», здесь — вне окна. Окно присылает уже разобранную штатную картинку (битмап,
 * без копии) и работу; поток отвечает `data:`-адресом WebP или `null`, когда красить нечего. Потоков четыре (`TINT_WORKERS`), у каждого —
 * разборщики только своих видов: так поток воды не несёт опись билбордов.
 */

import { tintLayers } from "./tint-recipes.js";
import { tintPixels } from "./tint-pixels.js";

/* Меньше этой доли кадра задето — вещь на картинке не нашлась: штатная картинка честнее почти нетронутой. */
const MIN_SHARE = 0.01;

export function serveTint(readers) {
  self.onmessage = async (event) => {
    const {
      id,
      bitmap,
      kind,
      state,
      width,
      height,
      quality = 0.86,
    } = event.data || {};
    try {
      const layers = tintLayers(kind, state, readers);
      if (!layers || !bitmap) {
        bitmap?.close?.();
        self.postMessage({ id, url: null });
        return;
      }
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(bitmap, 0, 0, width, height);
      bitmap.close?.();
      const image = context.getImageData(0, 0, width, height);
      const share = tintPixels(image.data, width, height, layers);
      if (share < MIN_SHARE) {
        self.postMessage({ id, url: null });
        return;
      }
      context.putImageData(image, 0, 0);
      const blob = await canvas.convertToBlob({ type: "image/webp", quality });
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      self.postMessage({ id, url });
    } catch (error) {
      self.postMessage({
        id,
        url: null,
        error: String(error?.message || error),
      });
    }
  };
}
