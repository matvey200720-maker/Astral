/*
 * Эффект зоны автора в точке попадания на кадре игры (`docs/fx-scenes.md`, §6). Клон слоя тот же, что собирает установка
 * (`impact-clones.js`) и что играет 3D-сцена боя (`combat-impact-director.js`); отличие одно — тела в кадре как меша нет, есть
 * точка попадания `target.world`, и луч по нему не пускается: вход — на поверхности тела, выход — за телом (`exit-surface.js`). Глубина кадра
 * прячет то, что оказалось за телом: со стороны стрелка выход виден только по краям силуэта.
 *
 * Зона — `head` или `body` (кость сцены `target.bone`: `head` / `chest`).
 */
import { EffectInstance, effectFrame, modelBatches, spriteBatches, trailBatches } from "@modovik/ptfx-runtime";
import { PLACEMENTS, cloneName, createImpactClones } from "../../../components/desktop/workshop/ptfx/impact-clones.js";
import { hitLod } from "../combat-stage/combat-schedule.js";
import { REBIND_BUDGET_MS, ageInstance } from "../combat-stage/combat-shot-fx.js";
import { EXIT_DEPTH } from "./frame-shot-plan.js";
import { createFrameWounds } from "./frame-wound.js";

/*
 * Вход рождается на поверхности груди, в точке входа пули (18.12.2026, blood-routing 16). Прежние 8 см перед майкой (17.12, «капли примерно в 10 см
 * перед майкой») опровергли три замера игры: проба А — частицы рождаются у майки; вид сбоку GRAY WORLD и VEX — при подъёме 0 досяг и центр сходятся
 * с игрой до 0,3 с (≤ 1 см); листы печи 0,08 / 0 — при 8 см мягкие слои не гаснут о тело (красный мазок squib GRAY на 0,2–0,3 с, розовые облака VEX),
 * в игре их нет. Замеры — qa/vex-hole-1812 (soft-a, sverka/sim-reach.mjs, ns/side-cut.mjs, sverka/grid-ab-*). Выход — за телом по полёту пули.
 */
const ENTRY_LIFT = 0;
/* Сколько попаданий живёт разом: очередь рисует по попаданию на выстрел. */
const MAX_HITS = 12;
const HIT_LIMIT = 6;

