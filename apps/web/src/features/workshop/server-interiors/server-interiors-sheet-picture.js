/*
 * «Интерьеры серверов»: картинка листа с подгонкой «Вписать» и «Заполнить» в кадре — той же геометрией, что у установки
 * (`placeImageInIslands`, остров во весь лист, фон «как был»): вокруг вписанной картинки и под прозрачными местами картинки остаётся лист
 * игры. «Растянуть» кадр рисует самой картинкой, склейка не нужна.
 */

/** Где в листе `sheet` ({width, height}) стоит картинка `image` при подгонке `fit`: `{x, y, width, height}` в пикселях листа. */
export function sheetPictureRect(sheet, image, fit) {
  const width = Math.max(1, sheet.width);
  const height = Math.max(1, sheet.height);
  if (fit !== "contain" && fit !== "cover") return { x: 0, y: 0, width, height };
  const aspect = width / height;
  const imageAspect = image.width / Math.max(1, image.height);
  const k =
    fit === "cover"
      ? Math.max(aspect / imageAspect, 1)
      : Math.min(aspect / imageAspect, 1);
  const w = imageAspect * k * height;
  const h = k * height;
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

/**
 * Склеенный лист холстом: `base` — картинка листа игры или `null` (плашка: тогда заливка `colour`); `picture` — картинка человека.
 * Нет холста — `null`.
 */
export function composeSheetPicture({
  base,
  picture,
  fit,
  colour = "#808080",
}) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = base?.width || picture.width;
  canvas.height = base?.height || picture.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  if (base) context.drawImage(base, 0, 0, canvas.width, canvas.height);
  else {
    context.fillStyle = colour;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  const rect = sheetPictureRect(canvas, picture, fit);
  context.drawImage(picture, rect.x, rect.y, rect.width, rect.height);
  return canvas;
}
