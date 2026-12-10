/*
 * Обёртки листов вещи и её рамка — только функциями договора, без окна: считается и в потоке (`item-wrap-worker.js`), и в окне,
 * где потока нет. То же, что `wrapFlags` и `thingFrame` панели (`item-elements.js`).
 */
import {
  itemElementFront,
  itemElementProjection,
  itemMeshesFrame,
} from "@modovik/climb-contract/recolor/item-elements";

export function wrapFacts({ frameMeshes, sheets }) {
  const frame = itemMeshesFrame(frameMeshes);
  const front = itemElementFront(null);
  return {
    frame,
    wraps: sheets.map(({ key, meshes }) => [
      key,
      itemElementProjection(meshes, { front, frame })?.kind === "wrap",
    ]),
  };
}
