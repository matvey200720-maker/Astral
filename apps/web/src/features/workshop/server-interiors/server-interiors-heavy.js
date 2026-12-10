/*
 * «Интерьеры серверов»: тяжёлая сцена кадра. Общий стенд рисует её без бликов (`ADAPTIVE_SCENE_MIN` в `model-stage/orbit-stage.js`),
 * поэтому у ползунка блеска окно говорит об этом словами.
 */

export const HEAVY_SCENE_TRIANGLES = 150_000;

export const sceneIsHeavy = (asset) =>
  (asset?.meshes || []).reduce(
    (sum, mesh) => sum + (mesh.indices?.length || 0) / 3,
    0,
  ) >= HEAVY_SCENE_TRIANGLES;
