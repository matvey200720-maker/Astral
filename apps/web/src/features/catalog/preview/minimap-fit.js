import { MINIMAP_RADAR, MINIMAP_SCENE } from "@modovik/minimap-contract";

/*
 * Где в кадре стоит живая мини-карта (18.12.2026, ролик владельца «баг с размером мини карты»). Прежде ширину холста задавало правило окна предпросмотра
 * `max-width: min(980px, calc((100vh - 220px) * 191 / 136))` — от высоты ОКНА, а не кадра. В кадре галереи высота кадра — около половины окна, и в окне
 * 1100 × 700 карта выходила выше кадра: полосы и цифры срезались, кнопки ложились на карту. Ещё и размер был свой: картинка карточки — рисунок мини-карты,
 * вписанный печью в 1200 × 800 с полем 17 % (`part-covers/shooter-service.js`, `MARGIN.minimap`), а холст — вся сцена 191 × 136 по своей формуле, и при
 * включении карта прыгала.
 *
 * Теперь холст ставится туда, где на кадре стоит рисунок картинки: картинка вписана в кадр целиком (`.pv-poster`, `object-fit: contain`), рамка рисунка
 * на ней — замер картинки (`useFrameCrop`, в потоке), рамка рисунка фильма — его прорисовка без фона (`MinimapGfxLive`). Замера нет — по правилу печи.
 * Всё от размера кадра (`frame`), а не окна: кадр меньше — и карта меньше, целиком.
 */

/** Кадр обложки печи и поле мини-карты в нём (`PART_SHOT`, `MARGIN.minimap` в `shooter-service.js`). */
export const COVER_SHOT = Object.freeze({ width: 1200, height: 800 });
export const COVER_MARGIN = 0.17;

/* Замер картинки (`frame-crop-pixels.js: insetOf`) отступает от рисунка на 1,2 % и меряет по выборке 96 точек: край рисунка — на полстроки выборки дальше. */
const CROP_SLACK = 0.012;
const CROP_SAMPLE = 96;

/** Прямоугольник `{ x, y, width, height }` картинки пропорции `aspect` (ширина / высота), вписанной в `frame` целиком и по центру. */
export function containRect(frame, aspect, fit = "contain") {
  if (!(frame?.width > 0 && frame?.height > 0 && aspect > 0)) return null;
  /* `cover` — картинка закрывает кадр целиком и режется по краям (так стоит кадр части в ленте редукса, `.xw-slide-image`). */
  const width =
    fit === "cover"
      ? Math.max(frame.width, frame.height * aspect)
      : Math.min(frame.width, frame.height * aspect);
  const height = width / aspect;
  return {
    x: (frame.width - width) / 2,
    y: (frame.height - height) / 2,
    width,
    height,
  };
}

/** Рамка радара в точках сцены: фильм радар не рисует (его ставит игра), а на картинке печи он есть всегда — рамка рисунка фильма берёт его в себя. */
export const RADAR_BOUNDS = Object.freeze({ ...MINIMAP_RADAR });

/** Рамка всей сцены (без замера фильма). */
export const MINIMAP_SCENE_BOUNDS = Object.freeze({
  x: 0,
  y: 0,
  width: MINIMAP_SCENE.width,
  height: MINIMAP_SCENE.height,
});

