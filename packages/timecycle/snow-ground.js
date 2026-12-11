/*
 * Снег на земле: сила белого покрова в штатном шейдере `PS_snow`.
 *
 * Покров включает сама игра или сервер (команда скрипта), таймцикл и weather.xml им не управляют. Что на нём нарисовано,
 * решает `PS_snow` в `update2.rpf` (`common/shaders/<набор>/deferred_lighting{,ms,ms0}.fxc`, три набора — девять файлов):
 * он пишет только цвет поверхности, смешивая его с белым по доле снега. Доля задана в байткоде двумя числами — множителем
 * 0,8 (`mul`) и маской 1,0 (`and`). Сила 0..1 умножает оба; при нуле шейдер отдаёт цвет поверхности как есть.
 *
 * Цвет снега (10.12.2026) — третье место: вектор с тремя 0,88 в одной инструкции (в игре — `mad`, полоса без цвета — 0). Шейдер смешивает в квадратах цвета
 * (`lerp(a², 0,88, доля)`, затем `sqrt`), поэтому цвет человека `c` (0..1 по каналу) кладётся как `0,88 · c²`: белый —
 * штатные байты, полный снег даёт `0,94 · c`. Полосы вектора с 0,88 по возрастанию — красный, зелёный, синий: в шейдере
 * без MSAA это x, y, z, в MSAA-вариантах x, y, w (цвет поверхности там читается `ldms … t7.xywz`).
 *
 * Что здесь не меняется никогда: модель шейдера (ps_4_0 / ps_4_1 — иначе DirectX 10 его не создаст), длина кода и файла.
 * Меняются два числа и контрольная сумма DXBC. Файлы берутся из игры самого человека и не раздаются.
 *
 * Модуль чистый: байты на вход, байты на выход. Чтение архива и запись — `apps/desktop/src/snow-ground-customizer.js`.
 */

const FXC_MAGIC = 1702389618; /* «rgxe» */
const SHADER_KINDS = 6; /* вершинные, пиксельные, вычислительные, доменные, геометрические, внешние (hull) */
const PIXEL_GROUP = 1;
const SHADER_NAME = "PS_snow";

export const SNOW_SHADER_SETS = Object.freeze([
  "win32_40_final",
  "win32_40_lq_final",
  "win32_nvstereo_final",
]);
export const SNOW_SHADER_NAMES = Object.freeze([
  "deferred_lighting",
  "deferred_lightingms",
  "deferred_lightingms0",
]);
/** Девять файлов, которые правятся: путь внутри `update2.rpf`. */
export const SNOW_SHADER_ENTRIES = Object.freeze(
  SNOW_SHADER_SETS.flatMap((set) =>
    SNOW_SHADER_NAMES.map((name) => `common/shaders/${set}/${name}.fxc`),
  ),
);

/* Числа штатного шейдера. */
const STOCK_SCALE = 0.8;
const STOCK_MASK = 1;
const STOCK_WHITE = 0.88;
const MUL = 56;
const AND = 1;
const ADD = 0;
const MAD = 50;
const CUSTOM_DATA = 53;
const IMMEDIATE_SCALAR = 0x00004001;
const IMMEDIATE_VECTOR = 0x00004002;
const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

/* Тексты отказов без переменных частей: окно переводит их по словарю. Подробность — в `detail`, для журнала. */
export const SNOW_SHADER_UNKNOWN_MESSAGE =
  "Шейдер снега не узнан: в игре стоит чужой мод или другая версия. Проверьте файлы игры.";
export const SNOW_SHADER_CHECK_MESSAGE =
  "Собранный шейдер снега не прошёл проверку, в игру ничего не записано.";

export class SnowShaderError extends Error {
  constructor(message, code = "SNOW_SHADER_UNKNOWN", detail = "") {
    super(message);
    this.name = "SnowShaderError";
    this.code = code;
    this.detail = detail;
  }
}

const unknown = (why) =>
  new SnowShaderError(SNOW_SHADER_UNKNOWN_MESSAGE, "SNOW_SHADER_UNKNOWN", why);

