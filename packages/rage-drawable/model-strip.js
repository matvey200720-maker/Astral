/*
 * Убрать из модели лишние сетки на месте (14.12.2026, слой «Удаление объектов» в магазинах).
 *
 * Правило владельца: в магазине уходит всё, что продаётся, а остаётся сам магазин —
 * стены, полки, стойки, вешалки, вывески, свет, кассы. В файлах игры товар и полка часто в
 * одной модели, только в разных сетках (геометриях) с разными текстурами: вешалка — своя
 * сетка, куртки — другая. Поэтому слой собирается у игрока из его же файла: сетки, чья
 * текстура — товар, вычёркиваются, остальные остаются как в игре (плакаты, вывески, свет
 * не пропадают). Файлов Rockstar в поставке нет — только правило «какие текстуры товар».
 *
 * Правка на месте, как перешивка свечения (`shader-glow.js`) и размер (`model-adjust.js`):
 * страницы ресурса те же, меняются числа и указатели.
 *   — у каждой части (DrawableModel) всех уровней детализации сжимается список геометрий,
 *     карта шейдеров и коробки: счётчики +0x10, +0x12, +0x2e, массивы +0x08, +0x18, +0x20;
 *   — буферы вычеркнутых геометрий обнуляются (файл ужимается при сжатии), если на них не
 *     ссылается оставшаяся геометрия;
 *   — тени-прокси (`*shadowmap*`, `*shopshadow*`): внутри одной геометрии лежат десятки
 *     плоских теней отдельных вещей — связные куски треугольников; мелкие вычёркиваются
 *     из индексов (`thinSmallPieces`), большие (стены, пол) остаются.
 *
 *   — встроенные текстуры (у фрагментов-реквизита они внутри файла), которыми пользовались
 *     только вычеркнутые сетки, тоже обнуляются: иначе файл остаётся почти того же веса.
 *
 * Верхний уровень детализации не вычёркивается целиком при живом нижнем: вся модель — товар, возвращается `{ empty: true }`.
 *
 * Если не осталось ни одной сетки, возвращается `{ empty: true }` — вызывающий кладёт вместо
 * файла пустую модель того же вида. Если структура не такая, как ждём, бросает: файл остаётся
 * как в игре.
 */

import { pointerAt, readPointerList } from "@modovik/ypt/resource-core";
import { diffuseName, readParameters } from "./shader-glow.js";
import { readTextureDictionaryAt } from "./texture.js";
import { SEMANTIC, TYPE, vertexLayout } from "./vertex.js";

const LOD_POINTERS = Object.freeze([0x50, 0x58, 0x60, 0x68]);
const MAX_MODELS = 256;
const MAX_GEOMETRIES = 1024;
const MAX_VERTICES = 1 << 20;
const BOX = 32;

function refuse(text) {
  return Object.assign(new Error(text), { code: "RAGE_STRIP" });
}

/** Адрес модели-рисовалки: у `.ydr` — корень файла, у `.yft` — тело фрагмента. */
function drawableAt(resource, kind) {
  const root = resource.at(resource.root);
  if (root < 0) throw refuse("Корень модели недоступен.");
  if (kind !== "yft") return root;
  const body = pointerAt(resource, root + 0x30);
  if (body < 0) throw refuse("У фрагмента нет модели.");
  return body;
}

/** Названия цветовых текстур шейдеров модели (в нижнем регистре), по номеру шейдера. */
function shaderTextures(resource, rootAt) {
  const view = resource.view;
  const groupAt = pointerAt(resource, rootAt + 0x10);
  if (groupAt < 0) return [];
  const arrayAt = pointerAt(resource, groupAt + 0x10);
  const count = view.getUint16(groupAt + 0x18, true);
  if (arrayAt < 0 || count > 1024) return [];
  return Array.from({ length: count }, (_, index) => {
    const shaderAt = pointerAt(resource, arrayAt + index * 8);
    if (shaderAt < 0) return null;
    try {
      const parameters = readParameters(resource, shaderAt);
      const name = parameters
        ? diffuseName(resource, parameters.entries)
        : null;
      return name ? name.toLowerCase() : null;
    } catch {
      return null;
    }
  });
}

