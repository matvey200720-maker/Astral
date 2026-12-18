/*
 * Сборка наборов «работы мастерской» (15.12.2026, круг C9, Astral ReShade, только альфа): тяжёлая часть — задача
 * рабочего пула (`heavy-work-jobs.js`, «astral-live-works»), главный процесс её не считает.
 *
 * Получает готовые словари работ — те, что установка записала бы в игру (`.ytd`, `.ypt`, `.yft` из папки патча), —
 * и указатель штатных текстур. Каждую текстуру словаря, которая есть в указателе, сверяет по отпечатку с тем, что
 * в игре сейчас: отличается — выгружает картинкой, совпала — работа её не меняла либо уже стоит в игре. Картинки и
 * `pack.json` кладёт в `stage` (папка того же тома, что и место назначения: после сборки её переименовывают, а не
 * копируют). Игру и папки мест эта задача не трогает: читает файлы работ и пишет только в `stage`.
 *
 * Картинка: DDS в формате штатной текстуры (байты уровней словаря как есть, без пересжатия), если формат из тех,
 * что умеет записать `@modovik/dds`; иначе верхний уровень разворачивается в PNG. Сбой одной работы (словарь не
 * читается, не легла картинка) работу в `skipped` и только её: остальные наборы собираются.
 *
 * Модуль не знает ни Electron, ни приложения: его проверяет `tests/astral-live-works-job.test.js` на выдуманных
 * словарях (в репозитории пикселей Rockstar нет).
 */

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { decodeTexture, levelBytes, writeDdsHeader } from "@modovik/dds";
import {
  LIVE_PACK_FILE,
  LIVE_WORKS_BUDGET,
  imageName,
  indexMatches,
  indexTable,
  packDocument,
  packId,
  packPlans,
  sameAsIndex,
  validatePack,
  withinBudget,
} from "@modovik/optimizer/astral-live-pack.js";
import { encodePngFast } from "./png-fast.js";
import { readDictionary, topFingerprint } from "./astral-live-index.js";

/* Словарь крупнее — не читаем: карта мира целиком не работа, а целая игра. */
const MAX_FILE_BYTES = 400 * 1024 * 1024;
/* Картинки одной работы в памяти (копии изменённых текстур) — не больше этого. */
const MAX_KEPT_BYTES = 512 * 1024 * 1024;
const DDS_FORMATS = new Set(["DXT1", "DXT3", "DXT5", "A8R8G8B8"]);
const KINDS = Object.freeze({ ".ytd": "ytd", ".ypt": "ypt", ".yft": "yft" });

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const reasonOf = (error) =>
  String(error?.message || error)
    .replace(/\s+/g, " ")
    .slice(0, 160);

/** Файлы источника, годные для разбора: `[{ path, kind, dict }]` с известным видом словаря. */
function filesOf(source) {
  return (source.files || [])
    .map((file) => {
      const dict = path.basename(String(file.path || ""));
      return {
        path: file.path,
        dict: file.dict || dict,
        kind: KINDS[path.extname(dict).toLowerCase()] || "",
      };
    })
    .filter((file) => file.path && file.kind);
}

/* Текстуры работы, которые есть в указателе: `[{ group, entry, print, same, texture? }]`. Меняется только то, что разошлось с игрой.
   Одна текстура указателя бывает в нескольких файлах работы (лист в `core.ypt` и в его копии `ptfx_hi`, лист флага в
   словаре и во встроенном словаре модели): берётся один раз — первая изменённая копия, а если изменённой нет — первая. */
async function foundIn(source, table, read) {
  const found = [];
  let kept = 0;
  for (const file of filesOf(source)) {
    const stat = await fs.stat(file.path);
    if (stat.size > MAX_FILE_BYTES) throw new Error("словарь слишком велик");
    const bytes = new Uint8Array(await fs.readFile(file.path));
    for (const texture of read(bytes, file.kind)) {
      const matches = indexMatches(table, file.dict, texture.name);
      if (!matches.length || !texture.payload) continue;
      const print = topFingerprint(texture);
      let own = null;
      for (const match of matches) {
        const same = sameAsIndex(print, match.entry);
        if (!same && !own) {
          kept += texture.payload.length;
          if (kept > MAX_KEPT_BYTES)
            throw new Error("картинки работы не помещаются в память");
          /* Копия: сам словарь после разбора уходит, а срез держал бы его весь. */
          own = { ...texture, payload: Uint8Array.from(texture.payload) };
        }
        found.push({
          group: match.group,
          entry: match.entry,
          print,
          same,
          texture: same ? null : own,
        });
      }
    }
  }
  const once = new Map();
  for (const item of found) {
    const key = `${item.group}\u0000${item.entry.id}`;
    const prior = once.get(key);
    if (!prior || (prior.same && !item.same)) once.set(key, item);
  }
  return [...once.values()];
}

function ddsBytes(texture) {
  if (!DDS_FORMATS.has(texture.format)) return null;
  let size = 0;
  for (let level = 0; level < texture.levels; level += 1)
    size += levelBytes(
      texture.format,
      Math.max(1, texture.width >> level),
      Math.max(1, texture.height >> level),
    );
  if (texture.payload.length < size) return null;
  const header = writeDdsHeader({
    width: texture.width,
    height: texture.height,
    mipLevels: texture.levels,
    format: texture.format,
  });
  const file = new Uint8Array(header.length + size);
  file.set(header);
  file.set(texture.payload.subarray(0, size), header.length);
  return file;
}

