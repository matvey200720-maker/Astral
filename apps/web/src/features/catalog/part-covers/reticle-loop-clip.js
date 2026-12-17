/*
 * Картинки состояний прицела для петли (`reticle-loop.js`) и запекаемый ролик каталога (05.12.2026).
 *
 * Обычный прицел рисует `ReticleArt` — тот же код, что редактор мастерской, по модели автора (`modules.crosshair`): «нацелен» красит его `targetColor` автора,
 * «попадание» кладёт штатные отметки игры. Снайперка и хевик — настоящие кадры `WEAPON_SNIPER` и `WEAPON_SNIPER_HEAVY` из `hud_reticle.gfx` автора тем же рисовальщиком, что
 * обложка (`reticleViewSprite`); модель мастерской их не несёт, и состояний у них нет — в редакторе у снайперки тоже нет вкладки «на цели». Кадра вида в файле нет — ячейки
 * в сетке нет, образец не подставляется. Нет ни одной ячейки — отказ с причиной.
 *
 * Эти же картинки и тот же слой играет живой показ (`ReticleLoopView.jsx`); ролик кодирует `recordClip` кадр за кадром, как ролик суток таймцикла.
 */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ORDINARY_RETICLE_DEFAULTS, RETICLE_STAGE, RETICLE_TARGET_SCALE } from "@modovik/reticle-contract";
import { WORKSHOP_MATTE } from "@modovik/gfx/workshop-matte";
import { reticleViewSprite } from "@modovik/reticle-pack/workshop-cover";
import { ReticleArt, reticleReach } from "../../../components/desktop/workshop/reticle/ReticleArt.jsx";
import { RETICLE_LOOP, RETICLE_LOOP_CELLS, RETICLE_LOOP_STATES, createReticleLoopLayer, reticleCellRect } from "./reticle-loop.js";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Прицел занимает не больше трети ячейки по краю: поля под рост на цели (115 %) и отметку попадания. */
const ORDINARY_ROOM = 1.5;

/** Что рисует «ячейка-состояние» обычного прицела: `{ state, hit }` для `ReticleArt`. */
export const ORDINARY_STATE_PROPS = Object.freeze({
  plain: Object.freeze({ state: "plain", hit: false }),
  target: Object.freeze({ state: "target", hit: false }),
  hit: Object.freeze({ state: "target", hit: true }),
});

/** Охват обычного прицела автора в точках сцены (без роста на цели): по нему ячейка на кадре игры выбирает приближение (`ordinaryPlateZoom`). */
export const ordinaryReachOf = (config) => reticleReach("ordinary", { ...ORDINARY_RETICLE_DEFAULTS, ...config });

/**
 * SVG обычного прицела в ячейке `width × height`: тот же `ReticleArt`, что в редакторе, на прозрачном фоне. `zoom` (ячейка на кадре игры, `live-loop/hud-loop.js`) —
 * ячейка показывает 1/zoom экрана игры (сцена 1280 × 720 точек), прицел в своём размере против кадра; без `zoom` прицел занимает треть ячейки (матовый фон).
 */
export function ordinaryCellSvg(config, state, { width, height }, { zoom = 0 } = {}) {
  const merged = { ...ORDINARY_RETICLE_DEFAULTS, ...config };
  const reach = reticleReach("ordinary", merged) * RETICLE_TARGET_SCALE * ORDINARY_ROOM;
  const aspect = width / height;
  const viewHeight =
    zoom > 0 ? Math.max(RETICLE_STAGE.height / zoom, RETICLE_STAGE.width / zoom / aspect) : aspect >= 1 ? reach * 2 : (reach * 2) / aspect;
  const viewWidth = viewHeight * aspect;
  return renderToStaticMarkup(
    createElement(
      "svg",
      { xmlns: SVG_NS, width, height, viewBox: `${-viewWidth / 2} ${-viewHeight / 2} ${viewWidth} ${viewHeight}` },
      createElement(ReticleArt, { kind: "ordinary", config: merged, ...ORDINARY_STATE_PROPS[state] }),
    ),
  );
}

