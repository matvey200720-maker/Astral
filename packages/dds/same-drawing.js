// Один ли рисунок на двух листах: автор часто пережимает лист игры в другой размер или формат, и байты разные, а картинка та же.

import { levelBytes } from "./header.js";
import { decodeTexture } from "./index.js";

/* Листы сравниваются сеткой 64×64 со средним цветом ячейки: размер и потери сжатия на ней не видны, новый рисунок — виден. */
const SIDE = 64;
/* Доля расхождения от видимого на обоих листах. Считается от видимого, а не от площади: брызги занимают малую часть листа. */
const SAME = 0.06;

const grids = new WeakMap();

function gridOf(sheet) {
  const { format, width, height, payload } = sheet;
  const rgba = decodeTexture(format, payload.subarray(0, levelBytes(format, width, height)), width, height);
  const grid = new Float32Array(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y += 1) {
    const top = Math.floor((y * height) / SIDE);
    const bottom = Math.max(top + 1, Math.floor(((y + 1) * height) / SIDE));
    for (let x = 0; x < SIDE; x += 1) {
      const left = Math.floor((x * width) / SIDE);
      const right = Math.max(left + 1, Math.floor(((x + 1) * width) / SIDE));
      const cell = (y * SIDE + x) * 4;
      const share = 1 / ((bottom - top) * (right - left));
      for (let v = top; v < bottom; v += 1)
        for (let u = left; u < right; u += 1) {
          const at = (v * width + u) * 4;
          const alpha = (rgba[at + 3] / 255) * share;
          grid[cell] += rgba[at] * alpha;
          grid[cell + 1] += rgba[at + 1] * alpha;
          grid[cell + 2] += rgba[at + 2] * alpha;
          grid[cell + 3] += 255 * alpha;
        }
    }
  }
  return grid;
}

const cached = (sheet) => {
  if (!grids.has(sheet)) grids.set(sheet, gridOf(sheet));
  return grids.get(sheet);
};

/** Доля расхождения двух рисунков: 0 — одно и то же, 1 — ничего общего. Лист не разобрать — 1. */
export function drawingDifference(left, right) {
  try {
    const [a, b] = [cached(left), cached(right)];
    let apart = 0;
    let seen = 0;
    for (let at = 0; at < a.length; at += 1) {
      apart += Math.abs(a[at] - b[at]);
      seen += Math.max(a[at], b[at]);
    }
    return seen ? apart / seen : 0;
  } catch {
    return 1;
  }
}

/** Тот же рисунок, пережатый в другой размер или формат? */
export const sameDrawing = (left, right) => drawingDifference(left, right) <= SAME;
