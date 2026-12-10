// Большая карта редукса крупно: кусок около 1,5 км по ширине на месте с самой плотной разметкой автора.
// Попадает в сборку окна: без node:* и Buffer.
//
// Зачем (пробный редукс competitive v2, 01.12.2026, решение лида 1 по сверке с роликом автора): печь рисовала остров целиком, и подписи автора
// («КОНТЫ», «БАРЖА», «1РЯД»…) на обложке 1200 × 675 были точками; в ролике карта открыта крупно на порту, и видна именно работа автора.
//
// Правило места — по файлам, не на глаз:
//   1. Плитки карты паузы автора (`minimap_<ряд>_<колонка>.ytd`, без слоя моря) склеиваются по 1024 точки на плитку (`stitchMapPack`);
//      плитка — 4500 м мира (`DEFAULT_ATLAS.tileUnits`), точка — 4,4 м.
//   2. Разметка автора — почти белые непрозрачные точки: все три канала не ниже 200 и прозрачность не ниже 128. Подписи и пометки у тёмных
//      карт белые, дороги и суша серее; на штатных плитках паузы подписей нет (их рисует фильм карты), так что белое — работа автора.
//   3. Считаются пятна разметки — связные области таких точек (одна буква, цифра или значок — одно пятно), чтобы одна огромная надпись
//      не перевешивала квартал мелких подписей. Окно 1500 м × (1500 × 675 / 1200) м скользит по склейке шагом 1/16 ширины; берётся окно
//      с наибольшим числом пятен (первое из равных — верхнее левое). Меньше 20 пятен — разметки нет, крупного куска не будет (`null`):
//      печь рисует остров целиком, как прежде.
//   4. Кусок рисуется из плиток в их полном размере (только задетые окном), усреднением по следу точки обложки; прозрачное ложится на поле
//      обложки (`mapCoverField`). Цвета — как в файлах автора, без подъёма.
//
// Выбранное место у competitive v2 (GTA5RP, 01.12.2026): центр (485, −1804) м мира, 1499 × 844 м, 504 пятна разметки — юг центра
// Лос-Сантоса между «МЕЙЗ АРЕНА» и «СТАЛЬ», точки автора 3–48 («ОБЩАГИ», «МОЛЛ», «ФОНТАН», «ХОЛОДОСЫ»). Для сравнения тем же правилом:
// 3000 м — центр (195, −1325), 906 пятен; 5300 м — (158, −1659), 1333. Плитка в родном размере — 1024 точки на 4500 м, так что 1,5 км —
// это ~341 точка автора на 1200 обложки: подписи читаются, но мягкие. Где кусок — `markupWindow` в ответе (центр и охват в метрах мира).
//
// Второе правило места — по плотности рисунка (03.12.2026, решение лида 1 по тёмным картам без крупных подписей: остров целиком на
// прозрачном поле выходил почти чёрным кадром — закрашено 23 % кадра, яркость закрашенного 20–39). Работает ТОЛЬКО когда правило
// подписей места не нашло; карты с подписями дают прежнее окно.
//   5. Точка рисунка — непрозрачная точка склейки, чья яркость отличается от непрозрачного соседа слева или сверху на 12 ступеней и больше:
//      линии дорог, контуры кварталов, мелкие подписи. Тон суши не нужен, берег (сосед прозрачный) не считается. Яркость — целая:
//      (54 × красный + 183 × зелёный + 19 × синий) / 256.
//   6. То же окно 1500 м тем же шагом; берётся окно с наибольшим числом точек рисунка (первое из равных — верхнее левое). Точек рисунка
//      в окне меньше 5 % его площади — карта ровная, рисунка нет: крупного куска не будет (`null`), печь рисует остров целиком.
//      Замер 03.12.2026 на восьми картах станции (competitive v2, vista, brutal, bakugam v2, andy-lord, kl0my, romarito, sakura):
//      в лучшем окне 29–46 % точек рисунка, по всей склейке 6–17 % непрозрачных; ровной карты среди них нет, порог взят с запасом снизу.
//   7. Кусок рисуется так же, как по правилу подписей (п. 4); тон не трогается. Где кусок — `inkWindow` в ответе, правило — `rule`.
import { DEFAULT_ATLAS } from "./projection.js";
import { stitchMapPack, tilePixels } from "./map-pack.js";
import { BIG_MAP_COVER, mapCoverField, mapPackTiles } from "./map-cover.js";

/** Ширина куска в метрах мира. */
export const DETAIL_SPAN_METRES = 1500;
/** Точка разметки: каждый канал не ниже этого. */
export const MARKUP_LEVEL = 200;
const MARKUP_ALPHA = 128;
/** Меньше стольких пятен разметки в окне — разметки автора нет. */
export const MARKUP_MIN_SPOTS = 20;
/** Точка рисунка: яркость отличается от соседа слева или сверху не меньше чем на столько ступеней. */
export const INK_STEP = 12;
/** Меньше такой доли точек рисунка в окне — карта ровная, рисунка нет. */
export const INK_MIN_SHARE = 0.05;
const SEARCH_SIDE = 1024;
const SEARCH_STEPS = 16;

