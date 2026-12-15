/*
 * Новые огни вдали в парах `lodlights_*` / `distlodlights_*` (ТЗ 14.12.2026, «Фонари вдоль трасс»): у наших столбов нет
 * огня на горизонте, и цепочка пропадает дальше `lodDist` столба. Новая карта в пакете игре неизвестна (так же, как у
 * сущностей — `map-entities-append.js`), поэтому точки дописываются в существующие пары набора.
 *
 * Пара — две Meta-карты (RSC7 версии 2) с одинаковым числом огней по столбцам:
 *
 *   • `lodlights_*` — `CLODLight` (`LODLightsSOA`, смещение 256 в `CMapData`): направление (3 × f32), спад, показатель
 *     спада, `timeAndStateFlags`, `hash` (по 4 байта), внутренний и внешний углы конуса, блик (по байту);
 *   • `distlodlights_*` — `CDistantLODLight` (`DistantLODLightsSOA`, смещение 392): точка (3 × f32) и `RGBI` (4 байта:
 *     синий, зелёный, красный, яркость).
 *
 * Каждый столбец — массив (указатель на блок данных, число, ёмкость). Блок данных у столбца свой, поэтому прежний
 * системный сегмент остаётся на месте байт в байт (адреса и указатели те же), а новое ложится следом одной страницей:
 *
 *   • для каждого столбца — новый блок «прежние огни + новые» (прежний остаётся мёртвым грузом);
 *   • новая таблица блоков (прежние записи как были + новые), на неё смотрит корень;
 *   • у каждого столбца — указатель на новый блок, число и ёмкость.
 *
 * Прежние огни — те же байты в тех же местах столбцов; `numStreetLights` и `category` пары не меняются. Рамки карты
 * (сущностей и стриминга) расширяются, только если точка выходит за рамку сущностей: ровно настолько, насколько надо
 * (с запасом метр), стриминг — до рамки сущностей. Файл, в который нечего дописывать, не пересобирается.
 */

import zlib from "node:zlib";
import {
  openResourceWith,
  readResourceHeader,
  RSC7_HEADER_BYTES,
  SYSTEM_BASE,
} from "@modovik/ypt/resource-core";
import { deflateRaw, inflateResource } from "@modovik/native-rs";
import {
  BLOCK_BYTES,
  align,
  metaPointer,
  openMetaParts,
  singlePageFlags,
} from "./map-entities-append.js";

/* `CMapData`: рамки и положение двух структур огней. */
const MAP_STREAMING_MIN = 32;
const MAP_STREAMING_MAX = 48;
const MAP_ENTITIES_MIN = 64;
const MAP_ENTITIES_MAX = 80;
const LOD_SOA = 256;
const DISTANT_SOA = 392;
const DISTANT_STREET_LIGHTS = 40;
const DISTANT_CATEGORY = 42;
/* Запас рамки у точки, вышедшей за неё (метры). */
const EXTENT_MARGIN = 1;

/* Столбцы: [имя, смещение заголовка массива в структуре, байт на элемент]. */
export const LOD_COLUMNS = Object.freeze([
  ["direction", 8, 12],
  ["falloff", 24, 4],
  ["falloffExponent", 40, 4],
  ["timeAndStateFlags", 56, 4],
  ["hash", 72, 4],
  ["coneInnerAngle", 88, 1],
  ["coneOuterAngleOrCapExt", 104, 1],
  ["coronaIntensity", 120, 1],
]);
export const DISTANT_COLUMNS = Object.freeze([
  ["position", 8, 12],
  ["RGBI", 24, 4],
]);

/* Карта как Meta-ресурс: байты, ресурс, разбор блоков и корень `CMapData`. */
function openMap(bytes, what) {
  const raw = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const header = readResourceHeader(raw);
  if (header.version !== 2 || header.graphicsSize)
    throw new Error(`${what}: не Meta-ресурс.`);
  const resource = openResourceWith(raw, inflateResource);
  const parts = openMetaParts(resource);
  const mapAt = parts.blocks[parts.rootBlock - 1]?.dataAt ?? -1;
  if (mapAt < 0) throw new Error(`${what}: корень карты не найден.`);
  return { raw, header, resource, view: resource.view, parts, mapAt };
}