const along = (point, direction, k) => [point[0] + direction[0] * k, point[1] + direction[1] * k, point[2] + direction[2] * k];
/* Расстояние до точки вдоль взгляда камеры `{ position, right, up }`, м: взгляд — вверх × вправо. */
function alongView({ position, right, up }, point) {
  const look = [up[1] * right[2] - up[2] * right[1], up[2] * right[0] - up[0] * right[2], up[0] * right[1] - up[1] * right[0]];
  return look.reduce((sum, value, axis) => sum + value * (point[axis] - position[axis]), 0);
}
const now = () =>(typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * @param {object} options
 * @param {object} options.bank — банк листов клонов (`createTextureBank`)
 * @param {() => {x:number,y:number,z:number}} options.cameraPosition
 * @param {() => number} options.cameraFov — вертикальный угол обзора камеры кадра, градусы (`fovV` кадра игры): от него вес LOD (`hitLod`)
 * @param {(zoneId: string, settings: object) => object} [options.sprites] — картинки слоёв зоны
 */
export function createFrameHitFx({ bank, cameraPosition, cameraFov, sprites = () => ({}) }) {
  const clones = createImpactClones({ bank, sprites });
  /* Дырка от пули на теле — рана игры, а не эффект автора: она есть и у зоны без клона (`frame-wound.js`). */
  const wounds = createFrameWounds();
  let hits = [];
  let counter = 0;

  /* Копии эффекта зоны (вход и выход) на текущем клоне; пусто — у зоны нет клона или слоёв с этой стороны. */
  function spawnEffects({ origin, direction, zone, seed, entryDepth, exitDepth, behindBody }) {
    const model = clones.model;
    if (!model || !clones.playlist.includes(zone)) return [];
    const camera = cameraPosition();
    const effects = [];
    for (const placement of PLACEMENTS) {
      const name = cloneName(zone, placement);
      const rule = model.effects.get(name);
      if (!rule) continue;
      const front = placement === "front";
      const point = front ? along(origin, direction, ENTRY_LIFT - entryDepth) : along(origin, direction, -exitDepth);
      const distance = Math.hypot(camera.x - point[0], camera.y - point[1], camera.z - point[2]);
      const instance = new EffectInstance(model, name, {
        /* Игра ставит ось Z входного эффекта против полёта пули — наружу к стрелку, выходного — по полёту, из спины. */
        frame: effectFrame({ origin: point, z: front ? direction : direction.map((value) => -value), up: [0, 0, 1] }),
        seed: seed + (front ? 0 : 101),
        evolutions: { LOD: hitLod({ distance, fov: cameraFov(), lod: rule.lod }), angle: 0 },
        speedByTarget: true,
        nearClip: true,
      });
      counter += 1;
      effects.push({ key: `hit${counter}:${zone}:${placement}`, instance, placement, wall: !front && behindBody ? point : null });
    }
    return effects;
  }

  /*
   * Правка зоны (слой, цвет, размер): попадания, что уже висят, пересобираются на новом клоне с той же точкой, зерном и возрастом — они меняются тем же кадром,
   * а не доигрывают прежними. Бюджет кадра `REBIND_BUDGET_MS`, свежие первыми: что не успело, доигрывает прежним клоном (это самые давние попадания).
   */
  function rebindHits() {
    const stop = now() + REBIND_BUDGET_MS;
    for (let index = hits.length - 1; index >= 0; index -= 1) {
      if (now() > stop) break;
      const hit = hits[index];
      const effects = spawnEffects(hit.spawn);
      for (const item of effects) {
        ageInstance(item.instance, hit.time);
        /* Ключ прежний: рисовальщик держит буферы по ключу копии, и пересборка не плодит новых. */
        const before = hit.effects.find((old) => old.placement === item.placement);
        if (before) item.key = before.key;
      }
      hits[index] = { ...hit, effects };
    }
  }

  return {
    lookup: clones.lookup,
    meshes: clones.meshes,
    get failures() {
      return clones.failures;
    },
    get model() {
      return clones.model;
    },
    get playlist() {
      return clones.playlist;
    },
    get busy() {
      return hits.length > 0;
    },
    get liveCount() {
      return hits.length;
    },
    setBase(base) {
      clones.setBase(base);
      wounds.setBase(base);
      hits = [];
    },
    /** Зоны редактора и какие играют: `true`, если очередь другая. */
    setZones(zones, order) {
      const changed = clones.setZones(zones, order);
      if (changed || !clones.model) hits = [];
      else rebindHits();
      return changed;
    },
    reset() {
      hits = [];
      wounds.reset();
    },
    /** Сетки дырок от пуль для `renderer.setSceneObjects`: рисуются по кадру до частиц. */
    wounds: () => wounds.objects(),
    /**
     * Попадание в зону: `origin` — точка попадания, `direction` — от тела к стрелку (против полёта пули), `entryDepth` и `exitDepth` — на сколько метров за точкой
     * по полёту пули стартуют вход и выход, `behindBody` — держать весь выход за его точкой (все три — `exit-surface.js: exitPlace`). Возвращает `true`, если
     * что-то запущено (у зоны есть клон).
     */
    strike({ origin, direction, zone, seed, lag = 0, entryDepth = 0, exitDepth = EXIT_DEPTH, behindBody = false }) {
      const spawn = { origin, direction, zone, seed, entryDepth, exitDepth, behindBody };
      wounds.strike({ origin: along(origin, direction, -entryDepth), direction, zone, seed, lag });
      const effects = spawnEffects(spawn);
      if (!effects.length) return false;
      for (const item of effects) if (lag > 0) item.instance.step(lag);
      hits.push({ effects, time: lag, spawn });
      while (hits.length > MAX_HITS) hits.shift();
      return true;
    },
    /** Шаг времени; `true`, если картинка изменилась. */
    step(dt) {
      const wounded = wounds.step(dt);
      for (const hit of hits) {
        hit.time += dt;
        for (const item of hit.effects) item.instance.step(dt);
      }
      const before = hits.length;
      hits = hits.filter((hit) => hit.time < HIT_LIMIT && !hit.effects.every((item) => item.instance.finished));
      return hits.length !== before || hits.length > 0 || wounded;
    },
    collect(camera) {
      const batches = [];
      const models = [];
      const trails = [];
      for (const hit of hits)
        for (const item of hit.effects) {
          const drawn = [spriteBatches(item.instance, camera, clones.lookup, item.key), modelBatches(item.instance, item.key), trailBatches(item.instance, camera, clones.lookup, item.key)];
          /* Выход за телом: ни картинка, ни осколок, ни лента не ближе к камере, чем точка его старта (`ptfx-nearest.js`). */
          if (item.wall) {
            const nearest = alongView(camera, item.wall);
            for (const batch of drawn.flat()) batch.nearest = nearest;
          }
          batches.push(...drawn[0]);
          models.push(...drawn[1]);
          trails.push(...drawn[2]);
        }
      return { batches, models, trails };
    },
  };
}
