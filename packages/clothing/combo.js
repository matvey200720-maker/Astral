/*
 * «Несколько своих вещей на одной вещи игры» (задача владельца 10.12.2026) — модель данных склейки.
 *
 * Человек ставит на одну вещь игры («цепочка с балаклавой») сразу несколько своих: кобуру, рожки, дракончика.
 * Игра рисует вещь педа одним drawable с одним листом цвета на расцветку, поэтому при установке детали
 * склеиваются в одну модель (хост `combine-ped-drawable`), а их листы — в общий лист с клеткой на деталь.
 *
 * Здесь — чистая часть: что такое деталь, кости, на которые её можно повесить, положение детали матрицей,
 * раскладка общего листа и перенос развёртки. Диска, сети и игры модуль не трогает.
 *
 * Деталь (`part`):
 *   source   — "catalog" (вещь каталога: manifest, baseUrl, variant) или "glb" (своя модель: file);
 *   mode     — "skin": веса своей вещи как есть (деталь сама одежда); "bone": вся деталь жёстко на кости `bone`;
 *   bone     — id кости из `COMBO_BONES` (у "bone" обязателен);
 *   offset   — сдвиг, метры, оси модели педа (X вправо от персонажа, Y вперёд, Z вверх), каждая ось ±0,5;
 *   rotation — повороты вокруг X, Y, Z, градусы (−180…180), порядок R = Rz·Ry·Rx;
 *   scale    — единый масштаб 0,25…4.
 * Поворот и масштаб — вокруг кости детали (у "skin" без кости — вокруг корня педа).
 */

import { composeMatrix, multiplyMatrices } from "@modovik/rage-drawable/pose";

export const COMBO_FORMAT = "astral.clothing-combo";
export const COMBO_VERSION = 1;

export const COMBO_LIMITS = Object.freeze({
  minParts: 2,
  maxParts: 4,
  maxOffset: 0.5,
  maxRotation: 180,
  minScale: 0.25,
  maxScale: 4,
  /* Пределы склейки у хоста (`CombinePedDrawableCommands.cs`): шейдеров, геометрий, вершин. */
  maxShaders: 48,
  maxGeometries: 48,
  maxVertices: 196608,
  /* Общий лист: клетка 256…1024, лист не больше 2048. */
  minCell: 256,
  maxCell: 1024,
  maxAtlas: 2048,
  /* Развёртка детали может выходить за 0…1 на столько — на поле клетки (у хоста тот же допуск). */
  uvTolerance: 0.03,
});

/*
 * Кости, на которые вешается деталь, — по тегу кости скелета педа (`mp_m/f_freemode_01.yft`): номера
 * костей у полов могут расходиться, теги одни. Номер кости для запроса хоста — из скелета пола цели.
 */
export const COMBO_BONES = Object.freeze([
  { id: "head", tag: 31086 },
  { id: "neck", tag: 39317 },
  { id: "chest", tag: 24818 },
  { id: "spine", tag: 24817 },
  { id: "belly", tag: 24816 },
  { id: "pelvis", tag: 11816 },
  { id: "l_clavicle", tag: 64729 },
  { id: "r_clavicle", tag: 10706 },
  { id: "l_upperarm", tag: 45509 },
  { id: "r_upperarm", tag: 40269 },
  { id: "l_forearm", tag: 61163 },
  { id: "r_forearm", tag: 28252 },
  { id: "l_hand", tag: 18905 },
  { id: "r_hand", tag: 57005 },
  { id: "l_thigh", tag: 58271 },
  { id: "r_thigh", tag: 51826 },
  { id: "l_calf", tag: 63931 },
  { id: "r_calf", tag: 36864 },
  { id: "l_foot", tag: 14201 },
  { id: "r_foot", tag: 52301 },
]);

const BONE_BY_ID = new Map(COMBO_BONES.map((bone) => [bone.id, bone]));

/** Кость склейки по id; нет такой — null. */
export function comboBone(id) {
  return BONE_BY_ID.get(String(id || "")) || null;
}

