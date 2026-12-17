import fs from "node:fs/promises";

import { FILL_GAME, fillKey, modelFacts, modelsScene } from "./mod-model-scene.js";
import { sceneSheetsOf } from "./part-sheets.js";
import { workshopRows } from "./workshop-row-cover.js";

/*
 * Ряд мастерской с моделями автора для живого вида карточки (16.12.2026, слово владельца: «сделать банкоматы и остановки и все короче как в мастерской»). Сцену собирает ТА ЖЕ
 * функция, что у печи обложек, — `workshop-row-cover.js: workshopRows` (модели автора в ряд, как на плитке мастерской, у настенных банкоматов плита стены, камера ряда): печь снимает по
 * ней обложку части, здесь сцену отдают окну карточки, и оно рисует тот же кадр живым (вид `ModelsPlace`, рамка `models` с взглядом ряда). Обложка и живой вид совпадают.
 *
 * Листов, которых у автора нет, сцена просит у игры (`fill`, общие словари города — как `part-covers.js: gameFill`); нить уже здесь, поэтому листы игры читаются напрямую
 * (`sceneSheetsOf`), без второй нити.
 *
 * Работает в нити (`place-preview-thread.js`): пути файлов, а не байты, читает сама нить. Запрос: `{ files: [{ name, path }], family: "atm" | "busstop", root, keysDirectory }`.
 * Ответ — как у вида `models` (`place-preview.js: modelsAnswer`): `{ scene, sheets, frame: "models", head: { view }, bare, textured, filled, ghost: false, family, models }`, или `null`
 * (моделей семейства у автора нет, ряд не собрался).
 */

const exactBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/** Листы игры для «серых» мест моделей автора: имя листа → `{ key, bytes }` (тот же ответ, что у `part-covers.js: gameFill`). */
export const gameFillOf =
  (root, keysDirectory, read = sceneSheetsOf) =>
  async (wantedNames) => {
    const answer = await read({ textures: wantedNames.map((texture) => ({ game: FILL_GAME, texture })), files: [], root, keysDirectory, size: 512 });
    const filled = new Map();
    for (const sheet of answer?.sheets || []) {
      if (!sheet?.bytes?.length) continue;
      filled.set(sheet.key.slice(fillKey("").length), { key: sheet.key, bytes: sheet.bytes });
    }
    return filled;
  };

/**
 * Ряд семейства `family` из моделей автора. `deps` — подмена для проверок: `rows(input)` (по умолчанию `workshopRows`), `facts`, `scene`, `fill`.
 */
export async function propsPlace({ files = [], family = "", root = "", keysDirectory = "" } = {}, deps = {}) {
  const models = files
    .filter((file) => /\.(ytd|ydr|yft)$/i.test(String(file?.name || "")))
    .map(({ name, path }) => ({ name: String(name || ""), read: () => fs.readFile(path) }));
  if (!models.length) return null;
  const facts = await (deps.facts || modelFacts)(models);
  const fill = deps.fill || (root ? gameFillOf(root, keysDirectory) : null);
  const rows = await (deps.rows || workshopRows)({ files: models, facts, scene: deps.scene || modelsScene, fill });
  const row = rows.find((item) => item.family === family);
  const built = row?.built;
  if (!built?.bytes?.length) return null;
  const sheets = (built.sheets || []).filter((sheet) => sheet?.bytes?.length);
  return {
    scene: exactBuffer(built.bytes),
    sheets: sheets.map((sheet) => ({ key: sheet.key, bytes: exactBuffer(sheet.bytes) })),
    frame: "models",
    head: { view: row.view },
    bare: built.bare || 0,
    textured: built.textured || 0,
    filled: built.filled || 0,
    ghost: false,
    gameSheets: sheets.filter((sheet) => /^game:/.test(sheet.key)).length,
    ownSheets: sheets.filter((sheet) => !/^game:/.test(sheet.key)).length,
    family,
    models: row.models,
  };
}
