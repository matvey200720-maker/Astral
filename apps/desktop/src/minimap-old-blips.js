/*
 * Значки новее таблицы чужого фильма мини-карты (21.12.2026, тикет «Majestic: пропали значки на карте паузы»).
 *
 * Редукс мини-карты кладёт свой `minimap.gfx` целиком. Фильм сделан под сборку игры своего времени: в его таблице значков
 * (`Blips.getListOfBlips` — имена `radar_*` по номерам спрайтов) меньше записей, чем у фильма игры сегодня (у штатного 966).
 * Метка с номером за концом таблицы на карте не рисуется вовсе. Из ста пакетов каталога с `minimap.gfx` штатной таблицы
 * достигают два: у 49 таблица 922, у NICK V4 — 867, и всё, что игра добавила позже (недвижимость, пожарные, медкурьер…),
 * пропадает из мини-карты и карты паузы.
 *
 * Здесь недостающие значки пересаживаются из штатного фильма игры (`update_backup.rpf` или исходная копия) в чужой:
 *   — имена дописываются в массив `getListOfBlips` (пул констант и по записи `push` на имя; размеры функции и тега правятся);
 *   — спрайты `radar_*` из штатного фильма копируются под новыми номерами вместе с фигурами и вложенными клипами,
 *     растровая заливка перенацеливается на внешнюю картинку фильма пакета (по имени листа) и пересчитывается так,
 *     чтобы клетка листа осталась той же (положение клетки в долях листа, а не в точках объявленного размера);
 *   — экспорты новых символов — отдельным тегом `ExportAssets`.
 * Форма радара, рамки и всё остальное в фильме пакета не трогаются.
 *
 * Клетку берёт игра из листа `blips_texturesheet*` в `minimap.ytd`: если у пакета свой словарь с другой раскладкой листа
 * (NG_3 1024×256 у старых редуксов) или клетка в нём пуста, значок пересадить нельзя — он остаётся без картинки, и
 * вызывающий называет его в итоге установки. Пиксели листов этот модуль не меняет.
 *
 * Номера новых символов — из своего диапазона `OLD_BLIPS_ID_BASE…+8999`, куда не доходят ни накладки радара
 * (59000…), ни сборщик мини-карты (от 65000).
 */

import { decodeBlocks, writeDdsHeader } from "@modovik/dds";
import { readGfx, readShape } from "@modovik/gfx";
import {
  readBlipSpriteNames,
  readBlipTable,
  realRect,
} from "./blip-icon-cells.js";
import {
  SCALEFORM_TAG,
  SWF_TAG,
  defineExternalImage,
  indexSwf,
  parseSwfTags,
  readMatrix,
  swfTag,
  uncompressedScaleform,
  writeMatrix,
} from "./scaleform-swf.js";

export const OLD_BLIPS_ID_BASE = 50000;
export const OLD_BLIPS_ID_LIMIT = OLD_BLIPS_ID_BASE + 8999;

const SHAPE_CODES = new Set([
  SWF_TAG.DEFINE_SHAPE,
  SWF_TAG.DEFINE_SHAPE2,
  SWF_TAG.DEFINE_SHAPE3,
  SWF_TAG.DEFINE_SHAPE4,
]);
/* Теги спрайта, что можно копировать байтами: конец, кадр, размещение, снятие, метка кадра. */
const SPRITE_TAGS = new Set([
  SWF_TAG.END,
  SWF_TAG.SHOW_FRAME,
  SWF_TAG.PLACE_OBJECT2,
  SWF_TAG.REMOVE_OBJECT2,
  43,
]);
const ACTION = Object.freeze({
  CONSTANT_POOL: 0x88,
  PUSH: 0x96,
  JUMP: 0x99,
  IF: 0x9d,
  WITH: 0x94,
  TRY: 0x8f,
  FUNCTION: 0x9b,
  FUNCTION2: 0x8e,
});
/* Доля клетки листа с видимыми точками, ниже которой клетка считается пустой. */
const COVERAGE_MIN = 0.02;

/*
 * Размеры листов штатного словаря `minimap.ytd` в игре (снято с `update_backup.rpf` сборки 12.08): раскладку, в которой
 * клетки значков позже 921-го, ждёт штатный фильм. Лист пакета другого размера хранит другое — клетки штатного фильма на нём
 * не те (у ~50 редуксов `blips_texturesheet_ng_3` 1024×256 вместо 1024×512).
 */
export const STOCK_SHEET_DIMS = Object.freeze(
  new Map([
    ["blips_texturesheet", { width: 512, height: 256 }],
    ["blips_texturesheet_ng", { width: 1024, height: 1024 }],
    ["blips_texturesheet_ng_2", { width: 1024, height: 1024 }],
    ["blips_texturesheet_ng_3", { width: 1024, height: 512 }],
  ]),
);

const PLACEHOLDER_NAME = /^radar_placeholder_\d+$/;

class Skip extends Error {}

/* ---------------------------------------------------------------- атлас клеток из штатного словаря */

/*
 * Клетки, которым нет места на листах пакета (лист другого размера или клетка пуста), берутся из штатного словаря игры блоками
 * DXT5 как есть и складываются в одну новую текстуру — её пакету добавляет установка (`minimap-old-blips-install.js`), а фильм
 * объявляет её внешней картинкой. Так у значка остаётся тот же рисунок, что у штатного, а прежние листы пакета не трогаются.
 * Каждая клетка копируется с запасом до границ блоков 4×4: билинейная выборка у краёв видит те же точки, что на штатном листе.
 */
