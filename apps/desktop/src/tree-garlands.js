/*
 * Гирлянды деревьев в файлах: модель игрока + новая геометрия.
 *
 * Работа говорит, какой вид гирлянды у каждого дерева (`packages/tree-fx`:
 * `garlands.js` и раскладка «все → группа → дерево» `tree-overrides.js`), а
 * здесь это ложится на модель из игры игрока — `.ydr` (чаще) или `.yft`:
 *
 *   • ствол и крона находятся по самой модели: кора — меши с шейдером ствола
 *     (`barkMeshes`), листва — листовые меши (`isLeafMesh`); из коры
 *     `findTrunks` строит ось (изогнутая пальма — по срезам), из листвы
 *     `findCrown` — оболочку кроны;
 *   • сетки гирлянды — `treeGarlandMeshes` на три уровня детализации (тело —
 *     шейдер `default`, огоньки — `emissive`), лист цветов — `decorAtlas`,
 *     свечение — `decorEmissive`; лист зовётся `astral_tree_g_<хеш>`;
 *   • всё это встаёт в модель нативным хостом (`tree-garland`): он же
 *     проверяет, что скелет и прежние листы остались.
 *
 * Файлы — копии из игры игрока; уезжают пакетом деревьев (`tree-package.js`).
 * Те же сетки рисует кадр редактора (`garland-preview.js`): зерно разброса —
 * от имени модели (`treeSeed`), поэтому кадр и игра совпадают.
 */

import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { readDrawable } from "@modovik/rage-drawable";
import { encodeDds, fullMipLevels } from "@modovik/dds";
import {
  DECOR_LODS,
  decorAtlas,
  decorEmissive,
} from "@modovik/street-light-contract/lamps";
import { treeGarlandMeshes, treeSeed } from "@modovik/tree-fx/garlands.js";
import { treeGeometry } from "@modovik/tree-fx/tree-geometry.js";

/* Ствол и крона по модели — общий код с кадром редактора (`tree-geometry.js`). */
export { treeGeometry };

/** Приставка листа гирлянды в модели: `astral_tree_g_<хеш>` (листья листопада — `astral_tree_<форма>`). */
export const TREE_GARLAND_SHEET = "astral_tree_g_";

const sha = (value) => createHash("sha256").update(value).digest("hex");
const floats = (values) =>
  Array.from(values, (value) => Math.round(value * 1e5) / 1e5);

/** Дерево игры: разбор окна, ближний уровень, `kind` — `ydr` или `yft`. */
export function readTreeModel(bytes, kind) {
  const { drawables } = readDrawable(bytes, {
    inflateRaw: zlib.inflateRawSync,
    kind: kind === "yft" ? "yft" : "ydr",
  });
  return drawables[0] || null;
}

/** Имя листа гирлянды дерева: от модели и палитры, чтобы одинаковая палитра у разных моделей не путалась. */
export const treeSheetName = (job) =>
  `${TREE_GARLAND_SHEET}${sha(
    `${job.model}|${job.look.colour}|${job.look.accent}|${job.look.rainbow ? 1 : 0}`,
  ).slice(0, 12)}`;

async function writeDds(directory, name, dds) {
  const file = path.join(directory, `${name}.dds`);
  await fs.writeFile(file, dds, { flag: "wx" });
  return { name, dds: file, sha256: `sha256:${sha(dds)}` };
}

/**
 * Модель-дерево под заказ `job` (`{ model, kind, look, group }`): `{ bytes,
 * output, report }` или `null`, если вешать некуда (нет ни коры, ни листвы).
 * `compile(команда, вход)` — нативный хост.
 */