/** Ошибка склейки с кодом — приложение переводит её в свой отказ. */
export function comboError(code, message) {
  return Object.assign(new Error(message), { code });
}

const finite = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

function triple(value, limit, code, what, index) {
  const list = Array.isArray(value) ? value : [0, 0, 0];
  if (list.length !== 3)
    throw comboError(code, `Деталь ${index + 1}: ${what} — три числа.`);
  return list.map((item) => {
    const number = finite(item, NaN);
    if (!Number.isFinite(number) || Math.abs(number) > limit + 1e-9)
      throw comboError(
        code,
        `Деталь ${index + 1}: ${what} — каждое в пределах ±${limit}.`,
      );
    return number;
  });
}

const MOD_ID = /^[a-z0-9][a-z0-9._-]{0,95}$/;

/**
 * Деталь склейки из запроса окна — проверенная и без лишних полей.
 * Каталожная деталь: manifest (с id), baseUrl, variant (буква расцветки), catalogModId, name.
 * Своя модель: file (путь к .glb, проверяет приложение) — только на кости.
 */
export function normalizeComboPart(raw, index = 0) {
  const source =
    raw?.source === "glb"
      ? "glb"
      : raw?.source === "catalog"
        ? "catalog"
        : null;
  if (!source)
    throw comboError(
      "CLOTHING_COMBO_PART",
      `Деталь ${index + 1}: непонятно, откуда она — из каталога или своя модель.`,
    );
  const mode =
    raw?.mode === "bone" ? "bone" : raw?.mode === "skin" ? "skin" : null;
  if (!mode)
    throw comboError(
      "CLOTHING_COMBO_PART",
      `Деталь ${index + 1}: привязка — по весам вещи или к кости.`,
    );
  if (source === "glb" && mode !== "bone")
    throw comboError(
      "CLOTHING_COMBO_BONE",
      `Деталь ${index + 1}: у своей модели нет весов — выберите кость.`,
    );
  const bone =
    raw?.bone == null || raw?.bone === "" ? null : comboBone(raw.bone);
  if (raw?.bone != null && raw?.bone !== "" && !bone)
    throw comboError(
      "CLOTHING_COMBO_BONE",
      `Деталь ${index + 1}: такой кости нет.`,
    );
  if (mode === "bone" && !bone)
    throw comboError(
      "CLOTHING_COMBO_BONE",
      `Деталь ${index + 1}: выберите кость.`,
    );
  const scale = finite(raw?.scale, 1);
  if (scale < COMBO_LIMITS.minScale || scale > COMBO_LIMITS.maxScale)
    throw comboError(
      "CLOTHING_COMBO_POSE",
      `Деталь ${index + 1}: масштаб — от ${COMBO_LIMITS.minScale} до ${COMBO_LIMITS.maxScale}.`,
    );
  const part = {
    source,
    mode,
    bone: bone ? bone.id : null,
    offset: triple(
      raw?.offset,
      COMBO_LIMITS.maxOffset,
      "CLOTHING_COMBO_POSE",
      "сдвиг",
      index,
    ),
    rotation: triple(
      raw?.rotation,
      COMBO_LIMITS.maxRotation,
      "CLOTHING_COMBO_POSE",
      "поворот",
      index,
    ),
    scale,
    name: String(raw?.name || "").slice(0, 120),
  };
  if (source === "glb") {
    const file = String(raw?.file || "");
    if (!/\.glb$/i.test(file))
      throw comboError(
        "CLOTHING_COMBO_PART",
        `Деталь ${index + 1}: своя модель — файл .glb.`,
      );
    return { ...part, file };
  }
  const manifest = raw?.manifest;
  if (!manifest || !MOD_ID.test(String(manifest.id || "")))
    throw comboError(
      "CLOTHING_COMBO_PART",
      `Деталь ${index + 1}: у вещи каталога нет пакета.`,
    );
  const variant = String(raw?.variant || "a");
  if (!/^[a-z]$/.test(variant))
    throw comboError(
      "CLOTHING_COMBO_PART",
      `Деталь ${index + 1}: расцветка не выбрана.`,
    );
  return {
    ...part,
    manifest,
    baseUrl: String(raw?.baseUrl || ""),
    variant,
    catalogModId: /^[a-z0-9][a-z0-9._-]{0,95}$/i.test(
      String(raw?.catalogModId || ""),
    )
      ? String(raw.catalogModId)
      : String(manifest.id),
  };
}