/** Списки частей по уровням детализации: `[{ level, offset, listAt, entriesAt, modelAts }]`. */
function levelsOf(resource, rootAt) {
  const levels = [];
  for (const [level, offset] of LOD_POINTERS.entries()) {
    const listAt = pointerAt(resource, rootAt + offset);
    if (listAt < 0) continue;
    const list = readPointerList(resource, listAt);
    const entriesAt = resource.at(list.entries);
    if (!list.count || entriesAt < 0) continue;
    if (list.count > MAX_MODELS)
      throw refuse("Модель заявляет слишком много частей.");
    const modelAts = Array.from({ length: list.count }, (_, index) =>
      pointerAt(resource, entriesAt + index * 8),
    ).filter((at) => at >= 0);
    levels.push({ level, offset, listAt, entriesAt, modelAts });
  }
  return levels;
}

/** Части модели с уровнями: `[{ level, modelAt }]`, одна часть — один раз, даже если её делят уровни. */
function modelsOf(resource, rootAt) {
  const seen = new Set();
  const models = [];
  for (const { level, modelAts } of levelsOf(resource, rootAt)) {
    for (const modelAt of modelAts) {
      if (seen.has(modelAt)) continue;
      seen.add(modelAt);
      models.push({ level, modelAt });
    }
  }
  return models;
}

/**
 * Верхний уровень остался бы без частей при живом нижнем? Игра читает список частей верхнего уровня без проверки на
 * ноль (чтение по адресу 8 — сбой при входе в магазин, стенд 14.12.2026, стойка открыток с вычеркнутым каркасом).
 */
function topLevelWouldEmpty(levels, gone) {
  const live = levels.filter((level) => level.modelAts.length);
  return (
    live.length > 1 &&
    live[0].offset === LOD_POINTERS[0] &&
    live[0].modelAts.every((at) => gone.has(at)) &&
    live.slice(1).some((level) => level.modelAts.some((at) => !gone.has(at)))
  );
}

/**
 * Убирает из списков уровней части без геометрий. Уровень, у которого частей не осталось, отключается
 * (указатель на список — пустой), как у файлов, где этого уровня и не было; хоть один уровень остаётся.
 * Верхний уровень пустым не бывает: сторож отказывает, до этого места `stripDrawable` не доводит (кладёт пустую модель).
 */
function removeModels(resource, rootAt, gone) {
  const view = resource.view;
  const levels = levelsOf(resource, rootAt);
  if (levels.every((level) => level.modelAts.every((at) => gone.has(at))))
    throw refuse("Ни у одного уровня детализации не осталось частей.");
  if (topLevelWouldEmpty(levels, gone))
    throw refuse(
      "Верхний уровень детализации остался бы без частей при живом нижнем.",
    );
  for (const { offset, listAt, entriesAt, modelAts } of levels) {
    const left = modelAts.filter((at) => !gone.has(at));
    if (left.length === modelAts.length) continue;
    if (!left.length) {
      view.setBigUint64(rootAt + offset, 0n, true);
      continue;
    }
    const pointers = left.map((at) => {
      for (let slot = 0; slot < modelAts.length; slot += 1)
        if (pointerAt(resource, entriesAt + slot * 8) === at)
          return view.getBigUint64(entriesAt + slot * 8, true);
      throw refuse("Часть уровня не найдена.");
    });
    for (let slot = 0; slot < modelAts.length; slot += 1)
      view.setBigUint64(
        entriesAt + slot * 8,
        slot < left.length ? pointers[slot] : 0n,
        true,
      );
    view.setUint16(listAt + 8, left.length, true);
  }
}

