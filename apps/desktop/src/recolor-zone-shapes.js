/*
 * Зоны со своей формой (задача 23 ТЗ 18.10.2026): ширина линии, высота стенки и неон; свечение вверх (06.12.2026).
 *
 * Если у вида форма не как у мода (`zonesShapeChanged`), его модели Astral строит заново из сеток мода под теми же
 * именами файлов (хост, `compile-sign-models`; тот же путь, что у зелёных зон при подготовке набора и у МСЛ-зон):
 *
 *   • сетка — `zoneShapeMesh` (`@modovik/climb-contract/recolor/zones`): лента нужной ширины и стенка нужной высоты;
 *     одна функция у кадра редактора и здесь — в игру уходит ровно то, что в кадре;
 *   • лист — свой у каждой зоны вида (у обвода — по листу на линию, имена мода `1` и `2`): ровный цвет — клетка 4×4
 *     с альфой зоны, эффект — полоса цветов с развёрткой по оси зоны (та же проекция, что у `restyle-drawable`);
 *   • шейдер — как у мода (`alpha.sps`) или светящийся (`emissive_alpha.sps` / `emissive.sps`), если у вида неон или у
 *     мода свечение уже есть (запретные: ×6): множитель свечения — у зоны (`zoneLook().emissive`);
 *   • рамки архетипов в типах (`.ytyp` набора) вырастают до новой сетки (`zone-bounds.js`): игра отсекает вещь по
 *     рамке архетипа. Карта не трогается.
 *
 * Свечение вверх (06.12.2026) — шторка над лентой (`zoneRiseMesh`) первым шейдером модели: `emissive_alpha.sps` с листом
 * «гаснет кверху» (`zoneRiseSheet`), множитель свечения — по яркости. Движение вверх — клип развёртки `<модель>_uv_0` в
 * словаре `<модель>_rise.ycd`: его собирает `compile-star-model` (клип зовётся именем модели, ключ — joaat(модель) + 1, то
 * есть первый шейдер); сама модель звезды из ответа не нужна. Архетипу — флаг 0x400 и словарь клипов (`zone-bounds.js`).
 * Вторым шейдером — дневной слой (07.12.2026): та же шторка в `alpha.sps` с нормалью вверх. Днём свечение шейдера в игре
 * почти не видно (стенд в сюжете 07.12: 0–0,4 % кадра против 5–17 % ночью), а этот слой освещает солнце.
 * Имя модели не из строчных латинских букв, цифр и «_» (`mcl_kt1_08_bld.model`) клипу не годится: там шторка без движения.
 *
 * Вид с формой как у мода и без свечения сюда не попадает: его файлы — автора (ровный цвет на месте, эффект —
 * `restyle-drawable`). Невидимые зоны (альфа 0) не пересобираются: им хватает прежней правки листа.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { encodeDds, fullMipLevels } from "@modovik/dds";
import { joaat, readDrawable } from "@modovik/rage-drawable";
import { inflateRawNode } from "@modovik/rpf7/node";
import { openResourceWith } from "@modovik/ypt/resource-core";
import { colourEffectProjection, colourEffectStrip } from "@modovik/climb-contract/recolor/colour-effects";
import {
  ZONES,
  ZONES_RISE_MOTION,
  ZONES_RISE_SHEET,
  ZONE_KINDS,
  zoneKindHasWidth,
  zoneLook,
  zoneRiseDayAlpha,
  zoneRiseLook,
  zoneRiseMesh,
  zoneRiseSheet,
  zoneRiseShifts,
  zoneShape,
  zoneShapeMesh,
  zonesRebuilt,
  normalizeZonesProject,
} from "@modovik/climb-contract/recolor/zones";
import { growArchetypeBounds } from "./zone-bounds.js";

/* Хост собирает до 80 моделей за запуск; индексы у игры 16-битные. */
const MODELS_PER_CALL = 80;
const MAX_VERTICES = 60000;
const LOD_DIST = 9998;
/* Полоса эффекта — четыре одинаковые строки (как у `restyle-drawable`): текстуры в одну строку игра не любит. */
const ROWS = 4;

