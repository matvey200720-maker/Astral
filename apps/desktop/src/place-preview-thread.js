import fs from "node:fs/promises";

import { modTextureIndex, sceneSheets, sheetKey } from "./part-sheets.js";

/*
 * Нить предпросмотра мест (WP5, P1, 26.11.2026): работа, которой не место ни в главном процессе, ни в главном потоке окна, — разбор словарей и моделей автора, кодирование листов в WebP.
 * Зовётся через `gameReadHostFor(href, null).callWithTools("statSheets", [запрос], null, { transfer: true })` (`place-preview.js`); сюда приходят пути файлов, а не байты: читает сама нить.
 *
 * `statSheets` — вид «штатная сцена мастерской с листами автора» (`stat`): печь обложек делает то же шагами `sceneCover` (`part-covers.js`: имена листов у автора → порог совпадений → листы
 * автора поверх игры). Здесь игры нет (`game: null`): листы игры окно читает само своим читателем, из нити уходят только листы автора (`from === "mod"`).
 */

/* Ключ листа в нижнем регистре; пусто — у записи нет имени. */
const lowered = (value) => String(value || "").toLowerCase();

/** Запись листа сцены в том виде, что нужен потоку: источник и имя, без чужих полей. */
export function textureOf(raw) {
  const texture = String(raw?.texture || "");
  if (!texture) return null;
  const entry = { texture };
  if (raw.game) entry.game = String(raw.game);
  else if (raw.set) Object.assign(entry, { set: String(raw.set), resource: String(raw.resource || "") });
  return entry.game || entry.set ? entry : null;
}

/**
 * Сколько различных имён листов сцены нашлось у автора, если их достаточно: не меньше max(2, ⌈10 % различных имён сцены⌉); иначе 0. Условие `sceneMatches` печи
 * (`part-covers.js`) слово в слово — копия в три строки, потому что тянуть ради неё весь модуль печи в нить незачем; тест сверяет обе на одних данных.
 */
export function statMatches(need, names) {
  const distinct = Array.from(new Set((need || []).map((entry) => lowered(entry.texture))));
  const hits = distinct.filter((texture) => names.has(texture)).length;
  return hits >= Math.max(2, Math.ceil(0.1 * distinct.length)) ? hits : 0;
}

/** Вид «ангар автора» (`hangar`): сборка — `place-preview-hangar.js`, грузится по первому вызову. */
export const hangarPlace = (request) => import("./place-preview-hangar.js").then((module) => module.hangarPlace(request));

/** Вид «место из моделей автора» (`models`): сборка — `place-preview-models.js` (шаги печи `buildModelPlace`), грузится по первому вызову. */
export const modelsPlace = (request) => import("./place-preview-models.js").then((module) => module.modelsPlace(request));

/** Вид «зал» (`hall`, P4): интерьер редукса и закрытая оболочка; сборка — `place-preview-hall.js` (ход печи через перехват окна-съёмщика), грузится по первому вызову. */
export const hallPlace = (request) => import("./place-preview-hall.js").then((module) => module.hallPlace(request));

/** Вид «ряд мастерской с моделями автора» (`props`: банкоматы, остановки; 16.12.2026): сборка — `place-preview-props.js`, грузится по первому вызову. */
export const propsPlace = (request) => import("./place-preview-props.js").then((module) => module.propsPlace(request));

const exactBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/**
 * `request`: `{ files: [{ name, path }], scenes: [{ scene, textures: [{ game?, set?, resource?, texture }] }], size? }`.
 * Ответ: `{ scenes: [{ scene, hits, distinct }] (совпавшие, больше совпадений — раньше), sheets: [{ key, bytes: ArrayBuffer }], names }`; ни одна сцена не совпала — `scenes` пуст, листов нет.
 */
export async function statSheets({ files = [], scenes = [], size = 512 } = {}) {
  const wanted = new Set();
  const cleaned = scenes.map(({ scene, textures }) => ({
    scene: String(scene || ""),
    textures: (textures || []).map(textureOf).filter(Boolean),
  }));
  for (const { textures } of cleaned) for (const entry of textures) wanted.add(lowered(entry.texture));
  /* Файлы читает нить: до сорока мегабайт байтов через границу потоков копировать незачем. */
  const readable = files.map(({ name, path }) => ({ name: String(name || ""), read: () => fs.readFile(path) }));
  const mod = await modTextureIndex(readable, { wanted });
  const found = new Set(mod.keys());

  const matched = cleaned
    .map(({ scene, textures }, order) => ({ scene, order, hits: statMatches(textures, found), distinct: new Set(textures.map((entry) => lowered(entry.texture))).size, textures }))
    .filter((row) => row.hits > 0)
    .sort((left, right) => right.hits - left.hits || left.order - right.order);
  if (!matched.length) return { scenes: [], sheets: [], names: found.size };

  /* Листы — по записям лучшей сцены и остальных совпавших; одна запись — один лист (ключ как у окна). */
  const seen = new Set();
  const textures = [];
  for (const row of matched) {
    for (const entry of row.textures) {
      const key = sheetKey(entry);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      textures.push(entry);
    }
  }
  const made = await sceneSheets({ textures, mod, game: null, size });
  const sheets = made.sheets.filter((sheet) => sheet.from === "mod" && sheet.bytes?.length).map((sheet) => ({ key: sheet.key, bytes: exactBuffer(sheet.bytes) }));
  return {
    scenes: matched.map(({ scene, hits, distinct }) => ({ scene, hits, distinct })),
    sheets,
    names: found.size,
  };
}
