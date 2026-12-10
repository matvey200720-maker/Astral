/*
 * Браузерная обвязка поставки кадров (`frame-stream.js`): настоящие `VideoDecoder`, `EncodedVideoChunk` и `createImageBitmap`. Одна и та же в потоке
 * (`loop-decode-worker.js`) и на главном потоке, когда потока нет (тесты, старая среда).
 */
import { readIvf, vp9Codec, FOURCC_VP9 } from "@modovik/fx-loops/ivf.js";
import { createFrameStream } from "./frame-stream.js";

export function browserStreamEnv(scope = globalThis) {
  return {
    createDecoder: ({ output, error }) => new scope.VideoDecoder({ output, error }),
    makeChunk: (init) => new scope.EncodedVideoChunk(init),
    /* Кадр декодера → картинка; кадр закрывается, как только картинка снята (пул кадров декодера небольшой). */
    toBitmap: async (frame) => {
      try {
        return await scope.createImageBitmap(frame);
      } finally {
        frame.close();
      }
    },
    pngBitmap: (bytes) => scope.createImageBitmap(new scope.Blob([bytes], { type: "image/png" }), { colorSpaceConversion: "none", premultiplyAlpha: "none" }),
  };
}

/** Открыть плиту: разобрать IVF, проверить, что платформа умеет этот кодек, и дать поставку кадров. */
export async function openPlateStream(bytes, scope = globalThis) {
  const ivf = readIvf(bytes);
  if (ivf.fourcc === FOURCC_VP9) {
    if (!scope.VideoDecoder) throw new Error("VideoDecoder недоступен: плиту VP9 здесь не показать");
    const support = await scope.VideoDecoder.isConfigSupported({ codec: vp9Codec(ivf.width, ivf.height), codedWidth: ivf.width, codedHeight: ivf.height });
    if (!support.supported) throw new Error(`VideoDecoder не поддерживает ${vp9Codec(ivf.width, ivf.height)}`);
  }
  return createFrameStream({ ivf, ...browserStreamEnv(scope) });
}
