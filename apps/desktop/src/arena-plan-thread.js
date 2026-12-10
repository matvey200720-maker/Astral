/*
 * Ракурсы зала арены — счёт в потоке (03.12.2026).
 *
 * Выбор поз по сеткам зала (`arena-stadium-views.js: planStadiumViews`, `arena-view-plan.js: planMajesticViews`) — тысячи кадров программного z-буфера:
 * на холодном открытии предпросмотра он держал главный процесс десятки секунд (журнал: «Главный процесс не отвечал 30,2 с», стек — `draw arena-view-plan.js:91`).
 * Здесь функции модуля для `runOffThread` (`off-thread.js`): вход и ответ — простые данные, переносятся копией; ответ тот же, что давал счёт на месте.
 */

import { planStadiumViews } from "./arena-stadium-views.js";
import { planMajesticViews } from "./arena-view-plan.js";

/** Сетки зала для переноса: только то, что читают планировщики, и каждая — в своём буфере (копия вида не тянет за собой весь исходный буфер). */
export function slimSolids(solids = []) {
  return solids.map((solid) => ({
    stem: String(solid.stem),
    positions: solid.positions.slice(),
    indices: solid.indices.slice(),
    doubleSided: Boolean(solid.doubleSided),
    blend: Boolean(solid.blend),
  }));
}

/** Ракурсы зала: `kind` — `"stadium"` (`planStadiumViews`) или `"majestic"` (`planMajesticViews`); `input` — как у планировщика. */
export function planHallViews(kind, input) {
  if (kind === "stadium") return planStadiumViews(input);
  if (kind === "majestic") return planMajesticViews(input);
  throw new Error(`Неизвестный счёт ракурсов зала: ${String(kind)}`);
}
