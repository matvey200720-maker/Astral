/*
 * Рой листьев в кадре деревьев без рисования. Клон собирается тем же заказом,
 * что уедет в игру (`compileTreeLeaves` → `buildEffectClone` на выписке ядра
 * игрока), и играет по экземпляру на каждой точке:
 *
 *  • дерево без своего листопада — точки кроны, куда встанет наше расширение;
 *  • дерево со штатным листопадом — точки, куда листву вешает сама игра: с
 *    включённой заменой в них наш клон метки, с выключенной — правило игры.
 *
 * Всё в осях игры (Z вверх); кадр на three.js переводит точки `viewAxes`.
 */

import {
  EffectInstance,
  buildEffectClone,
  effectFrame,
  loadModel,
  seedOf,
} from "@modovik/ptfx-runtime";
import { TREE_STOCK_TAGS, compileTreeLeaves } from "@modovik/tree-fx/leaves.js";

/* Тихий ветер кадра, м/с, и прогрев перед показом — как у роя фонарей. */
export const PREVIEW_WIND = Object.freeze([0.8, 0.3, 0]);
export const WARMUP_SECONDS = 6;

export const crownsOf = (trees) =>
  trees.map((tree) => ({
    model: tree.model,
    ytyp: tree.ytyp,
    points: tree.crown?.points || [],
    spread: tree.crown?.spread ?? 0,
    stockLeaf: tree.stockLeaf || [],
    stockPoints: tree.stockPoints || [],
    leaves: tree.leaves || [],
    group: tree.group,
  }));

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/* Где у дерева сыплется и каким правилом. */
function spotsOf(compiled, tree, rowRules) {
  if (tree.stockLeaf?.length) {
    /* Метка в описании этой модели заменена: на свою (свой набор) или на копию метки игры (листопад игры остаётся). */
    const retagged = new Map(
      (compiled?.ytyps || [])
        .flatMap((item) => item.extensions)
        .filter((item) => item.archetype === tree.model && item.replaceFx)
        .map((item) => [item.replaceFx, item.fxName]),
    );
    return (tree.stockPoints || []).flatMap((point) => {
      const entry = TREE_STOCK_TAGS.find((item) => item.fx === point.fx);
      const own = retagged.get(point.fx);
      if (own && entry) {
        const effect = rowRules.get(own);
        return effect
          ? [{ effect, at: point.at, game: false }]
          : [{ effect: entry.rule, at: point.at, game: true }];
      }
      const replaced = entry && compiled?.stockRules[entry.tag];
      const effect = replaced || entry?.rule;
      return effect ? [{ effect, at: point.at, game: !replaced }] : [];
    });
  }
  const extension = compiled?.ytyps
    .flatMap((item) => item.extensions)
    .find((item) => item.archetype === tree.model);
  if (!extension) return [];
  const effect = rowRules.get(extension.fxName);
  return extension.points.map((point) => ({
    effect,
    at: [point.x, point.y, point.z],
    game: false,
  }));
}

/**
 * Рой кадра: `exported` — выписка правил из ядра игрока (`readTreeLeavesBase`),
 * `trees` — деревья кадра из описи, у каждого `at` — где оно стоит в кадре
 * (оси игры). Возвращает `{ model, spots, clones }` или `null`, если сыпать
 * нечего; `spots` — `{ effect, origin, seed, game }`.
 */
export function buildLeafSwarm(exported, project, trees) {
  if (!exported || !trees?.length) return null;
  const compiled = compileTreeLeaves(project, { crowns: crownsOf(trees) });
  const rowRules = new Map(
    (compiled?.entityFx || []).map((row) => {
      const [tag, , rule] = row.split("\t");
      return [tag.toLowerCase(), rule];
    }),
  );
  const spots = trees.flatMap((tree) =>
    spotsOf(compiled, tree, rowRules).map((spot, index) => ({
      effect: spot.effect,
      origin: add(tree.at || [0, 0, 0], spot.at),
      seed: seedOf(`${tree.model}:${index}`),
      game: spot.game,
    })),
  );
  if (!spots.length) return null;
  const used = new Set(spots.map((spot) => spot.effect));
  const textures = [
    ...(exported.textures || []),
    ...(compiled?.textures || []).map((item) => item.texture),
  ];
  const clones = (compiled?.clones || [])
    .filter((clone) => used.has(clone.effect))
    .map((clone) =>
      buildEffectClone({ core: exported }, clone, { coreTextures: textures }),
    );
  return {
    model: loadModel(exported, ...clones),
    spots,
    clones: compiled?.clones || [],
  };
}

/** Дальность правила (эволюция LOD) от камеры до точки — как в игре. */
export function leafLod(model, effect, distance) {
  const { min, max } = model?.effects?.get(effect)?.lod || {};
  if (!(max > min)) return 0;
  return Math.min(Math.max((distance - min) / (max - min), 0), 1);
}

/**
 * Сколько видно на расстоянии: за отсечением эффект игры не рисуется и не
 * сыплет, между «затуханием» и отсечением бледнеет. 1 — целиком, 0 — нет.
 */
export function leafVisible(model, effect, distance) {
  const { fade, distance: cull } = model?.effects?.get(effect)?.cull || {};
  if (!(cull > 0) || distance <= (fade > 0 && fade < cull ? fade : cull))
    return 1;
  if (distance >= cull) return 0;
  return (cull - distance) / (cull - fade);
}

/** Экземпляр на точке: окружающий эффект пропа в игре зарегистрирован и зациклен. */
export function leafInstance(
  swarm,
  spot,
  { generation = 0, lod = 0, ground = 0 } = {},
) {
  return new EffectInstance(swarm.model, spot.effect, {
    frame: effectFrame({ origin: spot.origin, z: [0, 0, 1], up: [0, 1, 0] }),
    seed: (spot.seed ^ generation) >>> 0,
    evolutions: { LOD: lod },
    ground,
    wind: PREVIEW_WIND,
    loop: true,
  });
}

/** Прогрев: крона не стоит пустой, пока долетит первый лист. */
export function warmLeaves(instances, seconds = WARMUP_SECONDS) {
  for (let time = 0; time < seconds; time += 1 / 30)
    for (const instance of instances) instance.step(1 / 30);
  return instances;
}
