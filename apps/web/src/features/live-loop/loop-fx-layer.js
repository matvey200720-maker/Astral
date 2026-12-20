/*
 * Живой рисунок эффекта автора поверх плиты петли (`docs/fx-loops.md`, §5). Тот же рисовальщик и те же правила, что у предпросмотра на неподвижном кадре
 * (`fx-frame/frame-stage.js`): вспышка, след и попадание в стену — правилами ядра игры игрока (`combat-shot-fx.js`), эффект зоны автора — клоном слоя
 * (`frame-hit-fx.js`), частицы режутся глубиной плиты. Отличие одно — время выстрелов не синтетический магазин, а `shots[]` петли: слой запускает выстрел,
 * когда проигрыватель сообщил его в `f.shotsNow`, из дула кадра `shot.from` в точку `shot.to`.
 *
 *   tracer — вспышка, след от дула к точке и попадание в стену/землю;
 *   hit    — то же, а в точке попадания — эффект зоны автора (`bone` петли: `chest` → тело, `head` → голова);
 *   kill   — вспышка и след; экранный эффект и кровь по `death` рисует хозяин (`onDeath`);
 *   screen-hit — вспышка стрелка; полноэкранное наложение рисует хозяин (`onShot`);
 *   aim, walk — слою рисовать нечего.
 *
 * Параметры эффекта (цвет, размер, слот следа) приходят теми же `setZones` / `setSlot`, что у кадра сцены: `player.setLayerParams` лишь просит перерисовку,
 * плита не перезагружается.
 */
import { createPtfxRenderer } from "../../components/desktop/workshop/ptfx/ptfx-renderer.js";
import { sceneLighting } from "../../components/desktop/workshop/ptfx/ptfx-lighting.js";
import { createTextureBank } from "../../components/desktop/workshop/ptfx/ptfx-textures.js";
import { threeCamera } from "@modovik/fx-scenes/camera.js";
import { createShotFx, BULLET_SPEED } from "../workshop/combat-stage/combat-shot-fx.js";
import { exitPlace } from "../workshop/fx-frame/exit-surface.js";
import { createFrameHitFx } from "../workshop/fx-frame/frame-hit-fx.js";
import { ZONE_OF_BONE, burstShot } from "../workshop/fx-frame/frame-shot-plan.js";
import { hourOf } from "../workshop/fx-frame/frame-stage.js";

const MAX_STEP = 0.1;
const BLOOM_CAP = 0.15;
const SEED_START = 100;
const DRAWN_MODES = Object.freeze(["tracer", "hit", "kill", "screen-hit"]);

const normalize = (v) => {
  const size = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / size, v[1] / size, v[2] / size];
};

/**
 * События одного выстрела петли: `burstShot` по дулу и точке выстрела; у килла попадания в стену нет (кровь килла — слой попаданий), у экрана — только вспышка.
 */
export function loopShotSteps(loop, shot) {
  const zone = loop.mode === "hit" ? ZONE_OF_BONE[loop.bone] || "body" : null;
  const steps = burstShot({ muzzle: shot.from, points: [shot.to], fps: loop.fps, speed: BULLET_SPEED, zone, victimView: loop.view === "victim" }, 0);
  if (loop.mode === "kill") return steps.filter((step) => step.kind !== "impact" && step.kind !== "hit");
  if (loop.mode === "screen-hit") return steps.filter((step) => step.kind === "flash");
  return steps;
}

/**
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {boolean} [options.share] — общий контекст окна (`window-renderer.js`)
 * @param {(zoneId: string, settings: object) => object} [options.sprites]
 * @param {(shot: object, f: object) => void} [options.onShot] — выстрел начался (экранное наложение хозяина)
 * @param {(death: object, f: object) => void} [options.onDeath] — килл: кадр смерти наступил в этом цикле
 * @param {(canvas: HTMLCanvasElement) => void} [options.onDraw]
 */
