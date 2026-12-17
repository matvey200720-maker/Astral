import { RETICLE_STAGE } from "@modovik/reticle-contract";
import { openGfxReticle } from "../preview/reticle-game-paint.js";

/*
 * Плитка прицела для печи обложек (владелец, 16.12.2026: «Прицел должен быть как миникарта, просто на черном фоне… не на кадре каком-то игровом»). Чёрное поле и в
 * середине прицел автора в обычном состоянии: `hud_reticle.gfx`, исполненный проигрывателем `@modovik/gfx/player` (`preview/reticle-game-paint.js`, тот же
 * проигрыватель, что у живого прицела карточки), штурмовая винтовка. Ни кадра игры, ни человека, ни лупы, ни выстрела, ни подписей.
 *
 * Поле закрашено, а не прозрачно: под прозрачную картинку окно кладёт светлое пятно (`mod-card.css: .is-transparent`), а живой прицел стоит на чистом чёрном.
 *
 * Фильм не исполнился или в обычном состоянии пуст — прицел рисуется по настройкам части (`ReticleArt`, как в редакторе). Нет ни фильма, ни настроек — отказ с
 * причиной (`cover-stage.js`).
 */

/** Размер кадра печи: 16:9, как плитка каталога. */
export const GAME_COVER = Object.freeze({ width: 1600, height: 900 });

/** Поле под прицелом — цвет холста живого прицела и живой мини-карты. */
export const TILE_FIELD = "#000";

/** Прицел занимает эту долю высоты кадра — столько же, сколько рамка мини-карты на своей обложке. */
export const TILE_SHARE = 0.4;

export const SAY = Object.freeze({
  noReticle: "hud_reticle.gfx автора не исполнился или в обычном состоянии ничего не рисует, а настроек прицела у части нет: рисовать нечего",
});

/** Сколько пикселей кадра приходится на точку сцены у прицела размахом `extent` точек; мельче, чем в игре, прицел не рисуется. */
export function tileScale(extent, { width, height } = GAME_COVER) {
  return Math.max(width / RETICLE_STAGE.width, (height * TILE_SHARE) / Math.max(1, Number(extent) || 0));
}

const documentCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/* Прицел по настройкам: `{ extent, picture(size, scale) }`. React и `ReticleArt` грузятся, только когда понадобились. */
async function settingsReticle(config) {
  const { ordinaryCellSvg, ordinaryReachOf, imageOfSvg } = await import("./reticle-loop-clip.js");
  return {
    extent: ordinaryReachOf(config) * 2,
    picture: (size, scale) => imageOfSvg(ordinaryCellSvg(config, "plain", size, { zoom: (scale * RETICLE_STAGE.width) / size.width }), size),
  };
}

/**
 * Плитка прицела. `gfx` — байты `hud_reticle.gfx` части, `config` — настройки обычного прицела (`modules.crosshair`) или `null`.
 * Ответ — `{ canvas, note }` или `{ reason }`. `deps` — подставные части для тестов.
 */
export async function reticleGameCover({ gfx, config = null }, deps = {}) {
  const { openFilm = openGfxReticle, drawSettings = settingsReticle, makeCanvas = documentCanvas } = deps;
  const opened = await openFilm(gfx);
  const film = opened?.extent > 0 ? opened : null;
  if (!film && !config) return { reason: SAY.noReticle };
  const settings = film ? null : await drawSettings(config);
  const canvas = makeCanvas(GAME_COVER.width, GAME_COVER.height);
  const context = canvas.getContext("2d");
  context.fillStyle = TILE_FIELD;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const scale = tileScale((film || settings).extent);
  if (film) film.paint(context, canvas, scale);
  else context.drawImage(await settings.picture({ width: canvas.width, height: canvas.height }, scale), 0, 0);
  const growth = scale / (canvas.width / RETICLE_STAGE.width);
  return { canvas, note: `${film ? "фильм автора" : "по настройкам"} · ×${growth.toFixed(1)}` };
}