export async function buildTreeGarland({
  job,
  bytes,
  directory,
  compile,
  read = readTreeModel,
}) {
  if (typeof compile !== "function")
    throw new Error("Сборщик деревьев не подключён — обновите Astral.");
  const drawable = read(bytes, job.kind);
  if (!drawable) return null;
  const { trunks, crown, bark, leaves } = treeGeometry(drawable);
  const seed = treeSeed(job.model);
  const parts = [];
  const vertices = {};
  let place = null;
  for (const lod of DECOR_LODS) {
    const built = treeGarlandMeshes(job.look, trunks, lod, {
      crown,
      group: job.group,
      seed,
    });
    place = built.place || place;
    for (const role of ["body", "glow"]) {
      const mesh = built[role];
      if (!mesh) continue;
      vertices[lod] = (vertices[lod] || 0) + mesh.vertices;
      parts.push({
        lod,
        role,
        positions: floats(mesh.positions),
        normals: floats(mesh.normals),
        uvs: floats(mesh.uvs),
        indices: Array.from(mesh.indices),
      });
    }
  }
  const report = {
    model: job.model,
    place,
    trunks: trunks.length,
    crown: Boolean(crown),
    barkTriangles: bark,
    leafTriangles: leaves,
    vertices,
    sheet: "",
  };
  if (!parts.length) return null;

  await fs.mkdir(directory, { recursive: true });
  const atlas = decorAtlas(job.look);
  const name = treeSheetName(job);
  const dds = encodeDds({
    width: atlas.width,
    height: atlas.height,
    format: "DXT1",
    mipLevels: fullMipLevels(atlas.width, atlas.height),
    rgba: atlas.rgba,
  });
  const texture = await writeDds(directory, name, dds);
  report.sheet = name;
  const extension = job.kind === "yft" ? "yft" : "ydr";
  const request = path.join(directory, "request.json");
  const input = path.join(directory, `model.${extension}`);
  const output = path.join(directory, `${job.model}.${extension}`);
  await fs.writeFile(input, bytes, { flag: "wx" });
  await fs.writeFile(
    request,
    JSON.stringify({
      format: "astral.tree-garland",
      version: 1,
      model: input,
      decorations: {
        texture,
        glow: decorEmissive(job.look.glow),
        bone: 0,
        parts,
      },
    }),
  );
  const result = await compile("tree-garland", { input: request, output });
  const built = await fs.readFile(output).catch(() => null);
  if (!built?.length)
    throw new Error(`Сборка дерева ${job.model} не дала файла.`);
  report.semantic = result?.semantic || null;
  return { bytes: built, output, report };
}

/**
 * Все деревья работы: `jobs` — заказы (`treeGarlandPlan`). Модель дерева даёт
 * либо `bytesOf(job)` — байты прямо из игры (читалка архивов; `null` — модели
 * нет), либо `sourceOf(job)` — путь к её файлу. Возвращает файлы для пакета
 * деревьев (`{ name, source }`, у дерева из пака игры ещё `place` — адрес модели
 * в паке) и сводку по моделям; дерево, на которое вешать нечего, в сводке с
 * `skipped`.
 */
export async function buildTreeFiles({
  jobs,
  sourceOf = () => "",
  bytesOf = null,
  directory,
  compile,
  read = readTreeModel,
}) {
  const files = [];
  const reports = [];
  for (const job of jobs || []) {
    let bytes = null;
    if (bytesOf) bytes = await bytesOf(job);
    else {
      const source = sourceOf(job);
      if (source) bytes = await fs.readFile(source);
    }
    if (!bytes?.length) {
      reports.push({ model: job.model, skipped: "no-model" });
      continue;
    }
    const built = await buildTreeGarland({
      job,
      bytes,
      directory: path.join(directory, job.model),
      compile,
      read,
    });
    if (!built) {
      reports.push({ model: job.model, skipped: "nothing-to-hang" });
      continue;
    }
    files.push({
      name: `${job.model}.${job.kind === "yft" ? "yft" : "ydr"}`,
      source: built.output,
      /* Дерево из пака игры: `place` — адрес модели в паке, из неё и собиралась. Ложится в контейнер, как все модели. */
      ...(job.place ? { place: job.place } : {}),
    });
    reports.push(built.report);
  }
  return { files, reports };
}