const canvasOf = ({ width, height }) => Object.assign(document.createElement("canvas"), { width, height });

/** Холст `size` с картинкой SVG. */
export async function imageOfSvg(svg, size) {
  const image = new Image();
  image.decoding = "async";
  const loaded = new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("картинка прицела не прочиталась"));
  });
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await loaded;
  const canvas = canvasOf(size);
  canvas.getContext("2d").drawImage(image, 0, 0, size.width, size.height);
  return canvas;
}

function canvasOfRgba({ rgba, width, height }) {
  const canvas = canvasOf({ width, height });
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  return canvas;
}

/**
 * Картинки состояний сетки. `bytes` — `hud_reticle.gfx` автора, `config` — настройки обычного прицела (модель мастерской) или `null`.
 * Ответ — `{ cells, sprites }` (ячейки, у которых есть что рисовать, и картинки `"<ячейка>:<состояние>"`) или `{ reason }`.
 * Ячейки на кадрах игры (`ReticleLoopView`, `live-loop/hud-loop.js`) задают свой размер `cell` (16:9, экран игры целиком) и приближение обычного прицела `zoom`.
 */
export async function buildReticleSprites({
  bytes,
  config,
  size = { width: RETICLE_LOOP.width, height: RETICLE_LOOP.height },
  cells = RETICLE_LOOP_CELLS,
  cell: givenCell = null,
  zoom = 0,
}) {
  const rect = givenCell || reticleCellRect(0, cells.length, size);
  const cell = { width: rect.width, height: rect.height };
  const sprites = {};
  const held = [];
  for (const one of cells) {
    if (one.id === "ordinary") {
      if (!config) continue;
      for (const state of RETICLE_LOOP_STATES) sprites[`${one.id}:${state}`] = await imageOfSvg(ordinaryCellSvg(config, state, cell, { zoom }), cell);
      held.push(one);
      continue;
    }
    let sprite = null;
    try {
      sprite = bytes ? reticleViewSprite(bytes, one.id, cell) : null;
    } catch {
      sprite = null;
    }
    if (!sprite) continue;
    const canvas = canvasOfRgba(sprite);
    for (const state of RETICLE_LOOP_STATES) sprites[`${one.id}:${state}`] = canvas;
    held.push(one);
  }
  if (!held.length) return { reason: "в hud_reticle.gfx нет ни модели обычного прицела, ни кадров снайперки и хевика: сетку оружий не из чего рисовать" };
  return { cells: held, sprites };
}

/** Слой петли с картинками состояний и фоном мастерской. */
export function reticleLoopLayerOf(built) {
  return createReticleLoopLayer({ cells: built.cells, sprites: built.sprites, matte: WORKSHOP_MATTE });
}

/**
 * Ролик петли прицела для каталога (кладётся тем же путём, что ролик суток таймцикла: `reply.clip` → `saveRenderedClip`). Без постера: обложка части остаётся своей.
 * Ответ — `{ bytes, width, height, duration, frames, codec }` или `{ reason }`.
 */
export async function reticleLoopClip({ bytes, config }) {
  const size = { width: RETICLE_LOOP.width, height: RETICLE_LOOP.height };
  const built = await buildReticleSprites({ bytes, config, size });
  if (built.reason) return built;
  const layer = reticleLoopLayerOf(built);
  const { recordClip } = await import("./fx-clip.js");
  const { fps, durationMs } = RETICLE_LOOP;
  const clip = await recordClip({
    kind: "reticle",
    spec: { ...size, fps, seconds: { reticle: durationMs / 1000 }, keyEvery: fps * 2, bitrate: 600_000 },
    paint: (index, context) => {
      layer.draw(context, { index, tMs: (index * 1000) / fps, cycle: 0, size });
    },
  });
  if (!clip?.bytes) return clip || { reason: "окно не умеет кодировать видео — ролика нет" };
  const { poster: _poster, ...rest } = clip;
  return rest;
}