/** Детали склейки: от двух до четырёх, хотя бы одна вещь каталога (у неё шейдер и раскладка вершин для своей модели). */
export function normalizeComboParts(list) {
  if (!Array.isArray(list) || list.length < COMBO_LIMITS.minParts)
    throw comboError(
      "CLOTHING_COMBO_PARTS",
      `На одну вещь игры — от ${COMBO_LIMITS.minParts} своих вещей.`,
    );
  if (list.length > COMBO_LIMITS.maxParts)
    throw comboError(
      "CLOTHING_COMBO_PARTS",
      `На одну вещь игры — не больше ${COMBO_LIMITS.maxParts} своих вещей.`,
    );
  const parts = list.map((item, index) => normalizeComboPart(item, index));
  if (!parts.some((part) => part.source === "catalog"))
    throw comboError(
      "CLOTHING_COMBO_PARTS",
      "Нужна хотя бы одна вещь каталога: своя модель берёт у неё вид материала.",
    );
  return parts;
}

const DEG = Math.PI / 180;

/** Кватернион поворота R = Rz·Ry·Rx (градусы). */
export function comboRotationQuaternion([x, y, z]) {
  const [hx, hy, hz] = [x * DEG * 0.5, y * DEG * 0.5, z * DEG * 0.5];
  const [cx, sx, cy, sy, cz, sz] = [
    Math.cos(hx),
    Math.sin(hx),
    Math.cos(hy),
    Math.sin(hy),
    Math.cos(hz),
    Math.sin(hz),
  ];
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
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
 * Матрица детали для хоста (по столбцам, оси модели педа RAGE): M = T(p)·TRS·T(−p)·base.
 *   pivot — положение кости детали в позе привязки (у "skin" без кости — 0, 0, 0);
 *   base  — во что переводятся вершины до позы: у пропа головы — привязка его кости (вершины пропа в осях
 *           кости), у своей модели — T(pivot) (её начало координат садится на кость), у одежды — единичная.
 * Жёсткие модели одежды «на кости» хост сам переводит из осей кости (`Bind[кость]`), base им не нужен.
 */
export function comboPartMatrix(part, { pivot = [0, 0, 0], base = null } = {}) {
  const trs = composeMatrix(
    comboRotationQuaternion(part.rotation || [0, 0, 0]),
    part.offset || [0, 0, 0],
    [part.scale ?? 1, part.scale ?? 1, part.scale ?? 1],
  );
  let matrix = multiplyMatrices(
    translation(pivot),
    multiplyMatrices(trs, translation(pivot.map((value) => -value))),
  );
  if (base) matrix = multiplyMatrices(matrix, base);
  return matrix.map((value) => (Math.abs(value) < 1e-9 ? 0 : value));
}

const pow2ceil = (value) => 2 ** Math.ceil(Math.log2(Math.max(1, value)));

/**
 * Раскладка общего листа: две детали — 2×1, три-четыре — 2×2; клетка — степень двойки по самому крупному листу
 * деталей (256…1024); поле клетки — 1/32 клетки (покрывает допуск развёртки), заполняется продолжением листа
 * по кругу (как его видит игра со сшивкой листа). Уровней мипов — пока клетка не меньше 8 пикселей.
 * @param {Array<{ width: number, height: number } | null>} sizes — размеры листов деталей по порядку
 */
export function comboAtlasLayout(sizes) {
  const count = sizes.length;
  if (count < COMBO_LIMITS.minParts || count > COMBO_LIMITS.maxParts)
    throw comboError(
      "CLOTHING_COMBO_PARTS",
      `Лист склейки — на ${COMBO_LIMITS.minParts}…${COMBO_LIMITS.maxParts} деталей.`,
    );
  const largest = Math.max(
    0,
    ...sizes.map((size) => Math.max(finite(size?.width), finite(size?.height))),
  );
  const cell = Math.min(
    COMBO_LIMITS.maxCell,
    Math.max(COMBO_LIMITS.minCell, pow2ceil(largest)),
  );
  const columns = 2;
  const rows = count <= 2 ? 1 : 2;
  const width = columns * cell;
  const height = rows * cell;
  const gutter = cell / 32;
  const cells = sizes.map((_, index) => {
    const x = (index % columns) * cell;
    const y = Math.floor(index / columns) * cell;
    return {
      x,
      y,
      size: cell,
      inner: cell - 2 * gutter,
      uv: [
        (x + gutter) / width,
        (y + gutter) / height,
        (x + cell - gutter) / width,
        (y + cell - gutter) / height,
      ],
    };
  });
  return { width, height, cell, gutter, levels: Math.log2(cell) - 2, cells };
}

/**
 * Целый сдвиг развёртки детали в 0…1: вся развёртка должна лежать в одной плитке листа (с допуском).
 * Плитка — по середине размаха (край 0,98…1 остаётся в плитке 0, а не съезжает в соседнюю).
 * Повторяющийся лист (развёртка шире плитки) в клетку не ложится — null.
 * @param {ArrayLike<number>} uvs — пары u, v
 */
export function comboUvShift(uvs, tolerance = COMBO_LIMITS.uvTolerance) {
  if (!uvs?.length) return [0, 0];
  let [minU, minV, maxU, maxV] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let index = 0; index + 1 < uvs.length; index += 2) {
    const [u, v] = [uvs[index], uvs[index + 1]];
    if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const shiftU = Math.floor((minU + maxU) / 2);
  const shiftV = Math.floor((minV + maxV) / 2);
  if (minU < shiftU - tolerance || maxU > shiftU + 1 + tolerance) return null;
  if (minV < shiftV - tolerance || maxV > shiftV + 1 + tolerance) return null;
  if (Math.abs(shiftU) > 16 || Math.abs(shiftV) > 16) return null;
  return [shiftU, shiftV];
}

/**
 * Лист детали в клетку общего листа (RGBA, строки сверху вниз): билинейная выборка листа детали на всю клетку
 * с полем — пиксель поля берёт продолжение листа по кругу, как его взяла бы игра для развёртки за краем.
 * @param {{ width: number, height: number, rgba: Uint8Array | Uint8ClampedArray }} image
 * @param {{ x: number, y: number, size: number }} cell
 * @param {{ width: number, rgba: Uint8Array }} atlas
 * @param {number} gutter
 */
export function blitComboCell(image, cell, atlas, gutter) {
  const { width: sw, height: sh, rgba: src } = image;
  const inner = cell.size - 2 * gutter;
  const out = atlas.rgba;
  const wrap = (value, size) => ((value % size) + size) % size;
  for (let row = 0; row < cell.size; row += 1) {
    /* Середина пикселя клетки → координата листа детали (0…1 на внутренней части клетки). */
    const v = (row - gutter + 0.5) / inner;
    const fy = v * sh - 0.5;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const ya = wrap(y0, sh) * sw;
    const yb = wrap(y0 + 1, sh) * sw;
    let at = ((cell.y + row) * atlas.width + cell.x) * 4;
    for (let column = 0; column < cell.size; column += 1, at += 4) {
      const u = (column - gutter + 0.5) / inner;
      const fx = u * sw - 0.5;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const xa = wrap(x0, sw);
      const xb = wrap(x0 + 1, sw);
      const p00 = (ya + xa) * 4;
      const p10 = (ya + xb) * 4;
      const p01 = (yb + xa) * 4;
      const p11 = (yb + xb) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const top =
          src[p00 + channel] + (src[p10 + channel] - src[p00 + channel]) * tx;
        const bottom =
          src[p01 + channel] + (src[p11 + channel] - src[p01 + channel]) * tx;
        out[at + channel] = Math.round(top + (bottom - top) * ty);
      }
    }
  }
}