/* Имя модели, годное клипу развёртки (`compile-star-model`): строчные латинские буквы, цифры, «_». */
const CLIP_MODEL_NAME = /^[a-z0-9][a-z0-9_]{0,56}$/;

/* Y-вверх `rage-drawable` → Z-вверх игры: (x, y, z) → (x, −z, y). */
const toGame = (x, y, z) => [x, -z, y];

/* Модель мода: сетки в осях игры с листом (`diffuse` материала). */
function modelMeshes(bytes) {
  const drawable = readDrawable(openResourceWith(new Uint8Array(bytes), inflateRawNode), { inflateRaw: inflateRawNode }).drawables[0];
  return drawable.meshes.map((mesh) => {
    const count = mesh.positions.length / 3;
    const positions = new Float32Array(count * 3);
    for (let vertex = 0; vertex < count; vertex += 1)
      positions.set(toGame(mesh.positions[vertex * 3], mesh.positions[vertex * 3 + 1], mesh.positions[vertex * 3 + 2]), vertex * 3);
    const texture = String(mesh.material?.textures?.diffuse || "").toLowerCase();
    return { positions, indices: Uint32Array.from(mesh.indices), texture };
  });
}

/* Нормали по треугольникам: сетка двусторонняя, шейдеру они почти не нужны, но игра их читает. */
function normalsOf(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let at = 0; at + 2 < indices.length; at += 3) {
    const [a, b, c] = [indices[at], indices[at + 1], indices[at + 2]];
    const ux = positions[b * 3] - positions[a * 3];
    const uy = positions[b * 3 + 1] - positions[a * 3 + 1];
    const uz = positions[b * 3 + 2] - positions[a * 3 + 2];
    const vx = positions[c * 3] - positions[a * 3];
    const vy = positions[c * 3 + 1] - positions[a * 3 + 1];
    const vz = positions[c * 3 + 2] - positions[a * 3 + 2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length;
    ny /= length;
    nz /= length;
    for (const index of [a, b, c]) normals.set([nx, ny, nz], index * 3);
  }
  return normals;
}

/* Сетка → части до 60 000 вершин (развёртка `uvs`, если есть, едет с вершинами). */
function splitMesh(mesh) {
  const count = mesh.positions.length / 3;
  if (count <= MAX_VERTICES) return [mesh];
  const parts = [];
  let remap = new Map();
  let positions = [];
  let uvs = [];
  let indices = [];
  const flush = () => {
    if (!indices.length) return;
    parts.push({ positions: new Float32Array(positions), indices: new Uint32Array(indices), ...(mesh.uvs ? { uvs: new Float32Array(uvs) } : {}) });
    remap = new Map();
    positions = [];
    uvs = [];
    indices = [];
  };
  for (let at = 0; at + 2 < mesh.indices.length; at += 3) {
    if (remap.size + 3 > MAX_VERTICES) flush();
    for (let corner = 0; corner < 3; corner += 1) {
      const index = mesh.indices[at + corner];
      if (!remap.has(index)) {
        remap.set(index, remap.size);
        positions.push(mesh.positions[index * 3], mesh.positions[index * 3 + 1], mesh.positions[index * 3 + 2]);
        if (mesh.uvs) uvs.push(mesh.uvs[index * 2], mesh.uvs[index * 2 + 1]);
      }
      indices.push(remap.get(index));
    }
  }
  flush();
  return parts;
}

const boundsOf = (list) => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const positions of list)
    for (let at = 0; at + 2 < positions.length; at += 3)
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], positions[at + axis]);
        max[axis] = Math.max(max[axis], positions[at + axis]);
      }
  return { min, max };
};

/* Нормаль дневного слоя шторки — вверх: солнце освещает его, как ленту на земле, с какой стороны ни стой. */
const UP = [0, 0, 1];

