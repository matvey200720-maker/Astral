/*
 * Отпечаток текстуры для Astral ReShade (15.12.2026, только альфа): тот же FNV-1a 64
 * верхнего мипа, что считает дополнение игры.
 *
 * Дополнение узнаёт текстуру игры по отпечатку ИСХОДНОЙ картинки (байты, с которыми
 * игра создала её в Direct3D). Приложение считает такой же отпечаток по файлам игры на
 * машине человека и кладёт рядом с дополнением указатель `astral-live-index.json`.
 * Определение повторено бит в бит по двум местам дополнения (`src/probe/probe.cpp`:
 * `hash_top_mip`, `block_rows`; `src/hook/hook_engine.cpp`: `hash_tex`):
 *
 *   — поток байт: строки верхнего мипа подряд, у каждой ровно `format_row_pitch(формат,
 *     ширина)` байт, хвост шага строки (pitch) отбрасывается; у блочных форматов (BC1-BC7)
 *     «строка» — ряд блоков 4×4, рядов `(высота + 3) / 4`;
 *   — потолок 4 МиБ по ЦЕЛЫМ строкам: берётся `min(рядов, ceil(4 МиБ / байт в строке))`
 *     строк, то есть поток обрывается на строке, дошедшей до потолка (1920×1080 RGBA8 даёт
 *     547 строк, 4 200 960 байт, а не ровно 4 194 304);
 *   — FNV-1a 64: старт `0xcbf29ce484222325`, на байт `h ^= b; h *= 0x100000001b3` (mod 2^64);
 *   — «голова» (`head`): состояние того же FNV после первых `min(4096, байт потока)` байт;
 *     у потока не длиннее 4096 байт голова равна полному отпечатку.
 *
 * Чистый модуль: ни файлов, ни Node-API, только `Uint8Array`. Сверка с настоящим
 * дополнением — `tests/texture-fingerprint.test.js` (запись стенда: журнал созданных
 * текстур и точные байты, 5 из 5 совпали, в том числе 1920×1080 с потолком).
 */

export const FINGERPRINT_CAP_BYTES = 4 * 1024 * 1024;
export const FINGERPRINT_HEAD_BYTES = 4096;

/*
 * Форматы, как их называет дополнение. `id` — номер DXGI (так формат хранит ReShade), `name` —
 * короткое имя для правил (`parse_format_name`: то, что принимает `match.format`), `unit` —
 * байт на пиксель или на блок 4×4, `block` — блочный формат. Остальное — по номеру. Таблица
 * сверена со `format_row_pitch` и `format_is_block_compressed` из `reshade_api_format.hpp`.
 */
const FORMATS = [
  // [reshade_name, id, rule_name, unit, block]
  ["r32g32b32a32_float", 2, "rgba32f", 16, false],
  ["r16g16b16a16_float", 10, "rgba16f", 8, false],
  ["r16g16b16a16_unorm", 11, null, 8, false],
  ["r10g10b10a2_typeless", 23, null, 4, false],
  ["r10g10b10a2_unorm", 24, "rgb10a2", 4, false],
  ["r11g11b10_float", 26, "r11g11b10", 4, false],
  ["r8g8b8a8_typeless", 27, null, 4, false],
  ["r8g8b8a8_unorm", 28, "rgba8", 4, false],
  ["r8g8b8a8_unorm_srgb", 29, null, 4, false],
  ["r8g8b8a8_uint", 30, null, 4, false],
  ["r8g8b8a8_snorm", 31, null, 4, false],
  ["r8g8b8a8_sint", 32, null, 4, false],
  ["r16g16_float", 34, "rg16f", 4, false],
  ["r32_float", 41, "r32f", 4, false],
  ["r8g8_unorm", 49, null, 2, false],
  ["r16_float", 54, "r16f", 2, false],
  ["r16_unorm", 56, null, 2, false],
  ["r8_typeless", 60, null, 1, false],
  ["r8_unorm", 61, "r8", 1, false],
  ["a8_unorm", 65, null, 1, false],
  ["bc1_typeless", 70, null, 8, true],
  ["bc1_unorm", 71, "bc1", 8, true],
  ["bc1_unorm_srgb", 72, null, 8, true],
  ["bc2_typeless", 73, null, 16, true],
  ["bc2_unorm", 74, "bc2", 16, true],
  ["bc2_unorm_srgb", 75, null, 16, true],
  ["bc3_typeless", 76, null, 16, true],
  ["bc3_unorm", 77, "bc3", 16, true],
  ["bc3_unorm_srgb", 78, null, 16, true],
  ["bc4_typeless", 79, null, 8, true],
  ["bc4_unorm", 80, "bc4", 8, true],
  ["bc4_snorm", 81, null, 8, true],
  ["bc5_typeless", 82, null, 16, true],
  ["bc5_unorm", 83, "bc5", 16, true],
  ["bc5_snorm", 84, null, 16, true],
  ["b5g6r5_unorm", 85, null, 2, false],
  ["b5g5r5a1_unorm", 86, null, 2, false],
  ["b8g8r8a8_unorm", 87, "bgra8", 4, false],
  ["b8g8r8x8_unorm", 88, null, 4, false],
  ["b8g8r8a8_typeless", 90, null, 4, false],
  ["b8g8r8a8_unorm_srgb", 91, null, 4, false],
  ["b8g8r8x8_typeless", 92, null, 4, false],
  ["b8g8r8x8_unorm_srgb", 93, null, 4, false],
  ["bc6h_typeless", 94, null, 16, true],
  ["bc6h_ufloat", 95, null, 16, true],
  ["bc6h_sfloat", 96, null, 16, true],
  ["bc7_typeless", 97, null, 16, true],
  ["bc7_unorm", 98, "bc7", 16, true],
  ["bc7_unorm_srgb", 99, null, 16, true],
];

