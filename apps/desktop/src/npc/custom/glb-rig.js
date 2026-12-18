/*
 * Чтение чужой модели `.glb` вместе со скелетом — для «Своей модели» NPC (14.12.2026).
 *
 * Читатель оружия (`@modovik/gun-studio/glb-read`) кости и веса не знает: модель стоит «как сохранили». Здесь то же чтение с теми же
 * пределами против чужого файла (границы доверия: пределы считаются по ОБЪЯВЛЕННОМУ в файле, до выделения памяти), плюс:
 *   • узлы-кости и скин: `skins[].joints`, `inverseBindMatrices`, `JOINTS_0/1`, `WEIGHTS_0/1` вершин;
 *   • положение, которое человек видит в окне просмотра: вершины скинованной сетки считаются через матрицы суставов в позе узлов
 *     (`Σ вес · мировая(сустав) · обратная привязки(сустав)`), у обычной сетки — через матрицу узла. Поза узлов и есть «поза модели»:
 *     по ней же берётся положение суставов, так что сетка и скелет всегда согласованы;
 *   • картинки: цвет, нормали (если есть) — байтами как в файле; рассматривает их `textures.js`, в потоке разбора.
 *
 * Только `.glb` и только внутри: внешние файлы (`uri` не `data:`), `.gltf` с файлами рядом, Draco и meshopt — отказ с понятным словом (разжать
 * их нечем, и пакет декодера в поставку не входит). Чистая арифметика на типизированных массивах: работает в потоке, окно и главный процесс
 * её не гоняют.
 */

import {
  GLB_MAX_NODE_VISITS,
  compose,
  glbRefusal,
  multiply,
  readAccessor,
  splitGlb,
} from "@modovik/gun-studio/glb-read";
import { NPC_MODEL_LIMITS } from "./limits.js";

const IDENTITY = Object.freeze([
  1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
]);

const nodeMatrix = (node) =>
  Array.isArray(node.matrix) && node.matrix.length === 16
    ? node.matrix.map(Number)
    : compose(node.translation, node.rotation, node.scale);

const finiteMatrix = (m) => m.every((value) => Number.isFinite(value));