/* Столбцы структуры: заголовок массива, число элементов, где лежат данные и как названа структура блока. */
function columnsOf(map, soaAt, columns, what) {
  return columns.map(([name, at, size]) => {
    const headerAt = map.mapAt + soaAt + at;
    const pointer = map.view.getBigUint64(headerAt, true);
    const count = map.view.getUint16(headerAt + 8, true);
    const dataAt = count ? map.parts.resolve(pointer) : -1;
    const struct = count ? map.parts.blockOf(pointer)?.name : 0;
    if (
      count &&
      (dataAt < 0 ||
        !struct ||
        dataAt + count * size > map.resource.data.length)
    )
      throw new Error(`${what}: столбец ${name} не прочитан.`);
    return { name, headerAt, size, count, dataAt, struct };
  });
}

function sameCount(columns, what) {
  const count = columns[0].count;
  if (!count || columns.some((column) => column.count !== count))
    throw new Error(`${what}: столбцы огней пусты или разной длины.`);
  return count;
}

const extentOf = (map, minAt, maxAt) => ({
  min: [0, 4, 8].map((offset) =>
    map.view.getFloat32(map.mapAt + minAt + offset, true),
  ),
  max: [0, 4, 8].map((offset) =>
    map.view.getFloat32(map.mapAt + maxAt + offset, true),
  ),
});

/**
 * Пара огней вдали: число огней, категория (0 — малые, 1 — средние, 2 — большие), число уличных и рамки сущностей
 * обеих карт: `{ count, category, streetLights, lodBox, distantBox }`. Пара без огней или с разной длиной столбцов — отказ.
 */
export function readLodPairInfo(lodBytes, distantBytes) {
  const lod = openMap(lodBytes, "Карта LOD-огней");
  const distant = openMap(distantBytes, "Карта дальних огней");
  const lodCount = sameCount(
    columnsOf(lod, LOD_SOA, LOD_COLUMNS, "Карта LOD-огней"),
    "Карта LOD-огней",
  );
  const distantCount = sameCount(
    columnsOf(distant, DISTANT_SOA, DISTANT_COLUMNS, "Карта дальних огней"),
    "Карта дальних огней",
  );
  if (lodCount !== distantCount)
    throw new Error("Пара огней: в картах разное число огней.");
  return {
    count: lodCount,
    category: distant.view.getUint16(
      distant.mapAt + DISTANT_SOA + DISTANT_CATEGORY,
      true,
    ),
    streetLights: distant.view.getUint16(
      distant.mapAt + DISTANT_SOA + DISTANT_STREET_LIGHTS,
      true,
    ),
    lodBox: extentOf(lod, MAP_ENTITIES_MIN, MAP_ENTITIES_MAX),
    distantBox: extentOf(distant, MAP_ENTITIES_MIN, MAP_ENTITIES_MAX),
  };
}

/**
 * Огни пары как есть (для проверки и тестов): `[{ position, direction, falloff, falloffExponent, flags, hash,
 * coneInnerAngle, coneOuterAngle, coronaIntensity, intensity, colour }]`.
 */
export function readLodPairLights(lodBytes, distantBytes) {
  const lod = openMap(lodBytes, "Карта LOD-огней");
  const distant = openMap(distantBytes, "Карта дальних огней");
  const l = Object.fromEntries(
    columnsOf(lod, LOD_SOA, LOD_COLUMNS, "Карта LOD-огней").map((column) => [
      column.name,
      column,
    ]),
  );
  const d = Object.fromEntries(
    columnsOf(distant, DISTANT_SOA, DISTANT_COLUMNS, "Карта дальних огней").map(
      (column) => [column.name, column],
    ),
  );
  const count = sameCount(Object.values(l), "Карта LOD-огней");
  const vec = (map, column, index) =>
    [0, 4, 8].map((offset) =>
      map.view.getFloat32(column.dataAt + index * 12 + offset, true),
    );
  const lights = [];
  for (let index = 0; index < count; index += 1) {
    const word = distant.view.getUint32(d.RGBI.dataAt + index * 4, true);
    lights.push({
      position: vec(distant, d.position, index),
      direction: vec(lod, l.direction, index),
      falloff: lod.view.getFloat32(l.falloff.dataAt + index * 4, true),
      falloffExponent: lod.view.getFloat32(
        l.falloffExponent.dataAt + index * 4,
        true,
      ),
      flags: lod.view.getUint32(l.timeAndStateFlags.dataAt + index * 4, true),
      hash: lod.view.getUint32(l.hash.dataAt + index * 4, true),
      coneInnerAngle: lod.view.getUint8(l.coneInnerAngle.dataAt + index),
      coneOuterAngle: lod.view.getUint8(
        l.coneOuterAngleOrCapExt.dataAt + index,
      ),
      coronaIntensity: lod.view.getUint8(l.coronaIntensity.dataAt + index),
      intensity: word >>> 24,
      colour: { r: (word >>> 16) & 255, g: (word >>> 8) & 255, b: word & 255 },
    });
  }
  return lights;
}