/* Названия форматов файлов игры (словарь .ytd и core.ypt) → формат, в котором их создаёт игра
   в Direct3D 11 (как CodeWalker). Контрольная сверка с настоящей игрой — первый заход:
   сопоставить `created-textures.jsonl` с указателем. A8 и L8 — единственные неоднозначные. */
const GAME_FORMATS = new Map([
  ["DXT1", "bc1_unorm"],
  ["DXT3", "bc2_unorm"],
  ["DXT5", "bc3_unorm"],
  ["ATI1", "bc4_unorm"],
  ["ATI2", "bc5_unorm"],
  ["BC7", "bc7_unorm"],
  ["A8R8G8B8", "b8g8r8a8_unorm"],
  ["X8R8G8B8", "b8g8r8x8_unorm"],
  ["A8B8G8R8", "r8g8b8a8_unorm"],
  ["A8", "a8_unorm"],
  ["L8", "r8_unorm"],
]);

const BY_NAME = new Map(FORMATS.map((row) => [row[0], row]));
const BY_ID = new Map(FORMATS.map((row) => [row[1], row]));
const BY_RULE = new Map(
  FORMATS.filter((row) => row[2]).map((row) => [row[2], row]),
);

/* Семейство формата, по которому дополнение сверяет форму текстуры (`fmt_family`): unorm,
   typeless и sRGB одного формата — одно семейство. Возвращает номер DXGI «главного» члена. */
const FAMILIES = [
  [27, 31],
  [70, 72],
  [73, 75],
  [76, 78],
  [79, 81],
  [82, 84],
  [97, 99],
];
const FAMILY_BGRA = new Set([87, 90, 91]);

export function formatFamily(id) {
  if (FAMILY_BGRA.has(id)) return 90;
  for (const [low, high] of FAMILIES) if (id >= low && id <= high) return low;
  return id;
}

function rowOf(format) {
  if (typeof format === "number") return BY_ID.get(format) ?? null;
  const text = String(format ?? "");
  const upper = text.toUpperCase();
  const mapped = GAME_FORMATS.get(upper);
  return (
    BY_NAME.get(mapped ?? text.toLowerCase()) ??
    BY_RULE.get(text.toLowerCase()) ??
    null
  );
}

/**
 * Что известно о формате: `{ id, reshade, rule, family, unit, block }`; `null` для незнакомого.
 * Принимает имя из файла игры (`DXT5`, `A8R8G8B8`), имя ReShade (`bc3_unorm_srgb`), имя из
 * правил (`bc3`) или номер DXGI.
 */
export function describeFormat(format) {
  const row = rowOf(format);
  if (!row) return null;
  const [reshade, id, rule, unit, block] = row;
  return { id, reshade, rule, family: formatFamily(id), unit, block };
}

/* Короткое имя семейства в правилах (`match.format`): семейство сравнивается целиком. */
const RULE_OF_FAMILY = new Map([
  [27, "rgba8"],
  [90, "bgra8"],
  [70, "bc1"],
  [73, "bc2"],
  [76, "bc3"],
  [79, "bc4"],
  [82, "bc5"],
  [97, "bc7"],
]);