/* --- Разбор .fxc: только то, что нужно, — найти PS_snow --- */

function findShader(file) {
  let at = 0;
  const need = (length) => {
    if (at + length > file.length) throw unknown("файл обрывается");
  };
  const u8 = () => (need(1), file[at++]);
  const u16 = () => (need(2), (at += 2), file.readUInt16LE(at - 2));
  const u32 = () => (need(4), (at += 4), file.readUInt32LE(at - 4));
  const text = () => {
    const length = u8();
    if (!length) return "";
    need(length);
    at += length;
    return file.toString("latin1", at - length, at - 1);
  };
  if (u32() !== FXC_MAGIC) throw unknown("не файл эффектов");
  u32();
  for (let left = u8(); left > 0; left -= 1) (text(), u8(), u32());
  const found = [];
  for (let group = 0; group < SHADER_KINDS; group += 1) {
    const count = u8() || u8();
    text();
    u8();
    u8();
    u32();
    for (let index = 1; index < count; index += 1) {
      const name = text() || text();
      for (let left = u8(); left > 0; left -= 1) text();
      for (let left = u8(); left > 0; left -= 1) (text(), u16());
      if (group === 4) u8();
      const length = u32();
      if (!length) continue;
      need(length);
      const offset = at;
      at += length;
      if (group === 0 || group === PIXEL_GROUP || group === 4) (u8(), u8());
      if (group === PIXEL_GROUP && name === SHADER_NAME)
        found.push({ offset, length });
    }
    if (group === PIXEL_GROUP) break;
  }
  if (found.length !== 1)
    throw unknown(`${SHADER_NAME}: найдено ${found.length}`);
  return found[0];
}

/* --- Контейнер DXBC --- */

const SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const SINES = Array.from(
  { length: 64 },
  (_, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 2 ** 32) >>> 0,
);

function transform(state, block) {
  let [a, b, c, d] = state;
  for (let i = 0; i < 64; i += 1) {
    const round = i >> 4;
    const f =
      round === 0
        ? (b & c) | (~b & d)
        : round === 1
          ? (d & b) | (~d & c)
          : round === 2
            ? b ^ c ^ d
            : c ^ (b | ~d);
    const g =
      round === 0
        ? i
        : round === 1
          ? (5 * i + 1) % 16
          : round === 2
            ? (3 * i + 5) % 16
            : (7 * i) % 16;
    const sum = (a + f + SINES[i] + block.readUInt32LE(g * 4)) >>> 0;
    const shift = SHIFTS[round * 4 + (i % 4)];
    [a, d, c] = [d, c, b];
    b = (b + ((sum << shift) | (sum >>> (32 - shift)))) >>> 0;
  }
  return [state[0] + a, state[1] + b, state[2] + c, state[3] + d].map(
    (value) => value >>> 0,
  );
}

const word = (value) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(value >>> 0);
  return out;
};

/** Контрольная сумма контейнера DXBC: преобразование MD5 по телу после 20-го байта, но с хвостом на свой лад. */
export function dxbcChecksum(code) {
  const data = code.subarray(20);
  const bits = (data.length * 8) >>> 0;
  const left = data.length % 64;
  const last = word((bits >>> 2) | 1);
  const tail = data.subarray(data.length - left);
  const pad = (length) =>
    Buffer.concat([Buffer.from([0x80]), Buffer.alloc(length - 1)]);
  const end =
    left >= 56
      ? Buffer.concat([
          tail,
          pad(64 - left),
          word(bits),
          Buffer.alloc(56),
          last,
        ])
      : Buffer.concat([word(bits), tail, pad(56 - left), last]);
  const all = Buffer.concat([data.subarray(0, data.length - left), end]);
  let state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let at = 0; at < all.length; at += 64)
    state = transform(state, all.subarray(at, at + 64));
  return Buffer.concat(state.map(word));
}

