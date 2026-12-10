/*
 * Листопад с деревьев: что из работы уезжает в игру.
 *
 * Части две, как у частиц фонарей (`lamp-studio.js`):
 *
 *  • описания деревьев (`.ytyp`) с расширениями частиц — читаются из архивов
 *    игры игрока, расширения Astral в них ставит помощник
 *    (`lamp-studio-ytyp` с приставкой `astral_tree_`). Эти файлы едут общим
 *    пакетом деревьев вместе с гирляндами: здесь они только собираются и
 *    отдаются пакету, сам пакет модуль не ставит;
 *  • патч update.rpf: строки `entityfx.dat`, клоны правил в трёх ядрах
 *    (`core.ypt`) и сетка своих листов в `ptxclipregions.dat`.
 *
 * Всё своё помечено приставкой и снимается по ней: работа ставится от того,
 * что лежит в игре сейчас, а «выключено» убирает только своё. Ядра частиц при
 * этом снимаются байт в байт: перед первой записью помним штатные байты ядра
 * (`core-base-memory.js`) и кладём их обратно, когда наших клонов не осталось
 * и в игре лежит ровно то, что записали мы. Библиотека пересобирает патч по
 * записке (`patch-recompose.js`).
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { decodeBlocks, levelBytes, resample } from "@modovik/dds";
import { openResource, readYptTextures } from "@modovik/ypt";
import { keysFromDirectory } from "@modovik/rpf7/node";
import {
  TREE_LEAF_FORMS,
  TREE_LEAVES_HELPER_BATCH,
  TREE_PREVIEW_DONORS,
  TREE_LEAVES_PREFIX,
  compileTreeLeaves,
  describeTreeLeaves,
  normalizeTreeLeaves,
  patchTreeEntityFx,
  treeHasStockLeaf,
} from "@modovik/tree-fx/leaves.js";
import { leafGlyphSheet } from "@modovik/tree-fx/leaf-glyphs.js";
import { TREE_GROUPS } from "@modovik/tree-fx/tree-overrides.js";
import { dlcPlaceOf } from "@modovik/tree-fx/tree-reach.js";
import { encodeDdsPooled } from "./dds-pool.js";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";
import { callNativeEngine } from "./native-engine.js";
import { treesRpSafe } from "./tree-rp-safe.js";
import {
  assertRpfHelperFeatures,
  exportYptRules,
  patchLampArchetypes,
  patchYptTextures,
  resolveRpfHelperExecutable,
} from "./rpf-composer.js";
import { createPtfxBaseCache, sourceStampOf } from "./ptfx-base-cache.js";
import { readClipGrids, upsertClipRegions } from "./ptfx-clip-regions.js";
import { createGameReader } from "./optimization-layers.js";
import {
  commitCoreBases,
  coreBaseNote,
  knownCoreBase,
  openCoreBases,
} from "./core-base-memory.js";
import {
  registerPatchRecomposer,
  writeRecomposeSidecar,
} from "./patch-recompose.js";

/* Строкой в самом файле: сторож таблицы владельцев пересборки читает его текстом. */
const TREE_LEAVES_RECOMPOSE_KIND = "tree-leaves";
export { TREE_LEAVES_RECOMPOSE_KIND };

const defaultTools = () => ({
  native: callNativeEngine,
  archiveSupport: provisionArchiveSupport,
  exportRules: exportYptRules,
  assertFeatures: assertRpfHelperFeatures,
  patchCore: patchYptTextures,
  patchYtyp: patchLampArchetypes,
  /* Описания деревьев — прямым чтением архивов игры. */
  openGame: async (gameRoot, keys) =>
    createGameReader(gameRoot, await keysFromDirectory(keys || "")),
});

const UPDATE_ARCHIVE = path.join("update", "update.rpf");
const DATA_FILES = Object.freeze({
  entityfx: {
    update: "common/data/effects/entityfx.dat",
    common: "data/effects/entityfx.dat",
  },
  clip: {
    update: "common/data/effects/ptxclipregions.dat",
    common: "data/effects/ptxclipregions.dat",
  },
});
const CORE_ARCHIVES = Object.freeze(["ptfx.rpf", "ptfx_hi.rpf", "ptfx_lo.rpf"]);
const coreEntry = (archive) => `x64/patch/data/effects/${archive}/core.ypt`;
const OUR_BYTES = Buffer.from(TREE_LEAVES_PREFIX, "ascii");
/* Память штатных байтов ядер: папка в состоянии приложения. */
const BASE_FAMILY = "tree-leaves-bases";

const MAX_TEXT_BYTES = 4 * 1024 * 1024;
const MAX_PROJECT_BYTES = 64 * 1024;
const MAX_TREES = 2000;
/* Столько архетипов помощник берёт за один вызов. */
const YTYP_BATCH = 512;
const PREVIEW_SHEET_EDGE = 512;

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function requireGameRoot(input) {
  const selected = String(input?.gameRoot || "").trim();
  if (!selected || !path.isAbsolute(selected))
    throw new Error("Выберите папку GTA V Legacy.");
  return path.resolve(selected);
}

