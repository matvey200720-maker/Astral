/*
 * Синтетическая петля того же формата (`docs/fx-loops.md`) для тестов и песочницы `?qa=isolated`. Плита РИСОВАННАЯ: сцена `syntheticScene` пакета
 * fx-scenes (земля, стена, колонна, фигура) и движущаяся метка «руки стрелка», чтобы кадры различались. Это не кадр GTA V, и в окне такая петля
 * подписывается «нарисовано» (правило CLAUDE.md, «Что показывать нельзя»). В продукт вместо кадра она не попадает: только песочница.
 *
 * Согласованность — по построению: опоры берутся проекцией `world` той же камерой, что и у сцены.
 */
import { cameraAxes, projectPoint } from "@modovik/fx-scenes/camera.js";
import { syntheticScene } from "@modovik/fx-scenes/synthetic.js";
import { encodeDepthBin } from "./depth-codec.js";
import { DEPTH_FILE_NAME, LOOP_DEPTH_ENCODING, SCHEMA, colorFileName } from "./format.js";
import { FOURCC_PNG, writeIvf } from "./ivf.js";

/* Шаг между выстрелами, кадры (карабин, 444 в минуту ≈ 8 кадров). */
const SHOT_EVERY = 8;

const SCENE_MODE = { tracer: "tracer", hit: "hit", kill: "kill", "screen-hit": "screen-hit", aim: "tracer", walk: "tracer" };

const dot = (rgba, width, height, x, y, size, colour) => {
  for (let j = 0; j < size; j += 1)
    for (let i = 0; i < size; i += 1) {
      const px = x + i;
      const py = y + j;
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const at = (py * width + px) * 4;
      rgba[at] = colour[0];
      rgba[at + 1] = colour[1];
      rgba[at + 2] = colour[2];
      rgba[at + 3] = 255;
    }
};

/**
 * @param {object} [options]
 * @param {"tracer"|"hit"|"kill"|"screen-hit"|"aim"|"walk"} [options.mode]
 * @param {"chest"|"head"} [options.bone] — для `hit`
 * @param {string} [options.view]
 * @param {"close"|"far"} [options.distance] — для `hit` от третьего лица
 * @param {number} [options.frameCount]
 * @param {number} [options.width]
 * @param {number} [options.height]
 * @returns {{ loop: object, colorFrames: {width, height, data}[], viewZ: Float32Array }}
 *   `loop` — как `loop.json` (проходит `validateLoop`); `colorFrames` — RGBA кадры плиты (большая и малая плиты в песочнице — одна и та же маленькая
 *   картинка); `viewZ` — глубина (метры), одна на все кадры (фон стоит). Файлы формата — `syntheticFiles`.
 */
