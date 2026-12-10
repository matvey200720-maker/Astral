/*
 * `depth.bin` — глубина всех кадров петли одним файлом (`docs/fx-loops.md`, §1).
 *
 * Кодировка `u16-linear-z`: расстояние вдоль взгляда камеры, метры, линейно от 0 до `far` в 16 бит: `value = round(метры / far · 65535)`, небо и всё дальше
 * `far` — 65535. Линейная, а не логарифмическая, по трём причинам. Её читает тот же код, что читал `rgb24-linear-z` (там тоже линейная, `fx-scenes.md` §3).
 * Шаг одинаков везде: `far / 65535` — 0,8 см при `far` 500 м, 1,5 см при 1000 м, и этого хватает для опор (допуск 5 см) и для проверки «частица за
 * предметом». Лог-кодировка дала бы миллиметры вблизи, но на дальних кадрах шаг вырос бы до метров, а нам на дальних кадрах нужна та же точность. И наконец,
 * у неподвижной камеры фон стоит: линейные значения неподвижного фона от кадра к кадру одинаковы, и дельта получается нулями — то, что deflate сжимает лучше всего.
 *
 * Раскладка файла (маленький порядок байтов):
 *   "ADPT" · версия u8 = 1 · запас u8 · ширина u16 · высота u16 · число кадров u16 · far f32 · длина сжатой части u32 (все 20 байт)
 *   дальше — deflate (raw) одного потока: кадры подряд; у кадра сначала старшие байты всех пикселей (`w·h` байт), потом младшие (`w·h` байт). У кадра 0 это
 *   сами значения, у остальных — разность с прошлым кадром по модулю 65536 (раздельно по старшему и младшему байту разность не считается: сначала u16, потом
 *   разделение на плоскости).
 * Разделение на плоскости — чтобы нули дельты шли длинными рядами и deflate видел их.
 */
import { deflateSync, inflateSync } from "fflate";

export const DEPTH_BIN_VERSION = 1;
export const DEPTH_BIN_ENCODING = "u16-linear-z";
export const DEPTH_BIN_HEADER_BYTES = 20;
const MAGIC = [0x41, 0x44, 0x50, 0x54];
const U16_MAX = 65535;

export class DepthBinError extends Error {
  constructor(message) {
    super(`depth.bin: ${message}`);
    this.name = "DepthBinError";
  }
}

/** Метры → u16 (зажимается в `[0, far]`). */
export const metersToU16 = (meters, far) => (meters >= far ? U16_MAX : meters <= 0 || !Number.isFinite(meters) ? 0 : Math.round((meters / far) * U16_MAX));
/** u16 → метры. */
export const u16ToMeters = (value, far) => (value * far) / U16_MAX;
/** Шаг кодировки, метры. */
export const depthStepMeters = (far) => far / U16_MAX;

/**
 * @param {{ width: number, height: number, far: number, frames: (Uint16Array | Float32Array)[], level?: number }} input — кадры как u16 уже готовые или метры (`Float32Array`)
 * @returns {Uint8Array}
 */
export function encodeDepthBin({ width, height, far, frames, level = 9 }) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 0xffff || height > 0xffff) throw new DepthBinError("размер — целые от 1 до 65535");
  if (!(far > 0) || !Number.isFinite(far)) throw new DepthBinError("far — положительное число");
  if (!frames.length || frames.length > 0xffff) throw new DepthBinError("кадров от 1 до 65535");
  const pixels = width * height;
  const planes = new Uint8Array(frames.length * pixels * 2);
  let previous = null;
  frames.forEach((source, index) => {
    if (source.length !== pixels) throw new DepthBinError(`кадр ${index}: ${source.length} значений, ждали ${pixels}`);
    const current = source instanceof Uint16Array ? source : Uint16Array.from(source, (meters) => metersToU16(meters, far));
    const base = index * pixels * 2;
    for (let i = 0; i < pixels; i += 1) {
      const value = previous ? (current[i] - previous[i]) & 0xffff : current[i];
      planes[base + i] = value >> 8;
      planes[base + pixels + i] = value & 0xff;
    }
    previous = current;
  });
  const packed = deflateSync(planes, { level });
  const out = new Uint8Array(DEPTH_BIN_HEADER_BYTES + packed.length);
  const view = new DataView(out.buffer);
  out.set(MAGIC, 0);
  out[4] = DEPTH_BIN_VERSION;
  view.setUint16(6, width, true);
  view.setUint16(8, height, true);
  view.setUint16(10, frames.length, true);
  view.setFloat32(12, far, true);
  view.setUint32(16, packed.length, true);
  out.set(packed, DEPTH_BIN_HEADER_BYTES);
  return out;
}

