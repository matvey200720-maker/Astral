/*
 * «Интерьеры серверов», объекты из игры (28.11.2026, int-models, этап 3б): предпросмотр штатной модели игры в кадре окна.
 *
 * Главный процесс по имени отдаёт сырые части и листы модели из игры человека (`apps/desktop/src/server-interiors/game-model-parts.js`, поле `gameModel`
 * запроса сцены). Здесь они собираются тем же сборщиком, что и модель из файла (`mergeModelParts`: одна сетка, лист клетками), и ложатся в хранилище окна —
 * после этого объект из игры в кадре — обычная своя сетка со слоями и ручками общего инструмента «Модели».
 */

import { readProjectInteriorsScene } from "../../../../api.js";
import { tr } from "../../../../locales/ui.js";
import { detectLegacyGame } from "../../install-queue/game-root.js";
import { saveHangarEmblem } from "../../hangar-editor/hangar-emblem.js";
import { mergeModelParts, savePlaceMesh } from "../../models/model-assets.js";
import { gameModelSizeFits } from "./game-objects-map.js";
import { GAME_COPY } from "./models-copy.js";

const ATLAS = 1024;

/* Середина рамки «Y вверх» → оси модели игры «Z вверх». */
const yUpCentre = ([x, y, z]) => [x, -z, y];

/*
 * Оси. Разбор модели игры (`rage-drawable`) отдаёт «Y вверх» (стул 0,95 м — по Y; 28.11.2026 это пришлось выяснить на настоящих моделях: прежний код считал
 * «Z вверх» и поворачивал модель второй раз), а сборщик модели из файла (`mergeModelParts`) ждёт ровно «Y вверх» и сам переводит её в «Z вверх» игры
 * (x, y, z) → (x, −z, y). Поэтому части идут в сборщик как есть. Середина модели нужна установке и записи работы в осях самой модели игры («Z вверх»):
 * середина рамки по тем же правилам, то есть (x, −z, y).
 */

/** Части ответа главного процесса → части сборщика и рамка. Чистая функция (тесты). */
export function previewParts(model) {
  const parts = model.parts.map((part) => ({
    positions: Float32Array.from(part.positions),
    normals: Float32Array.from(part.normals),
    uvs: part.uvs ? Float32Array.from(part.uvs) : null,
    indices: Uint32Array.from(part.indices),
    material: part.material,
    flipV: false,
  }));
  const { min, max } = model.bounds;
  return {
    parts,
    size: Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]),
    center: yUpCentre([0, 1, 2].map((axis) => (min[axis] + max[axis]) / 2)),
  };
}

async function paintAtlas(materials, grid, cell) {
  const canvas =
    typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(ATLAS, ATLAS)
      : Object.assign(document.createElement("canvas"), {
          width: ATLAS,
          height: ATLAS,
        });
  const context = canvas.getContext("2d");
  if (!context) throw new Error(tr(GAME_COPY.atlas));
  context.fillStyle = "#808080";
  context.fillRect(0, 0, ATLAS, ATLAS);
  for (const [slot, material] of materials.entries()) {
    if (!material.rgba || !material.width) continue;
    const bitmap = await createImageBitmap(
      new ImageData(
        new Uint8ClampedArray(material.rgba),
        material.width,
        material.height,
      ),
    );
    context.drawImage(
      bitmap,
      (slot % grid) * cell,
      Math.floor(slot / grid) * cell,
      cell,
      cell,
    );
    bitmap.close?.();
  }
  const blob =
    typeof canvas.convertToBlob === "function"
      ? await canvas.convertToBlob({ type: "image/png" })
      : await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error(tr(GAME_COPY.atlas));
  return blob;
}

/** Слова отказа по ответу главного процесса. */
export function previewRefusal(answer) {
  if (!answer) return tr(GAME_COPY.unreachable);
  if (answer.needsGame) return tr(GAME_COPY.needsGame);
  const model = answer.gameModel;
  if (!model) return answer.reason || tr(GAME_COPY.unreachable);
  if (model.found === false)
    return tr(model.reason === "name" ? GAME_COPY.badName : GAME_COPY.absent);
  if (model.reason === "tooBig") return tr(GAME_COPY.tooBig);
  if (model.reason === "empty") return tr(GAME_COPY.empty);
  return "";
}

/**
 * Предпросмотр штатной модели по имени: `{ asset, texture, size, center, vertices }` (ключи хранилища окна) или отказ словами (`Error`).
 * `ask` — подмена запроса к главному процессу (тесты).
 */
export async function loadGameModelPreview(
  name,
  { ask = null, save = null } = {},
) {
  const gameRoot = ask ? "" : (await detectLegacyGame().catch(() => "")) || "";
  const answer = await (ask || readProjectInteriorsScene)({
    gameModel: name,
    ...(gameRoot ? { gameRoot } : {}),
  }).catch(() => null);
  const refusal = previewRefusal(answer);
  if (refusal) throw new Error(refusal);
  const model = answer.gameModel;
  const { parts, size, center } = previewParts(model);
  if (!gameModelSizeFits(size)) throw new Error(tr(GAME_COPY.size));
  const { mesh, grid, cell } = mergeModelParts(parts, model.materials);
  const saver = save || {
    mesh: savePlaceMesh,
    atlas: async (materials) => {
      const atlas = await paintAtlas(materials, grid, cell);
      const file =
        typeof File === "function"
          ? new File([atlas], `${name}-лист.png`, { type: "image/png" })
          : Object.assign(atlas, { name: "лист.png" });
      return (await saveHangarEmblem(file)).asset;
    },
  };
  return {
    asset: await saver.mesh(mesh),
    texture: await saver.atlas(model.materials),
    size: Math.round(size * 10000) / 10000,
    center: center.map((value) => Math.round(value * 10000) / 10000 + 0),
    vertices: model.vertices,
  };
}
