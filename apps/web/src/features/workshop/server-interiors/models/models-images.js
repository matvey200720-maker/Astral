/*
 * «Интерьеры серверов», свои новые объекты: картинки и сетки объектов для главного процесса (28.11.2026, int-models).
 * `serverInteriorsImages` (установка, `server-interiors-install.js`) добавляет это к картинкам листов: `{ modelImages, modelMeshes }` в `images`.
 */

import { normalizeServerInteriorsProject } from "@modovik/climb-contract/recolor/server-interiors/project";
import { installableInteriorModels } from "@modovik/climb-contract/recolor/server-interiors/work-models";
import { placeModelImages } from "../../models/model-assets.js";

/** Объекты, что уйдут в игру (не скрытые, внутри помещений), → `{ modelImages, modelMeshes }` (base64) или `null`, если объектов нет. */
export async function serverInteriorsModelImages(project) {
  const models = Object.values(
    normalizeServerInteriorsProject(project).interiors,
  ).flatMap((work) => installableInteriorModels(work.models || []));
  return models.length ? placeModelImages(models) : null;
}