export const ATLAS_NAME = "astral_blips_more";
/* Приставка семейства для `ytd-texture-set` (помощник RPF): строчные буквы, цифры и `_`, оканчивается на `_`, текстура семейства
   начинается с неё (`^[a-z][a-z0-9_]{2,31}_$`). С самим именем атласа без `_` на конце помощник отказывает. */
export const ATLAS_FAMILY = "astral_blips_";
const ATLAS_WIDTH = 1024;
const ATLAS_MAX_HEIGHT = 1024;
const BLOCK_SIDE = 4;
const DXT5_BLOCK = 16;

const floorTo = (value, step) => Math.floor(value / step) * step;
const ceilTo = (value, step) => Math.ceil(value / step) * step;
const powerOfTwoAtLeast = (value) => {
  let size = 4;
  while (size < value) size *= 2;
  return size;
};

export function createAtlas(stockSheets) {
  const placed = new Map();
  const order = [];
  let cursorX = 0;
  let cursorY = 0;
  let rowHeight = 0;
  return {
    /** Место клетки (в точках штатного листа, дробных) в атласе: сдвиг блока и положение. */
    place(sheetName, rect) {
      const sheet = stockSheets.get(sheetName);
      /* Запас в точку со всех сторон: билинейная выборка у края клетки читает соседние точки, как на штатном листе. */
      const x0 = Math.max(0, floorTo(rect.x0 - 1, BLOCK_SIDE));
      const y0 = Math.max(0, floorTo(rect.y0 - 1, BLOCK_SIDE));
      const x1 = Math.min(sheet.width, ceilTo(rect.x1 + 1, BLOCK_SIDE));
      const y1 = Math.min(sheet.height, ceilTo(rect.y1 + 1, BLOCK_SIDE));
      const key = `${sheetName}|${x0},${y0},${x1},${y1}`;
      if (placed.has(key)) return placed.get(key);
      const width = x1 - x0;
      const height = y1 - y0;
      if (!(width > 0 && height > 0 && width <= ATLAS_WIDTH))
        throw new Skip("клетка штатного листа не помещается в атлас");
      if (cursorX + width > ATLAS_WIDTH) {
        cursorX = 0;
        cursorY += rowHeight;
        rowHeight = 0;
      }
      /* Помощник RPF не кладёт в словарь текстуру выше 1024 точек (`ytd-texture-set`): что не влезло, остаётся без значка. */
      if (cursorY + height > ATLAS_MAX_HEIGHT)
        throw new Skip(
          `атлас ${ATLAS_NAME} заполнен: выше ${ATLAS_MAX_HEIGHT} точек текстура в словарь не ляжет`,
        );
      const item = {
        key,
        sheetName,
        x0,
        y0,
        width,
        height,
        ax: cursorX,
        ay: cursorY,
      };
      cursorX += width;
      rowHeight = Math.max(rowHeight, height);
      placed.set(key, item);
      order.push(item);
      return item;
    },
    mark: () => ({ count: order.length, cursorX, cursorY, rowHeight }),
    reset(mark) {
      while (order.length > mark.count) placed.delete(order.pop().key);
      ({ cursorX, cursorY, rowHeight } = mark);
    },
    get used() {
      return order.length;
    },
    /** DDS атласа: блоки штатных листов на своих местах, остальное прозрачно. */
    build() {
      const height = powerOfTwoAtLeast(cursorY + rowHeight);
      const perRow = ATLAS_WIDTH / BLOCK_SIDE;
      const data = Buffer.alloc(perRow * (height / BLOCK_SIDE) * DXT5_BLOCK);
      for (const item of order) {
        const sheet = stockSheets.get(item.sheetName);
        const source = sheet.levels[0];
        const sourcePerRow = Math.ceil(sheet.width / BLOCK_SIDE);
        const rowBytes = (item.width / BLOCK_SIDE) * DXT5_BLOCK;
        for (let row = 0; row < item.height / BLOCK_SIDE; row += 1) {
          const from =
            ((item.y0 / BLOCK_SIDE + row) * sourcePerRow +
              item.x0 / BLOCK_SIDE) *
            DXT5_BLOCK;
          const to =
            ((item.ay / BLOCK_SIDE + row) * perRow + item.ax / BLOCK_SIDE) *
            DXT5_BLOCK;
          source.copy(data, to, from, from + rowBytes);
        }
      }
      const header = Buffer.from(
        writeDdsHeader({
          width: ATLAS_WIDTH,
          height,
          mipLevels: 1,
          format: "DXT5",
        }),
      );
      return {
        width: ATLAS_WIDTH,
        height,
        cells: order.length,
        dds: Buffer.concat([header, data]),
      };
    },
  };
}

/* Доля непрозрачных точек в клетке штатного листа (лист разжимается один раз). */
function stockCoverage(sheet, rect) {
  sheet.pixels ??= decodeBlocks(
    sheet.format,
    sheet.levels[0],
    sheet.width,
    sheet.height,
  );
  let total = 0;
  let solid = 0;
  for (let y = rect.y0; y < rect.y1; y += 1)
    for (let x = rect.x0; x < rect.x1; x += 1) {
      total += 1;
      if (sheet.pixels[(y * sheet.width + x) * 4 + 3] > 8) solid += 1;
    }
  return total ? solid / total : 0;
}

/** Почему клетки значка нельзя взять из штатного словаря в атлас (`null` — можно). */
function atlasMisfit(cells, stockSheets) {
  for (const cell of cells) {
    const sheet = stockSheets.get(cell.sheet);
    if (!sheet) return `в штатном словаре нет листа ${cell.sheet}`;
    if (sheet.format !== "DXT5")
      return `лист ${cell.sheet} штатного словаря — ${sheet.format}, не DXT5`;
    const rect = realRect(cell, sheet);
    if (!(rect.x1 > rect.x0 && rect.y1 > rect.y0))
      return `клетка листа ${cell.sheet} вне листа`;
    if (stockCoverage(sheet, rect) < COVERAGE_MIN)
      return `клетка листа ${cell.sheet} пуста и в штатном словаре`;
  }
  return null;
}