/** Геометрии части: адрес, текстура, число вершин и индексов, адреса буферов. */
function geometriesOf(resource, modelAt, textures) {
  const view = resource.view;
  const count = view.getUint16(modelAt + 0x10, true);
  if (count > MAX_GEOMETRIES)
    throw refuse("Часть модели заявляет слишком много геометрий.");
  const geometriesAt = pointerAt(resource, modelAt + 0x08);
  const mapAt = pointerAt(resource, modelAt + 0x20);
  if (count && geometriesAt < 0) throw refuse("Список геометрий недоступен.");
  for (const at of [0x12, 0x2e]) {
    if (
      view.getUint16(modelAt + at, true) !== count &&
      view.getUint16(modelAt + at, true) !== 0
    )
      throw refuse("Счётчики геометрий части не сходятся.");
  }
  return Array.from({ length: count }, (_, slot) => {
    const geometryAt = pointerAt(resource, geometriesAt + slot * 8);
    if (geometryAt < 0) throw refuse("Геометрия части недоступна.");
    const shaderIndex = mapAt < 0 ? 0 : view.getUint16(mapAt + slot * 2, true);
    const bufferAt = pointerAt(resource, geometryAt + 0x18);
    const indexBufferAt = pointerAt(resource, geometryAt + 0x38);
    return {
      slot,
      geometryAt,
      shaderIndex,
      texture: textures[shaderIndex] ?? null,
      bufferAt,
      indexBufferAt,
      vertices: bufferAt < 0 ? 0 : view.getUint32(bufferAt + 0x18, true),
      indices:
        indexBufferAt < 0 ? 0 : view.getUint32(indexBufferAt + 0x08, true),
    };
  });
}

/** Данные буферов геометрии: `[{ at, bytes }]` — вершины (оба указателя) и индексы. */
function bufferRanges(resource, geometry) {
  const view = resource.view;
  const ranges = [];
  if (geometry.bufferAt >= 0) {
    const declarationAt = pointerAt(resource, geometry.bufferAt + 0x30);
    const stride =
      view.getUint16(geometry.bufferAt + 0x08, true) ||
      (declarationAt >= 0 ? view.getUint16(declarationAt + 4, true) : 0);
    for (const pointer of [0x10, 0x20]) {
      const at = pointerAt(resource, geometry.bufferAt + pointer);
      if (at >= 0 && stride && geometry.vertices <= MAX_VERTICES)
        ranges.push({ at, bytes: geometry.vertices * stride });
    }
  }
  if (geometry.indexBufferAt >= 0) {
    const at = pointerAt(resource, geometry.indexBufferAt + 0x10);
    if (at >= 0) ranges.push({ at, bytes: geometry.indices * 2 });
  }
  return ranges.filter(
    ({ at, bytes }) => at + bytes <= resource.view.byteLength,
  );
}

function compactModel(resource, model, kept) {
  const view = resource.view;
  const { modelAt, geometries } = model;
  const count = geometries.length;
  const geometriesAt = pointerAt(resource, modelAt + 0x08);
  const mapAt = pointerAt(resource, modelAt + 0x20);
  const boundsAt = pointerAt(resource, modelAt + 0x18);
  const oldBoxes = count > 1 ? count + 1 : count;
  const boxOf = (slot) => (count > 1 ? 1 + slot : slot);
  const read = (box) =>
    Array.from({ length: BOX }, (_, step) =>
      view.getUint8(boundsAt + box * BOX + step),
    );
  const saved =
    boundsAt >= 0
      ? Array.from({ length: oldBoxes }, (_, box) => read(box))
      : [];

  const pointers = kept.map((geometry) =>
    view.getBigUint64(geometriesAt + geometry.slot * 8, true),
  );
  const mapping =
    mapAt < 0
      ? []
      : kept.map((geometry) => view.getUint16(mapAt + geometry.slot * 2, true));
  for (let slot = 0; slot < count; slot += 1) {
    view.setBigUint64(
      geometriesAt + slot * 8,
      slot < kept.length ? pointers[slot] : 0n,
      true,
    );
    if (mapAt >= 0)
      view.setUint16(
        mapAt + slot * 2,
        slot < kept.length ? mapping[slot] : 0,
        true,
      );
  }
  if (boundsAt >= 0) {
    const next = kept.length > 1 ? kept.length + 1 : kept.length;
    const boxes = kept.map((geometry) => saved[boxOf(geometry.slot)]);
    if (kept.length > 1) {
      /* Общая коробка — объединение оставшихся: так модель не тянется за пустым местом. */
      const whole = saved[0].slice();
      const wholeView = new DataView(Uint8Array.from(whole).buffer);
      const parts = boxes.map(
        (box) => new DataView(Uint8Array.from(box).buffer),
      );
      for (const axis of [0, 4, 8]) {
        wholeView.setFloat32(
          axis,
          Math.min(...parts.map((part) => part.getFloat32(axis, true))),
          true,
        );
        wholeView.setFloat32(
          16 + axis,
          Math.max(...parts.map((part) => part.getFloat32(16 + axis, true))),
          true,
        );
      }
      boxes.unshift(Array.from(new Uint8Array(wholeView.buffer)));
    }
    for (let box = 0; box < oldBoxes; box += 1) {
      for (let step = 0; step < BOX; step += 1)
        view.setUint8(
          boundsAt + box * BOX + step,
          box < next ? boxes[box][step] : 0,
        );
    }
  }
  for (const at of [0x10, 0x12, 0x2e])
    view.setUint16(modelAt + at, kept.length, true);
}