const byte = (value) =>
  Math.max(0, Math.min(255, Math.round(Number(value) || 0)));
const colourWord = ({ intensity, colour }) =>
  ((byte(intensity) << 24) |
    (byte(colour.r) << 16) |
    (byte(colour.g) << 8) |
    byte(colour.b)) >>>
  0;

/* Что кладётся в каждый столбец: байты новых элементов по порядку огней. */
function lodItems(lights) {
  const items = Object.fromEntries(
    LOD_COLUMNS.map(([name, , size]) => [
      name,
      new Uint8Array(lights.length * size),
    ]),
  );
  const view = Object.fromEntries(
    Object.entries(items).map(([name, array]) => [
      name,
      new DataView(array.buffer),
    ]),
  );
  lights.forEach((light, index) => {
    light.direction.forEach((value, axis) =>
      view.direction.setFloat32(index * 12 + axis * 4, value, true),
    );
    view.falloff.setFloat32(index * 4, light.falloff, true);
    view.falloffExponent.setFloat32(index * 4, light.falloffExponent, true);
    view.timeAndStateFlags.setUint32(index * 4, light.flags >>> 0, true);
    view.hash.setUint32(index * 4, light.hash >>> 0, true);
    items.coneInnerAngle[index] = byte(light.coneInnerAngle);
    items.coneOuterAngleOrCapExt[index] = byte(light.coneOuterAngle);
    items.coronaIntensity[index] = byte(light.coronaIntensity);
  });
  return items;
}

function distantItems(lights) {
  const items = Object.fromEntries(
    DISTANT_COLUMNS.map(([name, , size]) => [
      name,
      new Uint8Array(lights.length * size),
    ]),
  );
  const view = Object.fromEntries(
    Object.entries(items).map(([name, array]) => [
      name,
      new DataView(array.buffer),
    ]),
  );
  lights.forEach((light, index) => {
    light.position.forEach((value, axis) =>
      view.position.setFloat32(index * 12 + axis * 4, value, true),
    );
    view.RGBI.setUint32(index * 4, colourWord(light), true);
  });
  return items;
}

/* Рамка выросла, только если точка вышла за неё; стриминг — не меньше рамки сущностей. */
function growExtents(map, out, lights) {
  const at = (offset) => map.mapAt + offset;
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const light of lights)
    light.position.forEach((value, axis) => {
      low[axis] = Math.min(low[axis], value);
      high[axis] = Math.max(high[axis], value);
    });
  let grown = false;
  for (let axis = 0; axis < 3; axis += 1) {
    const minAt = at(MAP_ENTITIES_MIN) + axis * 4;
    const maxAt = at(MAP_ENTITIES_MAX) + axis * 4;
    if (low[axis] < out.getFloat32(minAt, true)) {
      out.setFloat32(minAt, low[axis] - EXTENT_MARGIN, true);
      grown = true;
    }
    if (high[axis] > out.getFloat32(maxAt, true)) {
      out.setFloat32(maxAt, high[axis] + EXTENT_MARGIN, true);
      grown = true;
    }
  }
  if (!grown) return false;
  for (let axis = 0; axis < 3; axis += 1) {
    const entityMin = out.getFloat32(at(MAP_ENTITIES_MIN) + axis * 4, true);
    const entityMax = out.getFloat32(at(MAP_ENTITIES_MAX) + axis * 4, true);
    const streamMin = at(MAP_STREAMING_MIN) + axis * 4;
    const streamMax = at(MAP_STREAMING_MAX) + axis * 4;
    out.setFloat32(
      streamMin,
      Math.min(out.getFloat32(streamMin, true), entityMin),
      true,
    );
    out.setFloat32(
      streamMax,
      Math.max(out.getFloat32(streamMax, true), entityMax),
      true,
    );
  }
  return true;
}