/* Программа шейдера в контейнере: токен версии, длина и инструкции. */
function program(code) {
  if (code.length < 32 || code.toString("latin1", 0, 4) !== "DXBC")
    throw unknown("не DXBC");
  if (code.readUInt32LE(24) !== code.length) throw unknown("длина контейнера");
  const chunks = code.readUInt32LE(28);
  for (let i = 0; i < chunks; i += 1) {
    const at = code.readUInt32LE(32 + i * 4);
    const tag = code.toString("latin1", at, at + 4);
    if (tag !== "SHDR" && tag !== "SHEX") continue;
    const start = at + 8;
    const version = code.readUInt32LE(start);
    const end = start + code.readUInt32LE(start + 4) * 4;
    if (end > code.length) throw unknown("программа обрывается");
    const instructions = [];
    for (let p = start + 8; p < end;) {
      const token = code.readUInt32LE(p);
      const op = token & 0x7ff;
      const words =
        op === CUSTOM_DATA ? code.readUInt32LE(p + 4) : (token >>> 24) & 0x7f;
      if (!words) throw unknown("инструкция без длины");
      instructions.push({ op, at: p, words });
      p += words * 4;
    }
    return { model: `${(version >>> 4) & 15}_${version & 15}`, instructions };
  }
  throw unknown("нет программы");
}

const floatBits = (value) => {
  const out = Buffer.alloc(4);
  out.writeFloatLE(value);
  return out.readUInt32LE(0);
};

/*
 * Где в программе стоят числа снега: ровно один `mul` с числом 0,8, ровно один `and` с числом 1,0 и ровно один вектор, где
 * три полосы из четырёх — 0,88 (цвет: в игре это `mad`, четвёртая полоса 0; `add` — так же собирает смешение компилятор). Ищутся только в ШТАТНОМ шейдере: в правленом сверяются те же адреса (нулей
 * и других совпадающих чисел в программе может быть несколько).
 */
function snowConstants(code, instructions) {
  const wantScale = floatBits(Math.fround(STOCK_SCALE));
  const wantMask = floatBits(STOCK_MASK);
  const wantWhite = floatBits(Math.fround(STOCK_WHITE));
  const found = { scale: [], mask: [], colour: [] };
  for (const item of instructions) {
    const vector = item.op === MAD || item.op === ADD;
    if (item.op !== MUL && item.op !== AND && !vector) continue;
    for (let i = 1; i < item.words - 1; i += 1) {
      const at = item.at + i * 4;
      const token = code.readUInt32LE(at);
      if (vector && token === IMMEDIATE_VECTOR && i + 4 < item.words) {
        const lanes = [0, 1, 2, 3].map((lane) => at + 4 + lane * 4);
        const white = lanes.filter(
          (lane) => code.readUInt32LE(lane) === wantWhite,
        );
        if (white.length === 3) found.colour.push(white);
      }
      if (token !== IMMEDIATE_SCALAR) continue;
      if (item.op === MUL && code.readUInt32LE(at + 4) === wantScale)
        found.scale.push(at + 4);
      if (item.op === AND && code.readUInt32LE(at + 4) === wantMask)
        found.mask.push(at + 4);
    }
  }
  return found.scale.length === 1 &&
    found.mask.length === 1 &&
    found.colour.length === 1
    ? { scale: found.scale[0], mask: found.mask[0], colour: found.colour[0] }
    : null;
}

/** Цвет снега на земле: `#rrggbb` в нижнем регистре; белый и всё непонятное — `null` (штатный белый). Так же — `snow.js`. */
export function snowGroundColour(raw) {
  if (typeof raw !== "string" || !HEX_COLOUR.test(raw)) return null;
  const value = raw.toLowerCase();
  return value === "#ffffff" ? null : value;
}

/** Цвет снега на земле `#rrggbb` → доли 0..1 по каналам; белый и всё непонятное — `null` (штатный белый). */
export function snowGroundTint(colour) {
  const value = snowGroundColour(colour);
  if (!value) return null;
  return [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);
}

/* Что лежит в полосе цвета: штатное 0,88, умноженное на квадрат канала (шейдер смешивает в квадратах). */
const tintBits = (tint, lane) =>
  floatBits(
    Math.fround(Math.fround(STOCK_WHITE) * (tint ? tint[lane] ** 2 : 1)),
  );