function boundedProject(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new TypeError("Работа листопада обязательна.");
  if (Buffer.byteLength(JSON.stringify(input), "utf8") > MAX_PROJECT_BYTES)
    throw new RangeError("Работа листопада превышает 64 КБ.");
  return normalizeTreeLeaves(input);
}

/* Адрес описания в архивах игры: «x64i.rpf:levels/…/v_trees.ytyp». */
const YTYP_ADDRESS = /^[a-z0-9_./:+-]{1,260}\.ytyp$/i;

/* Имена штатных меток дерева; пометка без имён — «есть, но неизвестно какой». */
function stockLeafOf(tree) {
  if (!treeHasStockLeaf(tree)) return [];
  const names = Array.isArray(tree.stockLeaf) ? tree.stockLeaf : ["unknown"];
  return names
    .map((name) => String(name).toLowerCase())
    .filter((name) => /^[a-z0-9_]{1,64}$/.test(name))
    .slice(0, 8);
}

/* Имена материалов листвы дерева; чужое отбрасывается. */
function leavesOf(tree) {
  const names = Array.isArray(tree?.leaves) ? tree.leaves : [];
  return names
    .map((name) => String(name).toLowerCase())
    .filter((name) => /^[a-z0-9_]{1,96}$/.test(name))
    .slice(0, 6);
}

/* Штатные расширения дерева: метка и вероятность — всё, что нужно для доли деревьев. */
function stockPointsOf(tree) {
  const points = Array.isArray(tree?.stockPoints) ? tree.stockPoints : [];
  return points
    .map((point) => ({
      fx: String(point?.fx || "").toLowerCase(),
      probability: Number(point?.probability),
    }))
    .filter(
      (point) =>
        /^[a-z0-9_]{1,64}$/.test(point.fx) &&
        Number.isFinite(point.probability) &&
        point.probability >= 1 &&
        point.probability <= 100,
    )
    .slice(0, 8);
}

/* Почему с выбранными деревьями ставить нечего. `coreOnly` — вся работа легла бы в ядерные описания, а на GTA 5 RP их не правим. */
function whyNothing(crowns, coreOnly = false) {
  if (coreOnly)
    return "На GTA 5 RP листопад этих деревьев не ставится: их описания из ядра игры Astral там не правит. Выберите деревья из паков игры.";
  if (crowns.some(treeHasStockLeaf))
    return "На выбранных деревьях уже есть листопад игры. Включите для них замену или выберите другие деревья.";
  return "Выберите деревья, с которых сыпать листву.";
}

/** Кроны выбранных деревьев в той форме, что берёт компилятор; чужое — отказ. */
export function boundedCrowns(input) {
  if (!Array.isArray(input) || input.length > MAX_TREES)
    throw new TypeError(`Деревьев в работе — списком, не больше ${MAX_TREES}.`);
  return input.map((tree) => {
    const model = String(tree?.model || "").toLowerCase();
    const ytyp = String(tree?.ytyp || "");
    const points = Array.isArray(tree?.points) ? tree.points : [];
    const sound =
      /^[a-z0-9_]{1,64}$/.test(model) &&
      YTYP_ADDRESS.test(ytyp) &&
      !ytyp.includes("..") &&
      points.length <= 8 &&
      points.every(
        (point) =>
          Array.isArray(point) &&
          point.length === 3 &&
          point.every(
            (value) => Number.isFinite(value) && Math.abs(value) <= 64,
          ),
      ) &&
      Number.isFinite(tree?.spread);
    if (!sound)
      throw new TypeError(`Крона дерева записана неверно: ${model || "?"}.`);
    return {
      model,
      /* Группа описи нужна лесенке настроек («для группы»); чужое имя — без группы. */
      group: TREE_GROUPS.some((item) => item.id === tree?.group)
        ? tree.group
        : "",
      stockLeaf: stockLeafOf(tree),
      /* Материалы листвы — по ним определяется вид дерева (`tree-species.js`). */
      leaves: leavesOf(tree),
      /* Вероятности штатных расширений по меткам: «Сколько деревьев сыплют» у дерева с листопадом игры. */
      stockPoints: stockPointsOf(tree),
      ytyp,
      points: points.map((point) => [...point]),
      spread: tree.spread,
    };
  });
}

const archiveKeys = (input, stateDir, tools) =>
  archiveKeysDirectory({
    keys: input?.keys,
    stateDir,
    provision: tools.archiveSupport,
  });

