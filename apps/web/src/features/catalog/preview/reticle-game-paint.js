import { RETICLE_STAGE } from "@modovik/reticle-contract";
import { hudColourOf, layerCanvas, pictureCanvas } from "./gfx-live-shared.js";

/*
 * Прицел автора без разметки, для печи обложек (`part-covers/reticle-game-cover.js`, прицел крупно на чёрном): фильм `hud_reticle.gfx` исполняет тот же
 * проигрыватель `@modovik/gfx/player`, что и живой прицел карточки (`ReticleGfxLive.jsx`), цвета и холсты у них общие (`gfx-live-shared.js`).
 *
 * Вид прицела на записи стрельбы с лупой (14.12.2026) владелец отменил 16.12.2026, его код убран.
 */

/* Оружие на обложке — штурмовая винтовка. */
const GFX_WEAPON = "rifle";

/* Размах нарисованного фильмом прицела вокруг середины сцены, в точках сцены (холст 400 × 400 точек вокруг середины, прозрачный фон). */
function gfxExtent(painter, movie) {
  const side = 400;
  const canvas = layerCanvas(side, side);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context?.getImageData) return 0;
  painter.paint(context, movie, { origin: { x: side / 2 - RETICLE_STAGE.width / 2, y: side / 2 - RETICLE_STAGE.height / 2 }, fontFamily: () => "Arial" });
  const { data } = context.getImageData(0, 0, side, side);
  let reach = 0;
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      if (data[(y * side + x) * 4 + 3] > 24) reach = Math.max(reach, Math.abs(x - side / 2), Math.abs(y - side / 2));
    }
  }
  return reach * 2;
}

/* Фильм `hud_reticle.gfx` мода, готовый рисоваться поверх кадра; `null` — файла нет или он не исполнился. */
export async function openGfxReticle(gfx) {
  if (!gfx) return null;
  try {
    const { createCanvasPainter, createReticleMovie, filmBitmapPixels } = await import("@modovik/gfx/player");
    const player = createReticleMovie(gfx, { weapon: GFX_WEAPON, hudColour: (name) => hudColourOf(name) });
    player.start();
    if (!player.weapons().length) return null;
    if (player.weapon !== GFX_WEAPON && player.weapons().includes(GFX_WEAPON)) player.setWeapon(GFX_WEAPON);
    const pictures = new Map();
    const images = (id) => {
      if (!pictures.has(id)) {
        const own = filmBitmapPixels(player.gfx, id);
        pictures.set(id, own ? pictureCanvas(own) : null);
      }
      return pictures.get(id);
    };
    const painter = createCanvasPainter({ createLayer: layerCanvas, images });
    return {
      extent: gfxExtent(painter, player.movie),
      /* Сцена фильма на холст `canvas`: `scale` — пикселей на точку сцены, середина сцены — в середине холста. */
      paint(context, { width, height }, scale) {
        const origin = { x: width / 2 - (RETICLE_STAGE.width / 2) * scale, y: height / 2 - (RETICLE_STAGE.height / 2) * scale };
        painter.paint(context, player.movie, { scale, origin, clear: false, fontFamily: () => "'Arial Narrow', Arial, sans-serif" });
      },
    };
  } catch {
    return null;
  }
}