export function syntheticLoop({ mode = "hit", bone = "chest", view, distance, frameCount = 60, width = 160, height = 90 } = {}) {
  if (!(mode in SCENE_MODE)) throw new RangeError(`Неизвестный режим ${mode}`);
  const shownView = view ?? (mode === "screen-hit" || mode === "aim" || mode === "walk" ? "third" : mode === "hit" || mode === "tracer" || mode === "kill" ? "third" : undefined);
  const sceneView = mode === "aim" || mode === "walk" ? "third" : shownView;
  const { scene, images: sceneImages, viewZ } = syntheticScene({ mode: SCENE_MODE[mode], bone, view: sceneView, distance: mode === "hit" ? distance ?? "close" : undefined, width, height });
  const camera = scene.camera;
  const resolution = { width, height };
  const anchor = (world, cam = camera) => {
    const projected = projectPoint(cam, world, resolution);
    return { world, screen: projected.screen, depthMeters: projected.depthMeters };
  };
  const cleanName = mode === "kill" ? scene.frames[0].clean : "clean.png";
  const clean = sceneImages[cleanName];

  const loopFrom = Math.min(4, Math.floor(frameCount / 4));
  const frames = [];
  const shots = [];
  let muzzle = scene.muzzle ?? null;
  if (mode === "screen-hit") {
    const attacker = [5, 12, 1.5];
    const toward = [camera.position[0] - attacker[0], camera.position[1] - attacker[1], camera.position[2] - attacker[2]];
    const length = Math.hypot(...toward);
    muzzle = { ...anchor(attacker), dir: toward.map((value) => value / length) };
  }
  const forward = cameraAxes(camera).forward;
  /* У килла дуло в кадре не нужно (стрелок вне кадра); выстрелу нужна точка «откуда» впереди камеры, чуть левее. */
  const axes = cameraAxes(camera);
  const offscreenMuzzle = [0, 1, 2].map((i) => camera.position[i] + forward[i] * 1.5 - axes.right[i] * 0.6 - axes.up[i] * 0.2);
  const player = anchor([camera.position[0] + forward[0] * 2, camera.position[1] + forward[1] * 2, camera.position[2] + forward[2] * 2]);

  for (let i = 0; i < frameCount; i += 1) {
    const frame = { i, tMs: Math.round((i * 1000) / 60) };
    if (muzzle && mode !== "walk") frame.muzzle = muzzle;
    if (mode === "hit" || mode === "kill") frame.bones = scene.bones && Object.keys(scene.bones).length ? scene.bones : scene.frames?.[0]?.bones;
    if (mode === "aim") frame.aim = { onPed: i >= Math.floor(frameCount / 3) };
    if (mode === "walk") {
      frame.player = { world: [i * 0.04, -3, 0], heading: 0 };
      frame.camera = { ...camera, position: [camera.position[0] + i * 0.04, camera.position[1], camera.position[2]] };
    }
    frames.push(frame);
  }

  const lastShotFrame = mode === "kill" ? Math.floor(frameCount / 2) : frameCount - 1;
  if (mode !== "walk") {
    for (let f = loopFrom + 2, k = 0; f <= lastShotFrame && f < frameCount; f += SHOT_EVERY, k += 1) {
      const from = muzzle ?? { ...anchor(offscreenMuzzle), dir: forward };
      let to;
      let surface;
      let shotBone;
      if (mode === "tracer" || mode === "aim") {
        to = scene.impacts[k % scene.impacts.length];
        surface = "wall";
      } else if (mode === "screen-hit") {
        to = player;
        surface = "ped";
      } else {
        to = scene.target;
        surface = "ped";
        shotBone = mode === "hit" ? bone : "chest";
      }
      shots.push({ frame: f, tMs: frames[f].tMs, from, to: { world: to.world, screen: to.screen, depthMeters: to.depthMeters }, surface, ...(shotBone && mode === "hit" ? { bone: shotBone } : {}) });
    }
  }

  const colorFrames = [];
  for (let i = 0; i < frameCount; i += 1) {
    const rgba = new Uint8ClampedArray(clean.data);
    dot(rgba, width, height, 4 + ((i * 3) % Math.max(1, width - 16)), 4, 6, [24, 24, 28]);
    colorFrames.push({ width, height, data: rgba });
  }

  const hasDistance = mode === "hit" && (shownView === "third" || shownView === "victim");
  const loop = {
    schema: SCHEMA,
    id: `synthetic_${mode.replace("-", "_")}${mode === "hit" ? `_${bone}` : ""}${shownView ? `_${shownView}` : ""}${hasDistance ? `_${distance ?? "close"}` : ""}_01`,
    mode,
    ...(shownView ? { view: shownView } : {}),
    ...(hasDistance ? { distance: distance ?? "close" } : {}),
    ...(mode === "hit" ? { bone } : {}),
    weapon: { ...scene.weapon, scope: false },
    createdAt: "2026-12-05T03:00:00Z",
    stand: "synthetic",
    fps: 60,
    frameCount,
    durationMs: Math.round((frameCount * 1000) / 60),
    loopFrom,
    loopTo: frameCount,
    resolution,
    camera,
    depth: { encoding: LOOP_DEPTH_ENCODING, far: camera.far, width, height },
    time: scene.time,
    lighting: scene.lighting,
    fog: scene.fog,
    stockFx: { muzzleFlash: false, tracer: false, impact: false, blood: false, notes: "synthetic" },
    frames,
    shots,
    ...(mode === "kill" ? { death: { frame: Math.min(frameCount - 1, lastShotFrame + 6) } } : {}),
  };
  return { loop, colorFrames, viewZ };
}

/**
 * Файлы формата для синтетической петли: `color-1920.ivf`, `color-640.ivf` (IVF с кадрами PNG, fourcc `PNG `: видеокодек в тестах и песочнице не нужен) и
 * `depth.bin`. `encodePng(rgba, width, height)` даёт вызывающий (в Node — `@modovik/fx-scenes/png.js`): пакет остаётся чистым.
 * @returns {Record<string, Uint8Array>}
 */
export function syntheticFiles({ loop, colorFrames, viewZ }, encodePng) {
  const { width, height } = loop.resolution;
  const png = colorFrames.map((frame) => ({ data: new Uint8Array(encodePng(frame.data, frame.width, frame.height)) }));
  const color = writeIvf({ fourcc: FOURCC_PNG, width, height, frames: png });
  return {
    [colorFileName("full")]: color,
    [colorFileName("card")]: color,
    [DEPTH_FILE_NAME]: encodeDepthBin({ width, height, far: loop.depth.far, frames: colorFrames.map(() => viewZ) }),
  };
}
