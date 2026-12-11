/*
 * «Несколько своих вещей на одной вещи игры» (задача владельца 10.12.2026): установка склейки. За выключателем V1
 * (`workshop-v1-flag.js`): с 1.0.32 идёт во все каналы вместе с V1 (слово владельца 11.12.2026).
 *
 * Человек ставит на одну вещь игры («цепочка с балаклавой») сразу несколько своих — кобуру, рожки, дракончика.
 * Игра рисует вещь педа одним drawable с одним листом цвета на расцветку, поэтому:
 *   1. детали открываются: вещь каталога — её пакет (`openClothingPackage`, подпись), модель и лист выбранной
 *      расцветки; своя модель — .glb (разбор в потоке) и её картинка или цвета;
 *   2. деталь «по весам» без весов получает веса тела игры (`skin-from-body`, как у любой заменёнки); аксессуар
 *      головы и своя модель — на кости;
 *   3. общий лист цвета, нормалей и блеска — клетка на деталь (`clothing-combo-atlas.js`, в потоке);
 *   4. хост склеивает модели в одну (`combine-ped-drawable`): развёртка каждой детали — в её клетку, кости —
 *      по скелету пола цели из игры игрока, положение — матрицей детали; открывает результат заново и сверяет;
 *   5. дальше — путь замены вещью каталога без изменений: пакет на вещь игры (`buildForTarget`: маршрут, доп.
 *      модели, пары цветов) и установка (`installClothingReplacePackages`). Снятие — как у любой заменёнки:
 *      слот установки возвращает файлы игры байт в байт.
 *
 * Части тела не пропадают (главное правило одежды, владелец 10.12.2026): каждая вещь-одежда склейки проходит ту же
 * проверку места, что и заменёнка на эту вещь (`incompatibility` с `cross`): на место тела (торс, руки, голова)
 * встанет только вещь того же места, и её покрытие тела переезжает целиком — склейка только добавляет геометрию.
 *
 * Пределы первой ступени: цель — одежда (не аксессуар игры); у деталей одна расцветка (лист склейки ставится на все
 * цвета вещи игры); аксессуары — только головы; детализации ниже высокой у склейки нет.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { poseSkeleton } from "@modovik/rage-drawable/pose";
import { incompatibility } from "@modovik/clothing/targets";
import {
  COMBO_LIMITS,
  comboAtlasLayout,
  comboBone,
  comboPartMatrix,
  comboRecord,
  comboTargetKey,
  comboUvShift,
  normalizeComboParts,
} from "@modovik/clothing/combo";
import { readPedSkeleton } from "./animations/ped-skeleton.js";
import { heavyWork } from "./heavy-work.js";
import { atomicWrite } from "./ytd-bake.js";
import {
  buildForTarget,
  gameBodySkin,
  installClothingReplacePackages,
  normalizeClothingReplaceRequest,
  normalizeReplaceTarget,
  openClothingPackage,
} from "./clothing-replace.js";

const refusal = (code, message) => Object.assign(new Error(message), { code });
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/* Аксессуары головы: их вершины — в осях кости головы (`@modovik/clothing/model`). Часы и браслеты — пока нет. */
const HEAD_PROPS = new Set(["p_head", "p_eyes", "p_ears", "p_mouth"]);
const COMBO_FILE = "combo.json";
const MAX_GLB_BYTES = 32 * 1024 * 1024;
const MAX_GLB_VERTICES = 65535;
const MAX_GLB_TRIANGLES = 100000;
/* Лист цвета своей модели: картинка — не больше клетки склейки. */
const GLB_IMAGE_SIDE = COMBO_LIMITS.maxCell;
/* Цвета своей модели без картинки: клетки 16×16 в листе 64×64 — до 16 цветов, середина клетки чистая и после выборки. */
const PALETTE_SIDE = 64;
const PALETTE_CELL = 16;
/* Цвет материала у читателя .glb — доли 0…1 (`@modovik/gun-studio/glb-read`, `baseColorFactor`), в лист идут байты.
   Заход 11.12 04:14: доли делились на 255 ещё раз — своя модель в игре была чёрной. */