/* ---------------------------------------------------------------- AVM1: имена в массиве `getListOfBlips` */

/* Действия тега DoInitAction подряд: `{ at, code, length, total }`; тела функций идут тем же потоком. */
function actionsOf(buffer, start, end) {
  const list = [];
  let at = start;
  while (at < end) {
    const code = buffer[at];
    if (code < 0x80) {
      list.push({ at, code, length: 0, total: 1 });
      at += 1;
      continue;
    }
    if (at + 3 > end) throw new Error("AVM1: обрезано действие.");
    const length = buffer.readUInt16LE(at + 1);
    if (at + 3 + length > end)
      throw new Error("AVM1: действие выходит за конец тега.");
    list.push({ at, code, length, total: 3 + length });
    at += 3 + length;
  }
  return list;
}

/* Пул констант тега: строки и положение. */
function poolOf(buffer, action) {
  const count = buffer.readUInt16LE(action.at + 3);
  const strings = [];
  let at = action.at + 5;
  const end = action.at + action.total;
  for (let step = 0; step < count; step += 1) {
    const zero = buffer.indexOf(0, at);
    if (zero < 0 || zero >= end)
      throw new Error("AVM1: строка пула не закрыта.");
    strings.push(buffer.toString("latin1", at, zero));
    at = zero + 1;
  }
  if (at !== end) throw new Error("AVM1: пул констант длиннее своих строк.");
  return strings;
}

/** Тег DoInitAction с массивом имён значков (`getListOfBlips`) или `null`. */
function blipNamesTag(film, index) {
  for (const tag of index.tags) {
    if (tag.code !== SWF_TAG.DO_INIT_ACTION || tag.length < 8) continue;
    const first = tag.payloadStart + 2;
    if (film[first] !== ACTION.CONSTANT_POOL) continue;
    try {
      const pool = poolOf(film, {
        at: first,
        total: 3 + film.readUInt16LE(first + 1),
      });
      if (
        pool.includes("getListOfBlips") &&
        pool.includes("radar_higher") &&
        pool.includes("push")
      )
        return { tag, pool };
    } catch {
      /* не наш тег */
    }
  }
  return null;
}

/* Индекс константы, что кладёт действие Push первым значением: тип 8 — один байт, 9 — два. */
function pushedConstant(film, action) {
  if (action.code !== ACTION.PUSH || action.length < 2) return -1;
  const type = film[action.at + 3];
  if (type === 8) return film[action.at + 4];
  if (type === 9) return film.readUInt16LE(action.at + 4);
  return -1;
}

/**
 * Дописывает имена в конец массива `getListOfBlips`: новые строки — в конец пула, по записи
 * `Push имя, 1, регистр 1, "push"; CallMethod; Pop` перед возвратом массива. `renamed` (номер → `{ from, to }`) меняет имя
 * уже стоящей записи прямо в пуле — инструкции при этом не трогаются. Возвращает новый фильм.
 * Бросает, если код устроен не так, как у игры (чужой фильм остаётся как есть).
 */
