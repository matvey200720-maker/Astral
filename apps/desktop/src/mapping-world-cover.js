/*
 * Часть маппинга «только карты, модели штатные» (TEIKO V2 · forest_n и forest_s: карты расстановки `.ymap`, дальний LOD `.ydd`, типы `.ytyp`; деревья — штатные модели игры).
 * Своих `.ydr`/`.yft` у части нет, и кадр «моделей автора» ей не из чего собрать. Обложка — мир игры вокруг участка расстановки автора: карты автора стоят поверх игровых
 * (`buildWorldPlaceMeshes`: `overrides`, `packMaps`, `packTypes`), модели и листы — из игры. Участок выбирается честно и воспроизводимо: самое плотное скопление ближних
 * (HD) сущностей автора (`pickPlot`). Нет игры, нет ближних сущностей или мир вокруг пуст — `{ reason }`, кадр не выдумывается.
 */

import { keysFromDirectory } from "@modovik/rpf7/node";
import { openGameIndex } from "./game-file-index.js";
import { readMapData } from "./project-interiors/meta.js";
import { encodeShopScene } from "./recolor-shops-scene.js";
import { buildWorldPlaceMeshes, worldReader } from "./world-place-scene.js";
import { nearLevel } from "./world-place-rules.js";

/** Круг мира вокруг участка и высота над его началом, м. */
export const PLOT_REACH = 70;
const PLOT_ABOVE = 45;
/** Клетка подсчёта плотности, м: окно участка — клетка и восемь соседних (3 × 3). */
export const PLOT_CELL = 30;
/** Рамка камеры вокруг участка (половина стороны), м. */
const FRAME_HALF = 45;

const MODEL_FILE = /\.(ydr|yft)$/i;
const MAP_FILE = /\.ymap$/i;
const TYPES_FILE = /\.ytyp$/i;

const plain = (file) => String(file?.name || "").split(/[\\/]/).pop().toLowerCase();

/** Часть «только карты, модели штатные»: карты расстановки есть, своих `.ydr`/`.yft` нет. Маршрут включается только для такой. */
export function mapsOnly(files) {
  const names = (files || []).map(plain);
  return names.some((name) => MAP_FILE.test(name)) && !names.some((name) => MODEL_FILE.test(name));
}

const finite = (position) => Array.isArray(position) && position.length >= 3 && position.slice(0, 3).every(Number.isFinite);

/**
 * Участок расстановки: самое плотное скопление ближних (HD) сущностей. `entities` — `[{ position, lodLevel }]`. Клетки по `cell` м, счёт — клетка и её восемь соседей; при равном
 * счёте — меньшая клетка по x, затем по y (одинаковый ответ при любом порядке сущностей). Ответ — `{ origin: [x, y, z], count, window }` (`origin` — среднее по окну, z — медиана,
 * десятые метра) либо `null`, если ближних сущностей нет.
 */