/** Записи архива игры во временную папку: `entry (строчными) → файл`. */
async function extractEntries(io, archive, entries, directory) {
  const input = path.join(io.gameRoot, archive);
  const exists = await fs.stat(input).then(
    (stat) => stat.isFile(),
    () => false,
  );
  const found = new Map();
  if (!exists) return found;
  await fs.mkdir(directory, { recursive: true });
  const result = await io.native(
    "extract-archive-entries",
    {
      input,
      outputDirectory: directory,
      entries,
      gameRoot: io.gameRoot,
      keys: io.keys,
    },
    io.context,
  );
  for (const file of result?.files || [])
    found.set(
      String(file.entry).replace(/\\/g, "/").toLowerCase(),
      path.join(directory, file.file),
    );
  return found;
}

/** Текст файла данных из update.rpf, иначе из common.rpf: `{ text, inUpdate }`. */
async function readDataFile(io, spec, directory) {
  for (const [archive, entry, inUpdate] of [
    [UPDATE_ARCHIVE, spec.update, true],
    ["common.rpf", spec.common, false],
  ]) {
    const files = await extractEntries(
      io,
      archive,
      [entry],
      path.join(directory, inUpdate ? "update" : "common"),
    );
    const file = files.get(entry.toLowerCase());
    if (!file) continue;
    if ((await fs.stat(file)).size > MAX_TEXT_BYTES)
      throw new RangeError(`${entry} в архиве игры неправдоподобно велик.`);
    return { text: await fs.readFile(file, "latin1"), inUpdate };
  }
  return null;
}

/* Ядро с нашими клонами. Не прочиталось — считаем, что наши там могут быть. */
function coreCarriesOurs(bytes) {
  try {
    return Buffer.from(openResource(bytes).data).includes(OUR_BYTES);
  } catch {
    return true;
  }
}

function textureRgba(texture) {
  const top = texture.payload.subarray(
    0,
    levelBytes(texture.format, texture.width, texture.height),
  );
  if (texture.format !== "A8R8G8B8")
    return decodeBlocks(texture.format, top, texture.width, texture.height);
  const rgba = new Uint8ClampedArray(top.length);
  for (let at = 0; at < top.length; at += 4) {
    rgba[at] = top[at + 2];
    rgba[at + 1] = top[at + 1];
    rgba[at + 2] = top[at];
    rgba[at + 3] = top[at + 3];
  }
  return rgba;
}

async function sheetPng(texture, grid) {
  const rgba = textureRgba(texture);
  const scale = Math.min(
    1,
    PREVIEW_SHEET_EDGE / Math.max(texture.width, texture.height),
  );
  const width = Math.max(1, Math.round(texture.width * scale));
  const height = Math.max(1, Math.round(texture.height * scale));
  const small =
    scale === 1
      ? rgba
      : resample(rgba, texture.width, texture.height, width, height);
  const png = await sharp(
    Buffer.from(small.buffer, small.byteOffset, small.byteLength),
    { raw: { width, height, channels: 4 } },
  )
    .png()
    .toBuffer();
  return {
    width,
    height,
    columns: grid.columns,
    rows: grid.rows,
    png: `data:image/png;base64,${png.toString("base64")}`,
  };
}

/**
 * Для кадра: правила-доноры всех форм из ядра игрока и их листы. Кадр
 * проигрывает тот же клон, что уедет в игру.
 */