/* Сетка части → файл геометрии хоста: позиция, нормаль (своя у треугольника или общая `normal`), развёртка (`uvs` части или `uvOf(x, y, z)`). */
function geometryBytes(part, uvOf, normal = null) {
  const count = part.positions.length / 3;
  const normals = normal ? Float32Array.from({ length: count * 3 }, (_, at) => normal[at % 3]) : normalsOf(part.positions, part.indices);
  const data = new Float32Array(count * 8);
  for (let at = 0; at < count; at += 1) {
    const x = part.positions[at * 3];
    const y = part.positions[at * 3 + 1];
    const z = part.positions[at * 3 + 2];
    const [u, v] = part.uvs ? [part.uvs[at * 2], part.uvs[at * 2 + 1]] : uvOf(x, y, z);
    data.set([x, y, z, normals[at * 3], normals[at * 3 + 1], normals[at * 3 + 2], u, v], at * 8);
  }
  return Buffer.concat([Buffer.from(data.buffer), Buffer.from(part.indices.buffer, part.indices.byteOffset, part.indices.byteLength)]);
}

/*
 * Клип движения свечения: `compile-star-model` с клипом развёртки на модель-заглушку под именем модели зоны — из ответа
 * берётся только словарь клипов (`<словарь>.ycd`, клип `<модель>_uv_0`).
 */
async function riseClip(name, clipName, { compile, write, staging, stub }) {
  const request = await write(
    `${clipName}.json`,
    JSON.stringify({
      format: "astral.compile-star-model",
      version: 1,
      name,
      clipDictionary: clipName,
      texture: stub.file,
      textureSha256: stub.sha256,
      width: 4,
      height: 4,
      lodDist: 100,
      shader: "default",
      mesh: { positions: [0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1], uvs: [0, 0, 1, 0, 0, 1], parts: [0, 0, 0], indices: [0, 1, 2] },
      uvAnimation: { duration: ZONES_RISE_MOTION.duration, shifts: zoneRiseShifts() },
    }),
  );
  const output = path.join(staging, `clip-${clipName}`);
  await compile("compile-star-model", { input: request, output });
  const bytes = await fs.readFile(path.join(output, `${clipName}.ycd`)).catch(() => null);
  if (!bytes?.length) throw new Error(`Сборка свечения зоны ${name} не дала клипа движения.`);
  return bytes;
}

/**
 * Файлы зон видов с новой формой или свечением вверх: `{ files: Map(имя файла → байты), types: Map(имя типов → байты),
 * clips: Map(имя словаря клипов → байты), report }`. `resources` — файлы набора (`Map`), `compile(команда, вход)` — вызов
 * хоста. Вид с формой как у мода и без свечения — пусто.
 */