const unit = (value) => Math.min(1, Math.max(0, Number(value ?? 1) || 0));
const GLB_DEFAULT_COLOUR = Object.freeze([200 / 255, 200 / 255, 200 / 255, 1]);
const colourBytes = (colour) =>
  (colour || GLB_DEFAULT_COLOUR).map((value) => Math.round(unit(value) * 255));

/** Id склейки — по вещи игры: новая склейка на ту же вещь сменяет прежнюю без вопроса (`sameWorkIds`). */
export const comboModId = (target) =>
  `combo-${sha256(Buffer.from(comboTargetKey(target))).slice(0, 20)}`;

/** Запрос окна → проверенный запрос склейки. */
export function normalizeClothingComboRequest(input) {
  let parts;
  try {
    parts = normalizeComboParts(input?.parts);
  } catch (error) {
    throw refusal(error.code || "CLOTHING_COMBO_PARTS", error.message);
  }
  const target = normalizeReplaceTarget(input?.target || {});
  if (target.colour || Array.isArray(target.drawables))
    throw refusal(
      "CLOTHING_COMBO_TARGET",
      "Несколько вещей ставятся на вещь игры целиком, а не на один её цвет.",
    );
  if (target.prop)
    throw refusal(
      "CLOTHING_COMBO_TARGET",
      "Несколько вещей ставятся на одежду: аксессуар игры (шапка, очки, часы) держит одну вещь.",
    );
  const name =
    String(input?.name || "").slice(0, 120) ||
    parts
      .map((part) => part.name)
      .filter(Boolean)
      .join(" + ")
      .slice(0, 120);
  return {
    id: comboModId(target),
    target,
    parts,
    name: name || target.name || "combo",
  };
}

const copyOf = (bytes) => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
};

const labelOf = (part, index) =>
  part.name ? `«${part.name}»` : `Деталь ${index + 1}`;

/* Вещь каталога: пакет, модель, лист расцветки; проверка места и пола; веса тела, если их нет. */
async function loadCatalogPart(part, index, request, stateDir, deps) {
  const target = request.target;
  const opened = await (deps.openPackage || openClothingPackage)(
    { manifest: part.manifest, baseUrl: part.baseUrl, forms: null },
    stateDir,
    deps,
  );
  const described = opened.described;
  const label = labelOf(part, index);
  let reason = null;
  if (described.prop) {
    if (described.gender && described.gender !== target.gender)
      reason = incompatibility(
        { gender: described.gender, component: target.component, prop: false },
        target,
        { cross: true },
      );
    else if (!HEAD_PROPS.has(described.component))
      reason =
        "это аксессуар руки — на вещь игры склейкой его пока не повесить (только аксессуары головы).";
  } else {
    reason = incompatibility(
      { gender: described.gender, component: described.component, prop: false },
      target,
      { cross: true },
    );
  }
  if (reason)
    throw refusal("CLOTHING_COMBO_INCOMPATIBLE", `${label}: ${reason}`);
  const chosen = described.textures.get(part.variant);
  if (!chosen)
    throw refusal(
      "CLOTHING_COMBO_VARIANT",
      `${label}: у вещи нет расцветки «${part.variant.toUpperCase()}».`,
    );
  let model = Buffer.from(await opened.read(described.model));
  const colour = Buffer.from(await opened.read(chosen.file));
  /* Аксессуар — жёсткий: всегда на кости (по умолчанию — голова). */
  const mode = described.prop ? "bone" : part.mode;
  const bone = described.prop ? part.bone || "head" : part.bone;
  if (mode === "skin") {
    const skin =
      deps.skinModel === undefined ? gameBodySkin(stateDir) : deps.skinModel;
    const name = `${described.component}_${String(described.drawable).padStart(3, "0")}_${described.modelSuffix || "u"}.ydd`;
    if (skin)
      model = Buffer.from(
        await skin({ name, bytes: model, target, gameRoot: request.gameRoot }),
      );
  }
  const info = await (deps.run || heavyWork.run)("combo-part", {
    bytes: copyOf(model),
    colour: copyOf(colour),
  });
  if (!info.uvShift)
    throw refusal(
      "CLOTHING_COMBO_UV",
      `${label}: лист вещи повторяется по развёртке — в общий лист он не ложится.`,
    );
  if (info.palette)
    throw refusal(
      "CLOTHING_COMBO_PALETTE",
      `${label}: цвет вещи берётся из палитры — в общий лист она пока не ложится.`,
    );
  if (!info.colour)
    throw refusal(
      "CLOTHING_COMBO_TEXTURE",
      `${label}: в листе расцветки нет картинки.`,
    );
  return {
    part: { ...part, mode, bone },
    kind: "model",
    label,
    prop: described.prop ? described.component : null,
    model,
    colour,
    info,
    size: { width: info.colour.width, height: info.colour.height },
  };
}

