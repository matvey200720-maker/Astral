/*
 * Поток разбора плит петли (`loop-source.js`): декод VP9 (`VideoDecoder`) и распаковка `depth.bin` не на главном потоке. Цвет — `ImageBitmap` (передаётся без
 * копии), глубина — все кадры как u16 (передаются без копии), метры считает главный поток по одному кадру.
 *
 * Сообщения (всегда с `id`; ответ `{ id, ... }`, ошибка — `{ id, error }`):
 *   { kind: "open", key, bytes }       → { frameCount, width, height }   — плита `color-*.ivf` целиком в `bytes` (`ArrayBuffer`)
 *   { kind: "frame", key, index }      → { bitmap }                      — кадр по номеру
 *   { kind: "close", key }             → {}
 *   { kind: "depth", bytes }           → { width, height, far, frameCount, frames: Uint16Array[] }
 */
import { decodeDepthBin } from "@modovik/fx-loops/depth-codec.js";
import { openPlateStream } from "./plate-env.js";

const streams = new Map();

async function handle({ kind, key, bytes, index }) {
  if (kind === "open") {
    streams.get(key)?.close();
    const stream = await openPlateStream(new Uint8Array(bytes));
    streams.set(key, stream);
    return { reply: { frameCount: stream.frameCount, width: stream.width, height: stream.height } };
  }
  if (kind === "frame") {
    const stream = streams.get(key);
    if (!stream) throw new Error("плита не открыта");
    const bitmap = await stream.frame(index);
    return { reply: { bitmap }, transfer: [bitmap] };
  }
  if (kind === "close") {
    streams.get(key)?.close();
    streams.delete(key);
    return { reply: {} };
  }
  if (kind === "depth") {
    const depth = decodeDepthBin(new Uint8Array(bytes));
    return { reply: { width: depth.width, height: depth.height, far: depth.far, frameCount: depth.frameCount, frames: depth.frames }, transfer: depth.frames.map((frame) => frame.buffer) };
  }
  throw new Error(`неизвестное сообщение ${kind}`);
}

self.onmessage = async (event) => {
  const { id } = event.data;
  try {
    const { reply, transfer } = await handle(event.data);
    self.postMessage({ id, ...reply }, transfer ?? []);
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