export async function shapeZoneFiles(input, resources, { compile = null, stateDir = "" } = {}) {
  const project = normalizeZonesProject(input);
  const kinds = ZONE_KINDS.filter((kind) => zonesRebuilt(project, kind));
  const out = {
    files: new Map(),
    types: new Map(),
    clips: new Map(),
    report: { kinds, models: 0, vertices: 0, grownArchetypes: 0, risen: 0, clips: 0 },
  };
  if (!kinds.length) return out;

  /* Модели видов: файл → зоны (у обвода — две линии в одном файле). */
  const models = new Map();
  for (const zone of ZONES.filter((item) => kinds.includes(item.kind))) {
    if (zoneLook(project, zone).alpha === 0) continue;
    for (const target of zone.targets) {
      const entry = models.get(target.file) || { file: target.file, zones: [] };
      entry.zones.push({ zone, target });
      models.set(target.file, entry);
    }
  }
  if (!models.size) return out;
  if (typeof compile !== "function") throw new Error("Сборщик моделей не подключён — обновите Astral.");

  const staging = path.join(stateDir, "recolor", "zones", "shape", randomUUID());
  await fs.mkdir(staging, { recursive: true });
  try {
    let fileCount = 0;
    const write = async (name, bytes) => {
      const file = path.join(staging, name);
      await fs.writeFile(file, bytes, { flag: "wx" });
      return file;
    };
    const requests = [];
    const wanted = new Map();
    const clipJobs = [];
    const addGeometry = async (geometries, shaped, slot, mesh, uvOf, normal = null) => {
      for (const part of splitMesh(mesh)) {
        const count = part.positions.length / 3;
        geometries.push({ shader: slot, data: await write(`${(fileCount += 1)}-geometry.bin`, geometryBytes(part, uvOf, normal)), vertexCount: count, indexCount: part.indices.length });
        shaped.push(part.positions);
        out.report.vertices += count;
      }
    };
    for (const model of models.values()) {
      const source = resources.get(model.file);
      if (!source) throw new Error(`В наборе нет файла ${model.file}.`);
      const meshes = modelMeshes(source);
      const ownMeshes = (target) => meshes.filter((mesh) => mesh.texture === String(target.texture).toLowerCase());
      const shaders = [];
      const textures = [];
      const geometries = [];
      const shaped = [];
      /* Имя для хоста — строчные буквы, цифры и «_»; у зоны `mcl_kt1_08_bld.model` в имени точка, файл же кладётся под своим именем. */
      const name = model.file.replace(/\.ydr$/i, "");
      const compileName = name.toLowerCase().replace(/[^a-z0-9_+]/g, "_");
      /* Свечение вверх — первый шейдер модели (клип развёртки `<модель>_uv_0` движет именно его): облик — у первой зоны со свечением. */
      const risen = model.zones.filter(({ zone }) => zoneRiseLook(project, zone));
      const rise = risen.length ? zoneRiseLook(project, risen[0].zone) : null;
      let clipName = null;
      if (rise) {
        const sheet = zoneRiseSheet(rise);
        const riseTexture = `${String(risen[0].target.texture).toLowerCase()}_rise`;
        const dds = encodeDds({ width: sheet.width, height: sheet.height, format: "DXT5", mipLevels: fullMipLevels(sheet.width, sheet.height), rgba: sheet.rgba });
        shaders.push({ name: "emissive", file: "emissive_alpha.sps", texture: riseTexture, emissive: rise.emissive });
        textures.push({ name: riseTexture, dds: await write(`${(fileCount += 1)}-rise.dds`, dds) });
        /* Дневной слой (07.12.2026): днём свечение шейдера гасит экспозиция игры — та же шторка без свечения
           (`alpha.sps`, лист «гаснет кверху» без полос), её освещает солнце; ночью она тёмная, светит первый слой.
           В модели — раньше светящегося: ночью свет ложится поверх неё. */
        const day = zoneRiseSheet({ ...rise, alpha: zoneRiseDayAlpha(rise.alpha), motion: false });
        const dayTexture = `${riseTexture}_day`;
        shaders.push({ name: "default", file: "alpha.sps", texture: dayTexture });
        textures.push({
          name: dayTexture,
          dds: await write(
            `${(fileCount += 1)}-rise-day.dds`,
            encodeDds({ width: day.width, height: day.height, format: "DXT5", mipLevels: fullMipLevels(day.width, day.height), rgba: day.rgba }),
          ),
        });
        for (const { zone, target } of risen) {
          const shape = zoneShape(project, zone.kind);
          for (const mesh of ownMeshes(target)) {
            const curtain = zoneRiseMesh(mesh, {
              width: zoneKindHasWidth(zone.kind) ? shape.width : null,
              height: rise.height,
              sheetWidth: ZONES_RISE_SHEET.width,
              repeats: ZONES_RISE_SHEET.repeats,
            });
            if (!curtain.indices.length) continue;
            await addGeometry(geometries, shaped, 1, curtain, null, UP);
            await addGeometry(geometries, shaped, 0, curtain, null);
          }
        }
        out.report.risen += 1;
        if (rise.motion && CLIP_MODEL_NAME.test(name)) {
          clipName = `${name}_rise`;
          clipJobs.push({ name, clipName });
        }
      }
      for (const { zone, target } of model.zones) {
        const slot = shaders.length;
        const look = zoneLook(project, zone);
        const shape = zoneShape(project, zone.kind);
        const own = ownMeshes(target);
        if (!own.length) throw new Error(`В модели ${model.file} нет сетки с листом ${target.texture}.`);
        /* Лист зоны: клетка 4×4 с альфой или полоса эффекта; имя листа — как у мода. */
        let ddsFile;
        let uAt = () => 0.5;
        if (look.effect.mode === "solid") {
          const rgba = new Uint8ClampedArray(4 * 4 * 4);
          for (let at = 0; at < rgba.length; at += 4) rgba.set([look.rgb[0], look.rgb[1], look.rgb[2], look.alpha], at);
          ddsFile = await write(`${(fileCount += 1)}-flat.dds`, encodeDds({ width: 4, height: 4, format: "DXT5", mipLevels: fullMipLevels(4, 4), rgba }));
        } else {
          const strip = colourEffectStrip(look.effect, 64);
          for (let at = 3; at < strip.length; at += 4) strip[at] = look.alpha;
          const width = strip.length / 4;
          const rgba = new Uint8ClampedArray(width * ROWS * 4);
          for (let row = 0; row < ROWS; row += 1) rgba.set(strip, row * width * 4);
          ddsFile = await write(`${(fileCount += 1)}-strip.dds`, encodeDds({ width, height: ROWS, format: "DXT5", mipLevels: fullMipLevels(width, ROWS), rgba }));
          /* Развёртка по оси зоны: та же проекция, что у `restyle-drawable` (у второй половины обвода начало сдвинуто). */
          const projection = colourEffectProjection(look.effect, zone.frame);
          const origin = target.origin || [0, 0, 0];
          const shift = origin[0] * projection.axis[0] + origin[1] * projection.axis[1] + origin[2] * projection.axis[2];
          uAt = (x, y, z) => (x * projection.axis[0] + y * projection.axis[1] + z * projection.axis[2] - (projection.offset - shift)) * projection.scale;
        }
        const glowing = look.emissive > 0;
        shaders.push(
          glowing
            ? { name: "emissive", file: look.alpha < 255 ? "emissive_alpha.sps" : "emissive.sps", texture: String(target.texture), emissive: look.emissive }
            : { name: "default", file: "alpha.sps", texture: String(target.texture) },
        );
        textures.push({ name: String(target.texture), dds: ddsFile });
        for (const mesh of own) {
          const shapedMesh = zoneShapeMesh(mesh, { width: zoneKindHasWidth(zone.kind) ? shape.width : null, height: shape.height });
          await addGeometry(geometries, shaped, slot, shapedMesh, (x, y, z) => [uAt(x, y, z), 0.5]);
        }
      }
      requests.push({ name: compileName, file: model.file, kind: "ydr", drawables: [{ lodDist: LOD_DIST, shaders, textures, geometries }] });
      wanted.set(joaat(name), { ...boundsOf(shaped), ...(clipName ? { clipDictionary: joaat(clipName) } : {}) });
    }

    for (let at = 0; at < requests.length; at += MODELS_PER_CALL) {
      const batch = requests.slice(at, at + MODELS_PER_CALL);
      const request = await write(
        `models-${at}.json`,
        JSON.stringify({ format: "astral.compile-sign-models", version: 1, models: batch.map(({ file: _file, ...model }) => model) }),
      );
      const output = path.join(staging, `models-${at}`);
      await compile("compile-sign-models", { input: request, output });
      for (const model of batch) {
        const bytes = await fs.readFile(path.join(output, `${model.name}.ydr`)).catch(() => null);
        if (!bytes?.length) throw new Error(`Сборка зоны ${model.file} не дала модели.`);
        out.files.set(model.file, bytes);
      }
    }
    out.report.models = out.files.size;

    /* Клипы движения свечения: заглушка-лист один на все запросы. */
    if (clipJobs.length) {
      const stubDds = encodeDds({ width: 4, height: 4, format: "DXT5", mipLevels: fullMipLevels(4, 4), rgba: new Uint8ClampedArray(64).fill(255) });
      const stub = { file: await write("rise-stub.dds", stubDds), sha256: `sha256:${createHash("sha256").update(stubDds).digest("hex")}` };
      for (const job of clipJobs) out.clips.set(`${job.clipName}.ycd`, await riseClip(job.name, job.clipName, { compile, write, staging, stub }));
      out.report.clips = out.clips.size;
    }

    /* Рамки архетипов — до новой сетки, а у моделей с клипом движения — флаг 0x400 и словарь клипов: во всех типах набора, где они есть. */
    for (const [name, bytes] of resources) {
      if (!name.toLowerCase().endsWith(".ytyp")) continue;
      const { bytes: grown, grown: count, changed } = growArchetypeBounds(bytes, wanted);
      if (!changed) continue;
      out.types.set(name, grown);
      out.report.grownArchetypes += count;
    }
    return out;
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}