/** `match.format` для правил: короткое имя семейства, если оно есть, иначе номер DXGI. */
export function ruleFormatOf(format) {
  const info = describeFormat(format);
  if (!info) return null;
  return RULE_OF_FAMILY.get(info.family) ?? info.rule ?? info.id;
}

/** Байт в строке верхнего мипа: `format_row_pitch`. */
export function rowBytesOf(format, width) {
  const info = describeFormat(format);
  if (!info)
    throw new RangeError(`Формат текстуры неизвестен отпечатку: ${format}.`);
  return info.block
    ? info.unit * Math.floor((width + 3) / 4)
    : info.unit * width;
}

/** Строк (у блочных — рядов блоков) в верхнем мипе: `block_rows`. */
export function rowsOf(format, height) {
  const info = describeFormat(format);
  if (!info)
    throw new RangeError(`Формат текстуры неизвестен отпечатку: ${format}.`);
  return info.block ? Math.floor((height + 3) / 4) : height;
}

/* ---------------------------------------------------------------- FNV-1a 64 без BigInt
   Состояние — две 32-битные половины. Простое число 0x100000001b3 = 2^40 + 0x1b3, поэтому
   h * p mod 2^64 = h * 0x1b3 + (h << 40): нижняя половина дополнения не имеет, верхняя
   получает (низкая << 8). Произведение низкой половины на 0x1b3 помещается в 41 бит. */

const OFFSET_HI = 0xcbf29ce4;
const OFFSET_LO = 0x84222325;

function feed(state, bytes, from, to) {
  let { hi, lo } = state;
  for (let at = from; at < to; at += 1) {
    lo = (lo ^ bytes[at]) >>> 0;
    const product = lo * 0x1b3;
    const carry = Math.floor(product / 4294967296);
    hi = (Math.imul(hi, 0x1b3) + carry + (lo << 8)) >>> 0;
    lo = product >>> 0;
  }
  state.hi = hi;
  state.lo = lo;
}

const hex = (state) =>
  state.hi.toString(16).padStart(8, "0") +
  state.lo.toString(16).padStart(8, "0");

/**
 * Отпечаток верхнего мипа.
 *
 * @param {object} input
 * @param {Uint8Array} input.data байты верхнего мипа (можно и вся цепочка мипов: берётся начало)
 * @param {number} input.width
 * @param {number} input.height
 * @param {string|number} input.format см. `describeFormat`
 * @param {number} [input.pitch] шаг строки в `data`; по умолчанию строки идут плотно
 * @returns {{hash: string, head: string, bytes: number, rows: number, rowBytes: number,
 *   format: string|number, fmtId: number, reshade: string}}
 */
export function textureFingerprint({ data, width, height, format, pitch = 0 }) {
  const info = describeFormat(format);
  if (!info)
    throw new RangeError(`Формат текстуры неизвестен отпечатку: ${format}.`);
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1
  ) {
    throw new RangeError("Размер текстуры — целые числа не меньше 1.");
  }
  const rowBytes = rowBytesOf(info.id, width);
  const rowsAll = rowsOf(info.id, height);
  const rows = Math.min(rowsAll, Math.ceil(FINGERPRINT_CAP_BYTES / rowBytes));
  const step = pitch > 0 ? pitch : rowBytes;
  if (step < rowBytes) throw new RangeError("Шаг строки меньше самой строки.");
  const last = (rows - 1) * step + rowBytes;
  if (!(data?.length >= last)) {
    throw new RangeError(
      `Байт верхнего мипа ${data?.length ?? 0}, нужно не меньше ${last}.`,
    );
  }
  const total = rows * rowBytes;
  const headLength = Math.min(FINGERPRINT_HEAD_BYTES, total);
  const state = { hi: OFFSET_HI, lo: OFFSET_LO };
  let head = null;
  let consumed = 0;
  for (let row = 0; row < rows; row += 1) {
    const base = row * step;
    if (head === null && consumed + rowBytes >= headLength) {
      const split = headLength - consumed;
      feed(state, data, base, base + split);
      head = hex(state);
      feed(state, data, base + split, base + rowBytes);
    } else {
      feed(state, data, base, base + rowBytes);
    }
    consumed += rowBytes;
  }
  return {
    hash: hex(state),
    head,
    bytes: total,
    rows,
    rowBytes,
    format: ruleFormatOf(info.id),
    fmtId: info.id,
    reshade: info.reshade,
  };
}