export function appendBlipNames(filmBuffer, added, renamed = new Map()) {
  const film = uncompressedScaleform(filmBuffer);
  const index = indexSwf(film);
  const found = blipNamesTag(film, index);
  if (!found)
    throw new Error("В фильме нет массива имён значков (getListOfBlips).");
  const { tag, pool } = found;
  const actions = actionsOf(film, tag.payloadStart + 2, tag.end);
  const poolAction = actions[0];
  const pushIndex = pool.indexOf("push");
  const isRecord = (at) => {
    const action = actions[at];
    return (
      action?.code === ACTION.PUSH &&
      action.length >= 10 &&
      String(pool[pushedConstant(film, action)]).startsWith("radar_") &&
      actions[at + 1]?.code === 0x52 &&
      actions[at + 2]?.code === 0x17
    );
  };
  let at = actions.findIndex(
    (action) => pool[pushedConstant(film, action)] === "radar_higher",
  );
  if (at < 0 || !isRecord(at))
    throw new Error("В getListOfBlips нет записей имён.");
  const first = at;
  while (isRecord(at)) at += 3;
  /* Константы записей по номеру спрайта: имя меняется, только если на эту константу ссылается одна запись. */
  const constants = [];
  for (let record = first; record < at; record += 3)
    constants.push(pushedConstant(film, actions[record]));
  const strings = [...pool];
  for (const [sprite, { from, to }] of renamed) {
    const constant = constants[sprite];
    if (
      strings[constant] !== from ||
      constants.indexOf(constant) !== constants.lastIndexOf(constant)
    )
      throw new Error("В getListOfBlips имя стоит не там, где ждали.");
    strings[constant] = to;
  }
  const closing = actions[at];
  /* Дальше — Push регистра 1 (`04 01`) и Return (0x3e): массив возвращается. */
  if (
    closing?.code !== ACTION.PUSH ||
    closing.length !== 2 ||
    film[closing.at + 3] !== 0x04 ||
    actions[at + 1]?.code !== 0x3e
  )
    throw new Error("getListOfBlips заканчивается не так, как у игры.");
  const insertAt = closing.at;

  const constantOf = (value) =>
    value < 256
      ? Buffer.from([8, value])
      : Buffer.from([9, value & 0xff, value >> 8]);
  const firstNew = pool.length;
  const recordFor = (slot) => {
    const payload = Buffer.concat([
      constantOf(firstNew + slot),
      Buffer.from([0x07, 1, 0, 0, 0, 0x04, 1]),
      constantOf(pushIndex),
    ]);
    const head = Buffer.alloc(3);
    head[0] = ACTION.PUSH;
    head.writeUInt16LE(payload.length, 1);
    /* Запись целиком: Push имя, 1, регистр 1, "push" — и вызов метода с выбросом результата из стека (`CallMethod`, `Pop`). */
    return Buffer.concat([head, payload, Buffer.from([0x52, 0x17])]);
  };
  const inserted = Buffer.concat(added.map((_, slot) => recordFor(slot)));
  const grow = inserted.length;
  if (firstNew + added.length > 0xffff)
    throw new Error("Пул констант переполнен.");

  /* Функции, чьё тело накрывает место вставки, растут; прыжки через него сдвигаются; With и Try над ним — отказ. */
  const patches = [];
  for (const action of actions) {
    const end = action.at + action.total;
    if (action.code === ACTION.FUNCTION2 || action.code === ACTION.FUNCTION) {
      const size = film.readUInt16LE(end - 2);
      if (end <= insertAt && insertAt < end + size) {
        if (size + grow > 0xffff)
          throw new Error(
            "Тело getListOfBlips не помещается в размер функции.",
          );
        patches.push({ at: end - 2, value: size + grow, signed: false });
      }
    } else if (action.code === ACTION.JUMP || action.code === ACTION.IF) {
      const offset = film.readInt16LE(action.at + 3);
      const target = end + offset;
      if (target === insertAt)
        throw new Error("Прыжок в getListOfBlips нацелен на место вставки.");
      if (end <= insertAt && insertAt < target)
        patches.push({ at: action.at + 3, value: offset + grow, signed: true });
      else if (target <= insertAt && insertAt < end)
        patches.push({ at: action.at + 3, value: offset - grow, signed: true });
    } else if (action.code === ACTION.WITH || action.code === ACTION.TRY) {
      if (end <= insertAt && insertAt < end + film.readUInt16LE(action.at + 3))
        throw new Error("Над getListOfBlips стоит With или Try.");
    }
  }

  const poolStrings = Buffer.concat(
    [...strings, ...added].map((name) => Buffer.from(`${name}\0`, "latin1")),
  );
  if (2 + poolStrings.length > 0xffff)
    throw new Error("Пул констант переполнен.");
  const poolEnd = poolAction.at + poolAction.total;
  const poolHead = Buffer.alloc(5);
  poolHead[0] = ACTION.CONSTANT_POOL;
  poolHead.writeUInt16LE(2 + poolStrings.length, 1);
  poolHead.writeUInt16LE(pool.length + added.length, 3);
  const poolGrow = poolHead.length + poolStrings.length - poolAction.total;
  const body = Buffer.concat([
    film.subarray(tag.payloadStart, poolAction.at),
    poolHead,
    poolStrings,
    film.subarray(poolEnd, insertAt),
    inserted,
    film.subarray(insertAt, tag.end),
  ]);
  /* Где теперь лежит поле, что было по смещению `old` в файле. */
  const placed = (old) =>
    old -
    tag.payloadStart +
    (old >= poolEnd ? poolGrow : 0) +
    (old >= insertAt ? grow : 0);
  for (const patch of patches) {
    if (patch.signed) body.writeInt16LE(patch.value, placed(patch.at));
    else body.writeUInt16LE(patch.value, placed(patch.at));
  }
  const output = Buffer.concat([
    film.subarray(0, tag.offset),
    swfTag(SWF_TAG.DO_INIT_ACTION, body),
    film.subarray(tag.end),
  ]);
  output.writeUInt32LE(output.length, 4);
  return output;
}

/* ---------------------------------------------------------------- пересадка спрайтов */

const sheetOf = (gfx, id) =>
  String(gfx.externalImages.get(id)?.exportName || "").toLowerCase();

function externalByName(gfx) {
  const byName = new Map();
  for (const [id, image] of gfx.externalImages) {
    const name = String(image.exportName || "").toLowerCase();
    if (name && !byName.has(name))
      byName.set(name, { id, width: image.width, height: image.height });
  }
  return byName;
}

/**
 * Можно ли пересадить значки с этими клетками: лист в словаре игры (`sheets`: имя → `{ width, height, coverage(rect) }`)
 * той же раскладки, что у штатного (`stockDims`: имя → `{ width, height }`), и клетка в нём не пуста.
 */
function cellsFit(cells, { sheets, stockDims }) {
  if (!sheets) return null;
  for (const cell of cells) {
    const sheet = sheets.get(cell.sheet);
    if (!sheet) return `в словаре игры нет листа ${cell.sheet}`;
    const stock = stockDims?.get(cell.sheet);
    if (stock && (stock.width !== sheet.width || stock.height !== sheet.height))
      return `лист ${cell.sheet} в словаре пакета ${sheet.width}×${sheet.height}, у штатного ${stock.width}×${stock.height}`;
    const rect = realRect(cell, sheet);
    if (!(rect.x1 > rect.x0 && rect.y1 > rect.y0))
      return `клетка листа ${cell.sheet} вне листа`;
    if (
      typeof sheet.coverage === "function" &&
      sheet.coverage(rect) < COVERAGE_MIN
    )
      return `клетка листа ${cell.sheet} в словаре пакета пуста`;
  }
  return null;
}

/*
 * Копия определения штатного фильма под новым номером, зависимости — раньше неё. `plan` собирает теги по порядку,
 * `memo` — уже скопированное. Бросает `Skip` с причиной, если определение устроено не так, как ждёт пересадка.
 */