/** Объединение двух рамок `{ x, y, width, height }`. */
export function unionRect(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/**
 * Где на кадре `frame` ({ width, height }) стоит рисунок картинки по её замеру `crop` (`useFrameCrop`: `aspect`, `inset` — доли пустых краёв). Замера нет —
 * `null`; пустых краёв нет — вся картинка.
 */
export function posterInkRect(frame, crop, fit = "contain") {
  const picture = containRect(frame, crop?.aspect, fit);
  if (!picture) return null;
  const inset = crop.inset;
  if (!inset) return picture;
  const columns = crop.aspect >= 1 ? CROP_SAMPLE : CROP_SAMPLE * crop.aspect;
  const rows = crop.aspect >= 1 ? CROP_SAMPLE / crop.aspect : CROP_SAMPLE;
  const back = (value, side) =>
    value > 0 ? value + CROP_SLACK + 0.5 / side : 0;
  const left = back(inset.left, columns);
  const right = back(inset.right, columns);
  const top = back(inset.top, rows);
  const bottom = back(inset.bottom, rows);
  if (left + right >= 1 || top + bottom >= 1) return picture;
  return {
    x: picture.x + left * picture.width,
    y: picture.y + top * picture.height,
    width: picture.width * (1 - left - right),
    height: picture.height * (1 - top - bottom),
  };
}

/** Поле кадра у картинки, вписанной по рамке рисунка (`CardGallery`: `CLOTHING_FIT.margin`, `frame-crop.js: fitInset`). */
export const FILL_MARGIN = 0.07;

/**
 * Где рисунок картинки, вписанной в кадр по рамке рисунка (`useRenderFill`, `data-fit="fill"`): рамка замера встаёт по центру кадра в масштабе `fitInset`
 * (поле `margin` от высоты, не крупнее 2,5 высоты картинки на кадр); сам рисунок — внутри рамки замера на её отступ (`CROP_SLACK`, полстроки выборки).
 */
function fillBox(frame, crop, margin) {
  if (!(
    frame?.width > 0 &&
    frame?.height > 0 &&
    crop?.aspect > 0 &&
    crop.inset
  ))
    return null;
  const { aspect, inset } = crop;
  const inkW = (1 - inset.left - inset.right) * aspect;
  const inkH = 1 - inset.top - inset.bottom;
  if (!(inkW > 0 && inkH > 0)) return null;
  const tile = frame.width / frame.height;
  const gap = Math.min(tile, 1) * Math.min(Math.max(margin, 0), 0.2);
  const scale = Math.min(
    (tile - gap * 2) / inkW,
    (1 - gap * 2) / inkH,
    Math.min(tile / aspect, 1) * 2.5,
  );
  /* Пикселей кадра на высоту картинки. */
  const unit = scale * frame.height;
  const box = { width: inkW * unit, height: inkH * unit };
  box.x = (frame.width - box.width) / 2;
  box.y = (frame.height - box.height) / 2;
  return { box, unit };
}

/** Где вся картинка, вписанная в кадр по рамке рисунка: рамка замера — по центру кадра (`fillBox`), картинка выходит за неё на замеренный отступ. */
export function fillPictureRect(frame, crop, margin = FILL_MARGIN) {
  const fitted = fillBox(frame, crop, margin);
  if (!fitted) return null;
  const { box, unit } = fitted;
  return {
    x: box.x - crop.inset.left * crop.aspect * unit,
    y: box.y - crop.inset.top * unit,
    width: crop.aspect * unit,
    height: unit,
  };
}

export function fillInkRect(frame, crop, margin = FILL_MARGIN) {
  const fitted = fillBox(frame, crop, margin);
  if (!fitted) return null;
  const { box, unit } = fitted;
  const { aspect, inset } = crop;
  const columns = aspect >= 1 ? CROP_SAMPLE : CROP_SAMPLE * aspect;
  const rows = aspect >= 1 ? CROP_SAMPLE / aspect : CROP_SAMPLE;
  const slack = (value, side) => (value > 0 ? CROP_SLACK + 0.5 / side : 0);
  const left = slack(inset.left, columns) * aspect * unit;
  const right = slack(inset.right, columns) * aspect * unit;
  const top = slack(inset.top, rows) * unit;
  const bottom = slack(inset.bottom, rows) * unit;
  if (left + right >= box.width || top + bottom >= box.height) return box;
  return {
    x: box.x + left,
    y: box.y + top,
    width: box.width - left - right,
    height: box.height - top - bottom,
  };
}

/** Где стоял бы рисунок с рамкой `bounds` (точки сцены) на картинке печи, вписанной в `frame`: та же посадка, что `coverPlacement` печи. */
export function bakedInkRect(
  frame,
  bounds = MINIMAP_SCENE_BOUNDS,
  fit = "contain",
) {
  return inPicture(
    containRect(frame, COVER_SHOT.width / COVER_SHOT.height, fit),
    bounds,
  );
}

/** Рисунок с рамкой `bounds` на картинке печи, стоящей в кадре прямоугольником `picture`: поле `COVER_MARGIN` от кадра печи, рисунок по центру. */
function inPicture(picture, bounds) {
  if (!picture || !(bounds?.width > 0 && bounds?.height > 0)) return null;
  const room = 1 - COVER_MARGIN * 2;
  const scale = Math.min(
    (COVER_SHOT.width * room) / bounds.width,
    (COVER_SHOT.height * room) / bounds.height,
  );
  const width = (bounds.width * scale * picture.width) / COVER_SHOT.width;
  const height = (bounds.height * scale * picture.height) / COVER_SHOT.height;
  return {
    x: picture.x + (picture.width - width) / 2,
    y: picture.y + (picture.height - height) / 2,
    width,
    height,
  };
}

/*
 * Картинка — обложка печи (прозрачная, 3 : 2): где на ней рисунок, известно точно по правилу печи, замер нужен только, чтобы знать, где стоит сама картинка.
 * Рамка замера (`insetOf`) от края рисунка отстоит неровно (выборка 96 точек со сглаживанием): по ней одной живая карта выходила на 3–4 % меньше картинки.
 */
const isBakedCover = (crop) =>
  Boolean(crop?.transparent) &&
  Math.abs(crop.aspect - COVER_SHOT.width / COVER_SHOT.height) < 0.01;

/**
 * Место холста сцены (css px, от левого верхнего угла кадра): рисунок фильма с рамкой `bounds` (точки сцены) вписан в `target` целиком и по центру.
 * Ответ `{ left, top, width, height }` или `null`.
 */
export function placeScene(
  target,
  bounds = MINIMAP_SCENE_BOUNDS,
  scene = MINIMAP_SCENE,
) {
  if (!(
    target?.width > 0 &&
    target?.height > 0 &&
    bounds?.width > 0 &&
    bounds?.height > 0
  ))
    return null;
  const fit = Math.min(
    target.width / bounds.width,
    target.height / bounds.height,
  );
  return {
    left: target.x + (target.width - bounds.width * fit) / 2 - bounds.x * fit,
    top: target.y + (target.height - bounds.height * fit) / 2 - bounds.y * fit,
    width: scene.width * fit,
    height: scene.height * fit,
  };
}

/* Точка считается рисунком, если её альфа выше этого порога: то же правило, что у печи (`rasterize-cover.js: drawnBounds`). */
const INK_ABOVE = 8;

/**
 * Рамка рисунка фильма в точках сцены по пикселям его прорисовки без фона (`rgba` холста `width × height`, `scale` пикселей на точку сцены). Пикселей
 * не столько, сколько холст, или рисунка нет — `null`. Холст мелкий (сцена × 2), обход один раз на фильм.
 */
export function inkBoundsOf(rgba, width, height, scale) {
  if (!rgba || rgba.length < width * height * 4 || !(scale > 0)) return null;
  let top = -1;
  let bottom = -1;
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4;
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x += 1) {
      if (rgba[row + x * 4 + 3] > INK_ABOVE) {
        if (first < 0) first = x;
        last = x;
      }
    }
    if (first < 0) continue;
    if (top < 0) top = y;
    bottom = y;
    left = Math.min(left, first);
    right = Math.max(right, last);
  }
  if (top < 0) return null;
  return {
    x: left / scale,
    y: top / scale,
    width: (right - left + 1) / scale,
    height: (bottom - top + 1) / scale,
  };
}

