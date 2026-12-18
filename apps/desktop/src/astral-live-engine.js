/*
 * Работы движка слоёв как источники наборов Astral ReShade (15.12.2026, круг C10, только альфа).
 *
 * Часть работ мастерской и всё, что ставит каталог, уходит в игру не нативным патчем с точкой отката, а слоями движка
 * (`packages/install-engine`): флаги, запретные зоны, завод, ангар, моды каталога. У такого мода нет папки патча, зато
 * в состоянии движка у каждой записи архива лежит стопка слоёв `{ modId, action, cachePath, merge }`, а `cachePath` —
 * готовая запись (словарь `.ytd`/`.ypt`/`.yft`), ровно то, что движок кладёт в архив. Этот модуль превращает
 * установленные моды в источники той же формы, что у работ из точек отката (`astral-live-works.js`):
 * `{ id, name, time, family, installedGroups, files: [{ path, dict }] }` — дальше их берёт тот же рабочий пул.
 *
 * Берётся только то, что может пригодиться: записи со словарями, чьё имя есть в указателе штатных текстур (`dicts`).
 * Модели и скрипты каталога не разбираются — ни к чему, и это самое дорогое место (большой `.yft` читается секунды).
 * Слой с `merge` (склейка нескольких слоёв, XML) и слой-удаление словарём не являются. Мод может лежать под чужим
 * слоем — его словарь всё равно берётся: тогда текстуры отличаются от игры и набор получает картинки.
 *
 * Игру модуль не трогает: читает только файл состояния движка и проверяет наличие файлов-кэша. Грузится по
 * требованию (`import()`) из `astral-live-works.js`.
 */

import fs from "node:fs/promises";
import path from "node:path";

/* Сколько последних модов разбирается за раз: как у работ из точек отката. */
export const MAX_ENGINE_SOURCES = 24;
const DICTIONARIES = new Set([".ytd", ".ypt", ".yft"]);
/* Все группы указателя: слой движка лежит в игре целиком, а не выборочно, как патч семейства. */
export const ALL_GROUPS = "*";

const samePlace = (left, right) =>
  path.resolve(String(left || "")).toLowerCase() ===
  path.resolve(String(right || "")).toLowerCase();
const exists = (file) =>
  fs.access(file).then(
    () => true,
    () => false,
  );
const clip = (value, limit = 120) =>
  String(value ?? "")
    .trim()
    .slice(0, limit);
/* Имя записи архива — путь внутри него; нужен только последний кусок: так словарь называет указатель. */
const baseName = (entry) => String(entry).split(/[\\/]/).pop();

/* Слой мода в записи: последний его слой, который кладёт файл (не удаление, не склейка). */
function ownLayer(record, modId) {
  const layers = Array.isArray(record?.layers) ? record.layers : [];
  for (let at = layers.length - 1; at >= 0; at -= 1) {
    const layer = layers[at];
    if (layer?.modId !== modId) continue;
    if (layer.action === "delete" || layer.merge || !layer.cachePath) continue;
    return layer;
  }
  return null;
}

/**
 * Установленные моды движка со словарями из указателя.
 *
 * @param {{ gameRoot: string, stateDir: string, dicts?: Set<string>|null, tools?: object }} input
 *   `dicts` — имена словарей указателя строчными (`indexDicts`); без него берутся все словари.
 *   `tools.readEngineState(stateDir)` — состояние движка (подмена для проверок); по умолчанию общий чтец движка.
 * @returns {Promise<object[]>} источники, новые первыми
 */
export async function engineWorkSources({
  gameRoot,
  stateDir,
  dicts = null,
  tools = {},
}) {
  const state = await (
    tools.readEngineState ||
    (async (directory) =>
      (await import("@modovik/install-engine/engine-state.js")).readStateShared(
        directory,
      ))
  )(stateDir).catch(() => null);
  const sources = [];
  for (const target of Object.values(state?.targets || {})) {
    if (target?.gameRoot && !samePlace(target.gameRoot, gameRoot)) continue;
    for (const mod of Array.isArray(target?.installed)
      ? target.installed
      : []) {
      const modId = clip(mod?.modId, 200);
      if (!modId || modId.startsWith("@")) continue;
      const files = [];
      const seen = new Set();
      for (const archive of Object.values(target.archives || {}))
        for (const [entry, record] of Object.entries(archive?.entries || {})) {
          const name = baseName(entry);
          if (!DICTIONARIES.has(path.extname(name).toLowerCase())) continue;
          if (dicts && !dicts.has(name.toLowerCase())) continue;
          const layer = ownLayer(record, modId);
          if (!layer || seen.has(layer.cachePath)) continue;
          if (!(await exists(layer.cachePath))) continue;
          seen.add(layer.cachePath);
          files.push({ path: layer.cachePath, dict: name });
        }
      if (!files.length) continue;
      sources.push({
        id: `mod:${modId}`,
        name: clip(mod?.origin?.title) || modId,
        time: Date.parse(mod?.installedAt) || 0,
        family: "engine-layers",
        installedGroups: [ALL_GROUPS],
        files,
      });
    }
  }
  return sources
    .sort((left, right) => right.time - left.time)
    .slice(0, MAX_ENGINE_SOURCES);
}
