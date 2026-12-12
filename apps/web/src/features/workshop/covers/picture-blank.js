/*
 * Чёрная или прозрачная пустышка вместо картинки (ТЗ 44А, п. 0, 20.10.2026; снимки работ — 12.12.2026): все пиксели почти чёрные и
 * непрозрачные, либо полностью прозрачные. Смотрится квадрат 16×16; не читается (чужой адрес без CORS, нет холста) — не пустышка.
 */
export function sourceIsBlank(source, width, { darkest = 14, side = 16 } = {}) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context || !width) return false;
    context.drawImage(source, 0, 0, side, side);
    const { data } = context.getImageData(0, 0, side, side);
    let dark = true;
    let clear = true;
    for (let at = 0; at < data.length; at += 4) {
      if (data[at + 3] > 10) clear = false;
      if (
        data[at + 3] < 200 ||
        data[at] > darkest ||
        data[at + 1] > darkest ||
        data[at + 2] > darkest
      )
        dark = false;
      if (!dark && !clear) return false;
    }
    return dark || clear;
  } catch {
    /* Чужая картинка без CORS не читается — судить о ней нельзя. */
    return false;
  }
}

export const imageIsBlank = (image, options) =>
  sourceIsBlank(image, image?.naturalWidth, options);

/* Снимок кадра редактора бывает тёмным по делу (ночь, эффект на чёрном): пустышка — только чёрный кадр без огонька, смотрим мельче. */
export const SNAPSHOT_BLANK = Object.freeze({ darkest: 4, side: 64 });