function copyDefinition(oldId, context) {
  const { stock, own, memo, plan, allocate, fixes } = context;
  const memoKey = context.atlasMode ? `atlas:${oldId}` : oldId;
  if (memo.has(memoKey)) return memo.get(memoKey);
  const tag = stock.index.definitions.get(oldId);
  if (!tag) throw new Skip(`в штатном фильме нет определения ${oldId}`);
  const buffer = stock.film;
  const newId = allocate();
  if (SHAPE_CODES.has(tag.code)) {
    const shape = stock.shapeOf(oldId);
    const bitmaps = shape.fills.filter((fill) => fill.type === "bitmap");
    if (!bitmaps.length) {
      const copy = Buffer.from(buffer.subarray(tag.offset, tag.end));
      copy.writeUInt16LE(newId, tag.headerLength);
      plan.push(copy);
    } else {
      if (bitmaps.length > 1)
        throw new Skip("у фигуры несколько растровых заливок");
      const [fill] = bitmaps;
      const sheet = sheetOf(stock.gfx, fill.bitmapId);
      const stockImage = stock.gfx.externalImages.get(fill.bitmapId);
      if (fill.matrix.b || fill.matrix.c)
        throw new Skip("матрица заливки с поворотом");
      const at = fill.bitmapAt;
      if (!(buffer[at - 1] >= 0x40 && buffer[at - 1] <= 0x43))
        throw new Skip("заливка фигуры не растровая по байтам");
      const read = readMatrix(buffer, at + 2);
      let matrix;
      let targetId;
      if (context.atlasMode) {
        /* Клетка берётся из штатного словаря: точки штатного листа (объявленные → настоящие), её место в атласе, матрица на атлас. */
        const stockSheet = context.stockSheets.get(sheet);
        const kx = stockSheet.width / stockImage.width;
        const ky = stockSheet.height / stockImage.height;
        const { bounds } = shape;
        const rect = {
          x0: ((bounds.xmin - read.matrix.tx) / read.matrix.a) * kx,
          x1: ((bounds.xmax - read.matrix.tx) / read.matrix.a) * kx,
          y0: ((bounds.ymin - read.matrix.ty) / read.matrix.d) * ky,
          y1: ((bounds.ymax - read.matrix.ty) / read.matrix.d) * ky,
        };
        const slot = context.atlas.place(sheet, rect);
        const aNew = read.matrix.a / kx;
        const dNew = read.matrix.d / ky;
        matrix = {
          ...read.matrix,
          a: aNew,
          d: dNew,
          tx: read.matrix.tx - aNew * (slot.ax - slot.x0),
          ty: read.matrix.ty - dNew * (slot.ay - slot.y0),
        };
        targetId = context.atlasImage().id;
      } else {
        /* Фильм пакета может листа не объявлять (`ng_3` у старых): сам лист в словаре игры есть (`cellsFit`) — объявляем как штатный. */
        const target =
          own.externals.get(sheet) ?? context.declare(sheet, fill.bitmapId);
        if (!target)
          throw new Skip(`в фильме пакета нет внешней картинки ${sheet}`);
        /* Лист пакета растянут, как штатный, — по отношению объявлений; положен точка в точку — те же координаты. */
        const flat = context.flat.has(sheet);
        const fx = flat ? 1 : target.width / stockImage.width;
        const fy = flat ? 1 : target.height / stockImage.height;
        matrix = {
          ...read.matrix,
          a: read.matrix.a / fx,
          d: read.matrix.d / fy,
        };
        targetId = target.id;
      }
      const head = Buffer.from(buffer.subarray(tag.payloadStart, at));
      head.writeUInt16LE(newId, 0);
      const bitmapId = Buffer.alloc(2);
      bitmapId.writeUInt16LE(targetId);
      plan.push(
        swfTag(
          tag.code,
          Buffer.concat([
            head,
            bitmapId,
            writeMatrix(matrix),
            buffer.subarray(read.end, tag.end),
          ]),
        ),
      );
      fixes.shapes += 1;
    }
  } else if (tag.code === SWF_TAG.DEFINE_SPRITE) {
    const copy = Buffer.from(buffer.subarray(tag.offset, tag.end));
    copy.writeUInt16LE(newId, tag.headerLength);
    for (const inner of parseSwfTags(buffer, tag.payloadStart + 4, tag.end)) {
      if (!SPRITE_TAGS.has(inner.code))
        throw new Skip(`в клипе тег ${inner.code}`);
      if (inner.code !== SWF_TAG.PLACE_OBJECT2) continue;
      const flags = buffer[inner.payloadStart];
      if (!(flags & 0x02)) continue;
      const dependency = copyDefinition(
        buffer.readUInt16LE(inner.payloadStart + 3),
        context,
      );
      copy.writeUInt16LE(dependency, inner.payloadStart + 3 - tag.offset);
    }
    plan.push(copy);
  } else {
    throw new Skip(`определение ${oldId} — тег ${tag.code}`);
  }
  memo.set(memoKey, newId);
  return newId;
}

function opened(buffer) {
  const film = uncompressedScaleform(buffer);
  const gfx = readGfx(film);
  const index = indexSwf(film);
  const shapes = new Map();
  return {
    film,
    gfx,
    index,
    names: readBlipSpriteNames(gfx),
    externals: externalByName(gfx),
    shapeOf: (id) => {
      if (!shapes.has(id))
        shapes.set(id, readShape(gfx.bytes, gfx.definitions.get(id)));
      return shapes.get(id);
    },
  };
}

/* ---------------------------------------------------------------- объявление листа старее самого листа */