/** Адрес словаря встроенных текстур модели (`.ydr`, `.yft`) или -1, если словаря нет. */
export function embeddedDictionaryAt(resource, kind = "ydr") {
  const groupAt = pointerAt(resource, drawableAt(resource, kind) + 0x10);
  return groupAt < 0 ? -1 : pointerAt(resource, groupAt + 0x08);
}

const baseName = (name) =>
  String(name)
    .toLowerCase()
    .replace(/_[ns]$/, "");

/** Обнуляет пиксели встроенных текстур, нужных только вычеркнутым сеткам; возвращает их число. */
function clearTextures(resource, rootAt, gone, used) {
  const groupAt = pointerAt(resource, rootAt + 0x10);
  if (groupAt < 0 || !gone.size) return 0;
  const dictionaryAt = pointerAt(resource, groupAt + 0x08);
  if (dictionaryAt < 0) return 0;
  let cleared = 0;
  for (const texture of readTextureDictionaryAt(resource, dictionaryAt)) {
    const base = baseName(texture.name);
    if (!texture.complete || !gone.has(base) || used.has(base)) continue;
    new Uint8Array(
      resource.view.buffer,
      resource.view.byteOffset + texture.dataAt,
      texture.bytes,
    ).fill(0);
    cleared += 1;
  }
  return cleared;
}

/**
 * Вычёркивает сетки, для которых `drop({ texture, vertices, indices, level })` истинно.
 * Возвращает `{ empty, dropped, kept, models }`; при `empty` файл не менялся смысловой
 * правкой — вызывающий заменяет его пустой моделью.
 */