/** Часть рамки `rect`, что лежит в кадре `frame` (`null`, если снаружи): живая карта целиком в кадре, даже если картинку кадр режет. */
export function clipToFrame(rect, frame) {
  if (!rect || !frame) return null;
  const x = Math.max(0, rect.x);
  const y = Math.max(0, rect.y);
  const width = Math.min(frame.width, rect.x + rect.width) - x;
  const height = Math.min(frame.height, rect.y + rect.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/**
 * Прямоугольник рисунка в кадре: по замеру картинки, если он есть, иначе по правилу печи; `fit` — как картинка стоит в кадре (`contain`, `cover`).
 * `crop === undefined` — замер ещё идёт: `null`.
 */
export function minimapTarget(frame, crop, bounds, fit = "contain") {
  if (crop === undefined) return null;
  /* По рамке рисунка картинку ставит только замер; замера нет — картинка стоит целиком (`fallback: "contain"`). */
  const shown = fit === "fill" ? "contain" : fit;
  if (isBakedCover(crop)) {
    const picture =
      (fit === "fill" && fillPictureRect(frame, crop)) ||
      containRect(frame, crop.aspect, shown);
    return clipToFrame(inPicture(picture, bounds), frame);
  }
  const filled = fit === "fill" ? fillInkRect(frame, crop) : null;
  return clipToFrame(
    filled ??
      posterInkRect(frame, crop, shown) ??
      bakedInkRect(frame, bounds, shown),
    frame,
  );
}