/** Оси кадра (glTF) → оси модели игры (RAGE): (x, −z, y). */
function toRageAxes(values) {
  const out = new Float32Array(values.length);
  for (let index = 0; index + 2 < values.length; index += 3) {
    out[index] = values[index];
    out[index + 1] = -values[index + 2];
    out[index + 2] = values[index + 1];
  }
  return out;
}

/* Нормали по треугольникам — у сетки .glb без своих нормалей. */
function faceNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let at = 0; at + 2 < indices.length; at += 3) {
    const [a, b, c] = [
      indices[at] * 3,
      indices[at + 1] * 3,
      indices[at + 2] * 3,
    ];
    const e1 = [
      positions[b] - positions[a],
      positions[b + 1] - positions[a + 1],
      positions[b + 2] - positions[a + 2],
    ];
    const e2 = [
      positions[c] - positions[a],
      positions[c + 1] - positions[a + 1],
      positions[c + 2] - positions[a + 2],
    ];
    const n = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    for (const vertex of [a, b, c])
      for (let axis = 0; axis < 3; axis += 1) normals[vertex + axis] += n[axis];
  }
  for (let at = 0; at < normals.length; at += 3) {
    const length =
      Math.hypot(normals[at], normals[at + 1], normals[at + 2]) || 1;
    for (let axis = 0; axis < 3; axis += 1) normals[at + axis] /= length;
  }
  return normals;
}

/*
 * Своя модель (.glb): все сетки — в одну, оси игры; лист цвета — её единственная картинка (умноженная на цвет
 * материала, как в glTF) или цвета материалов клетками. Две картинки, или картинка вместе с сетками «только
 * цветом» — пока отказ: в одну клетку они не ложатся.
 */