/*
 * Игра растила `ng_3` вниз (объявленные 128 → 192 → 320 → 448 при настоящих 512), не двигая клетки. Фильм прошлой сборки при листе
 * нынешней раскладки растягивает клетки: значок режется на полоски (`radar_acid` и соседи). Чинится только объявление — две цифры
 * тега, фигуры не трогаются — и только когда это доказано: настоящий лист того же размера, что у игры; клетки общих значков
 * стоят на штатных объявленных местах; у пакета со своим листом ещё и рисунок под штатной разметкой совпадает с игрой.
 */
const SHARED_MIN = 3;
const SHARED_SHARE = 0.9;
const MASK_SIDE = 16;
const SAMPLE_MAX = 48;
const SHAPE_DIFF_MAX = 0.25;
const SHAPE_GAIN_MIN = 0.15;

/** Листы, что фильм пакета объявляет не так, как штатный: `[{ name, own, stock }]`. */
export function staleSheetDeclarations(own, stock, dims = STOCK_SHEET_DIMS) {
  const out = [];
  for (const [name, image] of own.externals) {
    const theirs = stock.externals.get(name);
    if (!theirs || !dims.has(name)) continue;
    if (image.width !== theirs.width || image.height !== theirs.height)
      out.push({ name, own: image, stock: theirs });
  }
  return out;
}

const samePlace = (a, b) =>
  ["x", "y", "w", "h"].every((key) => Math.abs(a[key] - b[key]) <= 2);

/* Клетка как маска 16×16: где рисунок непрозрачен. */
function maskOf(coverage, rect) {
  const mask = [];
  const at = (from, to, step) =>
    from + Math.floor(((to - from) * step) / MASK_SIDE);
  for (let row = 0; row < MASK_SIDE; row += 1)
    for (let column = 0; column < MASK_SIDE; column += 1)
      mask.push(
        coverage({
          x0: at(rect.x0, rect.x1, column),
          x1: at(rect.x0, rect.x1, column + 1),
          y0: at(rect.y0, rect.y1, row),
          y1: at(rect.y0, rect.y1, row + 1),
        }) > 0.5,
      );
  return mask;
}

/* Доля расхождения двух масок от того, что непрозрачно хоть в одной. */
function maskDiff(a, b) {
  let union = 0;
  let differ = 0;
  for (let at = 0; at < a.length; at += 1) {
    if (a[at] || b[at]) union += 1;
    if (a[at] !== b[at]) differ += 1;
  }
  return union ? differ / union : 0;
}

/*
 * Клетки общих (по имени символа) значков на листе: пары «своя — штатная», стоящие на одних объявленных местах; `null`, когда
 * таких мало или значительная часть стоит мимо (пакет разложил лист по-своему).
 */
function cellsAtStockPlaces(ownTable, stockTable, sheet) {
  const theirs = new Map(
    [...stockTable.sprites.values()].map((info) => [info.symbol, info.cells]),
  );
  const pairs = [];
  let apart = 0;
  for (const info of ownTable.sprites.values()) {
    if (!theirs.has(info.symbol)) continue;
    for (const [at, cell] of info.cells.entries()) {
      if (cell.sheet !== sheet) continue;
      const other = theirs.get(info.symbol)[at];
      if (other?.sheet === sheet && samePlace(cell, other))
        pairs.push([cell, other]);
      else apart += 1;
    }
  }
  return pairs.length >= SHARED_MIN &&
    pairs.length / (pairs.length + apart) >= SHARED_SHARE
    ? pairs
    : null;
}

/*
 * Объявленная высота, под которой свой лист пакета повторяет рисунок игры: у одних он растянут, как штатный (высота объявления
 * игры), у других положен точка в точку (высота самого листа). Нынешнюю меняем, только когда другая заметно лучше и хороша сама.
 */
function heightOfOwnSheet(pairs, { pack, stockSheet, declared, heights }) {
  if (typeof pack.coverage !== "function" || !stockSheet) return null;
  const step = Math.max(1, Math.floor(pairs.length / SAMPLE_MAX));
  const candidates = [declared, ...heights.filter((h) => h !== declared)];
  const sums = candidates.map(() => 0);
  let count = 0;
  for (let at = 0; at < pairs.length; at += step) {
    const [mine, theirs] = pairs[at];
    const reference = maskOf(
      (rect) => stockCoverage(stockSheet, rect),
      realRect(theirs, stockSheet),
    );
    if (!reference.some(Boolean)) continue;
    for (const [index, sheetHeight] of candidates.entries())
      sums[index] += maskDiff(
        maskOf(
          (rect) => pack.coverage(rect),
          realRect({ ...mine, sheetHeight }, pack),
        ),
        reference,
      );
    count += 1;
  }
  if (count < SHARED_MIN) return null;
  const means = sums.map((sum) => sum / count);
  const best = means.indexOf(Math.min(...means));
  if (means[best] > SHAPE_DIFF_MAX) return null;
  return best === 0 || means[0] - means[best] >= SHAPE_GAIN_MIN
    ? candidates[best]
    : null;
}

/* Объявленные ширина и высота внешней картинки — байты тега (`id`, формат, ширина, высота). */
function redeclare(film, index, own, size) {
  const tag = index.tags.find(
    (item) =>
      item.code === SCALEFORM_TAG.DEFINE_EXTERNAL_IMAGE2 &&
      film.readUInt32LE(item.payloadStart) === own.id,
  );
  if (
    !tag ||
    film.readUInt16LE(tag.payloadStart + 6) !== own.width ||
    film.readUInt16LE(tag.payloadStart + 8) !== own.height
  )
    return false;
  film.writeUInt16LE(size.width, tag.payloadStart + 6);
  film.writeUInt16LE(size.height, tag.payloadStart + 8);
  return true;
}

