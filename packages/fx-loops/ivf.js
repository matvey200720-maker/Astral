/*
 * IVF — простой контейнер для видеокадров (`docs/fx-loops.md`, §1): заголовок на 32 байта и на каждый кадр 12 байт (размер и время). Muxer не нужен: цвет петли
 * — VP9, кадры пишет и читает WebCodecs, а здесь только раскладка байтов. Пакет чистый (ни DOM, ни Node): работает в окне, потоке и скриптах.
 *
 *   заголовок: "DKIF", версия u16 = 0, длина заголовка u16 = 32, fourcc[4], ширина u16, высота u16, знаменатель u32, числитель u32 (кадры в секунду
 *              = знаменатель / числитель), число кадров u32, запас u32 = 0
 *   кадр:      размер u32, время u64 (в единицах шкалы; у нас номер кадра), затем байты
 *
 * У петель `fourcc` = `VP90` (VP9). `PNG ` — только для тестов и песочницы: каждый кадр — PNG-файл, ключевой, видеокодек не нужен.
 */

export const IVF_HEADER_BYTES = 32;
export const IVF_FRAME_HEADER_BYTES = 12;
export const FOURCC_VP9 = "VP90";
export const FOURCC_PNG = "PNG ";
/** Ключевой кадр не реже, чем раз в столько кадров: перемотка начинается с ближайшего прошлого. */
export const KEYFRAME_EVERY = 30;

export class IvfError extends Error {
  constructor(message) {
    super(`IVF: ${message}`);
    this.name = "IvfError";
  }
}

const textOf = (bytes, from, count) => String.fromCharCode(...bytes.subarray(from, from + count));

/** Кодек VP9 для WebCodecs: профиль 0, 8 бит, уровень по размеру кадра. */
export function vp9Codec(width, height) {
  const pixels = width * height;
  const level = pixels <= 414_720 ? "30" : pixels <= 983_040 ? "31" : pixels <= 2_228_224 ? "41" : "51";
  return `vp09.00.${level}.08`;
}

/**
 * Ключевой ли кадр VP9 (профиль 0): первые биты кадра — маркер `10`, профиль `00`, show_existing_frame, frame_type (0 — ключевой). Профили 1–3 в петлях
 * не используются.
 */
export function isVp9Keyframe(data) {
  if (!data || data.length < 1) return false;
  const first = data[0];
  return (first & 0xf0) === 0x80 && (first & 0x08) === 0 && (first & 0x04) === 0;
}

/**
 * @param {{ fourcc?: string, width: number, height: number, fps?: number, frames: { data: Uint8Array, pts?: number }[] }} input
 * @returns {Uint8Array}
 */
export function writeIvf({ fourcc = FOURCC_VP9, width, height, fps = 60, frames }) {
  if (fourcc.length !== 4) throw new IvfError("fourcc — ровно четыре знака");
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 0xffff || height > 0xffff) throw new IvfError("размер кадра — целые от 1 до 65535");
  let total = IVF_HEADER_BYTES;
  for (const frame of frames) total += IVF_FRAME_HEADER_BYTES + frame.data.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  out.set([0x44, 0x4b, 0x49, 0x46], 0);
  view.setUint16(4, 0, true);
  view.setUint16(6, IVF_HEADER_BYTES, true);
  for (let i = 0; i < 4; i += 1) out[8 + i] = fourcc.charCodeAt(i);
  view.setUint16(12, width, true);
  view.setUint16(14, height, true);
  view.setUint32(16, fps, true);
  view.setUint32(20, 1, true);
  view.setUint32(24, frames.length, true);
  let at = IVF_HEADER_BYTES;
  frames.forEach((frame, index) => {
    view.setUint32(at, frame.data.length, true);
    const pts = frame.pts ?? index;
    view.setUint32(at + 4, pts >>> 0, true);
    view.setUint32(at + 8, Math.floor(pts / 0x1_0000_0000), true);
    out.set(frame.data, at + IVF_FRAME_HEADER_BYTES);
    at += IVF_FRAME_HEADER_BYTES + frame.data.length;
  });
  return out;
}

/**
 * Разбор IVF. Кадры не копируются: `frames[i].offset/size` — место в `bytes`, `data(i)` даёт подмассив. Всё проверяется: подпись, длина заголовка,
 * обрыв файла, лишние байты в хвосте, порядок времени (кадр `i` — время `i`: так синхрон по номеру точный).
 *
 * @param {Uint8Array} bytes
 * @returns {{ fourcc: string, width: number, height: number, fps: number, frames: { offset: number, size: number, pts: number, key: boolean }[], data(index: number): Uint8Array, keyframeAtOrBefore(index: number): number, keyframes: number[] }}
 */
export function readIvf(bytes) {
  if (!(bytes instanceof Uint8Array)) throw new IvfError("нужен Uint8Array");
  if (bytes.length < IVF_HEADER_BYTES) throw new IvfError("файл короче заголовка");
  if (textOf(bytes, 0, 4) !== "DKIF") throw new IvfError("нет подписи DKIF");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(4, true) !== 0) throw new IvfError("версия не 0");
  if (view.getUint16(6, true) !== IVF_HEADER_BYTES) throw new IvfError("длина заголовка не 32");
  const fourcc = textOf(bytes, 8, 4);
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  const den = view.getUint32(16, true);
  const num = view.getUint32(20, true);
  const count = view.getUint32(24, true);
  if (!width || !height) throw new IvfError("нулевой размер кадра");
  if (!den || !num) throw new IvfError("нулевая шкала времени");
  const frames = [];
  let at = IVF_HEADER_BYTES;
  for (let i = 0; i < count; i += 1) {
    if (at + IVF_FRAME_HEADER_BYTES > bytes.length) throw new IvfError(`обрыв перед кадром ${i}`);
    const size = view.getUint32(at, true);
    const pts = view.getUint32(at + 4, true) + view.getUint32(at + 8, true) * 0x1_0000_0000;
    if (pts !== i) throw new IvfError(`кадр ${i} имеет время ${pts}, ждали ${i}`);
    const offset = at + IVF_FRAME_HEADER_BYTES;
    if (size < 1 || offset + size > bytes.length) throw new IvfError(`кадр ${i} выходит за файл`);
    const key = fourcc === FOURCC_PNG ? true : isVp9Keyframe(bytes.subarray(offset, offset + 1));
    frames.push({ offset, size, pts, key });
    at = offset + size;
  }
  if (at !== bytes.length) throw new IvfError(`после ${count} кадров остались лишние байты`);
  if (count && !frames[0].key) throw new IvfError("первый кадр не ключевой");
  const keyframes = frames.flatMap((frame, index) => (frame.key ? [index] : []));
  return {
    fourcc,
    width,
    height,
    fps: den / num,
    frames,
    keyframes,
    data: (index) => bytes.subarray(frames[index].offset, frames[index].offset + frames[index].size),
    /** Ближайший ключевой кадр не позже `index`: с него начинается декод, чтобы показать кадр `index`. */
    keyframeAtOrBefore(index) {
      let found = 0;
      for (const key of keyframes) {
        if (key > index) break;
        found = key;
      }
      return found;
    },
  };
}
