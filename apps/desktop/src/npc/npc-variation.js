/*
 * Закрепление вариации NPC (13.12.2026).
 *
 * Игра при каждом появлении педа сама выбирает случайные вещи и расцветки из его раскладки (`<модель>.ymt`,
 * CPedVariationInfo): у клоуна по две вещи и три расцветки на каждую часть тела, плюс шляпа из трёх. Поэтому подмена
 * модели «клоуном» даёт каждый раз другого клоуна. Чтобы вид не менялся, в раскладке остаётся одна вещь с одной
 * расцветкой на часть тела и один проп с одной расцветкой: выбирать игре не из чего.
 *
 * Правка — счётчик и ёмкость массива (оба 16 бит) у вещей части тела, у расцветок первой вещи и у проп-массива
 * якоря, плюс один байт проп-массива. Сами записи и файлы моделей остаются на месте, размер ресурса не меняется.
 * Устройство раскладки — в `packages/clothing/ped-variation.js` (читатель); здесь тот же обход, но с записью.
 *
 * Чистый JS: распаковку и сжатие deflate отдаёт вызывающий (Node `zlib` или движок).
 */

import {
  openResourceWith,
  RSC7_HEADER_BYTES,
} from "@modovik/ypt/resource-core";

const NONE = 255;
const COMPONENT_COUNT = 12;
const COMPONENT_SIZE = 24;
const DRAWABLE_SIZE = 48;
const ANCHOR_SIZE = 24;

const refusal = (message) =>
  Object.assign(new Error(message), { code: "NPC_VARIATION" });

function open(bytes, inflateRaw) {
  try {
    return openResourceWith(bytes, inflateRaw);
  } catch (error) {
    throw refusal(`Файл не раскладка педа: ${error.message}`);
  }
}

/** Обход раскладки: места массивов вещей по частям тела и проп-массивов (смещения в распакованных данных). */
function walk(resource) {
  const { view, at } = resource;
  const size = resource.data.length;
  if (size < 80) throw refusal("Файл короче раскладки педа.");
  const blocksAt = at(view.getBigUint64(48, true));
  const blockCount = view.getInt16(76, true);
  if (blocksAt < 0 || blockCount <= 0 || blocksAt + blockCount * 16 > size)
    throw refusal("В файле нет таблицы блоков раскладки.");
  const blocks = [];
  for (let index = 0; index < blockCount; index += 1) {
    const offset = blocksAt + index * 16;
    blocks.push({
      length: view.getInt32(offset + 4, true),
      data: at(view.getBigUint64(offset + 8, true)),
    });
  }
  /* Массив Meta: указатель «блок с 1 (12 бит) и смещение (20 бит)» в +0, число в +8, ёмкость в +10. */
  const arrayAt = (field, item) => {
    const pointer = view.getUint32(field, true);
    const count = view.getUint16(field + 8, true);
    if (!pointer || !count) return { at: -1, count: 0, field };
    const block = blocks[(pointer & 0xfff) - 1];
    const start =
      block && block.data >= 0 ? block.data + ((pointer >>> 12) & 0xfffff) : -1;
    return start >= 0 && start + count * item <= size
      ? { at: start, count, field }
      : { at: -1, count: 0, field };
  };
  const root = blocks[view.getInt32(28, true) - 1] || null;
  if (!root || root.data < 0 || root.length < 112 || root.data + 112 > size)
    throw refusal("Нет корневого блока раскладки педа.");
  const info = root.data;
  const components = [];
  const list = arrayAt(info + 16, COMPONENT_SIZE);
  for (let index = 0; index < COMPONENT_COUNT; index += 1) {
    const slot = view.getUint8(info + 4 + index);
    if (slot === NONE || slot >= list.count) continue;
    const drawables = arrayAt(
      list.at + slot * COMPONENT_SIZE + 8,
      DRAWABLE_SIZE,
    );
    if (drawables.count) components.push({ index, drawables });
  }
  const anchors = arrayAt(info + 64 + 24, ANCHOR_SIZE);
  const props = [];
  for (let index = 0; index < anchors.count; index += 1) {
    const entry = anchors.at + index * ANCHOR_SIZE;
    const bytes = arrayAt(entry, 1);
    if (bytes.count) props.push({ bytes });
  }
  return { components, props };
}

/**
 * Сколько сочетаний игра может выбрать при появлении и закреплено ли уже всё: `{ choices, pinned }`.
 * Файл, который не раскладка педа, — отказ `NPC_VARIATION`.
 */
export function variationChoices(bytes, { inflateRaw }) {
  const resource = open(bytes, inflateRaw);
  const { view } = resource;
  const { components, props } = walk(resource);
  let choices = 1;
  let pinned = true;
  for (const { drawables } of components) {
    let textures = 1;
    for (let item = 0; item < drawables.count; item += 1)
      textures = Math.max(
        textures,
        view.getUint16(drawables.at + item * DRAWABLE_SIZE + 16, true),
      );
    choices *= drawables.count * textures;
    if (drawables.count > 1 || textures > 1) pinned = false;
  }
  for (const { bytes: list } of props) {
    choices *= list.count;
    if (list.count > 1) pinned = false;
  }
  return { choices, pinned };
}

/**
 * Раскладка с закреплённой вариацией: по одной вещи и одной расцветке на часть тела, один проп с одной расцветкой.
 * `bytes` — весь файл `.ymt` (RSC7), результат — в том же виде. Уже закреплённая раскладка возвращается как есть.
 */
export function pinVariation(bytes, { inflateRaw, deflateRaw }) {
  const resource = open(bytes, inflateRaw);
  const { components, props } = walk(resource);
  const data = Uint8Array.from(resource.data);
  const view = new DataView(data.buffer);
  let edits = 0;
  const setCount = (field, value) => {
    for (const at of [field + 8, field + 10])
      if (view.getUint16(at, true) !== value) {
        view.setUint16(at, value, true);
        edits += 1;
      }
  };
  for (const { drawables } of components) {
    /* Расцветки первой вещи: поле массива лежит в её записи по +8. */
    setCount(drawables.at + 8, 1);
    setCount(drawables.field, 1);
  }
  for (const { bytes: list } of props) {
    setCount(list.field, 1);
    if (data[list.at] !== 1) {
      data[list.at] = 1;
      edits += 1;
    }
  }
  if (!edits) return bytes;
  const body = deflateRaw(data);
  const out = new Uint8Array(RSC7_HEADER_BYTES + body.length);
  out.set(bytes.subarray(0, RSC7_HEADER_BYTES), 0);
  out.set(body, RSC7_HEADER_BYTES);
  return out;
}