export function pickPlot(entities, { cell = PLOT_CELL } = {}) {
  const near = (entities || []).filter((entity) => nearLevel(entity?.lodLevel) && finite(entity.position));
  if (!near.length) return null;
  const counts = new Map();
  const keyOf = (x, y) => `${x},${y}`;
  for (const entity of near) {
    const key = keyOf(Math.floor(entity.position[0] / cell), Math.floor(entity.position[1] / cell));
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const cells = [...counts.keys()].map((key) => key.split(",").map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let best = null;
  for (const [cx, cy] of cells) {
    let total = 0;
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) total += counts.get(keyOf(cx + dx, cy + dy)) || 0;
    if (!best || total > best.total) best = { cx, cy, total };
  }
  const inside = near.filter((entity) => {
    const x = Math.floor(entity.position[0] / cell);
    const y = Math.floor(entity.position[1] / cell);
    return Math.abs(x - best.cx) <= 1 && Math.abs(y - best.cy) <= 1;
  });
  const mean = (axis) => inside.reduce((sum, entity) => sum + entity.position[axis], 0) / inside.length;
  const heights = inside.map((entity) => entity.position[2]).sort((a, b) => a - b);
  const median = heights[Math.floor(heights.length / 2)];
  const round = (value) => Math.round(value * 10) / 10;
  return { origin: [round(mean(0)), round(mean(1)), round(median)], count: inside.length, window: best.total };
}

/** Камера «сверху-сбоку» на участок: рамка вокруг его начала (в осях сцены, начало — `origin`), наклон около 30°. */
export function plotView(height = PLOT_ABOVE) {
  const bounds = { min: [-FRAME_HALF, -FRAME_HALF, -4], max: [FRAME_HALF, FRAME_HALF, Math.min(height, 30)] };
  return { yaw: -0.9, pitch: 0.55, crop: true, zoom: 0.9, bounds, centre: [0, 0, 6] };
}

/** Карты автора с ближними сущностями: `[{ file, name, entities }]`; нечитаемая карта пропускается. */
function readOwnMaps(files) {
  const maps = [];
  for (const file of files || []) {
    if (!MAP_FILE.test(plain(file)) || !file.bytes?.length) continue;
    try {
      maps.push({ file, name: plain(file), entities: readMapData(file.bytes).entities });
    } catch {
      /* нечитаемая карта — без неё */
    }
  }
  return maps;
}

/**
 * Кадр мира вокруг участка расстановки автора. `files` — файлы части `[{ name, bytes }]`, `source` — `{ root, keys }` игры, `onTexture` — крюк листов игры по мере сборки.
 * `deps` — шов для теста (`open`, `build`, `encode`). Ответ: `{ bytes, textures, plan, plot, report }` либо `{ reason }`.
 */
export async function mappingWorldCover({ files, source, indexFile = null, log = () => {}, onTexture = null }, deps = {}) {
  const {
    open = async (root, directory) => openGameIndex(root, { keys: await keysFromDirectory(directory || ""), cacheFile: indexFile, log }),
    build = buildWorldPlaceMeshes,
    encode = encodeShopScene,
  } = deps;
  if (!source?.root || !source?.keys) return { reason: "нет игры: мир вокруг расстановки снимается только на месте игры" };
  const maps = readOwnMaps(files);
  if (!maps.length) return { reason: "карты части не читаются" };
  const plot = pickPlot(maps.flatMap((map) => map.entities));
  if (!plot) return { reason: "у карт части нет ближних (HD) сущностей: показать нечего" };
  const { origin } = plot;
  /* Карты, что задевают круг участка: остальные в сборку не идут. */
  const reaching = maps.filter((map) => map.entities.some((entity) => nearLevel(entity.lodLevel) && finite(entity.position) && Math.hypot(entity.position[0] - origin[0], entity.position[1] - origin[1]) <= PLOT_REACH + 40));
  const overrides = new Map();
  for (const file of files || []) {
    const name = plain(file);
    if (!file.bytes?.length || !(TYPES_FILE.test(name) || reaching.some((map) => map.name === name))) continue;
    overrides.set(name, { at: `astral-part:${name}`, bytes: file.bytes });
  }
  const packMaps = reaching.map((map) => map.name);
  const packTypes = [...overrides.keys()].filter((name) => TYPES_FILE.test(name));
  log(`участок расстановки: ${origin.join(", ")}, ближних сущностей в окне ${plot.count} (в окне 3×3 клетки ${plot.window}), карт автора в круге ${packMaps.length} из ${maps.length}`);
  const index = await open(source.root, source.keys);
  try {
    const world = worldReader(index);
    const built = await build({ origin, reach: PLOT_REACH, top: PLOT_ABOVE, overrides, packMaps, packTypes }, world, { log, onTexture });
    if (!built?.meshes?.length) return { reason: "вокруг участка расстановки файлов игры не нашлось" };
    const bytes = encode(built, { level: 4 });
    return {
      bytes,
      textures: built.textures.filter((texture) => texture.game),
      plan: { layout: "assembly", items: [], view: plotView() },
      plot: { origin, count: plot.count, window: plot.window, maps: packMaps.length },
      report: built.report,
    };
  } finally {
    await index.close?.().catch(() => {});
  }
}
