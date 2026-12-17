import {
  canvasBlob,
  paintVectorCanvas,
} from "../../../components/desktop/workshop/world-map-vector-render.js";
import {
  DEFAULT_ATLAS,
  atlasSize,
  decodePackGeometry,
  normalizeAtlas,
} from "@modovik/vector-map";
import { radarGameOpacity, radarGameSpan, radarOverDarkBackdrop } from "./minimap-radar-game-look.js";
import { RADAR_FRAME_RATIO as FRAME_RATIO, RADAR_SPOT } from "./minimap-radar-spot.js";

// Пропорции кадра радара редактора (179 × 115 точек сцены, `minimap-radar-spot.js`) и размер растра.
const FRAME_WIDTH = 1074;
const FRAME_HEIGHT = Math.round(FRAME_WIDTH / FRAME_RATIO);

// Замер охвата: берётся каждый четвёртый пиксель (16 байт), «плотный» — альфа выше порога.
const SCAN = { stride: 16, denseAbove: 200, needed: 0.6 };

// Долю охвата читают через getImageData сразу, поэтому холст рисуется на процессоре.
const ON_CPU = { cpu: true };

// Место по умолчанию (центр Лос-Сантоса, кусок шириной 450 м) и выбор места на карте автора — `minimap-radar-spot.js`.
export { RADAR_SPOT };
export { authorRadarSpot } from "./minimap-radar-spot.js";

function pixelsOf(canvas) {
  const { width, height } = canvas;
  return canvas.getContext("2d").getImageData(0, 0, width, height).data;
}

// Доля плотных пикселей среди замеряемых (счёт идёт с конца массива).
function denseShare(rgba) {
  const { stride, denseAbove } = SCAN;
  let remaining = Math.ceil((rgba.length - 3) / stride);
  let dense = 0;
  while (remaining-- > 0) {
    dense += rgba[3 + remaining * stride] > denseAbove ? 1 : 0;
  }
  return dense / (rgba.length / stride);
}

export function radarRect(spot = RADAR_SPOT, atlas = DEFAULT_ATLAS) {
  const { width: wide } = spot;
  const high = wide / FRAME_RATIO;
  const grid = normalizeAtlas(atlas);
  const { width: gridW, height: gridH } = atlasSize(grid);
  const midY = spot.y + high / 2;
  return {
    u: (spot.x - wide / 2 - grid.originX) / gridW,
    v: (grid.originY - midY) / gridH,
    width: wide / gridW,
    height: high / gridH,
  };
}

// Вид игры (строгий радар печи): радар с долей игры (маска × MaskNormalAlpha) и вуалью окна на тёмной подложке эталонного кадра (`minimap-radar-game-look.js`). Плотность уже проверена по плиткам.
function overDarkBackdrop(canvas, veils, mask) {
  const context = canvas.getContext("2d");
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  radarOverDarkBackdrop(image.data, { veils, opacity: radarGameOpacity(mask) });
  context.putImageData(image, 0, 0);
  return canvas;
}

// Рисует кадр и отдаёт его, только если радар мода закрывает достаточную долю.
function paintChecked(geometry, spot, game, { veils, mask } = {}) {
  if (!geometry?.groups?.length) return null;
  const layers = { geometry, atlas: DEFAULT_ATLAS };
  const area = radarRect(spot);
  const canvas = paintVectorCanvas(layers, area, FRAME_WIDTH, FRAME_HEIGHT, null, ON_CPU);
  if (!(canvas && denseShare(pixelsOf(canvas)) >= SCAN.needed)) return null;
  return game ? overDarkBackdrop(canvas, veils, mask) : canvas;
}

// `game: true` — только у строгого радара печи; без него плитки остаются как были (мастерская, каталог игрока).
// `mask` — яркость маски радара автора (1…255, его `graphics.ytd`); без неё — маска игры.
// `veils` — вуали окна из фильма части (`{ rgb, alpha }`, снизу вверх); без списка — штатная вуаль игры.
// У вида игры ширина куска — охват радара игры (`radarGameSpan`: штатный или по числу приближения автора `options.zoom`): место заявка назвать может, ширину — нет.
export function radarFieldCanvas(bytes, spot = RADAR_SPOT, options = undefined) {
  const game = options?.game === true;
  const place = game ? { ...spot, width: radarGameSpan(options.zoom) } : spot;
  return paintChecked(decodePackGeometry(bytes), place, game, options);
}

export async function radarFieldUrl(bytes, spot = RADAR_SPOT, options = undefined) {
  const canvas = bytes?.length ? radarFieldCanvas(bytes, spot, options) : null;
  if (!canvas) return "";
  const blob = await canvasBlob(canvas);
  return URL.createObjectURL(blob);
}
