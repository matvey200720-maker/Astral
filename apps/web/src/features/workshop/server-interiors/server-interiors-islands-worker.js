/* Поток разбора мест листа: сетки листа помещения → `{ islands, tiled }` (`server-interiors-islands.js`). */

import { islandsOfMeshes } from "./server-interiors-islands.js";
import { surfaceFacts } from "./server-interiors-surface.js";

self.onmessage = ({ data }) => {
  const { id, meshes, surface } = data;
  try {
    /* С `surface` — поверхность под курсором, без него — места листа. */
    const found = surface ? surfaceFacts(meshes, surface.at, surface.face) : islandsOfMeshes(meshes);
    self.postMessage({ id, found });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