/** Исправленные объявления: `{ film, repaired: [{ sheet, from, to }] }` (фильм — копия, если что-то менялось). */
function repairSheetDeclarations(own, stock, ownTable, stockTable, options) {
  const dims = options.stockDims ?? STOCK_SHEET_DIMS;
  const stale = staleSheetDeclarations(own, stock, dims);
  /* Свой лист положен точка в точку, а объявление — как у игры: по числам всё сходится, по рисунку нет. */
  if (options.sheets)
    for (const [name, image] of own.externals) {
      const theirs = stock.externals.get(name);
      if (
        theirs &&
        dims.has(name) &&
        image.height !== dims.get(name).height &&
        !stale.some((entry) => entry.name === name)
      )
        stale.push({ name, own: image, stock: theirs });
    }
  const repaired = [];
  /* Листы, что положены точка в точку (объявленная высота — высота самого листа): новым значкам те же координаты, что у игры. */
  const flat = new Set();
  if (!stale.length) return { film: own.film, repaired, flat };
  const film = Buffer.from(own.film);
  for (const entry of stale) {
    const real = dims.get(entry.name);
    const pack = options.sheets ? options.sheets.get(entry.name) : null;
    /* У пакета свой словарь: лист в нём должен быть того же размера, что у игры (меньший — своя прежняя раскладка). */
    if (
      options.sheets &&
      (!pack || pack.width !== real.width || pack.height !== real.height)
    )
      continue;
    const pairs = cellsAtStockPlaces(ownTable, stockTable, entry.name);
    if (!pairs) continue;
    /* Без своего словаря в игре штатный лист — объявление игры; свой лист проверяется по рисунку. */
    const height = pack
      ? heightOfOwnSheet(pairs, {
          pack,
          stockSheet: options.stockSheets?.get(entry.name),
          declared: entry.own.height,
          heights: [entry.stock.height, pack.height],
        })
      : entry.stock.height;
    if (!height) continue;
    if (pack && height === pack.height && height !== entry.stock.height)
      flat.add(entry.name);
    if (height === entry.own.height) continue;
    const size = { width: entry.stock.width, height };
    if (redeclare(film, own.index, entry.own, size))
      repaired.push({
        sheet: entry.name,
        from: { width: entry.own.width, height: entry.own.height },
        to: size,
      });
  }
  return { film: repaired.length ? film : own.film, repaired, flat };
}

/**
 * Пересадка недостающих значков: `graftMissingBlips(фильм пакета, штатный фильм, { sheets, stockDims })`.
 *
 *   `sheets`    — словарь игры с пакетом (`Map<имя листа, { width, height, coverage(rect) }>`), если у пакета свой
 *                 `minimap.ytd`; без него клетки не проверяются (в игре остаётся штатный словарь).
 *   `stockDims` — размеры листов штатного словаря (`Map<имя, { width, height }>`).
 *   `stockSheets` — листы штатного словаря игрока (`readSheets`: имя → `{ width, height, format, levels }`): клетки, которым
 *                 нет места на листах пакета, берутся оттуда в атлас `ATLAS_NAME` (`added.status: "grafted-atlas"`);
 *                 ответ тогда несёт `atlas: { name, width, height, cells, dds }` — текстуру в `minimap.ytd` пакета кладёт
 *                 установка. Без `sheets` (у пакета нет своего словаря) атлас не нужен: в игре и так штатный.
 *
 * Ответ: `{ changed, buffer, added, skipped, reason? }`. `added` — `[{ sprite, symbol, status: "grafted"|"name-only" }]`,
 * `skipped` — `[{ sprite, symbol, reason }]` (имя в массив попало, а спрайта нет — значок без картинки). Не менялось ли
 * что-то: `changed: false`, причина — в `reason`. Бросает только на разбитом файле.
 */