function pngBytes(texture) {
  const top = levelBytes(texture.format, texture.width, texture.height);
  const rgba = decodeTexture(
    texture.format,
    texture.payload.subarray(0, top),
    texture.width,
    texture.height,
  );
  return encodePngFast(rgba, texture.width, texture.height);
}

/* Картинка текстуры: `{ extension, bytes }`; DDS в формате штатной, иначе PNG. */
function imageOf(texture) {
  const dds = ddsBytes(texture);
  return dds
    ? { extension: "dds", bytes: dds }
    : { extension: "png", bytes: pngBytes(texture) };
}

/* Прикидка веса набора до записи: DDS известен точно (шапка и уровни), PNG — не больше половины сырого растра. */
function estimate(items) {
  return items.reduce((sum, item) => {
    const texture = item.texture;
    const dds = DDS_FORMATS.has(texture.format);
    return (
      sum +
      (dds
        ? 128 + texture.payload.length
        : Math.ceil(texture.width * texture.height * 2))
    );
  }, 0);
}

async function writePack(stage, pack) {
  const folder = path.join(stage, pack.id);
  await fs.mkdir(folder, { recursive: true });
  const taken = new Set();
  const hash = createHash("sha256");
  let bytes = 0;
  const textures = [];
  for (const item of pack.items) {
    const image = imageOf(item.texture);
    const file = imageName(item.entry.id, image.extension, taken);
    await fs.writeFile(path.join(folder, file), image.bytes);
    hash.update(`${file}:${sha256(image.bytes)};`);
    bytes += image.bytes.length;
    textures.push({
      texture: item.entry.id,
      file,
      size:
        item.print.w === item.entry.w && item.print.h === item.entry.h
          ? "exact"
          : "source",
      alpha: "file",
    });
  }
  const document = packDocument({
    id: pack.id,
    name: pack.name,
    group: pack.group,
    installed: pack.installed,
    textures,
  });
  const checked = validatePack(document);
  if (!checked.ok) throw new Error(`pack.json: ${checked.error}`);
  const text = `${JSON.stringify(document, null, 2)}\n`;
  await fs.writeFile(path.join(folder, LIVE_PACK_FILE), text);
  hash.update(text);
  return { bytes, sha: hash.digest("hex"), textures: textures.length };
}

/**
 * @param {object} input
 * @param {string} input.indexText указатель штатных текстур (`astral-live-index.json`)
 * @param {Array<{id: string, name: string, time: number, installedGroups?: string[], files: Array<{path: string, dict?: string}>}>} input.sources
 * @param {string} input.stage папка, куда складываются наборы (создаётся здесь)
 * @param {number} [input.budget] потолок веса наборов одного места
 * @param {(bytes: Uint8Array, kind: string) => object[]} [input.read] разбор словаря (для проверок; в пуле — настоящий)
 * @returns {Promise<{ packs: object[], skipped: object[], unrelated: number }>}
 */
export async function buildLiveWorks({
  indexText,
  sources,
  stage,
  budget = LIVE_WORKS_BUDGET,
  read = readDictionary,
}) {
  const table = indexTable(JSON.parse(indexText));
  const skipped = [];
  const planned = [];
  let unrelated = 0;
  for (const source of sources || []) {
    try {
      const found = await foundIn(source, table, read);
      if (!found.length) {
        unrelated += 1;
        continue;
      }
      const plans = packPlans(source, found, source.installedGroups || []);
      if (!plans.length) unrelated += 1;
      for (const plan of plans)
        planned.push({
          id: packId(source.id, plan.group),
          work: source.id,
          name: source.name,
          time: Number(source.time) || 0,
          group: plan.group,
          installed: plan.installed,
          items: plan.items,
          bytes: estimate(plan.items),
        });
    } catch (error) {
      skipped.push({
        work: source.id,
        name: source.name,
        reason: "unreadable",
        detail: reasonOf(error),
      });
    }
  }
  /* Одинаковое имя у двух работ (редкость: имя — от их id) — остаётся новейшая. */
  const byId = new Map();
  for (const pack of planned)
    if (!byId.has(pack.id) || byId.get(pack.id).time < pack.time)
      byId.set(pack.id, pack);
  const { kept, dropped } = withinBudget([...byId.values()], budget);
  for (const item of dropped) {
    const pack = byId.get(item.id);
    skipped.push({
      work: pack.work,
      name: pack.name,
      group: pack.group,
      reason: item.reason,
    });
  }
  await fs.rm(stage, { recursive: true, force: true });
  await fs.mkdir(stage, { recursive: true });
  const packs = [];
  for (const pack of kept) {
    try {
      const written = await writePack(stage, pack);
      packs.push({
        id: pack.id,
        work: pack.work,
        name: pack.name,
        group: pack.group,
        installed: pack.installed,
        time: pack.time,
        ...written,
      });
    } catch (error) {
      await fs
        .rm(path.join(stage, pack.id), { recursive: true, force: true })
        .catch(() => {});
      skipped.push({
        work: pack.work,
        name: pack.name,
        group: pack.group,
        reason: "export-failed",
        detail: reasonOf(error),
      });
    }
  }
  /* PNG весит иначе, чем прикидка: потолок сверяется ещё раз по настоящим байтам, лишние (старые) убираются. */
  const real = withinBudget(packs, budget);
  for (const item of real.dropped) {
    const pack = packs.find((candidate) => candidate.id === item.id);
    await fs
      .rm(path.join(stage, item.id), { recursive: true, force: true })
      .catch(() => {});
    skipped.push({
      work: pack.work,
      name: pack.name,
      group: pack.group,
      reason: item.reason,
    });
  }
  return { packs: real.kept, skipped, unrelated };
}