/**
 * Разбор `depth.bin` целиком (несколько МБ после распаковки): все кадры сразу, как u16. `far` берётся из файла (тот же, что в `loop.json`).
 * @param {Uint8Array} bytes
 * @returns {{ width: number, height: number, far: number, frameCount: number, frames: Uint16Array[], meters(index: number): Float32Array }}
 */
export function decodeDepthBin(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < DEPTH_BIN_HEADER_BYTES) throw new DepthBinError("файл короче заголовка");
  for (let i = 0; i < 4; i += 1) if (bytes[i] !== MAGIC[i]) throw new DepthBinError("нет подписи ADPT");
  if (bytes[4] !== DEPTH_BIN_VERSION) throw new DepthBinError(`версия ${bytes[4]}, ждали ${DEPTH_BIN_VERSION}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint16(6, true);
  const height = view.getUint16(8, true);
  const frameCount = view.getUint16(10, true);
  const far = view.getFloat32(12, true);
  const packedLength = view.getUint32(16, true);
  if (!width || !height || !frameCount || !(far > 0)) throw new DepthBinError("в заголовке нули");
  if (DEPTH_BIN_HEADER_BYTES + packedLength !== bytes.length) throw new DepthBinError("длина сжатой части не сходится с файлом");
  const pixels = width * height;
  const expected = frameCount * pixels * 2;
  let planes;
  try {
    planes = inflateSync(bytes.subarray(DEPTH_BIN_HEADER_BYTES), { out: new Uint8Array(expected) });
  } catch (error) {
    throw new DepthBinError(`не распаковывается: ${error?.message || error}`);
  }
  if (planes.length !== expected) throw new DepthBinError(`после распаковки ${planes.length} байт, ждали ${expected}`);
  const frames = [];
  for (let index = 0; index < frameCount; index += 1) {
    const base = index * pixels * 2;
    const frame = new Uint16Array(pixels);
    const previous = index ? frames[index - 1] : null;
    for (let i = 0; i < pixels; i += 1) {
      const value = (planes[base + i] << 8) | planes[base + pixels + i];
      frame[i] = previous ? (previous[i] + value) & 0xffff : value;
    }
    frames.push(frame);
  }
  return {
    width,
    height,
    far,
    frameCount,
    frames,
    /** Метры кадра `index`, по строкам сверху вниз (`Float32Array`): то, что ждёт проигрыватель. */
    meters(index) {
      const frame = frames[index];
      if (!frame) throw new RangeError(`depth.bin: кадра ${index} нет`);
      const out = new Float32Array(pixels);
      for (let i = 0; i < pixels; i += 1) out[i] = u16ToMeters(frame[i], far);
      return out;
    },
  };
}

/**
 * Уменьшение кадра глубины вдвое (480×270 → 240×135): блок 2×2. Если четыре значения близки — среднее; если на блоке край (ближний предмет и дальний фон) —
 * второе по близости, чтобы на краю не рождалась «промежуточная» глубина, которой в кадре нет.
 * @param {Float32Array} source метры, `width × height`, оба чётные
 * @returns {Float32Array}
 */
export function halveDepth(source, width, height) {
  if (width % 2 || height % 2 || source.length !== width * height) throw new DepthBinError("уменьшение вдвое: нужен чётный размер и кадр по размеру");
  const outW = width / 2;
  const out = new Float32Array(outW * (height / 2));
  const block = [0, 0, 0, 0];
  for (let y = 0; y < height / 2; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const at = y * 2 * width + x * 2;
      block[0] = source[at];
      block[1] = source[at + 1];
      block[2] = source[at + width];
      block[3] = source[at + width + 1];
      block.sort((a, b) => a - b);
      const spread = block[3] - block[0];
      out[y * outW + x] = spread <= Math.max(0.2, block[0] * 0.05) ? (block[0] + block[1] + block[2] + block[3]) / 4 : block[1];
    }
  }
  return out;
}