export function graftMissingBlips(ownBuffer, stockBuffer, options = {}) {
  let own = opened(ownBuffer);
  const stock = opened(stockBuffer);
  if (!own.names?.length || !stock.names?.length)
    return {
      changed: false,
      reason: "у одного из фильмов нет таблицы значков",
      added: [],
      skipped: [],
    };
  /* Сначала объявления листов: пересадка считает клетки по объявленным размерам фильма пакета. */
  const stockTable = readBlipTable(stock.film);
  const ownTable = readBlipTable(own.film);
  const { film, repaired, flat } = repairSheetDeclarations(
    own,
    stock,
    ownTable,
    stockTable,
    options,
  );
  if (repaired.length) own = opened(film);
  /* Значки не добавлены — но исправленное объявление всё равно отдаётся. */
  const nothing = (reason, added = [], skipped = []) => ({
    changed: repaired.length > 0,
    ...(repaired.length ? { buffer: own.film, repaired } : {}),
    reason,
    added,
    skipped,
  });
  if (own.names.length >= stock.names.length)
    return nothing("таблица значков не короче штатной");
  /* Заглушки Rockstar из старой сборки игры (`radar_placeholder_7`…): на этих номерах теперь настоящие значки. Им — имя
     штатного и пересадка, как новым; любое другое расхождение имён — фильм не трогаем. */
  const renamed = new Map();
  for (let sprite = 0; sprite < own.names.length; sprite += 1) {
    const from = own.names[sprite];
    if (from === stock.names[sprite]) continue;
    if (!PLACEHOLDER_NAME.test(from))
      return nothing(
        `нумерация значков не совпала со штатной (номер ${sprite})`,
      );
    renamed.set(sprite, { from, to: stock.names[sprite] });
  }

  const fitOptions = {
    sheets: options.sheets,
    stockDims: options.stockDims ?? STOCK_SHEET_DIMS,
  };
  const free = (function* () {
    for (let id = OLD_BLIPS_ID_BASE; id <= OLD_BLIPS_ID_LIMIT; id += 1)
      if (!own.index.usedIds.has(id)) yield id;
  })();
  const allocate = () => {
    const next = free.next();
    if (next.done)
      throw new Error("Не хватило номеров символов для пересадки значков.");
    return next.value;
  };
  const plan = [];
  const exportsOut = [];
  const added = [];
  const skipped = [];
  const memo = new Map();
  const fixes = { shapes: 0 };
  const declared = new Map();
  const declare = (name, stockId) => {
    if (declared.has(name)) return declared.get(name);
    const tag = stock.index.tags.find(
      (item) =>
        item.code === SCALEFORM_TAG.DEFINE_EXTERNAL_IMAGE2 &&
        stock.film.readUInt32LE(item.payloadStart) === stockId,
    );
    if (!tag) return null;
    /* Тег объявления — байты штатного, меняется только номер. */
    const copy = Buffer.from(stock.film.subarray(tag.offset, tag.end));
    const id = allocate();
    copy.writeUInt32LE(id, tag.payloadStart - tag.offset);
    const { width, height } = stock.gfx.externalImages.get(stockId);
    const image = { id, width, height, tag: copy };
    declared.set(name, image);
    return image;
  };
  const context = { stock, own, memo, plan, allocate, fixes, declare, flat };
  /* Атлас из штатного словаря (если он дан и имя свободно): клетки, которым нет места на листах пакета. */
  const stockSheets = options.stockSheets ?? null;
  const atlas =
    stockSheets && options.sheets && !own.externals.has(ATLAS_NAME)
      ? createAtlas(stockSheets)
      : null;
  let atlasId = null;
  const atlasContext = atlas && {
    ...context,
    atlasMode: true,
    stockSheets,
    atlas,
    atlasImage: () => {
      atlasId ??= allocate();
      return { id: atlasId };
    },
  };

  const missing = [...renamed.keys()];
  for (let sprite = own.names.length; sprite < stock.names.length; sprite += 1)
    missing.push(sprite);
  for (const sprite of missing) {
    const symbol = stock.names[sprite];
    const entry = stockTable.sprites.get(sprite);
    if (
      symbol === "radar_empty" ||
      own.gfx.exports.has(symbol) ||
      !stock.gfx.exports.has(symbol) ||
      entry?.kind === "missing"
    ) {
      added.push({ sprite, symbol, status: "name-only" });
      continue;
    }
    const fit = cellsFit(entry?.cells || [], fitOptions);
    const misfit =
      fit && atlas ? atlasMisfit(entry?.cells || [], stockSheets) : null;
    if (fit && (!atlas || misfit)) {
      skipped.push({
        sprite,
        symbol,
        reason: misfit ? `${fit}; ${misfit}` : fit,
      });
      continue;
    }
    const mark = plan.length;
    const memoMark = new Map(memo);
    const atlasMark = atlas?.mark();
    try {
      const newId = copyDefinition(
        stock.gfx.exports.get(symbol),
        fit ? atlasContext : context,
      );
      exportsOut.push({ id: newId, name: symbol });
      added.push({ sprite, symbol, status: fit ? "grafted-atlas" : "grafted" });
    } catch (error) {
      if (!(error instanceof Skip)) throw error;
      plan.length = mark;
      memo.clear();
      for (const [key, value] of memoMark) memo.set(key, value);
      atlas?.reset(atlasMark);
      skipped.push({ sprite, symbol, reason: error.message });
    }
  }
  if (!exportsOut.length)
    return nothing(
      "пересаживать нечего: ни у одного нового значка нет пригодной картинки",
      added,
      skipped,
    );

  /* Имена — все новые, по порядку: номер спрайта — место в массиве, пропущенный значок остаётся без символа. */
  const names = stock.names.slice(own.names.length);
  const withNames = appendBlipNames(own.film, names, renamed);
  const index = indexSwf(withNames);
  const tagAfter = index.tags.find((tag) => tag.code === SWF_TAG.SHOW_FRAME);
  if (!tagAfter) throw new Error("В фильме нет первого кадра.");
  const exportBody = Buffer.alloc(2);
  exportBody.writeUInt16LE(exportsOut.length);
  const exportParts = [exportBody];
  for (const item of exportsOut) {
    const id = Buffer.alloc(2);
    id.writeUInt16LE(item.id);
    exportParts.push(id, Buffer.from(`${item.name}\0`, "latin1"));
  }
  /* Атлас объявляется внешней картинкой до фигур, что на неё ссылаются; настоящую текстуру ставит установка (`atlas.dds`). */
  const atlasBuilt = atlas?.used ? atlas.build() : null;
  if (atlasBuilt)
    plan.unshift(
      defineExternalImage(atlasId, {
        name: ATLAS_NAME,
        width: atlasBuilt.width,
        height: atlasBuilt.height,
      }),
    );
  const output = Buffer.concat([
    withNames.subarray(0, tagAfter.offset),
    ...[...declared.values()].map((image) => image.tag),
    ...plan,
    swfTag(SWF_TAG.EXPORT_ASSETS, Buffer.concat(exportParts)),
    withNames.subarray(tagAfter.offset),
  ]);
  output.writeUInt32LE(output.length, 4);
  return {
    changed: true,
    buffer: output,
    added,
    skipped,
    repaired,
    grafted: exportsOut.length,
    shapes: fixes.shapes,
    atlas: atlasBuilt && {
      name: ATLAS_NAME,
      width: atlasBuilt.width,
      height: atlasBuilt.height,
      cells: atlasBuilt.cells,
      dds: atlasBuilt.dds,
    },
  };
}
