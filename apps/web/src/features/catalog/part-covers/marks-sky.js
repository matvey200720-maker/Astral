/*
 * Небо игры для кадра меток редукса в мире (01.12.2026, слово лида 1: «небо (а)» — небо печи, а не чёрное поле окна).
 *
 * Сборка места — круг мира вокруг метки без неба. Небо игрока считает тот же код, что у плитки таймцикла и обложки квартала (`block-capture.js`): ясный день его `timecycle` в час
 * обложки, облачные шапки игры, регион неба — по месту метки (в городе URBAN, как в игре). Кадр не может разойтись с ними.
 *
 * Кадр меток снимает компоновщик квартала (`marks-compositor.js`): небо, свет, тень, экспозиция и кривая игры одним проходом. Этот модуль даёт ему состояние неба
 * (`marksSkyState`) и по-прежнему умеет рисовать плоский кадр неба тем же глазом (`marksSkyCanvas`, снимок окна под ним — прежний путь 01.12).
 *
 * Нет игры, не прочиталось небо или шапки — причина, а не нарисованное небо: печь оставляет прежнюю обложку.
 */
import { PREVIEW_WEATHER } from "@modovik/timecycle";
import { BLOCK_COVER_HOUR, blockSkyHour, blockSkyPart, chooseCoverCloudHat, readBlockSkyBase } from "../../workshop/timecycle-block/block-capture.js";
import { loadCloudHatSheet, loadCloudHatSheetOrThrow, loadCloudHatsOrThrow, sheetsForLayers } from "../../../components/desktop/workshop/sky/cloud-hat-data.js";
import { createSkyRendererAsync } from "../../../components/desktop/workshop/sky-renderer.js";

const DEGREE = Math.PI / 180;

/** Взгляд неба по глазу окна: рыскание и тангаж те же (ось игры, 0 — север, вниз — минус), угол зрения окна — в градусах, у неба — в радианах. */
export const skyCamera = (inside) => ({ yaw: inside.yaw, pitch: inside.pitch, fov: inside.fov * DEGREE, time: 0, showCity: false });

/** Место метки в мире для региона неба (`urbanStrength`): `[x, y, z]` → `{ x, y, z }`. */
export const placeOf = (point) => (Array.isArray(point) && point.length === 3 && point.every(Number.isFinite) ? { x: point[0], y: point[1], z: point[2] } : null);

const reasonOf = (what, error) => `небо игры не снято (${what}): ${String(error?.message || error).slice(0, 300)}`;

/**
 * Небо на час для места метки: `{ sky: { state, clouds, fromGame }, weather, cloudHat? }` или `{ reason }`. Рисовальщик неба (`renderer`) уже стоит на холсте кадра: облачные шапки и их листы
 * кладутся в него здесь (шапка — самая редкая из набора, как у обложки квартала, `chooseCoverCloudHat`: кадр о метке, а не о тучах).
 * @param {{ renderer: object, gameRoot: string, place: number[], hour?: number }} input
 */
export async function marksSkyState({ renderer, gameRoot, place, hour = BLOCK_COVER_HOUR }) {
  if (!gameRoot) return { reason: "небо игры не снято: печь запущена без игры" };
  const where = placeOf(place);
  if (!where) return { reason: "небо игры не снято: нет места метки в мире" };
  let part;
  try {
    part = blockSkyPart(await readBlockSkyBase(gameRoot, { strict: true }), { weather: PREVIEW_WEATHER, strict: true, place: where });
  } catch (error) {
    return { reason: reasonOf("таймцикл", error) };
  }
  let hats;
  try {
    hats = await loadCloudHatsOrThrow(gameRoot);
  } catch (error) {
    return { reason: reasonOf("облачные шапки", error) };
  }
  renderer.setCloudHats(hats);
  const chosen = await chooseCoverCloudHat(part, { renderer, hats, loadSheet: (name) => loadCloudHatSheet(gameRoot, name).catch(() => null) });
  const sky = blockSkyHour(chosen ? { ...part, cloudPick: chosen.pick } : part, hour);
  for (const name of sheetsForLayers(hats, sky.clouds?.layerFiles)) {
    if (renderer.hasCloudHatSheet?.(name)) continue;
    try {
      renderer.setCloudHatSheet(name, await loadCloudHatSheetOrThrow(gameRoot, name));
    } catch (error) {
      return { reason: reasonOf(`лист облаков «${name}»`, error) };
    }
  }
  return { sky, weather: part.weather, ...(chosen ? { cloudHat: chosen.name, cloudHatSky: chosen.cover } : {}) };
}

/**
 * Небо кадра меток плоским кадром: `{ canvas }` (2D-холст `width × height`) или `{ reason }`.
 * @param {{ gameRoot: string, inside: { yaw: number, pitch: number, fov: number }, place: number[], width: number, height: number, hour?: number }} input
 */
export async function marksSkyCanvas({ gameRoot, inside, place, width, height, hour = BLOCK_COVER_HOUR }) {
  if (!gameRoot) return { reason: "небо игры не снято: печь запущена без игры" };
  if (!placeOf(place)) return { reason: "небо игры не снято: нет места метки в мире" };
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  let renderer = null;
  try {
    renderer = await createSkyRendererAsync(canvas);
    const made = await marksSkyState({ renderer, gameRoot, place, hour });
    if (!made.sky) return { reason: made.reason };
    renderer.render(made.sky.state, skyCamera(inside), null, made.sky.clouds);
    /* Копия — в той же задаче, что и кадр: буфер холста WebGL после неё сбрасывается. */
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    out.getContext("2d").drawImage(canvas, 0, 0, width, height);
    return { canvas: out, fromGame: made.sky.fromGame, ...(made.cloudHat ? { cloudHat: made.cloudHat } : {}) };
  } catch (error) {
    return { reason: reasonOf("кадр неба", error) };
  } finally {
    renderer?.dispose();
  }
}