const isMarkup = (rgba, at) => rgba[at + 3] >= MARKUP_ALPHA && rgba[at] >= MARKUP_LEVEL && rgba[at + 1] >= MARKUP_LEVEL && rgba[at + 2] >= MARKUP_LEVEL;

// Пятна разметки (связные области белых точек, соседи по стороне): у каждого — точка-представитель (первая найденная). Одна буква или значок —
// одно пятно: так огромная надпись не перевешивает квартал мелких подписей.
function markupSpots({ rgba, width, height }) {
  const seen = new Uint8Array(width * height);
  const spots = [];
  const stack = [];
  for (let start = 0; start < width * height; start += 1) {
    if (seen[start] || !isMarkup(rgba, start * 4)) continue;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const at = stack.pop();
      const x = at % width;
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= width * height || seen[next] || !isMarkup(rgba, next * 4)) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    spots.push(start);
  }
  return spots;
}

// Сумма пятен по прямоугольникам: таблица (ширина + 1) × (высота + 1) над картой «пятно начинается здесь».
function markupSums(mosaic) {
  const { width, height } = mosaic;
  const starts = new Uint8Array(width * height);
  for (const at of markupSpots(mosaic)) starts[at] = 1;
  const stride = width + 1;
  const sums = new Int32Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let row = 0;
    for (let x = 0; x < width; x += 1) {
      row += starts[y * width + x];
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }
  return (x, y, w, h) => sums[(y + h) * stride + x + w] - sums[y * stride + x + w] - sums[(y + h) * stride + x] + sums[y * stride + x];
}

/** Окно с наибольшей разметкой в точках склейки `{ x, y, width, height, count }` или `null`, если окно не помещается или разметки мало. */
export function densestMarkupWindow(mosaic, windowWidth, windowHeight) {
  const [w, h] = [windowWidth, windowHeight].map((v) => Math.max(1, Math.round(v)));
  if (w > mosaic.width || h > mosaic.height) return null;
  const count = markupSums(mosaic);
  const step = Math.max(1, Math.round(w / SEARCH_STEPS));
  let best = null;
  for (let y = 0; y + h <= mosaic.height; y += step) {
    for (let x = 0; x + w <= mosaic.width; x += step) {
      const found = count(x, y, w, h);
      if (!best || found > best.count) best = { x, y, width: w, height: h, count: found };
    }
  }
  return best && best.count >= MARKUP_MIN_SPOTS ? best : null;
}

// Число точек рисунка по прямоугольникам: таблица (ширина + 1) × (высота + 1). Яркость строки выше держится в `above`
// (−1 — точка прозрачная), так что вся склейка проходится один раз.
function inkSums({ rgba, width, height }) {
  const stride = width + 1;
  const sums = new Int32Array(stride * (height + 1));
  const above = new Int16Array(width).fill(-1);
  for (let y = 0; y < height; y += 1) {
    let row = 0;
    let left = -1;
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const own = rgba[at + 3] >= MARKUP_ALPHA ? (54 * rgba[at] + 183 * rgba[at + 1] + 19 * rgba[at + 2]) >> 8 : -1;
      const drawn = own >= 0 && ((left >= 0 && Math.abs(own - left) >= INK_STEP) || (above[x] >= 0 && Math.abs(own - above[x]) >= INK_STEP));
      if (drawn) row += 1;
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
      left = own;
      above[x] = own;
    }
  }
  return (x, y, w, h) => sums[(y + h) * stride + x + w] - sums[y * stride + x + w] - sums[(y + h) * stride + x] + sums[y * stride + x];
}

/**
 * Окно с самым плотным рисунком в точках склейки `{ x, y, width, height, count }` или `null`, если окно не помещается либо рисунка в нём
 * меньше `INK_MIN_SHARE` площади (ровная карта). Одна склейка — одно окно: обход сверху слева, из равных берётся первое.
 */
export function densestInkWindow(mosaic, windowWidth, windowHeight) {
  const [w, h] = [windowWidth, windowHeight].map((v) => Math.max(1, Math.round(v)));
  if (w > mosaic.width || h > mosaic.height) return null;
  const count = inkSums(mosaic);
  const step = Math.max(1, Math.round(w / SEARCH_STEPS));
  let best = null;
  for (let y = 0; y + h <= mosaic.height; y += step) {
    for (let x = 0; x + w <= mosaic.width; x += step) {
      const found = count(x, y, w, h);
      if (!best || found > best.count) best = { x, y, width: w, height: h, count: found };
    }
  }
  return best && best.count >= INK_MIN_SHARE * w * h ? best : null;
}

