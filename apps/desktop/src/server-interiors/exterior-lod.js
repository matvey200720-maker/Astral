/*
 * «Интерьеры серверов» — дальние виды здания снаружи (09.12.2026, баг «казино снаружи не красится»).
 *
 * Проход «Корпус здания из игры» (`install.js`) правит HD-файлы фасада: модели и словари, что игра показывает вблизи. Дальше 150–300 м она показывает
 * родителей — LOD (`ch3_12_lod.ytd`) и SLOD (`…_slod_children.ydd`), у них свои листы. Здесь облик HD доезжает до этих родителей той же общей системой
 * (`recolor-lod.js`), что у зданий и арен мастерской: поле облика из HD-моделей здания, на каждый дальний лист — перенос цвета листа HD «до → после»
 * (`transfer`), тексель у чужой поверхности и общий с другим местом лист не красятся.
 *
 * Описи дальней прорисовки — `resources/recolor-lod/<набор>.json` (`scripts/prepare-server-interiors-lod.mjs`): цепочки родителей, маски чужих листов и места
 * HD-моделей здания (`hd`). Записей реестра с описью немного: здание без неё остаётся с дальними видами игры, и окно говорит об этом (`exteriorFar`).
 * Модуль лёгкий: тяжёлое (`recolor-lod.js`, разбор моделей) грузится по вызову.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isServerInteriorFileName } from "@modovik/install-engine/server-interiors-manifest-trust.js";

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Наборы описей дальней прорисовки зданий интерьеров серверов: набор → ключи записей реестра (`<проект>:<пак>`), у которых снаружи это здание. У казино
 * Majestic и GTA 5 RP — один Diamond Casino (список моделей у них одинаков, это держит `prepare-server-interiors-lod.mjs` и тест).
 */
export const EXTERIOR_LOD_SETS = Object.freeze({
  srvcasino: Object.freeze([
    "gta5rp:gta5rp_casino",
    "majestic:mj_cazino_new",
    "majestic:mj_casino_addition",
  ]),
});

/** Набор описи по ключу записи реестра (`<проект>:<пак>`) или `null`: у здания описи дальней прорисовки нет. */
export function exteriorLodSetOf(key) {
  for (const [set, keys] of Object.entries(EXTERIOR_LOD_SETS))
    if (keys.includes(String(key))) return set;
  return null;
}

/**
 * Опись набора из ресурсов поставки: ищется там же, где у наборов мастерской (`recolor-customizer.js: readRecolorLod`) — переменная окружения (потоки), папка
 * ресурсов приложения, дерево исходников. Нет описи или она битая — `null` (здание ставится без дальних видов).
 */
export async function readExteriorLod(set) {
  const candidates = [
    process.env.ASTRAL_RECOLOR_LOD &&
      path.join(process.env.ASTRAL_RECOLOR_LOD, `${set}.json`),
    process.resourcesPath &&
      path.join(process.resourcesPath, "recolor-lod", `${set}.json`),
    path.resolve(dirname, "../../../../resources/recolor-lod", `${set}.json`),
  ].filter(Boolean);
  for (const candidate of candidates) {
    const text = await fs.readFile(candidate, "utf8").catch(() => null);
    if (!text) continue;
    try {
      const lod = JSON.parse(text);
      if (
        lod?.set === set &&
        Array.isArray(lod.levels) &&
        Array.isArray(lod.hd)
      )
        return lod;
    } catch {
      /* битая опись — как будто её нет */
    }
  }
  return null;
}

const baseName = (address) =>
  String(address)
    .slice(String(address).lastIndexOf("/") + 1)
    .toLowerCase();
const extensionOf = (name) => name.slice(name.lastIndexOf(".") + 1);

/** Лист, что рисует поверхность, — имя строчными (диффузный образец материала) или `null`. */
const diffuseOf = (mesh) =>
  (mesh.material?.samplers || [])
    .find((sampler) => sampler.role === "diffuse" && sampler.texture)
    ?.texture?.toLowerCase() ||
  mesh.material?.textures?.diffuse?.toLowerCase() ||
  null;

/**
 * Дальние виды здания под работу «Снаружи».
 *
 * `key` — место здания (`<проект>:<пак>`), `parts` и `plan` — части корпуса и план правок (`exterior.js`), `built` — HD-файлы, что проход уже собрал
 * (`[{ name, bytes }]` — правленые копии файлов игры под их именами), `index` — оглавление игры (`read(адрес)`). `lod` — опись набора (по умолчанию
 * читается из ресурсов). Ответ — `{ files, report }` (`files` — `[{ name, bytes }]` правленых дальних файлов игры и копий словарей) или `null`: у здания
 * описи нет либо правок листов нет.
 *
 * Облик — перенос цвета листа HD «до → после» (`transfer`): ровный цвет, узор, градиент и картинка вдали те же, что вблизи, а не один средний цвет. Поле облика —
 * поверхности HD-моделей здания с правленым листом (`lod.hd`: места из карт игры), тексель дальней модели берёт цвет ближайшей точки своей стороны.
 */