/**
 * Общий лист из листов деталей. Деталь без листа (`null`) получает заливку `fill` (RGBA) — только у листов
 * нормалей и блеска, где её шейдер этот лист не читает; у листа цвета деталь без листа — отказ приложения.
 */
export function composeComboAtlas(layout, images, fill = [0, 0, 0, 255]) {
  const rgba = new Uint8Array(layout.width * layout.height * 4);
  for (let at = 0; at < rgba.length; at += 4) rgba.set(fill, at);
  const atlas = { width: layout.width, height: layout.height, rgba };
  layout.cells.forEach((cell, index) => {
    const image = images[index];
    if (
      image &&
      image.width > 0 &&
      image.height > 0 &&
      image.rgba?.length >= image.width * image.height * 4
    )
      blitComboCell(image, cell, atlas, layout.gutter);
  });
  return atlas;
}

/*
 * Нормаль детали в общий лист нормалей — в виде листов нормалей одежды игры: X в красном, Y в зелёном, Z в синем,
 * альфа 255. Опись 11.12 (mp_m_freemode_01, его вещи-пропы, player_zero): нормали одежды — DXT1 (136) и ATI2 (~40), у всех
 * X в красном; листа «красный 255, X в альфе» нет ни одного (DXT5 и A8 с «normal» в имени — маски складок `_ma1/_ma2`).
 * Шейдер ped берёт X из красного: заход 11.12 04:14 с прежним листом «красный 255, X в альфе» — шапка склейки темнее
 * штатной (137 против 206), на майке пятна. Поэтому X берётся из красного при любом сжатии детали — как её видит игра,
 * когда вещь стоит одна. Синий у DXT1 — как был, у прочих — из X и Y (у ATI2 синего в файле нет).
 */