// Плитки в полном размере, задетые окном: ключ «ряд_колонка» → картинка.
function sharpTiles(tiles, window, searchSide, inflateRaw) {
  const first = [window.y, window.x].map((v) => Math.floor(v / searchSide));
  const last = [window.y + window.height - 1, window.x + window.width - 1].map((v) => Math.floor(v / searchSide));
  const wanted = tiles.filter((tile) => tile.row >= first[0] && tile.row <= last[0] && tile.column >= first[1] && tile.column <= last[1]);
  return new Map(wanted.map((tile) => [`${tile.row}_${tile.column}`, tilePixels(tile, { inflateRaw, side: Infinity })]));
}

/**
 * Обложка большой карты крупным куском или `null` (плиток нет либо на карте нет ни подписей автора, ни рисунка).
 * По правилу подписей — `{ width, height, rgba, rule: "markup", markupWindow }`: где кусок (центр `[x, y]`, ширина и высота в метрах мира)
 * и число пятен разметки `spots`. По правилу рисунка — `{ width, height, rgba, rule: "ink", inkWindow }`: то же место, число точек
 * рисунка `points` и их доля в окне `share`.
 */
export function mapPackDetailCover(files, { inflateRaw, width = BIG_MAP_COVER.width, height = BIG_MAP_COVER.height, span = DETAIL_SPAN_METRES } = {}) {
  const all = mapPackTiles(files);
  const land = all.filter((tile) => !tile.sea);
  const tiles = land.length ? land : all;
  if (tiles.length === 0) return null;
  const mosaic = stitchMapPack({ tiles }, { inflateRaw, side: SEARCH_SIDE });
  const metresPerPoint = DEFAULT_ATLAS.tileUnits / mosaic.tileSide;
  const reach = [span / metresPerPoint, ((span / metresPerPoint) * height) / width];
  const marked = densestMarkupWindow(mosaic, ...reach);
  const window = marked ?? densestInkWindow(mosaic, ...reach);
  if (!window) return null;

  const sharp = sharpTiles(tiles, window, mosaic.tileSide, inflateRaw);
  const field = mapCoverField(width, height);
  const rgba = new Uint8ClampedArray(width * height * 4);
  const perOut = window.width / width;
  for (let oy = 0; oy < height; oy += 1) {
    for (let ox = 0; ox < width; ox += 1) {
      const sums = [0, 0, 0, 0];
      let samples = 0;
      // След точки обложки в точках склейки → в точках плитки полного размера; по нему усреднение.
      const [x0, y0] = [window.x + ox * perOut, window.y + oy * perOut];
      const [x1, y1] = [x0 + perOut, y0 + perOut];
      const row = Math.floor(((y0 + y1) / 2) / mosaic.tileSide);
      const column = Math.floor(((x0 + x1) / 2) / mosaic.tileSide);
      const picture = sharp.get(`${row}_${column}`);
      if (picture) {
        const k = picture.width / mosaic.tileSide;
        const [fromX, fromY] = [x0 - column * mosaic.tileSide, y0 - row * mosaic.tileSide].map((v) => Math.max(0, Math.floor(v * k)));
        const [toX, toY] = [x1 - column * mosaic.tileSide, y1 - row * mosaic.tileSide].map((v, axis) => Math.min(axis ? picture.height : picture.width, Math.max(Math.floor(v * k), [fromX, fromY][axis] + 1)));
        for (let sy = fromY; sy < toY; sy += 1) {
          for (let sx = fromX; sx < toX; sx += 1) {
            const at = (sy * picture.width + sx) * 4;
            const alpha = picture.rgba[at + 3];
            sums[0] += picture.rgba[at] * alpha;
            sums[1] += picture.rgba[at + 1] * alpha;
            sums[2] += picture.rgba[at + 2] * alpha;
            sums[3] += alpha;
            samples += 1;
          }
        }
      }
      const at = (oy * width + ox) * 4;
      const cover = samples ? sums[3] / samples / 255 : 0;
      for (let c = 0; c < 3; c += 1) {
        const own = sums[3] ? sums[c] / sums[3] : 0;
        rgba[at + c] = Math.round(own * cover + field[at + c] * (1 - cover));
      }
      rgba[at + 3] = 255;
    }
  }
  const metres = (v) => v * metresPerPoint;
  const place = {
    center: [DEFAULT_ATLAS.originX + metres(window.x + window.width / 2), DEFAULT_ATLAS.originY - metres(window.y + window.height / 2)].map((v) => Math.round(v)),
    width: Math.round(metres(window.width)),
    height: Math.round(metres(window.height)),
  };
  if (marked) return { width, height, rgba, rule: "markup", markupWindow: { ...place, spots: window.count } };
  return { width, height, rgba, rule: "ink", inkWindow: { ...place, points: window.count, share: Math.round((window.count / (window.width * window.height)) * 1000) / 1000 } };
}
