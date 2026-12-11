/*
 * Подкраска штатной картинки по цветам работы — пиксели (10.12.2026, слово владельца: «превьюшки — как мод будет выглядеть»).
 *
 * Штатная обложка вида — настоящий кадр предпросмотра (`stock-covers.js`): море у Венис-Бич, перекрёсток в Davis, дуб, три остановки. Работа
 * человека чаще всего меняет в этом кадре цвет одной вещи: воду, асфальт, крону, каркас остановки, небо. Здесь эта вещь перекрашивается в цвет
 * работы, а свет и фактура кадра остаются: тёмная трещина асфальта остаётся тёмной, блик на воде — бликом.
 *
 * Слой — `{ mask, colour | gradient, strength, contrast }`:
 *   • `mask(px)` — доля пикселя, что принадлежит вещи (0…1): по тону, насыщенности, светлоте и месту в кадре (`px.x`, `px.y` — доли);
 *   • `colour` — `[r, g, b]` цвета работы; `gradient` — `{ stops: [[доля y, [r, g, b]], …] }` (небо: зенит → горизонт);
 *   • `strength` — сколько цвета работы (0…1); `contrast` — сколько фактуры кадра остаётся (1 — как в кадре, 0 — ровная заливка);
 *   • `keep` — светлота остаётся своя у каждого пикселя (умноженная на `keep`), а тон и насыщенность — цвета работы: так ложится свет
 *     лампы на ночную улицу — освещённое окрашено, тёмное остаётся тёмным;
 *   • `blur` — размыть маску на столько пикселей (край мягче, квадраты сжатия WebP не рвут заливку).
 *
 * Светлота вещи садится на светлоту цвета работы: средняя светлота пикселей маски становится светлотой цвета, а отличия от средней
 * (фактура) остаются. Розовый асфальт — розовый, а не тёмно-розовый: в игре лист перекрашивается целиком.
 *
 * Файл без DOM: те же функции считают кадры в тесте и в окне (`tint-cover.js` кладёт их на холст).
 */

/** `#rrggbb` → `[r, g, b]` или `null`. */
export function rgbOf(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? "").trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** `[r, g, b]` 0…255 → `{ h, s, l }`: тон в градусах, насыщенность и светлота 0…1. */
export function hslOf(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: Math.min(1, s), l };
}

/** `{ h, s, l }` → `[r, g, b]` 0…255. */
export function rgbOfHsl(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb;
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return rgb.map((v) => Math.round(Math.min(255, Math.max(0, (v + m) * 255))));
}