async function loadGlbPart(part, index, deps) {
  const label = labelOf(part, index);
  const stat = await fs.stat(part.file).catch(() => null);
  if (!stat?.isFile() || stat.size > MAX_GLB_BYTES)
    throw refusal(
      "CLOTHING_COMBO_GLB",
      `${label}: файл .glb не найден или больше 32 МБ.`,
    );
  const bytes = await fs.readFile(part.file);
  let model;
  try {
    model = await (deps.run || heavyWork.run)("glb-read", {
      bytes: copyOf(bytes),
      maxTriangles: MAX_GLB_TRIANGLES,
    });
  } catch (error) {
    throw refusal(
      "CLOTHING_COMBO_GLB",
      `${label}: модель не прочитать. ${error?.message || ""}`.trim(),
    );
  }
  const meshes = model.meshes || [];
  const materialOf = (mesh) =>
    model.materials?.[mesh.material] || {
      colour: GLB_DEFAULT_COLOUR,
      image: null,
    };
  const images = new Set(
    meshes
      .map((mesh) => materialOf(mesh).image)
      .filter((image) => image !== null && image !== undefined),
  );
  if (images.size > 1)
    throw refusal(
      "CLOTHING_COMBO_GLB",
      `${label}: у модели несколько картинок — склейка пока берёт модель с одной картинкой или с цветами.`,
    );
  const textured = images.size === 1;
  if (
    textured &&
    meshes.some(
      (mesh) =>
        materialOf(mesh).image === null ||
        materialOf(mesh).image === undefined ||
        !mesh.uvs,
    )
  )
    throw refusal(
      "CLOTHING_COMBO_GLB",
      `${label}: у модели часть сеток с картинкой, часть только цветом — сохраните её с одной картинкой на всё.`,
    );
  const vertexCount = meshes.reduce(
    (sum, mesh) => sum + mesh.positions.length / 3,
    0,
  );
  if (!vertexCount || vertexCount > MAX_GLB_VERTICES)
    throw refusal(
      "CLOTHING_COMBO_GLB",
      `${label}: у модели ${vertexCount} вершин — нужно от 3 до ${MAX_GLB_VERTICES}.`,
    );
  const colours = [];
  const colourIndex = (colour) => {
    const key = colour.join(",");
    let at = colours.findIndex((item) => item.join(",") === key);
    if (at < 0) {
      if (colours.length >= (PALETTE_SIDE / PALETTE_CELL) ** 2)
        throw refusal(
          "CLOTHING_COMBO_GLB",
          `${label}: у модели больше 16 цветов без картинки.`,
        );
      at = colours.push(colour) - 1;
    }
    return at;
  };
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = [];
  let base = 0;
  for (const mesh of meshes) {
    const count = mesh.positions.length / 3;
    positions.set(toRageAxes(mesh.positions), base * 3);
    normals.set(
      toRageAxes(
        mesh.normals?.length === mesh.positions.length
          ? mesh.normals
          : faceNormals(mesh.positions, mesh.indices),
      ),
      base * 3,
    );
    if (textured) uvs.set(mesh.uvs, base * 2);
    else {
      const cell = colourIndex(colourBytes(materialOf(mesh).colour));
      const per = PALETTE_SIDE / PALETTE_CELL;
      const u = ((cell % per) * PALETTE_CELL + PALETTE_CELL / 2) / PALETTE_SIDE;
      const v =
        (Math.floor(cell / per) * PALETTE_CELL + PALETTE_CELL / 2) /
        PALETTE_SIDE;
      for (let vertex = 0; vertex < count; vertex += 1)
        uvs.set([u, v], (base + vertex) * 2);
    }
    for (const value of mesh.indices) indices.push(value + base);
    base += count;
  }
  const shift = comboUvShift(uvs);
  if (!shift)
    throw refusal(
      "CLOTHING_COMBO_UV",
      `${label}: картинка модели повторяется по развёртке — в общий лист она не ложится.`,
    );
  let image;
  if (textured) {
    const picture = model.images[[...images][0]];
    /* Множитель картинки — цвет материала в долях (`baseColorFactor`, по умолчанию белый). */
    const factor = (materialOf(meshes[0]).colour || [1, 1, 1, 1]).map(unit);
    try {
      const { default: sharp } = await import("sharp");
      const decoded = sharp(
        Buffer.from(
          picture.bytes.buffer,
          picture.bytes.byteOffset,
          picture.bytes.byteLength,
        ),
        { failOn: "error" },
      ).ensureAlpha();
      const meta = await decoded.metadata();
      const side = (value) => Math.min(GLB_IMAGE_SIDE, Math.max(4, value || 4));
      const { data, info } = await decoded
        .resize(side(meta.width), side(meta.height), { fit: "fill" })
        .raw()
        .toBuffer({ resolveWithObject: true });
      const rgba = new Uint8Array(
        data.buffer,
        data.byteOffset,
        data.byteLength,
      ).slice();
      for (let at = 0; at < rgba.length; at += 4)
        for (let channel = 0; channel < 4; channel += 1)
          rgba[at + channel] = Math.round(rgba[at + channel] * factor[channel]);
      image = { width: info.width, height: info.height, rgba };
    } catch (error) {
      throw refusal(
        "CLOTHING_COMBO_GLB",
        `${label}: картинку модели не прочитать. ${error?.message || ""}`.trim(),
      );
    }
  } else {
    const rgba = new Uint8Array(PALETTE_SIDE * PALETTE_SIDE * 4);
    const per = PALETTE_SIDE / PALETTE_CELL;
    for (let y = 0; y < PALETTE_SIDE; y += 1)
      for (let x = 0; x < PALETTE_SIDE; x += 1) {
        const cell =
          Math.floor(y / PALETTE_CELL) * per + Math.floor(x / PALETTE_CELL);
        rgba.set(
          colours[cell] || colours[0] || colourBytes(GLB_DEFAULT_COLOUR),
          (y * PALETTE_SIDE + x) * 4,
        );
      }
    image = { width: PALETTE_SIDE, height: PALETTE_SIDE, rgba };
  }
  return {
    part,
    kind: "mesh",
    label,
    prop: null,
    mesh: {
      positions: Array.from(positions),
      normals: Array.from(normals),
      uvs: Array.from(uvs),
      indices,
    },
    uvShift: shift,
    image,
    alpha:
      textured && image.rgba.some((value, at) => at % 4 === 3 && value < 250),
    size: { width: image.width, height: image.height },
  };
}

