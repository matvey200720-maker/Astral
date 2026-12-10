/*
 * Подготовка слоя неба (`sky-loop-layer.js`) к показу и к ролику (05.12.2026): прочитать небо и облака игры, собрать небо автора и выдать слой.
 *
 * Честность один к одному: небо игрока и облачные шапки читаются строго (`strict`), облака берутся из файлов автора, а если их нет — из игры; цвета — из таймцикла
 * автора. Что-то не прочиталось — `{ reason }` с причиной (она идёт в журнал печи), а не небо без облаков и не эталон под видом игры.
 *
 * Правка таймцикла в мастерской — `setSky(sky)`: небо части собирается заново из уже прочитанной основы (игру заново не читаем), слой подхватывает его на следующем
 * кадре. Нужные листы облаков догружаются до того, как слой начнёт ими рисовать.
 */

import { blockSkyHour, blockSkyPart, chooseCoverCloudHat, readBlockSkyBase } from "../../workshop/timecycle-block/block-capture.js";
import {
  loadCloudHatSheetOrThrow,
  loadCloudHatsOrThrow,
  sheetsForLayers,
} from "../../../components/desktop/workshop/sky/cloud-hat-data.js";
import { createSkyRendererAsync } from "../../../components/desktop/workshop/sky-renderer.js";
import { cloudShare } from "./cloud-sky-project.js";
import {
  SKY_LOOP,
  SKY_LOOP_PITCHES,
  SKY_LOOP_YAWS,
  createSkyLoopLayer,
  skyLoopCamera,
  skyLoopFrame,
} from "./sky-loop-layer.js";

const HOURS = Object.freeze(Array.from({ length: 24 }, (_, hour) => hour));
/** Мелкий кадр пробы: по нему считается, куда смотреть, чтобы облаков было больше. */
const PROBE = Object.freeze({ width: 192, height: 108 });
const PROBE_HOUR = 13;

const reasonOf = (what, error) => `${what}: ${String(error?.message || error || "сбой").slice(0, 140)}`;

/** Небо части (`partSkyInput`) → небо по часам. Бросает строгие отказы основы (нет погоды в игре, негодные файлы облаков части). */
function partOf(base, sky) {
  return blockSkyPart(base, { project: sky.project, weather: sky.weather, strict: true, cloudSources: sky.cloudSources });
}

/** Куда смотреть: пробный мелкий кадр с каждого взгляда, берётся тот, где облаков больше всего. */
function pickCamera(renderer, skyAt) {
  const sky = skyAt(PROBE_HOUR);
  if (!sky?.clouds) return skyLoopCamera();
  const canvas = renderer.gl?.canvas;
  if (!canvas || typeof document === "undefined") return skyLoopCamera();
  const probe = Object.assign(document.createElement("canvas"), PROBE);
  const paint = probe.getContext("2d", { willReadFrequently: true });
  renderer.resize(PROBE.width, PROBE.height, 1);
  let best = { share: -1, camera: skyLoopCamera() };
  for (const yaw of SKY_LOOP_YAWS)
    for (const pitch of SKY_LOOP_PITCHES) {
      const camera = skyLoopCamera(yaw, pitch);
      renderer.render(sky.state, camera, null, sky.clouds);
      paint.drawImage(canvas, 0, 0);
      const share = cloudShare(paint.getImageData(0, 0, PROBE.width, PROBE.height).data);
      if (share > best.share) best = { share, camera };
    }
  return best.camera;
}

/**
 * Готовит слой неба. `canvas` — холст рисовальщика (свой у ролика; у окна — холст показа), `renderer` — уже созданный рисовальщик окна (тогда `canvas` не нужен).
 * @param {{ gameRoot: string, sky: ReturnType<import("./part-sky-input.js").partSkyInput>, canvas?: HTMLCanvasElement, renderer?: object, pickView?: boolean }} input
 * @returns {Promise<{ reason: string } | { layer: object, renderer: object, setSky: (sky: object) => Promise<{ reason?: string }>, dispose: () => void, fromGame: boolean }>}
 */
