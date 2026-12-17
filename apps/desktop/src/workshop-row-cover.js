/*
 * Банкоматы и остановки автора тем же видом, что в мастерской (слово владельца 16.12.2026: «так же, как в мастерской»).
 *
 * Плитка и кадр мастерской — модели в ряд на тёмной матовой сцене, у настенных банкоматов за спиной плита стены (`scripts/prepare-atms.mjs`,
 * `scripts/prepare-busstops.mjs`), камера — `covers/cover-views.js`. Здесь та же постановка, только модели и листы — из файлов автора. Листов, которых у
 * автора нет, просим у игры (`fill`).
 */

import { authoredFamilies, FAMILY_CAPTIONS, FAMILY_ORDER } from "./family-covers.js";
import { encodeShopScene } from "./recolor-shops-scene.js";

/** Вещей одного семейства в ряду — не больше (владелец, 05.12.2026: «строем, до пяти»). */
export const FAMILY_MAX = 5;

/* Порядок в ряду — как у мастерской; модель не из списка (своя у автора) встаёт в конец по имени. */
const ORDER = Object.freeze({
  atm: ["prop_atm_01", "prop_atm_02", "prop_atm_03", "prop_fleeca_atm"],
  busstop: ["prop_busstop_02", "prop_busstop_04", "prop_busstop_05"],
});
/* Напольный банкомат стоит сам, остальные висят на стене. */
const FREE_STANDING = new Set(["prop_atm_01"]);

/** Постановка мастерской: промежуток в ряду, м, и камера. Углы держит тест рядом с `COVER_VIEWS`. */
export const WORKSHOP_ROWS = Object.freeze({
  atm: Object.freeze({ gap: 0.9, hangs: true, view: Object.freeze({ yaw: -0.2, pitch: 0.1, zoom: 0.98 }) }),
  busstop: Object.freeze({ gap: 1.6, hangs: false, view: Object.freeze({ yaw: -0.9, pitch: 0.14, zoom: 0.84 }) }),
});
const WALL = Object.freeze({ side: 0.35, above: 0.45, depth: 0.25, colour: "#9a978f" });

/* Номер выкладки впереди (`008-prop_atm_02.ydr`) — не имя модели. */
const stemOf = (name) => String(name || "").toLowerCase().replace(/^.*[\\/]/, "").replace(/^\d{3}-/, "").replace(/\.[a-z0-9]+$/, "");

/**
 * Ряд моделей одного семейства: `{ items, walls }`. `facts` — `[{ name, min, max }]`; `items` — места для `modelsScene`, `walls` — коробки плит стены
 * `[[min, max]]`. Высота банкомата своя, как у сущности на карте: настенный висит над полом.
 */
export function workshopRow(family, facts) {
  const { gap, hangs } = WORKSHOP_ROWS[family];
  const rank = (fact) => {
    const at = ORDER[family].indexOf(stemOf(fact.name));
    return at < 0 ? ORDER[family].length : at;
  };
  const picked = [...facts].sort((left, right) => rank(left) - rank(right) || left.name.localeCompare(right.name)).slice(0, FAMILY_MAX);
  const items = [];
  const walls = [];
  let cursor = 0;
  for (const { name, min, max } of picked) {
    const [width, depth] = [max[0] - min[0], max[1] - min[1]];
    items.push({ name, at: [cursor - min[0], -(min[1] + max[1]) / 2], ground: hangs ? 0 : min[2] });
    if (hangs && !FREE_STANDING.has(stemOf(name))) walls.push([[cursor - WALL.side, depth / 2, 0], [cursor + width + WALL.side, depth / 2 + WALL.depth, max[2] + WALL.above]]);
    cursor += width + gap;
  }
  return { items, walls };
}

/* Плита стены: короб без дна, грани наружу; углы граней — доли от `min` до `max`. */
const SLAB_FACES = [
  [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 1, 0], [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]]],
  [[-1, 0, 0], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]]],
  [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
];
function slab([min, max]) {
  const positions = SLAB_FACES.flatMap(([, corners]) => corners.flatMap((corner) => corner.map((end, axis) => (end ? max : min)[axis])));
  const normals = SLAB_FACES.flatMap(([normal, corners]) => corners.flatMap(() => normal));
  const indices = SLAB_FACES.flatMap((_face, at) => [0, 1, 2, 0, 2, 3].map((corner) => at * 4 + corner));
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: null, indices: Uint32Array.from(indices) };
}

/* Плиты стены за моделями — в сцену (`modelsScene({ asScene })`): новый материал, границы сцены по всему ряду. */
function withWalls(scene, walls) {
  if (!walls.length) return scene;
  const material = scene.materials.length;
  const corners = [scene.bounds.min, scene.bounds.max, ...walls.flat()];
  const edge = (pick) => [0, 1, 2].map((axis) => pick(...corners.map((at) => at[axis])));
  const bounds = { min: edge(Math.min), max: edge(Math.max) };
  return {
    ...scene,
    bounds,
    parts: [{ ...scene.parts[0], bounds }],
    materials: [...scene.materials, { id: "wall", name: "wall", alpha: "opaque", doubleSided: false, colour: WALL.colour, texture: null }],
    meshes: [...scene.meshes, ...walls.map((wall) => ({ ...slab(wall), material, part: 0 }))],
  };
}

/**
 * Сцены рядов по семействам части: `[{ family, caption, count, models, view, built }]` в порядке слайдов; `built` — ответ `modelsScene` с байтами сцены или `null`
 * (сцена не собралась). `count` — все авторские модели семейства: по нему карусель выбирает часть, если семейство есть у нескольких.
 * `facts` — размеры моделей (`modelFacts`), `scene` — `modelsScene`.
 */
export async function workshopRows({ files, facts, scene, fill = null }) {
  const found = authoredFamilies(facts, files);
  const rows = [];
  for (const family of FAMILY_ORDER.filter((name) => found.has(name))) {
    const { items, walls } = workshopRow(family, found.get(family));
    const made = await scene({ files, plan: { items }, fill, asScene: true });
    const built = made?.scene ? { ...made, bytes: new Uint8Array(encodeShopScene(withWalls(made.scene, walls))) } : null;
    rows.push({ family, caption: FAMILY_CAPTIONS[family], count: found.get(family).length, models: items.map((item) => item.name), view: WORKSHOP_ROWS[family].view, built });
  }
  return rows;
}
