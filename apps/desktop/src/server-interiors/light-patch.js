/*
 * «Интерьеры серверов»: свет моделей (`LightAttributes` в `.ydr`) в цвет работы — байтами на месте (01.12.2026, простой режим, «Свет»).
 *
 * Свет лампы записан в самой модели: массив записей по 168 байт (`model-lights.js`). Здесь у каждой записи меняются только байты цвета (0x18…0x1a), у записей с
 * внешним цветом объёма — и они (0x54…0x56), и, если просили, сила (float по 0x1c, множитель). Всё остальное — положение, дальность, конус, корона, число записей,
 * вершины, материалы и листы — остаётся как в файле: длина данных прежняя, ресурс сжимается заново с прежним заголовком, как у ламп под мостами (`lamp-bridges.js`) и
 * у правки типов (`patchMloEntities`). Сигнальные огоньки (красная точка аварийки, зелёный «выход») остаются своего цвета — как у ламп под мостами.
 *
 * Чего правка не делает: запечённый в вершины свет и свечение плафонов (лист с эмиссией) этим не меняются, а свет живёт в модели — все её экземпляры в игре
 * светят одним цветом. Модель без записей света возвращается как была (`lights: 0`).
 */

import zlib from "node:zlib";
import { openResourceWith, RSC7_HEADER_BYTES } from "@modovik/ypt/resource-core";
import { deflateRaw, inflateResource } from "@modovik/native-rs";
import { hexToRgb, isIndicatorLight } from "@modovik/street-light-contract/lamps";

const LIGHT_STRIDE = 168;
const LIGHT_LIST = 0xb0;
const COLOUR = 0x18;
const INTENSITY = 0x1c;
const FLAGS = 0x20;
const FALLOFF = 0x2c;
const VOLUME_OUTER_COLOUR = 0x54;
/* Флаг «у объёма свой внешний цвет» — как у редактора фонарей. */
const VOLUME_OUTER_FLAG = 0x80000;
const MAX_LIGHTS = 4096;

/** Множитель силы света: от «погашен» до «вчетверо ярче»; 1 — как в игре. */
export const LIGHT_INTENSITY_RANGE = Object.freeze({ min: 0, max: 4, normal: 1 });

/**
 * Записи света в распакованных данных ресурса: `data` — байты системной части, `listAt` — где список, `count` — сколько записей. `rgb` (`{ r, g, b }` или `null`) —
 * новый цвет, `factor` — во сколько раз сила. Правит массив на месте; ответ `{ lights, skipped }` — сколько записей изменено и сколько оставлено сигнальными огоньками.
 */
export function restyleLightRecords(data, listAt, count, { rgb = null, factor = 1 } = {}) {
  if (listAt < 0 || count < 0 || count > MAX_LIGHTS || listAt + count * LIGHT_STRIDE > data.length) throw new Error("Список света модели выходит за её данные.");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let lights = 0;
  let skipped = 0;
  for (let index = 0; index < count; index += 1) {
    const at = listAt + index * LIGHT_STRIDE;
    const intensity = view.getFloat32(at + INTENSITY, true);
    const indicator = isIndicatorLight({
      colour: { r: data[at + COLOUR], g: data[at + COLOUR + 1], b: data[at + COLOUR + 2] },
      intensity,
      falloff: view.getFloat32(at + FALLOFF, true),
    });
    if (indicator) {
      skipped += 1;
      continue;
    }
    lights += 1;
    if (rgb) {
      data[at + COLOUR] = rgb.r;
      data[at + COLOUR + 1] = rgb.g;
      data[at + COLOUR + 2] = rgb.b;
      if (view.getUint32(at + FLAGS, true) & VOLUME_OUTER_FLAG) {
        data[at + VOLUME_OUTER_COLOUR] = rgb.r;
        data[at + VOLUME_OUTER_COLOUR + 1] = rgb.g;
        data[at + VOLUME_OUTER_COLOUR + 2] = rgb.b;
      }
    }
    if (factor !== 1) view.setFloat32(at + INTENSITY, intensity * factor, true);
  }
  return { lights, skipped };
}

function repack(raw, resource) {
  const level = resource.data.length > 8 * 1024 * 1024 ? 6 : zlib.constants.Z_BEST_COMPRESSION;
  const compressed = deflateRaw(resource.data, { level });
  const out = Buffer.alloc(RSC7_HEADER_BYTES + compressed.length);
  Buffer.from(raw.buffer, raw.byteOffset, RSC7_HEADER_BYTES).copy(out, 0);
  Buffer.from(compressed).copy(out, RSC7_HEADER_BYTES);
  return out;
}

/** Работа → что менять: `{ rgb, factor }` или `null`, когда правки нет (нет света в работе, цвет и сила как в игре). */
export function lightChangeOf(light) {
  if (!light) return null;
  const rgb = light.colour ? hexToRgb(light.colour) : null;
  const factor = Number.isFinite(light.intensity) ? Math.min(LIGHT_INTENSITY_RANGE.max, Math.max(LIGHT_INTENSITY_RANGE.min, light.intensity)) : 1;
  return rgb || factor !== 1 ? { rgb, factor } : null;
}

/**
 * Модель `.ydr` со светом, перекрашенным по `change` (`lightChangeOf`): `{ bytes, lights, skipped }`. Нет записей света — те же байты и `lights: 0`. Не ресурс или
 * файл, что не открывается, — ошибка, как у остальных правок моделей.
 */
export function restyleDrawableLights(bytes, change) {
  const raw = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!change) return { bytes: raw, lights: 0, skipped: 0 };
  const resource = openResourceWith(raw, inflateResource);
  const view = resource.view;
  const pointer = view.getBigUint64(LIGHT_LIST, true);
  const count = view.getUint16(LIGHT_LIST + 8, true);
  if (!pointer || !count) return { bytes: raw, lights: 0, skipped: 0 };
  const done = restyleLightRecords(resource.data, resource.at(pointer), count, change);
  if (!done.lights) return { bytes: raw, lights: 0, skipped: done.skipped };
  return { bytes: repack(raw, resource), lights: done.lights, skipped: done.skipped };
}