/* Одна карта: столбцы структуры `soaAt` с новыми элементами; возвращает `{ bytes, grown }`. */
function growMap(map, soaAt, columns, items, lights, what) {
  const { resource, view, parts, header, raw } = map;
  const found = columnsOf(map, soaAt, columns, what);
  const old = sameCount(found, what);
  const total = old + lights.length;
  if (total > 0xffff) throw new Error(`${what}: огней больше 65535.`);

  /* Новое — следом за прежним сегментом. */
  let cursor = align(resource.systemSize);
  const placed = found.map((column, slot) => {
    const at = cursor;
    cursor = align(cursor + total * column.size);
    return { column, at, index: parts.blocks.length + slot };
  });
  const tableAt = cursor;
  const tableCount = parts.blocks.length + found.length;
  cursor = align(tableAt + tableCount * BLOCK_BYTES);
  const page = singlePageFlags(cursor, header.systemFlags >>> 28);
  const data = new Uint8Array(page.size);
  data.set(resource.data.subarray(0, resource.systemSize), 0);
  const out = new DataView(data.buffer);

  /* Столбцы: прежние байты и новые следом. */
  for (const { column, at } of placed) {
    data.set(
      resource.data.subarray(column.dataAt, column.dataAt + old * column.size),
      at,
    );
    data.set(items[column.name], at + old * column.size);
  }

  /* Таблица блоков: прежние как были, затем блоки столбцов. */
  parts.blocks.forEach((block, slot) => {
    const entry = tableAt + slot * BLOCK_BYTES;
    out.setUint32(entry, block.name, true);
    out.setInt32(entry + 4, block.length, true);
    out.setBigUint64(entry + 8, block.address, true);
  });
  for (const { column, at, index } of placed) {
    const entry = tableAt + index * BLOCK_BYTES;
    out.setUint32(entry, column.struct >>> 0, true);
    out.setInt32(entry + 4, total * column.size, true);
    out.setBigUint64(entry + 8, BigInt(SYSTEM_BASE + at), true);
  }

  /* Корень: таблица блоков; страниц системной части — одна. */
  out.setBigUint64(parts.rootAt + 0x30, BigInt(SYSTEM_BASE + tableAt), true);
  out.setInt16(parts.rootAt + 0x4c, tableCount, true);
  const pagesAt = resource.at(view.getBigUint64(parts.rootAt + 8, true));
  if (pagesAt >= 0) {
    out.setUint8(pagesAt + 8, 1);
    out.setUint8(pagesAt + 9, 0);
  }

  /* Заголовки массивов: указатель на новый блок, число и ёмкость. */
  for (const { column, index } of placed) {
    out.setBigUint64(column.headerAt, metaPointer(index, 0), true);
    out.setUint16(column.headerAt + 8, total, true);
    out.setUint16(column.headerAt + 10, total, true);
  }
  const grown = growExtents(map, out, lights);

  const compressed = deflateRaw(data, {
    level: zlib.constants.Z_BEST_COMPRESSION,
  });
  const file = Buffer.alloc(RSC7_HEADER_BYTES + compressed.length);
  Buffer.from(raw.buffer, raw.byteOffset, RSC7_HEADER_BYTES).copy(file, 0);
  file.writeUInt32LE(page.flags >>> 0, 8);
  compressed.copy(file, RSC7_HEADER_BYTES);
  return { bytes: file, grown };
}

/**
 * Пара с новыми огнями: `lights` — `[{ position, direction, falloff, falloffExponent, flags, hash, coneInnerAngle,
 * coneOuterAngle, coronaIntensity, intensity, colour: { r, g, b } }]`. Возвращает `{ lod, distant, count, grown }` (новые
 * байты обеих карт; `grown` — выросла ли рамка) или `null`, если дописывать нечего. Пара без огней или с разной длиной
 * столбцов — отказ: блоку пустого столбца нечем назвать структуру.
 */
export function appendLodLights(lodBytes, distantBytes, lights) {
  if (!lights?.length) return null;
  for (const light of lights) {
    const numbers = [
      ...light.position,
      ...light.direction,
      light.falloff,
      light.falloffExponent,
    ];
    if (numbers.some((value) => !Number.isFinite(value)))
      throw new RangeError("Огонь вдали: число не конечное.");
  }
  const lod = openMap(lodBytes, "Карта LOD-огней");
  const distant = openMap(distantBytes, "Карта дальних огней");
  const lodCount = sameCount(
    columnsOf(lod, LOD_SOA, LOD_COLUMNS, "Карта LOD-огней"),
    "Карта LOD-огней",
  );
  const distantCount = sameCount(
    columnsOf(distant, DISTANT_SOA, DISTANT_COLUMNS, "Карта дальних огней"),
    "Карта дальних огней",
  );
  if (lodCount !== distantCount)
    throw new Error("Пара огней: в картах разное число огней.");
  const lodOut = growMap(
    lod,
    LOD_SOA,
    LOD_COLUMNS,
    lodItems(lights),
    lights,
    "Карта LOD-огней",
  );
  const distantOut = growMap(
    distant,
    DISTANT_SOA,
    DISTANT_COLUMNS,
    distantItems(lights),
    lights,
    "Карта дальних огней",
  );
  return {
    lod: lodOut.bytes,
    distant: distantOut.bytes,
    count: lights.length,
    grown: lodOut.grown || distantOut.grown,
  };
}
