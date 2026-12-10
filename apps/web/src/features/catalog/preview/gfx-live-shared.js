import { GPS_ROUTE_COLOURS } from "@modovik/minimap-contract/gps";
import { HUD_PALETTE } from "../part-covers/minimap-script.js";

/*
 * Общее у видов «Как в игре» (`MinimapGfxLive`, `ReticleGfxLive`): ответ фильму на `GET_HUD_COLOUR` палитрой HUD игры, картинки фильма на холсте
 * и слои масок рисовальщика `@modovik/gfx/player`.
 */

/* Цвет урона в `hudcolor.dat` игры — в палитрах выше его нет (`minimap-gfx.js`, `DAMAGE_DEFAULT`). */
const HUD_DAMAGE = [194, 80, 80];
const hexRgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
export const HUD_COLOURS = new Map([
  ...GPS_ROUTE_COLOURS.map((row) => [row.hud, hexRgb(row.stock)]),
  ...Object.entries(HUD_PALETTE).map(([name, rgb]) => [name, [...rgb]]),
  ["HUD_COLOUR_DAMAGE", HUD_DAMAGE],
]);

/** Цвет HUD по имени (`HUD_COLOUR_GREEN`) → `[r, g, b, 255]` или `null`; `palette` — свои цвета поверх игры. */
export const hudColourOf = (name, palette = null) => {
  const rgb = (name && (palette?.[name] ?? HUD_COLOURS.get(name))) || null;
  return rgb ? [rgb[0], rgb[1], rgb[2], 255] : null;
};

export function pictureCanvas({ width, height, rgba }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, width * height * 4), width, height), 0, 0);
  return canvas;
}

export const layerCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};
