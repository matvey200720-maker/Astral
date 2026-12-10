/*
 * Подложка и небо за порталами наружу (`model-stage/portal-backdrop.js`, `portal-sky.js`): выключатель и то, что отдаётся кадру. Порталы
 * берутся только у помещения изнутри и только из ответа сцены; у пака без порталов наружу кадр не меняется.
 */

import { whenIdle } from "../../home/home-idle.js";
import { detectLegacyGame } from "../install-queue/game-root.js";
import { drawSkyCube } from "../model-stage/portal-sky.js";

export const PORTAL_BACKDROP_ON = true;

/** Рисовальщик неба за порталами: без найденной игры — `null`, остаётся запасной цвет. */
export const loadPortalSky = () =>
  detectLegacyGame()
    .catch(() => "")
    .then((gameRoot) => (gameRoot ? drawSkyCube : null));

export function portalBackdropOf(
  scene,
  { outside, enabled = PORTAL_BACKDROP_ON },
) {
  return enabled && !outside && scene?.portals?.length ? scene.portals : null;
}

const loadWarmModules = async () => {
  const [library, sky, quality] = await Promise.all([
    import("../engine/window-renderer.js"),
    import("../../../components/desktop/workshop/sky-renderer.js"),
    import("../model-stage/quality-profile.js"),
  ]);
  return { library, sky, quality };
};

/*
 * Прогрев неба к первому входу в помещение. Кадр рисует куб на общем рендерере окна, программа неба лежит в его кеше, а без живого рендерера
 * собрать её не на чем: он заводится тем же сглаживанием, что возьмёт кадр (с другим кадр заменит его вместе с кешем), и сразу отпускается.
 * Через минуту простоя окно уберёт его само — поэтому прогрев зовётся и по наведению на плитку. Без найденной игры неба не будет.
 */
export async function warmPortalSky({
  detect = detectLegacyGame,
  load = loadWarmModules,
} = {}) {
  if (!(await detect().catch(() => ""))) return false;
  const { library, sky, quality } = await load();
  if (!library.windowRendererState().alive) {
    const owner = {};
    const { antialias } = quality.QUALITY_PROFILES[quality.currentQuality()];
    if (library.claimWindowRenderer(owner, { antialias, strict: false }))
      library.releaseWindowRenderer(owner);
  }
  await sky.preloadSkyWindowRenderer();
  return true;
}

let queued = false;

/** Прогрев в простое, пока включена подложка; повторная просьба, пока прежняя ждёт, ничего не добавляет. Ответ — отмена. */
export function schedulePortalSkyWarm({
  enabled = PORTAL_BACKDROP_ON,
  warm = warmPortalSky,
} = {}) {
  if (!enabled || queued) return () => {};
  queued = true;
  const stop = whenIdle(
    () => {
      warm()
        .catch((error) => console.warn("прогрев неба не вышел", error))
        .finally(() => {
          queued = false;
        });
    },
    { timeout: 3000 },
  );
  return () => {
    stop();
    queued = false;
  };
}