/** Мягкий порог: 0 ниже `from`, 1 выше `to`, между — плавно. */
export function ramp(value, from, to) {
  if (from === to) return value >= to ? 1 : 0;
  const t = (value - from) / (to - from);
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

/** Тон в окне `[from, to]` градусов (через 0, если `from > to`) с мягким краем `soft`. */
export function hueIn(h, from, to, soft = 12) {
  const inside = (value) =>
    from <= to ? value >= from && value <= to : value >= from || value <= to;
  if (inside(h)) return 1;
  const gap = Math.min(
    Math.abs(h - from),
    360 - Math.abs(h - from),
    Math.abs(h - to),
    360 - Math.abs(h - to),
  );
  return gap >= soft ? 0 : 1 - gap / soft;
}

const mix = (a, b, t) => a + (b - a) * t;

/* Размыть маску квадратом `radius` (два прохода, по строкам и по столбцам): край вещи мягкий, а квадраты сжатия WebP не рвут заливку. */
function blurWeights(weights, width, height, radius) {
  const pass = (from, to, along, across, step, stride) => {
    for (let line = 0; line < across; line += 1) {
      let sum = 0;
      let count = 0;
      const base = line * stride;
      for (let at = -radius; at < along; at += 1) {
        const enter = at + radius;
        if (enter < along) {
          sum += from[base + enter * step];
          count += 1;
        }
        if (at - radius - 1 >= 0) {
          sum -= from[base + (at - radius - 1) * step];
          count -= 1;
        }
        if (at >= 0) to[base + at * step] = sum / count;
      }
    }
  };
  const rows = new Float32Array(weights.length);
  const out = new Float32Array(weights.length);
  pass(weights, rows, width, height, 1, width);
  pass(rows, out, height, width, width, 1);
  return out;
}

/* Цвет слоя в строке `y`: ровный цвет или градиент по высоте кадра. */
function layerColour(layer, y) {
  if (layer.colour) return layer.colour;
  const stops = layer.gradient.stops;
  if (y <= stops[0][0]) return stops[0][1];
  for (let at = 1; at < stops.length; at += 1) {
    const [pos, colour] = stops[at];
    if (y <= pos) {
      const [prevPos, prev] = stops[at - 1];
      const t = (y - prevPos) / Math.max(1e-6, pos - prevPos);
      return [
        mix(prev[0], colour[0], t),
        mix(prev[1], colour[1], t),
        mix(prev[2], colour[2], t),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * Перекрасить пиксели `data` (RGBA, как у `ImageData`) по слоям `layers` на месте. Ответ — доля кадра, которую задела подкраска (0…1):
 * ноль — маски не нашли вещь, картинка осталась штатной.
 */
export function tintPixels(data, width, height, layers) {
  const total = width * height;
  if (!total || !layers?.length) return 0;
  /* Маски считаются по исходному кадру: слой не видит, что перекрасил предыдущий. */
  const source = new Uint8ClampedArray(data);
  const pixel = { r: 0, g: 0, b: 0, h: 0, s: 0, l: 0, x: 0, y: 0 };
  const weights = layers.map(() => new Float32Array(total));
  const means = layers.map(() => ({ sum: 0, weight: 0 }));
  for (let index = 0; index < total; index += 1) {
    const at = index * 4;
    pixel.r = source[at];
    pixel.g = source[at + 1];
    pixel.b = source[at + 2];
    const { h, s, l } = hslOf(pixel.r, pixel.g, pixel.b);
    pixel.h = h;
    pixel.s = s;
    pixel.l = l;
    pixel.x = ((index % width) + 0.5) / width;
    pixel.y = (Math.floor(index / width) + 0.5) / height;
    for (let layer = 0; layer < layers.length; layer += 1) {
      const weight = Math.max(0, Math.min(1, layers[layer].mask(pixel) || 0));
      weights[layer][index] = weight;
      if (weight > 0) {
        means[layer].sum += l * weight;
        means[layer].weight += weight;
      }
    }
  }
  layers.forEach((layer, layerIndex) => {
    if (layer.blur > 0)
      weights[layerIndex] = blurWeights(
        weights[layerIndex],
        width,
        height,
        Math.round(layer.blur),
      );
  });
  let touched = 0;
  const hit = new Uint8Array(total);
  layers.forEach((layer, layerIndex) => {
    const mean =
      means[layerIndex].weight > 0
        ? means[layerIndex].sum / means[layerIndex].weight
        : 0.5;
    const strength = layer.strength ?? 1;
    const contrast = layer.contrast ?? 1;
    const lift = layer.lightness ?? null;
    for (let index = 0; index < total; index += 1) {
      const weight = weights[layerIndex][index] * strength;
      if (weight <= 0.001) continue;
      const at = index * 4;
      const y = (Math.floor(index / width) + 0.5) / height;
      const target = layerColour(layer, y);
      const tint = hslOf(target[0], target[1], target[2]);
      const own = hslOf(source[at], source[at + 1], source[at + 2]);
      const base = lift ?? tint.l;
      const l = Math.min(
        0.98,
        Math.max(
          0.02,
          layer.keep ? own.l * layer.keep : base + (own.l - mean) * contrast,
        ),
      );
      const [r, g, b] = rgbOfHsl(tint.h, tint.s, l);
      data[at] = Math.round(mix(data[at], r, weight));
      data[at + 1] = Math.round(mix(data[at + 1], g, weight));
      data[at + 2] = Math.round(mix(data[at + 2], b, weight));
      if (!hit[index] && weight > 0.2) {
        hit[index] = 1;
        touched += 1;
      }
    }
  });
  return touched / total;
}