export function comboNormalToGameLayout(rgba, format = "DXT1") {
  const out = new Uint8Array(rgba.length);
  const keepBlue = format === "DXT1" || format === "DXT5";
  for (let at = 0; at < rgba.length; at += 4) {
    const x = rgba[at];
    const y = rgba[at + 1];
    out[at] = x;
    out[at + 1] = y;
    if (keepBlue) out[at + 2] = rgba[at + 2];
    else {
      const nx = (x / 255) * 2 - 1;
      const ny = (y / 255) * 2 - 1;
      const zz = 1 - nx * nx - ny * ny;
      out[at + 2] = Math.round(((zz > 0 ? Math.sqrt(zz) : 0) + 1) * 127.5);
    }
    out[at + 3] = 255;
  }
  return out;
}

/** Плоская нормаль в виде общего листа (как у листов игры: 128, 128, 255). */
export const COMBO_FLAT_NORMAL = Object.freeze([128, 128, 255, 255]);

/** Ключ вещи игры, на которую ставится склейка: одна склейка на вещь (новая заменяет прежнюю). */
export function comboTargetKey(target) {
  return [
    target?.folder,
    target?.component,
    target?.drawable,
    target?.modelSuffix || "",
  ]
    .map((value) => String(value ?? "").toLowerCase())
    .join("|");
}

/** Запись склейки для повторной правки (кладётся в пакет установки): детали без путей к файлам и без лишнего. */
export function comboRecord(parts, target) {
  return {
    format: COMBO_FORMAT,
    version: COMBO_VERSION,
    target: comboTargetKey(target),
    parts: parts.map((part) => ({
      source: part.source,
      mode: part.mode,
      bone: part.bone,
      offset: [...part.offset],
      rotation: [...part.rotation],
      scale: part.scale,
      name: part.name,
      ...(part.source === "catalog"
        ? {
            modId: part.manifest.id,
            catalogModId: part.catalogModId,
            variant: part.variant,
          }
        : {}),
    })),
  };
}