export async function readTreeLeavesBase(input, context, stateDir, tools = {}) {
  const t = { ...defaultTools(), ...tools };
  const gameRoot = requireGameRoot(input);
  const keys = await archiveKeys(input, stateDir, t);
  const io = { native: t.native, gameRoot, keys, context };
  const directory = path.join(
    os.tmpdir(),
    `astral-tree-leaves-${randomUUID()}`,
  );
  try {
    const entry = coreEntry(CORE_ARCHIVES[0]);
    const core = (
      await extractEntries(
        io,
        UPDATE_ARCHIVE,
        [entry],
        path.join(directory, "core"),
      )
    ).get(entry.toLowerCase());
    if (!core) throw new Error("В update.rpf нет ядра частиц core.ypt.");
    const exported = await t.exportRules({
      gameRoot,
      input: core,
      rules: [...TREE_PREVIEW_DONORS],
    });
    const model = exported?.export;
    if (!model) throw new Error("Помощник RPF не выписал правила частиц.");
    const clip = await readDataFile(
      io,
      DATA_FILES.clip,
      path.join(directory, "clip"),
    ).catch(() => null);
    const grids = clip ? readClipGrids(clip.text) : new Map();
    /* Листы правил и листы, с которых формы снимают копию (снежинка). */
    const wanted = new Set(
      [
        ...(model.textures || []),
        ...TREE_LEAF_FORMS.map((form) => form.sheet?.copy?.source),
      ]
        .filter(Boolean)
        .map((name) => String(name).toLowerCase()),
    );
    const sheets = {};
    for (const texture of readYptTextures(await fs.readFile(core))) {
      const key = texture.name.toLowerCase();
      if (!wanted.has(key) || !texture.decodable || !texture.payload) continue;
      sheets[texture.name] = await sheetPng(
        texture,
        grids.get(key) || { columns: 1, rows: 1 },
      );
    }
    return { model, sheets };
  } finally {
    await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}

/* Что читает базу листопада: поменялся код — база читается заново. */
const READER_MODULES = Object.freeze([
  "./tree-leaves.js",
  "./ptfx-clip-regions.js",
  "./ptfx-base-cache.js",
]);
const READER_PACKAGES = Object.freeze([
  "@modovik/tree-fx/leaves.js",
  "@modovik/ypt",
  "@modovik/dds",
]);

/** База кадра читается из игры один раз на её состояние — как базы фонарей и дыма колёс, в своей папке. */
export function createTreeLeavesBaseCache(options = {}) {
  return createPtfxBaseCache({
    helperExecutable: () => resolveRpfHelperExecutable(),
    sourceStamp: () => sourceStampOf(READER_MODULES, READER_PACKAGES),
    folder: "tree-leaves-base",
    ...options,
  });
}

/*
 * Листы форм: своя — рисует приложение, копия — лист из ядра самого игрока.
 * Уровни mip — до четырёх точек по меньшей стороне, как у листов фонарей.
 */
async function leafSheets(compiled, coreFile, directory) {
  if (!compiled?.textures.length) return [];
  await fs.mkdir(directory, { recursive: true });
  const patches = [];
  for (const item of compiled.textures) {
    let sheet;
    if (item.glyph) sheet = leafGlyphSheet(item.glyph);
    else {
      const source = item.copy.source.toLowerCase();
      const texture = readYptTextures(await fs.readFile(coreFile)).find(
        (candidate) => candidate.name.toLowerCase() === source,
      );
      if (!texture?.payload || !texture.decodable)
        throw new Error(
          `В ядре игрока нет листа ${item.copy.source} — листопад этой формы собрать не из чего.`,
        );
      sheet = {
        width: texture.width,
        height: texture.height,
        rgba: textureRgba(texture),
      };
    }
    const mipLevels = Math.max(
      1,
      Math.floor(Math.log2(Math.min(sheet.width, sheet.height) / 4)) + 1,
    );
    const dds = await encodeDdsPooled({
      width: sheet.width,
      height: sheet.height,
      format: "DXT5",
      mipLevels,
      rgba: new Uint8ClampedArray(sheet.rgba),
    });
    const file = path.join(directory, `${item.texture}.dds`);
    await fs.writeFile(file, dds);
    patches.push({ texture: item.texture, source: file, sha256: sha256(dds) });
  }
  return patches;
}

/*
 * Описания деревьев с расширениями листопада — для общего пакета деревьев.
 * Берётся тот экземпляр файла, чей адрес дала опись; архивы игры Astral не
 * правит, поэтому основа всегда чистая.
 */
async function leafYtyps(compiled, { gameRoot, keys, tools, directory }) {
  const result = { files: [], missing: [], unreplaced: [], archetypes: 0 };
  if (!compiled) return result;
  /* Замена метки в штатном расширении — только у помощника, который её умеет: старый принял бы заказ без точек и отказал бы невнятно. */
  if (
    compiled.ytyps.some((item) =>
      item.extensions.some((extension) => extension.replaceFx),
    )
  )
    await tools.assertFeatures?.(["lamp-studio-ytyp-retag"]);
  await fs.mkdir(directory, { recursive: true });
  const reader = await tools.openGame(gameRoot, keys);
  try {
    for (const [index, { ytyp, extensions }] of compiled.ytyps.entries()) {
      if (extensions.length > YTYP_BATCH)
        throw new RangeError(
          `В одном описании больше ${YTYP_BATCH} деревьев: ${ytyp}.`,
        );
      const bytes = await reader.read(ytyp);
      if (!bytes) {
        /* Пака с этим описанием у игрока нет (другая сборка игры): его деревья пропускаются, остальные ставятся. */
        if (dlcPlaceOf(ytyp)) {
          result.missing.push(
            ...new Set(extensions.map((extension) => extension.archetype)),
          );
          continue;
        }
        throw new Error(
          `В игре нет описания деревьев ${ytyp} — листопад не к чему крепить.`,
        );
      }
      const name = ytyp.split(/[/:]/).at(-1).toLowerCase();
      /* Одноимённые описания из разных архивов не затирают друг друга. */
      const folder = path.join(directory, String(index));
      await fs.mkdir(folder, { recursive: true });
      const source = path.join(folder, `base-${name}`);
      const output = path.join(folder, name);
      await fs.writeFile(source, bytes);
      const report = await tools.patchYtyp({
        gameRoot,
        input: source,
        output,
        extensions,
        prefix: TREE_LEAVES_PREFIX,
      });
      const missing = report?.missing || [];
      /* Архетип есть, а штатной метки в нём нет — менять нечего: дерево остаётся как в игре. */
      const unreplaced = report?.unreplaced || [];
      result.missing.push(...missing);
      result.unreplaced.push(...unreplaced);
      result.archetypes +=
        extensions.length - missing.length - unreplaced.length;
      /* Ни одного архетипа в файле — отдавать его пакету незачем. */
      if (missing.length + unreplaced.length < extensions.length)
        result.files.push({
          ytyp,
          name,
          source: output,
          /* Описание из пака игры едет своим пакетом `astral_trees` (`tree-package.js`), остальное — контейнером. Для копии архива пака (`tree-dlcpatch.js`) — чьи это деревья и чем описание правлено. */
          ...(dlcPlaceOf(ytyp)
            ? {
                place: dlcPlaceOf(ytyp),
                models: [
                  ...new Set(
                    extensions
                      .map((extension) => extension.archetype)
                      .filter(
                        (model) =>
                          !missing.includes(model) &&
                          !unreplaced.includes(model),
                      ),
                  ),
                ],
                extensions,
              }
            : {}),
        });
    }
  } finally {
    await reader.close();
  }
  return result;
}

/*
 * Действия патча update.rpf. `compiled === null` — снять своё. Патч, который
 * что-то меняет, несёт и неизменившиеся файлы работы: замена прежней версии
 * перематывает архив, и всё, чего в новом патче нет, пропало бы.
 */
async function updateActions(
  io,
  tools,
  compiled,
  { read, out, stock, bases, chain },
) {
  const actions = [];
  const carry = [];
  const take = (action, changed) => {
    if (changed) actions.push(action);
    else if (compiled) carry.push(action);
  };
  const text = (data, spec, next) => ({
    action: data.inUpdate ? "Replace" : "Import",
    entry: spec.update,
    bytes: Buffer.from(next, "latin1"),
    restore: !compiled,
  });

  const entityfx = await readDataFile(
    io,
    DATA_FILES.entityfx,
    path.join(read, "entityfx"),
  );
  if (compiled && !entityfx)
    throw new Error(
      "В игре нет таблицы entityfx.dat — листопаду некуда встать.",
    );
  if (entityfx) {
    const next = patchTreeEntityFx(
      entityfx.text,
      compiled?.entityFx || [],
      compiled?.stockRules || {},
      compiled?.gameTags || [],
    );
    /* Заменять нечего, а своих расширений нет — ставить было бы пустое. */
    if (compiled && !compiled.trees && !next.replaced.length)
      throw new Error(
        "Штатный листопад этих деревьев в вашей игре изменён другим модом — заменить его нечем.",
      );
    stock.replaced = next.replaced;
    stock.foreign = next.foreign;
    stock.missing = next.missing;
    take(text(entityfx, DATA_FILES.entityfx, next.text), next.changed);
  }

  const clip = await readDataFile(io, DATA_FILES.clip, path.join(read, "clip"));
  /* Таблица сеток нужна только своим листам формы и снятию прежних строк;
     листы под именем пачки цепочки ядра (`chainCoreBatches`) — тоже. */
  const sheets = [
    ...(compiled?.clipSheets || []),
    ...chainClipSheets(compiled),
  ];
  if (sheets.length && !clip)
    throw new Error(
      "В игре нет таблицы ptxclipregions.dat — лист формы не разметить.",
    );
  if (
    clip &&
    (sheets.length || clip.text.toLowerCase().includes(TREE_LEAVES_PREFIX))
  ) {
    const next = upsertClipRegions(clip.text, sheets, {
      reset: [TREE_LEAVES_PREFIX],
    });
    const action = text(clip, DATA_FILES.clip, next.text);
    if (next.changed) actions.push(action);
    else if (sheets.length) carry.push(action);
  }

  const found = await extractEntries(
    io,
    UPDATE_ARCHIVE,
    CORE_ARCHIVES.map(coreEntry),
    path.join(read, "core"),
  );
  const cores = [];
  for (const archive of CORE_ARCHIVES) {
    const file = found.get(coreEntry(archive).toLowerCase());
    if (file) cores.push({ archive, file, bytes: await fs.readFile(file) });
  }
  if (compiled || cores.some((core) => coreCarriesOurs(core.bytes))) {
    if (!cores.length)
      throw new Error("В update.rpf нет ядра частиц core.ypt.");
    const patches = await leafSheets(
      compiled,
      cores[0].file,
      path.join(out, "sheets"),
    );
    await fs.mkdir(path.join(out, "core"), { recursive: true });
    /* Ход по пачкам: ядер × вызовов помощника на ядро (≤16 клонов за вызов). */
    const perCore = Math.max(
      1,
      Math.ceil((compiled?.clones.length || 0) / TREE_LEAVES_HELPER_BATCH),
    );
    const total = cores.length * perCore;
    let done = 0;
    const tick = (count = 1) => {
      done = Math.min(total, done + count);
      chain.onProgress?.({ done, total });
    };
    if (chain.run) tick(0);
    for (const core of cores) {
      const entry = coreEntry(core.archive);
      const ours = coreCarriesOurs(core.bytes);
      const known = ours
        ? await knownCoreBase(bases.store, entry, core.bytes)
        : null;
      /* «Выключено» над ядром, которое собрали мы: штатные байты — обратно как есть. */
      if (!compiled && known) {
        if (!known.bytes.equals(core.bytes))
          actions.push({
            action: "Replace",
            entry,
            bytes: known.bytes,
            restore: true,
          });
        tick(perCore);
        continue;
      }
      /* План ядро не собирает (минуты работы помощника): ядро в патче будет, это он и называет. */
      if (!chain.run) {
        chain.planned = true;
        continue;
      }
      const output = path.join(
        out,
        "core",
        `core-${core.archive.replace(/\./g, "-")}.ypt`,
      );
      await patchCoreChain(
        tools.patchCore,
        {
          gameRoot: io.gameRoot,
          input: core.file,
          output,
          patches,
          effectClones: compiled?.clones || [],
          effectCloneReset: [TREE_LEAVES_PREFIX],
        },
        { onBatch: () => tick() },
      );
      const bytes = await fs.readFile(output);
      take(
        { action: "Replace", entry, bytes, restore: !compiled },
        !bytes.equals(core.bytes),
      );
      /* Основа: ядро без нашего — само основа (до нас оно было таким), наше
         известное — прежняя основа; наше, которого мы не знаем, основой не бывает. */
      if (compiled && !bytes.equals(core.bytes)) {
        const note = coreBaseNote({
          entry,
          live: core.bytes,
          liveFile: core.file,
          ours,
          known,
          written: bytes,
        });
        if (note) bases.pending.push(note);
      }
    }
  }
  if (actions.length) actions.push(...carry);
  return actions;
}

/*
 * Правка ядра клонами листопада. Помощник принимает не больше
 * `TREE_LEAVES_HELPER_BATCH` клонов за вызов, а наборов у деревьев бывает
 * больше: тогда ядро правится цепочкой вызовов — каждый следующий берёт выход
 * предыдущего, сброс прежних клонов идёт в первом, листы форм — у своих клонов
 * (`chainCoreBatches`). Вся цепочка живёт во
 * временных файлах рядом с `output`; в игру идёт только готовый файл, и когда
 * падает любой вызов, готового файла нет вовсе: ядро игры остаётся прежним, а
 * работа не доходит до патча (ядро с первой пачкой и без остальных не бывает).
 */
export async function patchCoreChain(patchCore, request, { onBatch } = {}) {
  const clones = request.effectClones || [];
  if (clones.length <= TREE_LEAVES_HELPER_BATCH) {
    await patchCore(request);
    onBatch?.(1, 1);
    return;
  }
  const batches = chainCoreBatches(clones);
  const sheetOf = new Map(
    (request.patches || []).map((patch) => [sheetKey(patch.texture), patch]),
  );
  const parts = [];
  let current = request.input;
  let step = 0;
  /* Помощник принимает только выход с расширением `.ypt` («YPT output must use the .ypt extension»): номер части — до него, а не после. */
  const stem = request.output.replace(/\.ypt$/i, "");
  try {
    for (const [index, batch] of batches.entries()) {
      step = index + 1;
      const last = index === batches.length - 1;
      const next = last ? request.output : `${stem}.part${index}.ypt`;
      if (!last) parts.push(next);
      await patchCore({
        ...request,
        input: current,
        output: next,
        effectClones: batch.clones,
        /* Листы — только своих клонов, под именем пачки (`chainCoreBatches`). */
        patches: batch.sheets.flatMap(({ from, texture }) => {
          const patch = sheetOf.get(from);
          return patch ? [{ ...patch, texture }] : [];
        }),
        /* Сброс — в первом вызове: дальше прежних клонов в ядре уже нет. */
        effectCloneReset: index === 0 ? request.effectCloneReset : [],
      });
      current = next;
      onBatch?.(step, batches.length);
    }
  } catch (error) {
    await fs.rm(request.output, { force: true }).catch(() => {});
    /* Человеку — словами: на какой пачке остановилось и что в игре ничего не менялось; причина помощника — в конце. */
    throw new Error(
      `Листопад не собрался: помощник остановился на пачке ${step} из ${batches.length}, игра осталась прежней. ${String(error?.message || error)}`,
      { cause: error },
    );
  } finally {
    await Promise.all(
      parts.map((part) => fs.rm(part, { force: true }).catch(() => {})),
    );
  }
}

/*
 * Листы форм в цепочке. Помощник кладёт лист в ядро, когда его берёт клон того
 * же вызова; лист из заказа, который не взял ни один клон вызова, он отказывает
 * («YPT texture does not exist»), а лист, что в ядре уже лежит, второй раз не
 * кладёт («YPT already contains texture»). Заход 05.12.2026: 28 клонов, звёзды
 * только во второй пачке, а все листы — в первой: «Применить» упало на пачке 1.
 * Поэтому пачка несёт листы только своих клонов, а лист, который положила
 * прежняя пачка, берёт под именем своей: `astral_tree_star_c2` — та же
 * картинка; сетка в `ptxclipregions.dat` у такого имени своя
 * (`chainClipSheets`). Приставка та же (`astral_tree_`): сброс снимает и их.
 */
const sheetKey = (texture) =>
  String(texture || "")
    .trim()
    .toLowerCase();

const renameCloneSheets = (items, rename) =>
  items?.map((item) =>
    item?.texture ? { ...item, texture: rename(item.texture) } : item,
  );

export function chainCoreBatches(clones = []) {
  const placed = new Set();
  const batches = [];
  for (let at = 0; at < clones.length; at += TREE_LEAVES_HELPER_BATCH) {
    const part = batches.length + 1;
    const named = new Map();
    const rename = (texture) => {
      const from = sheetKey(texture);
      if (!named.has(from))
        named.set(from, placed.has(from) ? `${texture}_c${part}` : texture);
      return named.get(from);
    };
    const batchClones = clones
      .slice(at, at + TREE_LEAVES_HELPER_BATCH)
      .map((clone) => {
        const next = { ...clone };
        if (clone.textures)
          next.textures = renameCloneSheets(clone.textures, rename);
        if (clone.layers)
          next.layers = clone.layers.map((layer) =>
            layer?.textures
              ? {
                  ...layer,
                  textures: renameCloneSheets(layer.textures, rename),
                }
              : layer,
          );
        return next;
      });
    for (const from of named.keys()) placed.add(from);
    batches.push({
      clones: batchClones,
      sheets: [...named].map(([from, texture]) => ({ from, texture })),
    });
  }
  return batches;
}

/* Сетки листов, что цепочка кладёт под именем пачки: как у исходного листа. */
export function chainClipSheets(compiled) {
  const clones = compiled?.clones || [];
  if (clones.length <= TREE_LEAVES_HELPER_BATCH) return [];
  const grid = new Map(
    (compiled.clipSheets || []).map((sheet) => [
      sheetKey(sheet.texture),
      sheet,
    ]),
  );
  return chainCoreBatches(clones).flatMap((batch) =>
    batch.sheets
      .filter(({ from, texture }) => sheetKey(texture) !== from)
      .flatMap(({ from, texture }) => {
        const sheet = grid.get(from);
        return sheet ? [{ ...sheet, texture }] : [];
      }),
  );
}

async function writePatch(actions, directory, sidecar) {
  const payload = path.join(directory, "payload");
  await fs.mkdir(payload, { recursive: true });
  const listed = [];
  for (const [index, item] of actions.entries()) {
    const tail = item.entry
      .split("/")
      .slice(-2)
      .join("_")
      .replace(/[^a-z0-9.]+/gi, "_");
    const file = `${String(index).padStart(3, "0")}_${tail}`;
    await fs.writeFile(path.join(payload, file), item.bytes, { flag: "wx" });
    listed.push({
      Type: item.action,
      TargetPath: `update:/${item.entry}`,
      SourcePath: `payload/${file}`,
      Size: item.bytes.length,
      Sha256: sha256(item.bytes),
      IsWholeReplaceNestedRpf: false,
    });
  }
  const manifest = {
    ReduxName: "Astral — листопад",
    ParsedAt: new Date().toISOString(),
    TotalPatchSize: listed.reduce((total, item) => total + item.Size, 0),
    Actions: listed,
  };
  await fs.writeFile(
    path.join(directory, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    { flag: "wx" },
  );
  await writeRecomposeSidecar(directory, sidecar);
}

/**
 * Собирает листопад работы: `input` — `{ gameRoot, keys?, project, crowns }`.
 * Ничего в игру не пишет. Возвращает:
 *  • `ytypFiles` — `{ ytyp, name, source }` для пакета деревьев (при
 *    `{ ytyps: false }` не собираются: пересборке из библиотеки пакет не нужен);
 *  • `patch` — папка патча update.rpf или `null`, если менять нечего;
 *  • `summary`, `files`, `restoresOnly`;
 *  • `work` — временная папка с `ytypFiles`; убрать — `disposeTreeLeaves`.
 */
export async function materializeTreeLeaves(
  input,
  context,
  stateDir,
  tools = {},
  { ytyps = true, cores = true, onProgress = null } = {},
) {
  const t = { ...defaultTools(), ...tools };
  /* `cores: false` — план: ядра частиц (минуты работы помощника) не собираются, патч о них только говорит (`planned`). `onProgress({ done, total })` — ход по вызовам помощника. */
  const chain = { run: cores !== false, planned: false, onProgress };
  const gameRoot = requireGameRoot(input);
  const project = boundedProject(input.project);
  const crowns = boundedCrowns(input.crowns || []);
  /* Запасной выключатель GTA 5 RP (`tree-rp-safe.js`): ядерные описания в пакет не идут. Пересборка из библиотеки подаёт значение из записки патча. */
  const rpSafe =
    typeof input.rpSafe === "boolean" ? input.rpSafe : treesRpSafe();
  const compiled = compileTreeLeaves(project, {
    crowns,
    maxClones: input.maxClones,
    skipCoreYtyp: rpSafe,
  });
  /* Включено где-нибудь: в общих настройках, у группы или у одного дерева. */
  const wanted =
    project.on ||
    [
      ...Object.values(project.groups || {}),
      ...Object.values(project.models || {}),
    ].some((part) => part.on === true);
  if (wanted && !compiled)
    throw new Error(
      whyNothing(
        crowns,
        rpSafe &&
          Boolean(
            compileTreeLeaves(project, {
              crowns,
              maxClones: input.maxClones,
            }),
          ),
      ),
    );
  const keys = await archiveKeys(input, stateDir, t);
  const io = { native: t.native, gameRoot, keys, context };
  const root = path.resolve(stateDir || os.tmpdir());
  const work = path.join(root, "tree-leaves-work", randomUUID());
  const out = path.join(work, "out");
  await fs.mkdir(out, { recursive: true });
  let patch = null;
  try {
    const described = ytyps
      ? await leafYtyps(compiled, {
          gameRoot,
          keys,
          tools: t,
          directory: path.join(out, "ytyp"),
        })
      : { files: [], missing: [], unreplaced: [], archetypes: 0 };
    if (compiled?.ytyps.length && ytyps && !described.files.length)
      throw new Error(
        "Выбранных деревьев нет в описаниях игры — листопад не к чему крепить.",
      );
    const stock = { replaced: [], foreign: [], missing: [] };
    const bases = {
      store: await openCoreBases(stateDir, gameRoot, BASE_FAMILY),
      pending: [],
    };
    const actions = await updateActions(io, t, compiled, {
      read: path.join(work, "read"),
      out,
      stock,
      bases,
      chain,
    });
    if (actions.length) {
      patch = path.join(root, "tree-leaves-patches", randomUUID());
      await writePatch(actions, patch, {
        kind: TREE_LEAVES_RECOMPOSE_KIND,
        project,
        crowns,
        rpSafe,
      });
    }
    return {
      gameRoot,
      project,
      patch,
      ytypFiles: described.files,
      files: actions.map(({ entry, action, bytes, restore }) => ({
        entry,
        action,
        size: bytes.length,
        restore,
      })),
      restoresOnly:
        actions.every((item) => item.restore) && !(chain.planned && compiled),
      /* План: ядра в патче будут, хотя здесь не собраны. */
      planned: chain.planned,
      /* Запомнить основу ядер: после того, как патч встал, пока `work` цел. */
      commitBases: async () => {
        if (bases.pending.length)
          await commitCoreBases(bases.store, bases.pending);
      },
      summary: {
        text: [
          describeTreeLeaves(project),
          stock.replaced.length ? "листопад игры заменён" : "",
        ]
          .filter(Boolean)
          .join(" · "),
        stockReplaced: stock.replaced,
        stockForeign: [...stock.foreign, ...stock.missing],
        trees: described.archetypes,
        missing: described.missing,
        unreplaced: described.unreplaced,
        stockOwn: compiled?.stockOwn || [],
        stockGame: compiled?.stockGame || [],
        skippedStock: compiled?.skippedStock || [],
        skippedOverride: compiled?.skippedOverride || [],
        /* Запасной выключатель GTA 5 RP: деревья, чьё ядерное описание не правилось (`tree-rp-safe.js`). */
        skippedRpCore: compiled?.skippedRpCore || [],
        rpSafe,
        skippedLimit: compiled?.skippedLimit || [],
        form: compiled?.form || null,
      },
      work,
    };
  } catch (error) {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
    if (patch)
      await fs.rm(patch, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

/** Убрать временное; вставший патч оставляют — по нему работа ставится обратно. */
export async function disposeTreeLeaves(result, { keepPatch = false } = {}) {
  if (!result) return;
  await fs.rm(result.work, { recursive: true, force: true }).catch(() => {});
  if (result.patch && !keepPatch)
    await fs.rm(result.patch, { recursive: true, force: true }).catch(() => {});
}

registerPatchRecomposer(
  TREE_LEAVES_RECOMPOSE_KIND,
  async ({ sidecar, gameRoot, stateDir, context, tools }) => {
    const result = await materializeTreeLeaves(
      {
        gameRoot,
        project: sidecar.project,
        crowns: sidecar.crowns,
        /* Как стояло при установке, а не по окружению сегодняшнего дня; в старых записках поля нет — было «нет». */
        rpSafe: sidecar.rpSafe === true,
      },
      context,
      stateDir,
      tools,
      { ytyps: false },
    );
    /* Запись памяти безвредна, даже если библиотека этот патч не поставит:
       это только «такой файл собран из такой основы». */
    await result.commitBases().catch(() => {});
    await fs.rm(result.work, { recursive: true, force: true }).catch(() => {});
    return result.patch ? { patch: result.patch } : null;
  },
);
