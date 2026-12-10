/*
 * Значок своей формы листа на плитке: тот самый лист, что уедет в ядро игры
 * (`leaf-glyphs.js`), в цвете плитки. У листьев игры значка нет: рисованный
 * образец вместо настоящего листа не показываем.
 */

import { useEffect, useRef } from "react";
import { leafGlyphSheet } from "@modovik/tree-fx/leaf-glyphs.js";

/* Плитка мелкая: 48 точек считаются за пару миллисекунд. */
const EDGE = 48;
const sheets = new Map();

const sheetOf = (glyph) => {
  if (!sheets.has(glyph)) sheets.set(glyph, leafGlyphSheet(glyph, EDGE));
  return sheets.get(glyph);
};

/** Пиксели листа в цвете: лист белый, цвет ложится умножением, как в правиле частиц. */
export function tintedGlyph(glyph, colour) {
  const { width, height, rgba } = sheetOf(glyph);
  const out = new Uint8ClampedArray(rgba.length);
  const tint = [1, 3, 5].map(
    (at) => parseInt(String(colour).slice(at, at + 2), 16) / 255,
  );
  for (let at = 0; at < rgba.length; at += 4) {
    out[at] = rgba[at] * tint[0];
    out[at + 1] = rgba[at + 1] * tint[1];
    out[at + 2] = rgba[at + 2] * tint[2];
    out[at + 3] = rgba[at + 3];
  }
  return { width, height, rgba: out };
}

export default function LeafFormPicture({ glyph, colour }) {
  const canvas = useRef(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || typeof ImageData === "undefined") return;
    const { width, height, rgba } = tintedGlyph(glyph, colour);
    context.putImageData(new ImageData(rgba, width, height), 0, 0);
  }, [glyph, colour]);
  return (
    <canvas
      ref={canvas}
      className="tree-leaf-picture"
      width={EDGE}
      height={EDGE}
    />
  );
}