function base64Bytes(text) {
  const buffer = Buffer.from(text, "base64");
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

/* Картинка материала (байты как в файле). Внешний файл — отказ. */
function imageOf(json, bin, viewBytes, textureIndex) {
  const texture = json.textures?.[textureIndex];
  if (!texture) return null;
  const source = texture.source ?? texture.extensions?.EXT_texture_webp?.source;
  const image = json.images?.[source];
  if (!image) return null;
  if (image.bufferView !== undefined) {
    const bytes = viewBytes(image.bufferView);
    if (bytes.byteLength > NPC_MODEL_LIMITS.imageBytes)
      throw glbRefusal("GLB_LARGE", "Одна из картинок модели слишком большая.");
    return { index: source, mimeType: String(image.mimeType || ""), bytes };
  }
  const match = /^data:([^;,]*)[^,]*;base64,(.*)$/s.exec(
    String(image.uri || ""),
  );
  if (match) {
    const bytes = base64Bytes(match[2]);
    if (bytes.byteLength > NPC_MODEL_LIMITS.imageBytes)
      throw glbRefusal("GLB_LARGE", "Одна из картинок модели слишком большая.");
    return { index: source, mimeType: match[1], bytes };
  }
  throw glbRefusal(
    "GLB_EXTERNAL",
    "Картинка модели лежит отдельным файлом — сохрани модель одним .glb с картинками внутри.",
  );
}

/**
 * Модель с костями из байт `.glb`.
 *
 * `{ meshes, materials, images, rig, stats, warnings }`:
 *   meshes    — `[{ positions: Float32Array, normals|null, uvs|null, indices: Uint32Array, material, joints: Uint16Array|null, weights: Float32Array|null }]`;
 *               `joints` — номера в `rig.joints` (по четыре на вершину), `weights` — по четыре, сумма 1;
 *   rig       — `null` (скелета нет) или `{ joints: [{ node, name, parent, position: [x, y, z] }] }`; `parent` — ближайший предок-сустав или −1;
 *   materials — `[{ name, colour, image, normalImage, alpha, cutoff, doubleSided }]`, `image` — номер в `images`.
 */
export function readRiggedGlb(
  input,
  { maxTriangles = NPC_MODEL_LIMITS.inputTriangles } = {},
) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength > NPC_MODEL_LIMITS.fileBytes)
    throw glbRefusal(
      "GLB_LARGE",
      `Файл модели больше ${Math.round(NPC_MODEL_LIMITS.fileBytes / 1048576)} МБ — такую Astral не берёт.`,
    );
  const { json, bin } = splitGlb(bytes);
  if ((json.nodes?.length ?? 0) > NPC_MODEL_LIMITS.nodes)
    throw glbRefusal("GLB_FORMAT", "В модели слишком много узлов.");
  const warnings = [];
  const used = new Set(json.extensionsUsed || []);
  if (used.has("KHR_texture_transform")) warnings.push("texture-transform");
  if (json.animations?.length) warnings.push("animations-ignored");
  if (
    json.meshes?.some((mesh) =>
      mesh.primitives?.some((primitive) => primitive.targets?.length),
    )
  )
    warnings.push("morph-targets-ignored");

  const cache = new Map();
  const viewBytes = (index) => {
    const view = json.bufferViews?.[index];
    if (!view)
      throw glbRefusal(
        "GLB_FORMAT",
        "Модель ссылается на кусок буфера, которого нет.",
      );
    const buffer = json.buffers?.[view.buffer ?? 0];
    if (!buffer)
      throw glbRefusal(
        "GLB_FORMAT",
        "Модель ссылается на буфер, которого нет.",
      );
    if (buffer.uri !== undefined && !/^data:/.test(String(buffer.uri)))
      throw glbRefusal(
        "GLB_EXTERNAL",
        "Модель ссылается на внешний файл рядом с собой — сохрани её одним файлом .glb.",
      );
    const whole =
      buffer.uri === undefined
        ? bin
        : base64Bytes(String(buffer.uri).replace(/^data:[^,]*;base64,/, ""));
    if (!whole)
      throw glbRefusal(
        "GLB_FORMAT",
        "У модели нет двоичной части с геометрией.",
      );
    const start = Number(view.byteOffset || 0);
    const length = Number(view.byteLength || 0);
    if (
      ![start, length].every(
        (value) => Number.isInteger(value) && value >= 0,
      ) ||
      start + length > whole.byteLength
    )
      throw glbRefusal(
        "GLB_FORMAT",
        "Кусок буфера модели выходит за его край.",
      );
    return whole.subarray(start, start + length);
  };
  const accessor = (index, options) =>
    readAccessor(json, bin, index, cache, options);
  const declared = (index) => json.accessors?.[index]?.count >>> 0;
  const kind = (index) => json.accessors?.[index]?.type;

  /* --------------------------- узлы: мировые матрицы позы --------------------------- */
  const nodes = json.nodes || [];
  const parentOf = new Int32Array(nodes.length).fill(-1);
  nodes.forEach((node, index) => {
    for (const child of node.children || [])
      if (
        Number.isInteger(child) &&
        child >= 0 &&
        child < nodes.length &&
        parentOf[child] < 0 &&
        child !== index
      )
        parentOf[child] = index;
  });
  const world = new Array(nodes.length).fill(null);
  const worldOf = (index, depth = 0) => {
    if (world[index]) return world[index];
    if (depth > 256)
      throw glbRefusal("GLB_FORMAT", "Узлы модели вложены слишком глубоко.");
    const local = nodeMatrix(nodes[index]);
    if (!finiteMatrix(local))
      throw glbRefusal(
        "GLB_FORMAT",
        "У узла модели матрица не из конечных чисел.",
      );
    const parent = parentOf[index];
    world[index] =
      parent >= 0 ? multiply(worldOf(parent, depth + 1), local) : local;
    return world[index];
  };

  /* ------------------------------ материалы и картинки ------------------------------ */
  const materials = [];
  const images = [];
  const imageIndex = new Map();
  const materialIndex = new Map();
  const pushImage = (found) => {
    if (!found) return null;
    if (!imageIndex.has(found.index)) {
      if (images.length >= NPC_MODEL_LIMITS.images)
        throw glbRefusal("GLB_LARGE", "В модели слишком много картинок.");
      imageIndex.set(found.index, images.length);
      images.push({ mimeType: found.mimeType, bytes: found.bytes });
    }
    return imageIndex.get(found.index);
  };
  const materialFor = (index) => {
    const key = Number.isInteger(index) && json.materials?.[index] ? index : -1;
    if (materialIndex.has(key)) return materialIndex.get(key);
    const source = key >= 0 ? json.materials[key] : {};
    const pbr = source.pbrMetallicRoughness || {};
    const gloss = source.extensions?.KHR_materials_pbrSpecularGlossiness;
    const factor = Array.isArray(pbr.baseColorFactor)
      ? pbr.baseColorFactor
      : Array.isArray(gloss?.diffuseFactor)
        ? gloss.diffuseFactor
        : [1, 1, 1, 1];
    const colourTexture = pbr.baseColorTexture ?? gloss?.diffuseTexture;
    const alphaMode = String(source.alphaMode || "OPAQUE").toUpperCase();
    const entry = {
      name: String(
        source.name || (key >= 0 ? `material_${key}` : "default"),
      ).slice(0, 64),
      colour: [0, 1, 2, 3].map((k) =>
        Math.min(1, Math.max(0, Number(factor[k] ?? 1))),
      ),
      image: Number.isInteger(colourTexture?.index)
        ? pushImage(imageOf(json, bin, viewBytes, colourTexture.index))
        : null,
      uvSet: Number(colourTexture?.texCoord) || 0,
      normalImage: Number.isInteger(source.normalTexture?.index)
        ? pushImage(imageOf(json, bin, viewBytes, source.normalTexture.index))
        : null,
      alpha:
        alphaMode === "BLEND"
          ? "blend"
          : alphaMode === "MASK"
            ? "mask"
            : "opaque",
      cutoff: Number.isFinite(Number(source.alphaCutoff))
        ? Number(source.alphaCutoff)
        : 0.5,
      doubleSided: Boolean(source.doubleSided),
    };
    materialIndex.set(key, materials.length);
    materials.push(entry);
    return materials.length - 1;
  };

  /* --------------------------------- скелет: суставы --------------------------------- */
  /* Номер в общем списке суставов — по узлу: несколько скинов (редко) делят кости. */
  const jointOfNode = new Map();
  const joints = [];
  const skinInfo = (skinIndex) => {
    const skin = json.skins?.[skinIndex];
    if (!skin || !Array.isArray(skin.joints) || !skin.joints.length)
      return null;
    if (skin.joints.length > NPC_MODEL_LIMITS.joints)
      throw glbRefusal(
        "GLB_LARGE",
        `В скелете модели больше ${NPC_MODEL_LIMITS.joints} костей — это не человек.`,
      );
    const count = skin.joints.length;
    let inverse;
    if (Number.isInteger(skin.inverseBindMatrices)) {
      if (
        kind(skin.inverseBindMatrices) !== "MAT4" ||
        declared(skin.inverseBindMatrices) < count
      )
        throw glbRefusal(
          "GLB_FORMAT",
          "Матрицы привязки костей описаны неверно.",
        );
      inverse = accessor(skin.inverseBindMatrices, {
        maxValues: count * 16 + 16,
      });
    } else {
      inverse = new Float64Array(count * 16);
      for (let k = 0; k < count; k += 1) inverse.set(IDENTITY, k * 16);
    }
    const nodesOf = skin.joints.map((node) => {
      if (!Number.isInteger(node) || node < 0 || node >= nodes.length)
        throw glbRefusal("GLB_FORMAT", "Кость модели — узел, которого нет.");
      if (!jointOfNode.has(node)) {
        jointOfNode.set(node, joints.length);
        joints.push({
          node,
          name: String(nodes[node].name || `bone_${node}`).slice(0, 96),
          parent: -1,
          position: null,
        });
      }
      return jointOfNode.get(node);
    });
    return { count, inverse, rigIndex: nodesOf, nodes: skin.joints };
  };

  /* --------------------------------- сетки --------------------------------- */
  const meshes = [];
  let triangles = 0;
  let vertices = 0;
  let visits = 0;
  const vertexBudget = maxTriangles * 3;
  const skinCache = new Map();

  function skinOf(skinIndex) {
    if (!skinCache.has(skinIndex))
      skinCache.set(skinIndex, skinInfo(skinIndex));
    return skinCache.get(skinIndex);
  }

  const visit = (nodeIndex, depth) => {
    visits += 1;
    if (visits > GLB_MAX_NODE_VISITS)
      throw glbRefusal(
        "GLB_FORMAT",
        "Узлы модели повторяются слишком много раз.",
      );
    if (depth > 64)
      throw glbRefusal("GLB_FORMAT", "Узлы модели вложены слишком глубоко.");
    const node = nodes[nodeIndex];
    if (!node) return;
    const nodeWorld = worldOf(nodeIndex);
    const mesh = Number.isInteger(node.mesh) ? json.meshes?.[node.mesh] : null;
    for (const primitive of mesh?.primitives || []) {
      const mode = primitive.mode ?? 4;
      const attrs = primitive.attributes || {};
      if (mode !== 4 || attrs.POSITION === undefined) continue;
      if (kind(attrs.POSITION) !== "VEC3")
        throw glbRefusal(
          "GLB_FORMAT",
          "Точки модели записаны не тройками координат.",
        );
      const count = declared(attrs.POSITION);
      if (vertices + count > vertexBudget)
        throw glbRefusal(
          "GLB_TOO_HEAVY",
          `В модели больше ${maxTriangles.toLocaleString("ru-RU")} треугольников.`,
        );
      const budget = maxTriangles - triangles;
      if (
        primitive.indices !== undefined &&
        declared(primitive.indices) > budget * 3 + 2
      )
        throw glbRefusal(
          "GLB_TOO_HEAVY",
          `В модели больше ${maxTriangles.toLocaleString("ru-RU")} треугольников.`,
        );
      const raw = accessor(attrs.POSITION);
      let index;
      if (primitive.indices !== undefined) {
        const list = accessor(primitive.indices);
        index = new Uint32Array(Math.floor(list.length / 3) * 3);
        for (let k = 0; k < index.length; k += 1) index[k] = list[k];
      } else {
        index = new Uint32Array(Math.floor(count / 3) * 3);
        for (let k = 0; k < index.length; k += 1) index[k] = k;
      }
      for (let k = 0; k < index.length; k += 1)
        if (index[k] >= count)
          throw glbRefusal(
            "GLB_FORMAT",
            "Треугольник модели смотрит в точку, которой нет.",
          );
      triangles += index.length / 3;
      vertices += count;
      if (triangles > maxTriangles)
        throw glbRefusal(
          "GLB_TOO_HEAVY",
          `В модели больше ${maxTriangles.toLocaleString("ru-RU")} треугольников.`,
        );

      const normalsRaw =
        attrs.NORMAL !== undefined &&
        kind(attrs.NORMAL) === "VEC3" &&
        declared(attrs.NORMAL) === count
          ? accessor(attrs.NORMAL, { maxValues: count * 3 })
          : null;
      const uvSet = materialFor(primitive.material);
      const uvKey =
        materials[uvSet].uvSet === 1 && attrs.TEXCOORD_1 !== undefined
          ? attrs.TEXCOORD_1
          : attrs.TEXCOORD_0;
      const uvRaw =
        uvKey !== undefined &&
        kind(uvKey) === "VEC2" &&
        declared(uvKey) === count
          ? accessor(uvKey, { maxValues: count * 2 })
          : null;

      const skin = Number.isInteger(node.skin) ? skinOf(node.skin) : null;
      let jointsOut = null;
      let weightsOut = null;
      const positions = new Float32Array(count * 3);
      const normals = normalsRaw ? new Float32Array(count * 3) : null;
      if (
        skin &&
        attrs.JOINTS_0 !== undefined &&
        attrs.WEIGHTS_0 !== undefined &&
        kind(attrs.JOINTS_0) === "VEC4" &&
        kind(attrs.WEIGHTS_0) === "VEC4" &&
        declared(attrs.JOINTS_0) === count &&
        declared(attrs.WEIGHTS_0) === count
      ) {
        const sets = [
          [
            accessor(attrs.JOINTS_0, { maxValues: count * 4 }),
            accessor(attrs.WEIGHTS_0, { maxValues: count * 4 }),
          ],
        ];
        if (
          attrs.JOINTS_1 !== undefined &&
          attrs.WEIGHTS_1 !== undefined &&
          declared(attrs.JOINTS_1) === count &&
          declared(attrs.WEIGHTS_1) === count
        )
          sets.push([
            accessor(attrs.JOINTS_1, { maxValues: count * 4 }),
            accessor(attrs.WEIGHTS_1, { maxValues: count * 4 }),
          ]);
        /* Матрицы суставов в позе узлов: мировая(сустав) × обратная привязки. */
        const palette = skin.nodes.map((node, slot) =>
          multiply(
            worldOf(node),
            Array.from(skin.inverse.subarray(slot * 16, slot * 16 + 16)),
          ),
        );
        jointsOut = new Uint16Array(count * 4);
        weightsOut = new Float32Array(count * 4);
        for (let v = 0; v < count; v += 1) {
          /* Четыре самых тяжёлых веса из восьми, сумма — 1. */
          const pairs = [];
          for (const [jointSet, weightSet] of sets)
            for (let k = 0; k < 4; k += 1) {
              const weight = weightSet[v * 4 + k];
              const slot = jointSet[v * 4 + k];
              if (weight > 1e-5 && slot < skin.count && Number.isFinite(weight))
                pairs.push([slot, weight]);
            }
          pairs.sort((a, b) => b[1] - a[1]);
          const top = pairs.slice(0, 4);
          const total = top.reduce((sum, pair) => sum + pair[1], 0);
          if (!top.length) {
            /* Вершина без веса: стоит на матрице узла сетки. */
            const x = raw[v * 3];
            const y = raw[v * 3 + 1];
            const z = raw[v * 3 + 2];
            positions[v * 3] =
              nodeWorld[0] * x +
              nodeWorld[4] * y +
              nodeWorld[8] * z +
              nodeWorld[12];
            positions[v * 3 + 1] =
              nodeWorld[1] * x +
              nodeWorld[5] * y +
              nodeWorld[9] * z +
              nodeWorld[13];
            positions[v * 3 + 2] =
              nodeWorld[2] * x +
              nodeWorld[6] * y +
              nodeWorld[10] * z +
              nodeWorld[14];
            if (normals) {
              const nx = normalsRaw[v * 3];
              const ny = normalsRaw[v * 3 + 1];
              const nz = normalsRaw[v * 3 + 2];
              const tx =
                nodeWorld[0] * nx + nodeWorld[4] * ny + nodeWorld[8] * nz;
              const ty =
                nodeWorld[1] * nx + nodeWorld[5] * ny + nodeWorld[9] * nz;
              const tz =
                nodeWorld[2] * nx + nodeWorld[6] * ny + nodeWorld[10] * nz;
              const l = Math.hypot(tx, ty, tz) || 1;
              normals.set([tx / l, ty / l, tz / l], v * 3);
            }
            continue;
          }
          let px = 0;
          let py = 0;
          let pz = 0;
          let nx = 0;
          let ny = 0;
          let nz = 0;
          const x = raw[v * 3];
          const y = raw[v * 3 + 1];
          const z = raw[v * 3 + 2];
          top.forEach(([slot, weight], k) => {
            const w = weight / total;
            const m = palette[slot];
            jointsOut[v * 4 + k] = skin.rigIndex[slot];
            weightsOut[v * 4 + k] = w;
            px += w * (m[0] * x + m[4] * y + m[8] * z + m[12]);
            py += w * (m[1] * x + m[5] * y + m[9] * z + m[13]);
            pz += w * (m[2] * x + m[6] * y + m[10] * z + m[14]);
            if (normals) {
              const ax = normalsRaw[v * 3];
              const ay = normalsRaw[v * 3 + 1];
              const az = normalsRaw[v * 3 + 2];
              nx += w * (m[0] * ax + m[4] * ay + m[8] * az);
              ny += w * (m[1] * ax + m[5] * ay + m[9] * az);
              nz += w * (m[2] * ax + m[6] * ay + m[10] * az);
            }
          });
          positions[v * 3] = px;
          positions[v * 3 + 1] = py;
          positions[v * 3 + 2] = pz;
          if (normals) {
            const l = Math.hypot(nx, ny, nz) || 1;
            normals.set([nx / l, ny / l, nz / l], v * 3);
          }
        }
      } else {
        const m = nodeWorld;
        for (let v = 0; v < count; v += 1) {
          const x = raw[v * 3];
          const y = raw[v * 3 + 1];
          const z = raw[v * 3 + 2];
          positions[v * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
          positions[v * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
          positions[v * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
          if (normals) {
            const nx = normalsRaw[v * 3];
            const ny = normalsRaw[v * 3 + 1];
            const nz = normalsRaw[v * 3 + 2];
            const tx = m[0] * nx + m[4] * ny + m[8] * nz;
            const ty = m[1] * nx + m[5] * ny + m[9] * nz;
            const tz = m[2] * nx + m[6] * ny + m[10] * nz;
            const l = Math.hypot(tx, ty, tz) || 1;
            normals.set([tx / l, ty / l, tz / l], v * 3);
          }
        }
        /* Зеркальная матрица узла выворачивает треугольники — разворачиваем обратно. */
        const det =
          m[0] * (m[5] * m[10] - m[6] * m[9]) -
          m[4] * (m[1] * m[10] - m[2] * m[9]) +
          m[8] * (m[1] * m[6] - m[2] * m[5]);
        if (det < 0)
          for (let k = 0; k + 2 < index.length; k += 3)
            [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
      }
      if (!positions.every((value) => Number.isFinite(value)))
        throw glbRefusal(
          "GLB_FORMAT",
          "В модели есть точки с бесконечными координатами.",
        );
      meshes.push({
        positions,
        normals,
        uvs: uvRaw ? Float32Array.from(uvRaw) : null,
        indices: index,
        material: uvSet,
        joints: jointsOut,
        weights: weightsOut,
      });
    }
    for (const child of node.children || []) visit(child, depth + 1);
  };
  const sceneIndex = Number.isInteger(json.scene) ? json.scene : 0;
  const roots =
    json.scenes?.[sceneIndex]?.nodes ??
    nodes.map((_, index) => index).filter((index) => parentOf[index] < 0);
  for (const root of roots) visit(root, 0);
  if (!meshes.length || !triangles)
    throw glbRefusal("GLB_EMPTY", "В модели нет ни одного треугольника.");

  /* Суставы: мировое положение (по узлу в позе) и ближайший предок-сустав. */
  for (const joint of joints) {
    const m = worldOf(joint.node);
    joint.position = [m[12], m[13], m[14]];
    let up = parentOf[joint.node];
    while (up >= 0 && !jointOfNode.has(up)) up = parentOf[up];
    joint.parent = up >= 0 ? jointOfNode.get(up) : -1;
  }
  return {
    meshes,
    materials,
    images,
    rig: joints.length ? { joints } : null,
    stats: {
      meshes: meshes.length,
      materials: materials.length,
      images: images.length,
      vertices,
      triangles,
      joints: joints.length,
    },
    warnings,
  };
}
