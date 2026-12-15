import { RETICLE_STAGE, RETICLE_TARGET_SCALE } from "@modovik/reticle-contract";
import { centreCrop } from "../../live-loop/hud-loop.js";
import { hudColourOf, layerCanvas, pictureCanvas } from "./gfx-live-shared.js";

/*
 * Кадр прицела на записи игры без разметки: общий код слайда (`ReticleGameView`) и печи обложек (`part-covers/reticle-game-cover.js`), чтобы кадр печи рисовался
 * тем же кодом, что слайд (решение лида 14.12.2026). Запись `aim` — фон, поверх `hud_reticle.gfx` автора в размере игры (сцена 1280 × 720 на кадр 16:9), в углу лупа 30 %.
 */

/* Лупа: доля ширины кадра и форма. */
export const LOUPE = Object.freeze({ share: 0.3, aspect: 4 / 3 });
/* Фон лупы: не крупнее ×3 и не больше двух пикселей экрана на точку записи. */
export const BACKDROP_MAX_ZOOM = 3;
const BACKDROP_MAX_UPSCALE = 2;
/* Запись под прицелом — винтовка (`aim_3p`), её кадры и зовём у фильма. */
export const GFX_WEAPON = "rifle";

const LOUPE_HEIGHT = (RETICLE_STAGE.width * LOUPE.share) / LOUPE.aspect;

/** Во сколько раз прицел в лупе крупнее, чем на кадре: прицел размахом `extent` точек сцены — треть высоты лупы, ×2…×12. */
export function loupeMagnification(extent) {
  return Math.min(12, Math.max(2, Math.round(LOUPE_HEIGHT / 3 / Math.max(1, Number(extent) || 24))));
}

/** Размах прицела из настроек в точках сцены, с ростом на цели. */
export const configExtent = (reach) => Math.max(1, Number(reach) || 12) * RETICLE_TARGET_SCALE * 2;

/**
 * Увеличение фона лупы: как у прицела, но не больше `BACKDROP_MAX_ZOOM` и не больше, чем точка записи шириной `recordWidth` на два пикселя экрана
 * при кадре `frameWidth` пикселей (css × плотность); не меньше 1.
 */
export function backdropZoom(magnification, frameWidth, recordWidth = 1920) {
  const bySharpness = frameWidth > 0 ? (BACKDROP_MAX_UPSCALE * recordWidth) / frameWidth : BACKDROP_MAX_ZOOM;
  return Math.max(1, Math.min(magnification, BACKDROP_MAX_ZOOM, bySharpness));
}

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
export async function openGfxReticle(gfx, createMovie) {
  if (!gfx) return null;
  try {
    const create = createMovie || (await import("@modovik/gfx/player")).createReticleMovie;
    const { createCanvasPainter, filmBitmapPixels } = await import("@modovik/gfx/player");
    const player = create(gfx, { weapon: GFX_WEAPON, hudColour: (name) => hudColourOf(name) });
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
    const step = 1000 / (player.movie.frameRate || 30);
    let budget = 0;
    return {
      player,
      extent: gfxExtent(painter, player.movie),
      advance(ms) {
        budget = Math.min(budget + Math.max(0, ms || 0), step * 6);
        while (budget >= step) {
          player.tick();
          budget -= step;
        }
      },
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

/** Кусок записи `color` под холст `canvas` с приближением `zoom` от середины; контекст холста или `null`. */
export function drawRecord(canvas, color, zoom) {
  const context = canvas?.getContext("2d");
  if (!context || !color) return null;
  const rect = { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const crop = centreCrop(color.width, color.height, rect, zoom);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(color, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, rect.width, rect.height);
  return context;
}

/** Кадр записи `f` ведёт фильм: «на цели», выстрел и попадание — по записи (`f.aim.onPed`, `f.shotsNow`), время — по `f.dtMs`. */
export function feedFilm(film, f) {
  if (!film) return;
  film.player.setTarget(Boolean(f.aim?.onPed));
  for (const shot of f.shotsNow || []) {
    film.player.shoot();
    if (shot.surface === "ped") film.player.hit();
  }
  film.advance(f.seeked ? 0 : f.dtMs);
}

/** Кадр записи `f` на холст кадра `frame` и холст лупы `loupe`, прицел фильма поверх обоих (`film` — `null`: фон без прицела). */
export function paintGameFrame({ f, frame, loupe, film, magnification }) {
  const frameContext = drawRecord(frame, f.color, 1);
  const zoom = backdropZoom(magnification, frame?.width || 0, f.color.width);
  const loupeContext = drawRecord(loupe, f.color, zoom / LOUPE.share);
  if (!film) return;
  if (frameContext) film.paint(frameContext, frame, frame.width / RETICLE_STAGE.width);
  if (loupeContext) film.paint(loupeContext, loupe, (loupe.width / RETICLE_STAGE.width / LOUPE.share) * magnification);
}
