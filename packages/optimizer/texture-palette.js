/*
 * Главные цвета картинки для Astral ReShade (15.12.2026, только альфа).
 *
 * Панель в игре перекрашивает плитки карты по смыслу — «вода», «суша», «дороги» — и ей нужны
 * не все цвета плитки, а 6–8 главных с долями. Приложение считает их один раз по верхнему
 * мипу плитки из файлов игры и кладёт в `astral-live-index.json`.
 *
 * Метод: гистограмма цветов по 5 бит на канал; самые населённые ячейки (до 128) — начальные
 * кластеры, остальные уходят к ближайшему; затем кластеры по одному склеиваются парой с
 * наименьшей ценой по Уорду (`w1·w2/(w1+w2)·расстояние²`), пока не останется нужное число.
 * Так большие области остаются отдельными цветами, а их доли — настоящие (медианный срез
 * давал бы всем ящикам почти равные доли и для «главных цветов» не годился). Случайности нет:
 * выборка — ровная сетка, порядок слияния определён, повтор запуска даёт тот же результат.
 *
 * Чистый модуль: `rgba` — Uint8Array/Uint8ClampedArray по четыре байта на пиксель.
 */

const SEEDS = 128;
const BITS = 5;

const toHex = (rgb) =>
  `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`;

function histogramOf(rgba, width, height, maxSamples, alphaMin) {
  const pixels = width * height;
  const step = Math.max(1, Math.ceil(Math.sqrt(pixels / maxSamples)));
  const bins = new Map();
  let seen = 0;
  let solid = 0;
  const shift = 8 - BITS;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const at = (y * width + x) * 4;
      seen += 1;
      if (rgba[at + 3] < alphaMin) continue;
      solid += 1;
      const r = rgba[at];
      const g = rgba[at + 1];
      const b = rgba[at + 2];
      const key =
        ((r >> shift) << (2 * BITS)) | ((g >> shift) << BITS) | (b >> shift);
      const bin = bins.get(key) ?? { key, w: 0, r: 0, g: 0, b: 0 };
      bin.w += 1;
      bin.r += r;
      bin.g += g;
      bin.b += b;
      bins.set(key, bin);
    }
  }
  return { bins: [...bins.values()], seen, solid };
}

const withMean = (cluster) => ({
  ...cluster,
  mr: cluster.r / cluster.w,
  mg: cluster.g / cluster.w,
  mb: cluster.b / cluster.w,
});
const distance2 = (a, b) =>
  (a.mr - b.mr) ** 2 + (a.mg - b.mg) ** 2 + (a.mb - b.mb) ** 2;

function seedClusters(bins) {
  const ordered = [...bins].sort((a, b) => b.w - a.w || a.key - b.key);
  const seeds = ordered.slice(0, SEEDS).map(withMean);
  for (const bin of ordered.slice(SEEDS)) {
    const colour = withMean(bin);
    let best = seeds[0];
    let bestDistance = Infinity;
    for (const seed of seeds) {
      const d = distance2(colour, seed);
      if (d < bestDistance) {
        bestDistance = d;
        best = seed;
      }
    }
    best.w += bin.w;
    best.r += bin.r;
    best.g += bin.g;
    best.b += bin.b;
  }
  return seeds.map(withMean);
}

function mergeDownTo(clusters, count) {
  const live = [...clusters];
  while (live.length > count) {
    let from = 0;
    let to = 1;
    let cheapest = Infinity;
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) {
        const cost =
          ((live[i].w * live[j].w) / (live[i].w + live[j].w)) *
          distance2(live[i], live[j]);
        if (cost < cheapest) {
          cheapest = cost;
          from = i;
          to = j;
        }
      }
    }
    live[from] = withMean({
      key: Math.min(live[from].key, live[to].key),
      w: live[from].w + live[to].w,
      r: live[from].r + live[to].r,
      g: live[from].g + live[to].g,
      b: live[from].b + live[to].b,
    });
    live.splice(to, 1);
  }
  return live;
}

/**
 * @param {Uint8Array|Uint8ClampedArray} rgba пиксели RGBA, строка за строкой
 * @param {number} width
 * @param {number} height
 * @param {{count?: number, maxSamples?: number, alphaMin?: number}} [options]
 * @returns {{opaque: number, colors: {hex: string, rgb: number[], share: number}[]}}
 *   `opaque` — доля непрозрачных точек выборки (альфа не меньше `alphaMin`); `share` — доля среди них
 */
export function texturePalette(
  rgba,
  width,
  height,
  { count = 8, maxSamples = 65536, alphaMin = 16 } = {},
) {
  if (!(rgba?.length >= width * height * 4) || !(width > 0) || !(height > 0)) {
    throw new RangeError("Палитра: нужны пиксели RGBA по размеру картинки.");
  }
  const { bins, seen, solid } = histogramOf(
    rgba,
    width,
    height,
    maxSamples,
    alphaMin,
  );
  if (solid === 0) return { opaque: 0, colors: [] };
  const merged = mergeDownTo(seedClusters(bins), count);
  const colors = merged
    .map((cluster) => {
      const rgb = [cluster.mr, cluster.mg, cluster.mb].map((value) =>
        Math.round(value),
      );
      return { hex: toHex(rgb), rgb, share: cluster.w / solid };
    })
    .sort((a, b) => b.share - a.share || a.hex.localeCompare(b.hex));
  return { opaque: solid / seen, colors };
}