export function createLoopFxStage({ canvas, share = true, sprites = () => ({}), onShot = null, onDeath = null, onDraw = null }) {
  let loop = null;
  let baseLight = null;
  let seed = SEED_START;
  let clock = 0;
  let queue = [];
  let dirty = true;
  let deathCycle = -1;
  let coreMeshes = {};
  /* Камера и глубина последнего кадра: по ним ставится выход пули (`exit-surface.js`). */
  let seen = null;
  const cameras = new WeakMap();

  const onReady = () => {
    dirty = true;
  };
  const bank = createTextureBank({ onReady });
  const hitBank = createTextureBank({ onReady });
  let lighting = sceneLighting({ light: null, hour: 13 });
  const renderer = createPtfxRenderer({ canvas, lighting, share });
  const cameraPosition = () => renderer.camera.position;
  const fx = createShotFx({ bank, renderer, cameraPosition });
  /* Угол обзора — камеры плиты петли (`fovY` кадра игры): от него вес LOD попадания. */
  const hits = createFrameHitFx({ bank: hitBank, cameraPosition, cameraFov: () => renderer.camera.fov, sprites });
  const lookup = (name) => fx.lookup(name) || hits.lookup(name);

  const syncMeshes = () => renderer.setMeshes({ ...coreMeshes, ...hits.meshes() });

  function refreshLight() {
    let next = sceneLighting({ light: baseLight, hour: hourOf(loop?.time) ?? 13 });
    const sun = loop?.lighting?.sun;
    if (sun) {
      const direction = normalize(sun.direction);
      next = { ...next, sun: { ...next.sun, direction }, ambient: { ...next.ambient, directionalAxis: direction.map((value) => -value) } };
    }
    lighting = { ...next, post: { ...next.post, bloomIntensity: Math.min(next.post.bloomIntensity ?? BLOOM_CAP, BLOOM_CAP) } };
    renderer.setLighting(lighting);
    dirty = true;
  }

  function run(step, lag = 0) {
    seed += 1;
    if (step.kind === "flash") fx.flash({ origin: step.origin, direction: step.direction, seed, lag });
    else if (step.kind === "tracer") fx.tracer({ from: step.from, direction: step.direction, reach: step.reach, fps: step.fps, seed, lag, speed: BULLET_SPEED, cover: true });
    else if (step.kind === "impact") fx.impact({ origin: step.origin, direction: step.direction, seed, delay: step.at, lag });
    /* Выход пули одинаков у частиц автора из ядра и у слоёв мастерской: со стороны стрелка — за телом, от лица жертвы — у спины (`exitPlace`). */
    else if (step.kind === "hit") hits.strike({ origin: step.origin, direction: step.direction, zone: step.zone, seed, lag, ...exitPlace(step, seen ?? {}) });
  }

  function launch(steps, at) {
    for (const step of steps) {
      if (step.kind === "hit" && step.at > 0) queue.push({ at: at + step.at, step });
      else run(step, clock - at);
    }
    queue.sort((left, right) => left.at - right.at);
  }

  function reset() {
    fx.reset();
    hits.reset();
    queue = [];
    clock = 0;
    deathCycle = -1;
  }

  function collect() {
    const camera = renderer.camera;
    camera.updateMatrixWorld(true);
    const e = camera.matrixWorld.elements;
    const basis = { position: [camera.position.x, camera.position.y, camera.position.z], right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]] };
    const shot = fx.collect(basis);
    const struck = hits.collect(basis);
    return { batches: [...shot.batches, ...struck.batches], models: [...shot.models, ...struck.models], trails: [...shot.trails, ...struck.trails] };
  }

  function draw() {
    const { batches, models, trails } = collect();
    /* Дырки от пуль на теле — по плите до частиц (`frame-wound.js`). */
    renderer.setSceneObjects(hits.wounds());
    renderer.render(batches, models, lookup, trails);
    onDraw?.(canvas);
    dirty = false;
  }

  /* Камера three для камеры кадра: одна на объект камеры (у walk она у каждого кадра своя). */
  const cameraOf = (camera) => {
    let made = cameras.get(camera);
    if (!made) {
      made = threeCamera(camera);
      cameras.set(camera, made);
    }
    return made;
  };

  return {
    renderer,
    /** Петля, под которую играет слой: свет по часу кадра, туман, правила выстрела. */
    setLoop(next) {
      loop = next;
      renderer.setFog(next?.fog ?? null);
      refreshLight();
      reset();
    },
    /** Для проигрывателя (`createLoopPlayer({ renderer })`): плита и глубина идут в рисовальщик на месте, без пересоздания текстур. */
    plateRenderer: {
      gl: null,
      setPlate(f) {
        if (!f.color) return;
        renderer.updatePlate({ image: f.color, depth: f.depth, camera: cameraOf(f.camera) });
      },
    },
    /** Слой для `player.addLayer`. */
    layer({ id = "fx" } = {}) {
      return {
        id,
        needsDepth: true,
        draw(_gl, f) {
          if (!loop || !DRAWN_MODES.includes(loop.mode)) return;
          if (f.seeked) reset();
          if (f.depth) seen = { camera: f.camera, depth: f.depth, resolution: f.depth };
          const dt = f.seeked ? 0 : Math.min(f.dtMs / 1000, MAX_STEP);
          if (dt > 0) {
            fx.step(dt);
            hits.step(dt);
            clock += dt;
            while (queue.length && queue[0].at <= clock) {
              const item = queue.shift();
              run(item.step, clock - item.at);
            }
          }
          for (const shot of f.shotsNow) {
            launch(loopShotSteps(loop, shot), clock);
            onShot?.(shot, f);
          }
          if (f.death && f.cycle !== deathCycle) {
            deathCycle = f.cycle;
            onDeath?.(f.death, f);
          } else if (!f.death) deathCycle = -1;
          draw();
        },
        dispose() {},
      };
    },
    /** База эффектов из игры игрока (`readPtfxBase`) или `null`: без неё правил частиц нет и поверх плиты ничего не рисуется. */
    setBase(base) {
      baseLight = base?.light || null;
      coreMeshes = base?.tracerScene?.exports?.[0]?.meshes || {};
      fx.setBase(base);
      hits.setBase(base);
      syncMeshes();
      refreshLight();
    },
    /** Зоны автора и какая играет: клон пересобирается, идущий выстрел доигрывает. Возвращает `true`, если очередь другая. */
    setZones(zones, order) {
      const changed = hits.setZones(zones, order);
      syncMeshes();
      dirty = true;
      return changed;
    },
    /** Свой слот следа трассера: `{ canvas, width, length, nearHide }`. */
    setSlot(slot) {
      fx.setSlot(slot);
      dirty = true;
    },
    get dirty() {
      return dirty;
    },
    resize(width, height, pixelRatio = 1) {
      renderer.resize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)), pixelRatio);
      dirty = true;
    },
    inspect() {
      return { live: fx.liveCount, hits: hits.liveCount, time: clock, flash: fx.hasFlash, tracer: fx.hasTracer, impact: fx.hasImpact, zones: hits.playlist, ready: fx.ready };
    },
    get ready() {
      return fx.ready || hits.model !== null;
    },
    get failure() {
      return fx.failure;
    },
    get zoneFailures() {
      return hits.failures;
    },
    dispose() {
      reset();
      bank.dispose();
      hitBank.dispose();
      renderer.dispose();
    },
  };
}
