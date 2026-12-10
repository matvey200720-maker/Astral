/*
 * Небо за порталами наружу (интерьеры серверов): эталонный ясный день, 12:00 — один фон «здесь улица» для всех людей и обложек. Куб из пяти
 * граней кадр рисует сам на своём контексте — это общий рендерер окна, жильца он не пускает (docs/3D.md, правило 1): грани — цели отрисовки,
 * шейдер неба мастерской, программа из кеша окна и собирается не в кадре входа. До куба в проёмах запасной цвет. Состояние GL после
 * отрисовки возвращается кадру. Куб — один на кадр (смена помещения его не пересчитывает) и освобождается вместе с ним.
 */
export const SKY_FACE_SIZE = 1024;

/** Грани куба в осях сцены (Z вверх): взгляд и тангаж — север, восток, юг, запад, зенит; поле зрения 90°. Надира нет: ниже горизонта — запасной цвет. */
export const SKY_FACES = Object.freeze(
  [
    [0, 0],
    [Math.PI / 2, 0],
    [Math.PI, 0],
    [-Math.PI / 2, 0],
    [0, Math.PI / 2],
  ].map(([yaw, pitch]) => Object.freeze({ yaw, pitch })),
);

const idle = () =>
  new Promise((resolve) => {
    const schedule =
      globalThis.requestIdleCallback || ((run) => setTimeout(run, 200));
    schedule(resolve, { timeout: 2000 });
  });

const loadModules = async () => {
  const [sky, timecycle, library, THREE] = await Promise.all([
    import("../../../components/desktop/workshop/sky-renderer.js"),
    import("@modovik/timecycle"),
    import("../engine/window-renderer.js"),
    import("three"),
  ]);
  return { sky, timecycle, library, THREE };
};

/**
 * Нарисовать куб неба на рендерере кадра. Ответ — пять целей отрисовки (их освобождает тот, кто взял) или `null`, если кадра уже нет.
 * `alive` — жив ли ещё кадр: пока шла сборка программы, его могли закрыть.
 */
export async function drawSkyCube(
  renderer,
  { alive = () => true, load = loadModules, wait = idle } = {},
) {
  /* Кадр входа уже нарисован с запасным цветом — небо считается в простое. */
  await wait();
  const { sky, timecycle, library, THREE } = await load();
  if (!alive()) return null;
  const gl = renderer.getContext();
  const restore = () => {
    renderer.resetState();
    renderer.setRenderTarget(null);
  };
  const skyRenderer = await sky.createSkyRendererForOwner(
    document.createElement("canvas"),
    {
      gl,
      use: () => {
        renderer.resetState();
        return gl;
      },
      present: () => false,
      sharedProgram: (key, build) => library.warmWindowProgram(key, build),
      leave: restore,
    },
  );
  const targets = [];
  try {
    if (!alive()) return null;
    const state = timecycle.resolveSkyState({
      document: timecycle.referenceKeyframeDocument("CLEAR"),
      weather: "CLEAR",
      region: "GLOBAL",
      hour: 12,
    });
    const conditions = timecycle.weatherConditions("CLEAR");
    for (const { yaw, pitch } of SKY_FACES) {
      const target = new THREE.WebGLRenderTarget(SKY_FACE_SIZE, SKY_FACE_SIZE, {
        depthBuffer: false,
        stencilBuffer: false,
      });
      targets.push(target);
      /* Буфер цели заводит рендерер кадра; рисует в него шейдер неба. */
      renderer.setRenderTarget(target);
      const framebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      skyRenderer.render(
        state,
        {
          yaw,
          pitch,
          fov: Math.PI / 2,
          showCity: false,
          showGround: false,
          time: 0,
          target: { framebuffer, width: SKY_FACE_SIZE, height: SKY_FACE_SIZE },
        },
        conditions,
        null,
      );
    }
    return targets;
  } catch (error) {
    for (const target of targets) target.dispose();
    throw error;
  } finally {
    skyRenderer.dispose();
    restore();
  }
}