export async function prepareSkyLoop({ gameRoot, sky, canvas = null, renderer: given = null, pickView = true }) {
  if (!gameRoot) return { reason: "небо суток из игры не снять: игры нет (нужны --game и --keys)" };
  if (!sky || sky.projectInvalid) return { reason: "проект неба части не разобрался: штатное небо вместо неба автора не показываем" };
  let base;
  let part;
  try {
    base = await readBlockSkyBase(gameRoot, { strict: true });
    part = partOf(base, sky);
  } catch (error) {
    return { reason: reasonOf("небо игры", error) };
  }
  const renderer = given || (await createSkyRendererAsync(canvas || Object.assign(document.createElement("canvas"), { width: 2, height: 2 })).catch(() => null));
  if (!renderer) return { reason: "WebGL2 недоступен: небо суток не нарисовать" };
  let hats;
  try {
    hats = await loadCloudHatsOrThrow(gameRoot);
  } catch (error) {
    if (!given) renderer.dispose?.();
    return { reason: reasonOf("облачные шапки", error) };
  }
  renderer.setCloudHats(hats);
  /* Словарь неба части (`skydome.ytd`): его текстуры шума — в облака купола вместо игровых. */
  renderer.setSkyDomeDictionary?.(sky.skyDome || null);

  /* Шапка суток одна на все часы: самая редкая по замеру прохода шапки (как у обложки), и листы шапок всех часов — до первого кадра. */
  const settle = async (next) => {
    let held = next;
    const hat = await chooseCoverCloudHat(held, {
      renderer,
      hats,
      loadSheet: (name) => loadCloudHatSheetOrThrow(gameRoot, name).catch(() => null),
    });
    if (hat) held = { ...held, cloudPick: hat.pick };
    const names = new Set();
    for (const hour of HOURS) for (const name of sheetsForLayers(hats, blockSkyHour(held, hour).clouds?.layerFiles)) names.add(name);
    for (const name of names) {
      if (renderer.hasCloudHatSheet?.(name)) continue;
      renderer.setCloudHatSheet(name, await loadCloudHatSheetOrThrow(gameRoot, name));
    }
    return held;
  };
  try {
    part = await settle(part);
  } catch (error) {
    if (!given) renderer.dispose?.();
    return { reason: reasonOf("листы облаков", error) };
  }

  const layer = createSkyLoopLayer({ renderer, params: { skyAt: (hour) => blockSkyHour(part, hour) } });
  if (pickView) layer.params.camera = pickCamera(renderer, layer.params.skyAt);
  return {
    layer,
    renderer,
    fromGame: base.fromGame,
    async setSky(next) {
      try {
        const rebuilt = await settle(partOf(base, next));
        renderer.setSkyDomeDictionary?.(next?.skyDome || null);
        part = rebuilt;
        layer.params.skyAt = (hour) => blockSkyHour(rebuilt, hour);
        return {};
      } catch (error) {
        return { reason: reasonOf("небо автора", error) };
      }
    },
    dispose() {
      if (!given) renderer.dispose?.();
    },
  };
}

/**
 * Ролик суток «только небо» для каталога (`preview/clip.webm`, тот же путь, что у прежнего `dayClip`): кадры рисует тот же слой, что и живой показ.
 * Ответ — `{ bytes, width, height, duration, frames, codec }` или `{ reason }`.
 */
export async function skyLoopClip({ gameRoot, sky, spec = SKY_LOOP, bitrate = 800_000 }) {
  const prepared = await prepareSkyLoop({ gameRoot, sky });
  if (prepared.reason) return prepared;
  try {
    const { recordClip } = await import("./fx-clip.js");
    const { width, height, fps } = spec;
    const seconds = spec.durationMs / 1000;
    const frames = Math.round(fps * seconds);
    const size = { width, height };
    const clip = await recordClip({
      kind: "sky",
      spec: { width, height, fps, seconds: { sky: seconds }, keyEvery: fps * 2, bitrate },
      paint: (index, context) => {
        prepared.layer.draw(null, skyLoopFrame(index, frames, size, spec.durationMs));
        context.drawImage(prepared.renderer.gl.canvas, 0, 0);
      },
    });
    return clip;
  } finally {
    prepared.dispose();
  }
}