/** Что за файл: модель `PS_snow`, его место и код. Сумма обязана сходиться — иначе файл битый или собран не так. */
export function readSnowShader(file) {
  const place = findShader(file);
  const code = file.subarray(place.offset, place.offset + place.length);
  const { model, instructions } = program(code);
  if (model !== "4_0" && model !== "4_1") throw unknown(`модель ${model}`);
  if (!dxbcChecksum(code).equals(code.subarray(4, 20)))
    throw unknown("контрольная сумма");
  return { ...place, code, model, instructions };
}

/** Штатный ли это `PS_snow`: числа доли и белый цвет на месте. */
export function isStockSnowShader(file) {
  try {
    const { code, instructions } = readSnowShader(file);
    return Boolean(snowConstants(code, instructions));
  } catch (error) {
    if (error instanceof SnowShaderError) return false;
    throw error;
  }
}

/** Сила из настроек: целые проценты 0..100 → 0..1. */
export const snowAmount = (percent) =>
  Math.min(100, Math.max(0, Math.round(Number(percent)))) / 100;

/**
 * Файл эффектов с силой снега на земле `percent` (0..100) и цветом `colour` (`#rrggbb`, `null` — белый, как в игре) из
 * ПОДЛИННОГО файла игры. 100 % и белый — сам подлинный, байт в байт. Собранный проверяется здесь же: модель та же, сумма
 * сходится, длина та же, изменились только числа снега и сумма.
 */
export function buildSnowShaderFile(original, percent, colour = null) {
  const source = readSnowShader(original);
  const places = snowConstants(source.code, source.instructions);
  if (!places) throw unknown("числа доли снега");
  const amount = snowAmount(percent);
  const tint = snowGroundTint(colour);
  const out = Buffer.from(original);
  if (amount === 1 && !tint) return out;
  const code = out.subarray(source.offset, source.offset + source.length);
  code.writeFloatLE(STOCK_SCALE * amount, places.scale);
  code.writeFloatLE(STOCK_MASK * amount, places.mask);
  places.colour.forEach((at, lane) =>
    code.writeUInt32LE(tintBits(tint, lane), at),
  );
  dxbcChecksum(code).copy(code, 4);
  verifySnowShaderFile(original, out, percent, colour);
  return out;
}

/** Сторож перед установкой: собранный файл против подлинного. Бросает, если не то. */
export function verifySnowShaderFile(original, built, percent, colour = null) {
  const before = readSnowShader(original);
  const after =
    readSnowShader(
      built,
    ); /* здесь же сверяются контрольная сумма и модель 4.x */
  const fail = (why) =>
    new SnowShaderError(SNOW_SHADER_CHECK_MESSAGE, "SNOW_SHADER_CHECK", why);
  if (after.model !== before.model) throw fail("сменилась модель");
  if (
    built.length !== original.length ||
    after.offset !== before.offset ||
    after.length !== before.length
  )
    throw fail("сменилась длина");
  const places = snowConstants(before.code, before.instructions);
  if (!places) throw fail("исходный файл не штатный");
  const amount = snowAmount(percent);
  if (
    after.code.readUInt32LE(places.scale) !==
      floatBits(Math.fround(STOCK_SCALE * amount)) ||
    after.code.readUInt32LE(places.mask) !==
      floatBits(Math.fround(STOCK_MASK * amount))
  )
    throw fail("не те числа");
  const tint = snowGroundTint(colour);
  if (
    places.colour.some(
      (at, lane) => after.code.readUInt32LE(at) !== tintBits(tint, lane),
    )
  )
    throw fail("не тот цвет");
  const allowed = new Set();
  const mark = (from, length) => {
    for (let i = 0; i < length; i += 1) allowed.add(before.offset + from + i);
  };
  mark(4, 16);
  mark(places.scale, 4);
  mark(places.mask, 4);
  for (const at of places.colour) mark(at, 4);
  for (let i = 0; i < built.length; i += 1)
    if (built[i] !== original[i] && !allowed.has(i))
      throw fail("изменено лишнее");
  return { model: after.model };
}
