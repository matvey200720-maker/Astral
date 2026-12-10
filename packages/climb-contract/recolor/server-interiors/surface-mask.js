/*
 * «Только эта поверхность» (01.12.2026): цвет листа ложится маской поверхности — треугольниками развёртки `islands[].triangles` (`[u0, v0, u1, v1, u2, v2, …]`,
 * доли листа; `rect` — их рамка) с запасом на шов, без `triangles` — прямоугольником `rect`. Установка и кадр берут этот модуль: пиксели совпадают.
 * Тон — тот же, что у листа целиком (`recolor-sheets.js`): яркость пикселя против опоры.
 */

import { meanLuma, tintPixel, tintTarget } from "../colour.js";

const STEPS = 1024;

/* Запас на шов в пикселях: растёт с листом. */
const marginOf = (width, height) => Math.max(1, Math.round(Math.max(width, height) / 512));

/* Пиксели треугольника: центр внутри; за краем листа — повтор, как берёт игра. */
function triangle(mask, width, height, points) {
  const p = [0, 1, 2].map((corner) => [points[corner * 2] * width, points[corner * 2 + 1] * height]);
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const edge = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const sign = Math.sign(edge(p[0], p[1], p[2])) || 1;
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x += 1) {
      const c = [x + 0.5, y + 0.5];
      if (sign * edge(p[0], p[1], c) >= 0 && sign * edge(p[1], p[2], c) >= 0 && sign * edge(p[2], p[0], c) >= 0)
        mask[(((y % height) + height) % height) * width + (((x % width) + width) % width)] = 1;
    }
}

function dilate(mask, width, height, margin) {
  let current = mask;
  for (let step = 0; step < margin; step += 1) {
    const next = new Uint8Array(current);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1) {
        if (current[y * width + x]) continue;
        const near =
          (x > 0 && current[y * width + x - 1]) ||
          (x < width - 1 && current[y * width + x + 1]) ||
          (y > 0 && current[(y - 1) * width + x]) ||
          (y < height - 1 && current[(y + 1) * width + x]);
        if (near) next[y * width + x] = 1;
      }
    current = next;
  }
  return current;
}

/** Маска мест `islands` в листе `width`×`height` (1 — красится). */
export function surfaceMask(width, height, islands) {
  const mask = new Uint8Array(width * height);
  let triangles = false;
  for (const island of islands || []) {
    if (island.triangles?.length) {
      triangles = true;
      for (let at = 0; at + 5 < island.triangles.length; at += 6) triangle(mask, width, height, island.triangles.slice(at, at + 6));
      continue;
    }
    const [u0, v0, u1, v1] = island.rect;
    for (let y = Math.max(0, Math.floor(v0 * height)); y < Math.min(height, Math.ceil(v1 * height)); y += 1)
      mask.fill(1, y * width + Math.max(0, Math.floor(u0 * width)), y * width + Math.min(width, Math.ceil(u1 * width)));
  }
  return triangles ? dilate(mask, width, height, marginOf(width, height)) : mask;
}

/** Покрашенный лист `painted` только в местах `islands`, остальное — из `original`. */
export function keepMasked(original, painted, width, height, islands) {
  const mask = surfaceMask(width, height, islands);
  const out = new Uint8ClampedArray(original);
  for (let at = 0; at < mask.length; at += 1) if (mask[at]) out.set(painted.subarray(at * 4, at * 4 + 4), at * 4);
  return out;
}

/* Тон или ровный цвет — той же таблицей, что у листа целиком. */
function painted(rgba, op) {
  const out = new Uint8ClampedArray(rgba);
  if (op.flat) {
    for (let at = 0; at < out.length; at += 4) out.set(op.flat.slice(0, 3), at);
    return out;
  }
  const ref = Math.round((op.ref === "mean" ? meanLuma(rgba) : (op.ref ?? 0.5)) * 1000) / 1000;
  const target = tintTarget(op.tint);
  const table = new Uint8ClampedArray(STEPS * 3);
  for (let step = 0; step < STEPS; step += 1) {
    const grey = step / (STEPS - 1);
    const [r, g, b] = tintPixel(grey, grey, grey, target, { ref, brightness: 1, strength: 1, lift: op.lift || 0 });
    table[step * 3] = r * 255;
    table[step * 3 + 1] = g * 255;
    table[step * 3 + 2] = b * 255;
  }
  const cap = op.cap ?? 1;
  for (let at = 0; at < rgba.length; at += 4) {
    const luma = Math.min(cap, (0.2126 * rgba[at] + 0.7152 * rgba[at + 1] + 0.0722 * rgba[at + 2]) / 255);
    const step = Math.min(STEPS - 1, Math.round(luma * (STEPS - 1))) * 3;
    out[at] = table[step];
    out[at + 1] = table[step + 1];
    out[at + 2] = table[step + 2];
  }
  return out;
}

/** Лист `rgba` с цветом `op` (`{ tint, ref?, lift?, cap? }` или `{ flat }`) только в местах `islands` — для кадра. */
export function paintSurface(rgba, width, height, op, islands) {
  return keepMasked(rgba, painted(rgba, op), width, height, islands);
}