export function stripDrawable(resource, { kind = "ydr", drop }) {
  const view = resource.view;
  const rootAt = drawableAt(resource, kind);
  const textures = shaderTextures(resource, rootAt);
  const models = modelsOf(resource, rootAt).map((entry) => ({
    ...entry,
    geometries: geometriesOf(resource, entry.modelAt, textures),
  }));

  const decisions = models.map((model) =>
    model.geometries.map((geometry) =>
      drop({
        texture: geometry.texture,
        vertices: geometry.vertices,
        indices: geometry.indices,
        level: model.level,
      }),
    ),
  );
  const keptCount = decisions.reduce(
    (sum, row) => sum + row.filter((value) => !value).length,
    0,
  );
  const droppedCount = decisions.reduce(
    (sum, row) => sum + row.filter(Boolean).length,
    0,
  );
  if (!droppedCount)
    return { empty: false, dropped: 0, kept: keptCount, models: models.length };
  /* Часть без геометрий и пустой файл — одно: вернуть файл целиком пустым безопаснее, чем оставить «дыру». */
  if (!keptCount)
    return {
      empty: true,
      dropped: droppedCount,
      kept: 0,
      models: models.length,
    };
  const goneModels = new Set(
    models
      .filter(
        (_, index) =>
          decisions[index].length && decisions[index].every(Boolean),
      )
      .map((model) => model.modelAt),
  );

  /* Вся сетка верхнего уровня — товар: вся модель товар (у нижнего уровня те же вещи, упрощённые), файл не правится, вызывающий
     кладёт пустую модель. Верхний уровень не уходит в игру пустым при живом нижнем (сбой при входе в магазин, 14.12.2026). */
  if (topLevelWouldEmpty(levelsOf(resource, rootAt), goneModels))
    return {
      empty: true,
      dropped: droppedCount,
      kept: 0,
      models: models.length,
      topLevelGone: true,
    };

  const survivingBuffers = new Set();
  const usedTextures = new Set();
  const goneTextures = new Set();
  models.forEach((model, index) => {
    model.geometries.forEach((geometry, slot) => {
      if (geometry.texture)
        (decisions[index][slot] ? goneTextures : usedTextures).add(
          geometry.texture,
        );
    });
  });
  models.forEach((model, index) => {
    model.geometries.forEach((geometry, slot) => {
      if (decisions[index][slot]) return;
      for (const range of bufferRanges(resource, geometry))
        survivingBuffers.add(range.at);
    });
  });
  models.forEach((model, index) => {
    const dropping = model.geometries.filter(
      (_, slot) => decisions[index][slot],
    );
    if (!dropping.length) return;
    for (const geometry of dropping) {
      for (const range of bufferRanges(resource, geometry)) {
        if (!survivingBuffers.has(range.at))
          new Uint8Array(
            view.buffer,
            view.byteOffset + range.at,
            range.bytes,
          ).fill(0);
      }
    }
    if (!goneModels.has(model.modelAt))
      compactModel(
        resource,
        model,
        model.geometries.filter((_, slot) => !decisions[index][slot]),
      );
  });
  if (goneModels.size) removeModels(resource, rootAt, goneModels);
  const cleared = clearTextures(resource, rootAt, goneTextures, usedTextures);
  return {
    empty: false,
    dropped: droppedCount,
    kept: keptCount,
    models: models.length,
    removedModels: goneModels.size,
    textures: cleared,
  };
}

/* ---- тени-прокси: мелкие связные куски ---- */

function positionsOf(resource, geometry) {
  const view = resource.view;
  const declarationAt = pointerAt(resource, geometry.bufferAt + 0x30);
  if (declarationAt < 0 || geometry.vertices > MAX_VERTICES)
    throw refuse("Буфер вершин не читается.");
  const { layout, stride: computed } = vertexLayout(
    view.getUint32(declarationAt, true),
    view.getBigUint64(declarationAt + 8, true),
  );
  const position = layout.get(SEMANTIC.position);
  if (
    !position ||
    (position.type !== TYPE.float3 && position.type !== TYPE.float4)
  )
    throw refuse("Позиции вершин не float3.");
  const stride =
    view.getUint16(geometry.bufferAt + 0x08, true) ||
    view.getUint16(declarationAt + 4, true) ||
    computed;
  const dataAt = pointerAt(resource, geometry.bufferAt + 0x10);
  if (dataAt < 0 || dataAt + geometry.vertices * stride > view.byteLength)
    throw refuse("Буфер вершин длиннее файла.");
  return Array.from({ length: geometry.vertices }, (_, index) =>
    [0, 4, 8].map((step) =>
      view.getFloat32(dataAt + index * stride + position.offset + step, true),
    ),
  );
}

function pieces(resource, geometry) {
  const view = resource.view;
  const dataAt = pointerAt(resource, geometry.indexBufferAt + 0x10);
  if (
    dataAt < 0 ||
    geometry.indices % 3 !== 0 ||
    dataAt + geometry.indices * 2 > view.byteLength
  )
    throw refuse("Индексы не читаются.");
  const triangles = Array.from({ length: geometry.indices / 3 }, (_, index) =>
    [0, 1, 2].map((corner) =>
      view.getUint16(dataAt + (index * 3 + corner) * 2, true),
    ),
  );
  const points = positionsOf(resource, geometry);
  const parent = Array.from({ length: geometry.vertices }, (_, index) => index);
  const find = (item) => {
    let root = item;
    while (parent[root] !== root) root = parent[root];
    for (let walk = item; parent[walk] !== root;)
      [parent[walk], walk] = [root, parent[walk]];
    return root;
  };
  for (const [a, b, c] of triangles) {
    if (a >= parent.length || b >= parent.length || c >= parent.length)
      throw refuse("Индекс за пределами вершин.");
    parent[find(b)] = find(a);
    parent[find(c)] = find(a);
  }
  const groups = new Map();
  triangles.forEach((triangle, index) => {
    const root = find(triangle[0]);
    if (!groups.has(root))
      groups.set(root, { triangles: [], vertices: new Set() });
    const group = groups.get(root);
    group.triangles.push(index);
    for (const corner of triangle) group.vertices.add(corner);
  });
  return {
    dataAt,
    triangles,
    list: [...groups.values()].map((group) => {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (const vertex of group.vertices)
        for (const axis of [0, 1, 2]) {
          min[axis] = Math.min(min[axis], points[vertex][axis]);
          max[axis] = Math.max(max[axis], points[vertex][axis]);
        }
      return {
        ...group,
        min,
        max,
        size: Math.max(...[0, 1, 2].map((axis) => max[axis] - min[axis])),
        vertexCount: group.vertices.size,
      };
    }),
  };
}