const translation = ([x, y, z]) => [
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  1,
  0,
  x,
  y,
  z,
  1,
];

/**
 * Собирает склейку в локальный пакет замены на вещь игры (без установки). Ответ — то же, что у `buildForTarget`, плюс
 * `combo` (отчёт хоста: детали, вершины, листы) и `request`.
 */
export async function buildClothingCombo(input, stateDir, deps = {}) {
  const request = normalizeClothingComboRequest(input);
  const target = request.target;
  const tools =
    deps.tools ||
    (await import("./clothing-models.js")).clothingArchiveTools(stateDir);
  const native = deps.native || tools.native;
  const run = deps.run || heavyWork.run;
  const work = path.join(
    stateDir,
    "clothing-replacements",
    "work",
    `combo-${randomUUID()}`,
  );
  await fs.mkdir(work, { recursive: true });
  try {
    const gameRoot = path.resolve(String(input?.gameRoot || ""));
    const loaded = [];
    for (const [index, part] of request.parts.entries())
      loaded.push(
        part.source === "glb"
          ? await loadGlbPart(part, index, { ...deps, run })
          : await loadCatalogPart(
              part,
              index,
              { ...request, gameRoot },
              stateDir,
              { ...deps, run },
            ),
      );

    /* Скелет пола цели из игры игрока: матрицы привязки и номера костей по тегам. */
    const skeleton = await (deps.readSkeleton || readPedSkeleton)(
      { gameRoot, gender: target.gender },
      tools,
      deps.context,
      work,
    );
    const { bind } = poseSkeleton(skeleton.bones);
    const tagIndex = new Map(
      skeleton.tags.map((tag, index) => [Number(tag), index]),
    );
    const boneIndex = (id, item) => {
      const bone = comboBone(id);
      const index = bone ? tagIndex.get(bone.tag) : undefined;
      if (index === undefined || index > 255)
        throw refusal(
          "CLOTHING_COMBO_BONE",
          `${item.label}: в скелете персонажа нет этой кости.`,
        );
      return index;
    };
    const pivotOf = (index) => [
      bind[index][12],
      bind[index][13],
      bind[index][14],
    ];

    /* Общие листы: клетка на деталь. */
    const layout = comboAtlasLayout(loaded.map((item) => item.size));
    const atlas = async (kind, sources) =>
      run("combo-atlas", { layout, kind, sources });
    const sheetOf = (item, names) =>
      item.kind === "model" && names[0]
        ? {
            kind: "ydd",
            bytes: copyOf(item.model),
            name: names[0],
            fallback: {
              kind: "ytd",
              bytes: copyOf(item.colour),
              name: names[0],
            },
          }
        : null;
    const diffuse = await atlas(
      "diffuse",
      loaded.map((item) =>
        item.kind === "model"
          ? {
              kind: "ytd",
              bytes: copyOf(item.colour),
              name: item.info.colour.name,
            }
          : {
              kind: "rgba",
              ...item.image,
              format: item.alpha ? "A8R8G8B8" : null,
            },
      ),
    );
    if (diffuse.found.some((found) => !found))
      throw refusal(
        "CLOTHING_COMBO_TEXTURE",
        `${loaded[diffuse.found.indexOf(false)].label}: лист расцветки не прочитать.`,
      );
    const wantsNormal = loaded.some(
      (item) => item.kind === "model" && item.info.normals.length,
    );
    const wantsSpec = loaded.some(
      (item) => item.kind === "model" && item.info.specs.length,
    );
    const normal = wantsNormal
      ? await atlas(
          "normal",
          loaded.map((item) => sheetOf(item, item.info?.normals || [])),
        )
      : null;
    const spec = wantsSpec
      ? await atlas(
          "spec",
          loaded.map((item) => sheetOf(item, item.info?.specs || [])),
        )
      : null;
    const anyFound = (sheet) => Boolean(sheet?.found.some(Boolean));
    const writeSheet = async (sheet, name) => {
      if (!anyFound(sheet)) return null;
      const file = path.join(work, `${name}.dds`);
      await fs.writeFile(file, sheet.dds);
      return {
        dds: file,
        width: sheet.width,
        height: sheet.height,
        levels: sheet.levels,
        format: sheet.format,
      };
    };
    const normalSheet = await writeSheet(normal, "normal");
    const specSheet = await writeSheet(spec, "spec");

    /* Запрос хоста. */
    const firstModel = loaded.findIndex((item) => item.kind === "model");
    const parts = [];
    for (const [index, item] of loaded.entries()) {
      const bone =
        item.part.mode === "bone" ? boneIndex(item.part.bone, item) : null;
      const pivot = bone === null ? [0, 0, 0] : pivotOf(bone);
      /* Аксессуар головы: вершины в осях своей кости (если модель не на кости сама); своя модель — началом на кость. */
      const propBase =
        item.prop && !(item.info.rigidBones || []).some((value) => value > 0)
          ? bind[boneIndex("head", item)]
          : null;
      const base = item.kind === "mesh" ? translation(pivot) : propBase;
      const entry = {
        mode: item.part.mode,
        ...(bone === null ? {} : { bone }),
        matrix: comboPartMatrix(item.part, { pivot, base }),
        uvShift: item.kind === "mesh" ? item.uvShift : item.info.uvShift,
        cell: layout.cells[index].uv,
        normal:
          Boolean(normalSheet) &&
          (item.kind === "mesh" || Boolean(normal?.found[index])),
        spec:
          Boolean(specSheet) &&
          (item.kind === "mesh" || Boolean(spec?.found[index])),
      };
      if (item.kind === "model") {
        const file = path.join(work, `part-${index}.ydd`);
        await fs.writeFile(file, item.model);
        parts.push({ ...entry, model: file });
      } else parts.push({ ...entry, mesh: item.mesh, shaderFrom: firstModel });
    }
    const requestFile = path.join(work, "combine.json");
    const combined = path.join(work, "combined.ydd");
    await fs.writeFile(
      requestFile,
      JSON.stringify({
        format: "astral.combine-ped-drawable",
        version: 1,
        bind: bind.map((matrix) =>
          Array.from(matrix, (value) => (Math.abs(value) < 1e-9 ? 0 : value)),
        ),
        parts,
        ...(normalSheet ? { normal: normalSheet } : {}),
        ...(specSheet ? { spec: specSheet } : {}),
      }),
    );
    const answer = await native(
      "combine-ped-drawable",
      { input: requestFile, output: combined },
      deps.context,
    );
    const modelBytes = await fs.readFile(combined);

    /* Лист цвета склейки — словарь расцветки; свойства листа — как у листа первой вещи каталога. */
    const diffuseFile = path.join(work, "diffuse.dds");
    await fs.writeFile(diffuseFile, diffuse.dds);
    const ytdDir = path.join(work, "ytd");
    const first = loaded[firstModel];
    const firstColour = path.join(work, "first-colour.ytd");
    await fs.writeFile(firstColour, first.colour);
    const packFile = path.join(work, "pack.json");
    await fs.writeFile(
      packFile,
      JSON.stringify({
        format: "astral.pack-textures",
        version: 1,
        dictionaries: [
          {
            name: "combo_diff",
            textures: [
              {
                name: "astral_combo_d",
                dds: diffuseFile,
                source: firstColour,
                from: first.info.colour.name,
              },
            ],
          },
        ],
      }),
    );
    await native(
      "pack-textures",
      { input: packFile, output: ytdDir },
      deps.context,
    );
    const ytdBytes = await fs.readFile(path.join(ytdDir, "combo_diff.ytd"));

    /* Дальше — путь замены вещью каталога: склейка — пакет с одной моделью и одной расцветкой «a». */
    const files = new Map([
      ["combo/model.ydd", modelBytes],
      ["combo/diff_a.ytd", ytdBytes],
    ]);
    const described = {
      folder: target.folder,
      gender: target.gender,
      prop: false,
      component: target.component,
      drawable: target.drawable,
      modelSuffix: target.modelSuffix,
      model: { source: "combo/model.ydd" },
      alternates: new Map(),
      textures: new Map([
        ["a", { file: { source: "combo/diff_a.ytd" }, race: target.race }],
      ]),
    };
    const manifest = { id: request.id, version: "1.0.0" };
    const opened = {
      manifest,
      described,
      forms: null,
      describe: () => described,
      read: async (file) => files.get(file.source),
    };
    const replaceRequest = normalizeClothingReplaceRequest({
      manifest,
      target: input.target,
      variant: "a",
      name: request.name,
      server: input.server,
      replace: input.replace,
      gameRoot,
      targetId: input.targetId,
    });
    const built = await (deps.buildForTarget || buildForTarget)(
      opened,
      replaceRequest,
      stateDir,
      deps,
    );
    const record = {
      ...comboRecord(request.parts, target),
      name: request.name,
      sha256: { model: sha256(modelBytes), colour: sha256(ytdBytes) },
    };
    await atomicWrite(
      path.join(built.directory, COMBO_FILE),
      Buffer.from(JSON.stringify(record)),
    );
    return {
      ...built,
      request: replaceRequest,
      combo: {
        record,
        host: answer,
        atlas: {
          width: layout.width,
          height: layout.height,
          cell: layout.cell,
          format: diffuse.format,
        },
      },
    };
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

/* Имя склейки для строки «Заменено»: своё имя записи; у записи без имени — детали через « + », как имя по умолчанию. */
const comboNameOf = (record) =>
  String(
    record?.name ||
      (Array.isArray(record?.parts) ? record.parts : [])
        .map((part) => part?.name)
        .filter(Boolean)
        .join(" + "),
  ).slice(0, 120);

/*
 * Склейки этой вещи, что уже стоят (та же работа `combo-…` в `source.json`): id пакета → имя. Читается до установки:
 * «новый мод старше» снимает прежнюю той же установкой без вопроса, и окну надо назвать, что ушло (слово ведущей 11.12).
 */
async function previousCombos(stateDir, workId) {
  const root = path.join(stateDir, "clothing-replacements", "packages");
  const found = new Map();
  for (const suffix of await fs.readdir(root).catch(() => [])) {
    if (!/^[a-f0-9]{12}$/.test(suffix)) continue;
    try {
      const source = JSON.parse(
        await fs.readFile(path.join(root, suffix, "source.json"), "utf8"),
      );
      if (source?.sourceModId !== workId) continue;
      const record = JSON.parse(
        await fs.readFile(path.join(root, suffix, COMBO_FILE), "utf8"),
      );
      found.set(`local-clothing-replace-${suffix}`, comboNameOf(record));
    } catch {
      /* Пакет без записи склейки — имени нет. */
    }
  }
  return found;
}

/**
 * Склейка на вещь игры: сборка и установка тем же путём, что заменёнка. Прежняя склейка этой вещи снимается без вопроса;
 * `replacedNames` — её имя для строки «Заменено: …» в «Загрузках», `visibility` несёт то же кодом `combo-replaced` (info).
 */
export async function applyClothingCombo(input, stateDir, deps = {}) {
  const before = await previousCombos(
    stateDir,
    normalizeClothingComboRequest(input).id,
  );
  const built = await buildClothingCombo(input, stateDir, deps);
  const result = await (deps.install || installClothingReplacePackages)(
    [built],
    stateDir,
    deps,
    {
      replace: built.request.replace,
      origin: {
        source: "workshop",
        title: built.request.name,
        ...(built.request.server ? { server: built.request.server } : {}),
      },
    },
  );
  const replacedNames = [
    ...new Set(
      (result?.results || [result])
        .flatMap((item) => item?.replaced || [])
        .filter((modId) => modId !== built.manifest.id)
        .map((modId) => before.get(modId))
        .filter(Boolean),
    ),
  ];
  const visibility =
    replacedNames.length && result?.visibility
      ? {
          ...result.visibility,
          problems: [
            ...(result.visibility.problems || []),
            { level: "info", code: "combo-replaced", names: replacedNames },
          ],
        }
      : result?.visibility;
  return {
    ...result,
    ...(visibility ? { visibility } : {}),
    replacedNames,
    combo: built.combo,
  };
}