export async function buildExteriorLod({
  key,
  parts,
  plan,
  built = [],
  index,
  lod = null,
}) {
  const set = exteriorLodSetOf(key);
  if (!set || !index) return null;
  const description = lod || (await readExteriorLod(set));
  if (!description) return null;
  /* Листы, что правит работа: где лежат (файл и адрес) — как их нашла сборка мира; без правки лист вдали остаётся как в игре. */
  const records = new Map();
  for (const part of parts || [])
    for (const sheet of part.sheets || []) {
      const texture = String(sheet.texture).toLowerCase();
      if (!plan.sheetEdits.has(texture) || records.has(texture)) continue;
      records.set(texture, { file: baseName(sheet.at), at: sheet.at });
    }
  if (!records.size) return null;
  const { buildLodFiles, createLookField, createSurfaceSampler } =
    await import("../recolor-lod.js");
  const { readDrawable } = await import("@modovik/rage-drawable");
  const { openResourceWith } = await import("@modovik/ypt/resource-core");
  const { inflateRaw } = await import("../recolor-sheets.js");

  const sampler = createSurfaceSampler({
    game: index,
    files: built,
    records,
  });
  await sampler.prepare();
  if (!sampler.size)
    return { files: [], report: emptyReport("листы здания не прочитались") };

  const field = createLookField();
  const drawables = new Map();
  let placed = 0;
  for (const item of description.hd) {
    if (!item.at) continue;
    if (!drawables.has(item.at)) {
      const bytes = await index.read(item.at).catch(() => null);
      let drawable = null;
      try {
        drawable = bytes
          ? readDrawable(openResourceWith(new Uint8Array(bytes), inflateRaw), {
              inflateRaw,
              kind: extensionOf(baseName(item.at)),
            }).drawables[0] || null
          : null;
      } catch {
        drawable = null;
      }
      drawables.set(item.at, drawable);
    }
    const drawable = drawables.get(item.at);
    if (!drawable) continue;
    field.addDrawable(
      drawable,
      item,
      (mesh) => {
        const sheet = diffuseOf(mesh);
        return sheet && records.has(sheet) ? 0 : null;
      },
      sampler.colourOf,
    );
    placed += 1;
  }
  if (!placed)
    return { files: [], report: emptyReport("моделей здания в игре нет") };

  /* Без запасного тона: у точки без цвета листа вдали остаётся лист игры. */
  const result = await buildLodFiles({
    lod: { ...description, isolate: shippableIsolation(description) },
    game: index,
    field,
    ops: [{ kind: "transfer" }],
  });
  /* Страховка: имя, которое доверие манифеста не пропустит, в контейнер не идёт (весь манифест был бы отклонён). */
  const files = [];
  const refused = [];
  for (const file of result.files)
    (isServerInteriorFileName(String(file.name).toLowerCase())
      ? files
      : refused
    ).push(file);
  return {
    files,
    report: {
      ...result.report,
      files: result.report.files.filter(
        (item) => !refused.some((file) => file.name === item.name),
      ),
      skipped: [
        ...result.report.skipped,
        ...refused.map(
          (file) => `${file.name}: имя не пройдёт доверие манифеста`,
        ),
      ],
      set,
      lookSheets: sampler.size,
      placed,
    },
  };
}

/**
 * Копии словарей из описи (`isolate`): наши дальние модели видят копию листов только через файл типов (`ytyp`), который едет тем же контейнером. Типы карт
 * группы (`hei_*.ytyp`: у казино это `hei_cityhills_03_metadata_001.ytyp` пакета mpheist) игра берёт только из своей группы, а доверие манифеста такое имя
 * не пускает, — копия без своего файла типов никому не видна и лишь занимает место. Такие записи отбрасываются: их листы красятся как общие (без чужих текселей).
 */
export function shippableIsolation(lod) {
  return (lod?.isolate || []).filter(
    (entry) =>
      (entry.ytyps || []).length > 0 &&
      entry.ytyps.every((address) =>
        isServerInteriorFileName(baseName(address)),
      ),
  );
}

function emptyReport(reason) {
  return {
    levels: [],
    files: [],
    sheets: [],
    skipped: [reason],
    blockedTexels: 0,
    paintedTexels: 0,
    isolated: [],
  };
}
