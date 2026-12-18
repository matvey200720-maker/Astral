/*
 * Рост готовой модели (14.12.2026): Astral ставит рост педа, ползунок «Рост» двигает его в пределах `NPC_HEIGHT`.
 *
 * Масштаб — от пола и оси таза педа, одинаковый по трём осям; веса костей не меняются (кость и вершина на одной
 * высоте сдвигаются почти одинаково: при 8 % это сантиметры, а не разрыв). Работает и сразу после подгонки
 * (`prepare.js`), и потом, когда человек двигает ползунок: тяжёлое упрощение второй раз не нужно.
 */

import { NPC_HEIGHT, clampHeight } from "./limits.js";

/** Опора масштаба: `{ floor, x, z }` — пол педа и ось таза. */
export const pivotOf = (ped) => ({
  floor: ped.frame.floor,
  x: ped.frame.pelvis[0],
  z: ped.frame.pelvis[1],
});

/** Положения (x, y, z подряд) — на месте, в `factor` раз от опоры. */
export function scalePositions(positions, pivot, factor) {
  for (let at = 0; at + 2 < positions.length; at += 3) {
    positions[at] = pivot.x + (positions[at] - pivot.x) * factor;
    positions[at + 1] =
      pivot.floor + (positions[at + 1] - pivot.floor) * factor;
    positions[at + 2] = pivot.z + (positions[at + 2] - pivot.z) * factor;
  }
}

/** Высшая точка, в долях роста педа. */
export function heightRatio(positions, pedHeight, floor) {
  let top = -Infinity;
  for (let at = 1; at < positions.length; at += 3)
    top = Math.max(top, positions[at]);
  return (top - floor) / pedHeight;
}

/**
 * Рост высокой детализации `mesh` — `wanted` от роста педа. Меньше полпроцента не трогаем.
 * Ответ: `{ ped, before, after, wanted, clamped }`; рост — в долях роста педа.
 */
export function fitHeight(mesh, ped, asked) {
  const wanted = clampHeight(asked);
  const pivot = pivotOf(ped);
  const before = heightRatio(mesh.positions, ped.frame.height, pivot.floor);
  const factor = wanted / before;
  const scaled = Number.isFinite(factor) && Math.abs(factor - 1) > 0.005;
  if (scaled) scalePositions(mesh.positions, pivot, factor);
  return {
    ped: ped.frame.height,
    before,
    after: scaled ? wanted : before,
    wanted,
    clamped: Number.isFinite(Number(asked)) && Number(asked) !== wanted,
  };
}

/**
 * Новый рост уже готового результата: части, контур спереди и отчёт. `result` — то, что вернула
 * `prepareCustomModel` (`parts`, `preview`, `report`, `pivot`); меняется на месте. Ответ — отчёт роста.
 */
export function retuneHeight(result, asked) {
  const wanted = clampHeight(asked);
  const current = result.report.height.after;
  const factor = wanted / current;
  if (Number.isFinite(factor) && Math.abs(factor - 1) > 0.0005) {
    for (const levels of Object.values(result.parts))
      for (const geometries of Object.values(levels))
        for (const geometry of geometries)
          scalePositions(geometry.positions, result.pivot, factor);
    const { xy } = result.preview;
    for (let at = 0; at + 1 < xy.length; at += 2) {
      xy[at] = result.pivot.x + (xy[at] - result.pivot.x) * factor;
      xy[at + 1] =
        result.pivot.floor + (xy[at + 1] - result.pivot.floor) * factor;
    }
    result.preview.width *= factor;
    result.preview.height *= factor;
    result.preview.depth *= factor;
    result.preview.bottom =
      result.pivot.floor +
      (result.preview.bottom - result.pivot.floor) * factor;
  }
  const { bounds } = result.report;
  if (bounds && Math.abs(factor - 1) > 0.0005) {
    const about = [result.pivot.x, result.pivot.floor, result.pivot.z];
    for (const key of ["min", "max"])
      bounds[key] = bounds[key].map(
        (value, k) => about[k] + (value - about[k]) * factor,
      );
    bounds.height = bounds.max[1] - bounds.min[1];
  }
  result.report.height = {
    ...result.report.height,
    after: wanted,
    wanted,
    clamped: Number.isFinite(Number(asked)) && Number(asked) !== wanted,
  };
  return result.report.height;
}

export { NPC_HEIGHT };