/**
 * Тень-прокси: вычёркивает мелкие связные куски (`small({ size, vertexCount, min, max }, { texture })`;
 * вторым аргументом — сетка, из которой кусок: `texture` — имя её текстуры или `null`). Так же правится
 * и остаток оснастки: мелкие кусочки подставок с известной текстурой, от которых без вещей ничего не осталось.
 * Возвращает `{ empty, removed, kept }`. Индексы переписываются сплошным списком, хвост
 * обнуляется; счётчики геометрии и буфера индексов обновляются.
 */
export function thinSmallPieces(resource, { kind = "ydr", small }) {
  const view = resource.view;
  const rootAt = drawableAt(resource, kind);
  const textures = shaderTextures(resource, rootAt);
  const models = modelsOf(resource, rootAt).map((entry) => ({
    ...entry,
    geometries: geometriesOf(resource, entry.modelAt, textures),
  }));
  let removed = 0;
  let kept = 0;
  const empties = [];
  const edits = [];
  for (const model of models) {
    for (const geometry of model.geometries) {
      if (geometry.bufferAt < 0 || geometry.indexBufferAt < 0) continue;
      const analysis = pieces(resource, geometry);
      const dropped = new Set();
      for (const piece of analysis.list)
        if (small(piece, geometry))
          for (const triangle of piece.triangles) dropped.add(triangle);
      removed += dropped.size;
      kept += analysis.triangles.length - dropped.size;
      if (!dropped.size) continue;
      if (dropped.size === analysis.triangles.length) empties.push(geometry);
      edits.push({ geometry, analysis, dropped });
    }
  }
  if (!kept) return { empty: true, removed, kept };
  if (empties.length)
    throw refuse(
      "У тени-прокси остались не все геометрии — правка по месту невозможна.",
    );
  for (const { geometry, analysis, dropped } of edits) {
    const keptTriangles = analysis.triangles.filter(
      (_, index) => !dropped.has(index),
    );
    keptTriangles
      .flat()
      .forEach((value, index) =>
        view.setUint16(analysis.dataAt + index * 2, value, true),
      );
    new Uint8Array(
      view.buffer,
      view.byteOffset + analysis.dataAt + keptTriangles.length * 6,
      (analysis.triangles.length - keptTriangles.length) * 6,
    ).fill(0);
    view.setUint32(
      geometry.indexBufferAt + 0x08,
      keptTriangles.length * 3,
      true,
    );
    if (view.getUint32(geometry.geometryAt + 0x58, true) === geometry.indices)
      view.setUint32(
        geometry.geometryAt + 0x58,
        keptTriangles.length * 3,
        true,
      );
    if (
      view.getUint32(geometry.geometryAt + 0x5c, true) ===
      geometry.indices / 3
    )
      view.setUint32(geometry.geometryAt + 0x5c, keptTriangles.length, true);
  }
  return { empty: false, removed, kept };
}

/* Связные куски модели — проверке «ничего не повисло» (`scripts/lib/shelf-support.mjs`). */
export {
  drawableAt,
  geometriesOf,
  modelsOf,
  pieces,
  positionsOf,
  shaderTextures,
};
