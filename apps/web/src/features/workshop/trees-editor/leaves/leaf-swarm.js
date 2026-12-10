/*
 * Листопад в кадре дерева. Кадр дерева рисует частицы тем же рисовальщиком,
 * что частицы мастерской (`createPtfxRenderer`: оси игры, свет и свечение
 * кадра), поэтому листва отдаётся ему пачками спрайтов и моделей, а не своими
 * объектами three. Рой — клон правила из ядра игрока по работе, ровно тот,
 * что уедет в игру (`leaf-swarm-model.js`).
 *
 * От кадра нужно два вызова:
 *   `scene.addParticles(source)` → функция, которая убирает источник;
 *   `scene.invalidate()` — нарисовать ещё раз.
 *
 * `source` кадр держит в своём цикле:
 *   `meshes` — сетки листьев-моделей из ядра игрока или `null`; кадр отдаёт их
 *      `renderer.setMeshes` вместе со своими;
 *   `revision` — растёт, когда сетки или листы сменились: пора `setMeshes` заново;
 *   `lookup(name)` — лист по имени текстуры: `{ texture, columns, rows }` или
 *      `null`, пока не приехал (без листа ничего не рисуется — заглушек нет);
 *   `step(seconds)` — шаг кадра; пока `alive`, кадр не засыпает;
 *   `batches(camera)` → `{ sprites, models }` для `renderer.render`;
 *      `camera` — `{ position, right, up }` в осях игры. От расстояния до
 *      камеры зависит, сколько сыплется, — как в игре;
 *   `settle()` — досчитать прогрев сразу (снимок обложки).
 *
 * Тяжёлое не стоит кадру: новый рой прогревается по несколько миллисекунд за
 * шаг, а прежний сыплет, пока тот не готов. Ползунок пересобирает рой не чаще
 * раза в `REBUILD_MS`.
 */

import { modelBatches, spriteBatches } from "@modovik/ptfx-runtime";
import {
  TREE_LEAF_FORMS,
  normalizeTreeLeaves,
  resolveTreeLeaves,
  treeHasStockLeaf,
  treeLeavesAt,
} from "@modovik/tree-fx/leaves.js";
import { leafGlyphSheet } from "@modovik/tree-fx/leaf-glyphs.js";
import { createTextureBank } from "../../../../components/desktop/workshop/ptfx/ptfx-textures.js";
import { loadTreeLeafBase } from "./leaf-base.js";
import {
  WARMUP_SECONDS,
  buildLeafSwarm,
  leafInstance,
  leafLod,
  leafVisible,
} from "./leaf-swarm-model.js";

/* Шаг роя не больше этого: окно проснулось — листья не прыгают. */
const MAX_STEP = 0.05;
export const LEAF_REBUILD_MS = 140;
/* Прогрев нового роя: шагами по 1/30 с, не дольше этого за один шаг кадра. */
const WARM_STEP = 1 / 30;
export const LEAF_WARM_BUDGET_MS = 4;

/* Листы форм по имени текстуры клона: свои рисует приложение, снежинка — копия листа игры. */
const FORM_SHEETS = new Map(
  TREE_LEAF_FORMS.filter((form) => form.sheet).map((form) => [
    form.sheet.texture.toLowerCase(),
    form.sheet,
  ]),
);

const glyphCanvases = new Map();

/* Те же пиксели, что уедут в DDS ядра игрока. Один холст на форму на всё окно. */
function glyphCanvas(glyph) {
  if (typeof document === "undefined") return null;
  if (!glyphCanvases.has(glyph)) {
    const sheet = leafGlyphSheet(glyph);
    const canvas = document.createElement("canvas");
    canvas.width = sheet.width;
    canvas.height = sheet.height;
    canvas
      .getContext("2d")
      ?.putImageData(
        new ImageData(
          new Uint8ClampedArray(sheet.rgba),
          sheet.width,
          sheet.height,
        ),
        0,
        0,
      );
    glyphCanvases.set(glyph, canvas);
  }
  return glyphCanvases.get(glyph);
}

/** Что из работы меняет кадр: «Когда» и долю деревьев кадр не показывает — рой из-за них не пересобирается. */
export function leafPreviewKey(leaves, tree = null) {
  const work = normalizeTreeLeaves(leaves);
  /* Дерево с листопадом игры: «по виду» у него — правило его метки, поэтому поля лесенки без раскрытия вида; у остальных — вид по дереву. */
  const settings = treeHasStockLeaf(tree)
    ? treeLeavesAt(work, "model", tree)
    : resolveTreeLeaves(work, tree);
  if (!settings.on) return "off";
  return JSON.stringify([
    settings.form,
    settings.colourMode,
    settings.colourMode === "game" ? "" : settings.colour,
    settings.colourMode === "two" ? settings.colour2 : "",
    settings.speed,
    settings.density,
    settings.size,
    work.replaceStock,
  ]);
}

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const clock = () => globalThis.performance?.now?.() ?? Date.now();
/* Прозрачность каждого листа в пачке (RGBA подряд) — во столько раз меньше. */
const fade = (colours, by) => {
  for (let at = 3; at < colours.length; at += 4) colours[at] *= by;
};

/**
 * Листопад на дереве кадра. `tree` — запись описи (`tree-set.js`); где дерево
 * стоит в кадре — `tree.at` (оси игры, по умолчанию начало). Листья — из игры:
 * `gameRoot` (читается самим) или уже прочитанная `base`. `ground` — высота
 * земли кадра. `onStatus({ state, message })`: `loading`, `ready`, `empty`
 * (этому дереву сыпать нечем), `no-game`, `failed`.
 *
 * Возвращает `{ update(leaves), setTree(tree), setBase(base), dispose(), source }`.
 */
export function attachLeafSwarm(
  scene,
  {
    leaves,
    tree = null,
    gameRoot = "",
    base = null,
    ground = 0,
    onStatus = null,
  } = {},
) {
  if (typeof scene?.addParticles !== "function")
    throw new TypeError(
      "Кадр листопада принимает частицы через scene.addParticles.",
    );
  const bank = createTextureBank({ onReady: () => scene.invalidate() });
  let current = null;
  let pending = null;
  let held = null;
  let project = leaves;
  let shownTree = tree;
  let key = leafPreviewKey(leaves, tree);
  let eye = null;
  let timer = 0;
  let revision = 0;
  let status = "";
  let disposed = false;

  function report(state, message = "") {
    if (state === status && !message) return;
    status = state;
    onStatus?.({ state, message });
  }

  const lodOf = (swarm, spot) =>
    eye ? leafLod(swarm.model, spot.effect, distance(eye, spot.origin)) : 0;

  function spawn(swarm, index, generation) {
    const spot = swarm.spots[index];
    return leafInstance(swarm, spot, {
      generation,
      lod: lodOf(swarm, spot),
      ground,
    });
  }

  function rebuild() {
    timer = 0;
    if (disposed) return;
    pending = null;
    if (!held || !shownTree) {
      current = null;
      scene.invalidate();
      return;
    }
    let swarm = null;
    try {
      swarm = buildLeafSwarm(held.model, project, [shownTree]);
    } catch (error) {
      current = null;
      report("failed", String(error?.message || error));
      scene.invalidate();
      return;
    }
    if (!swarm) {
      current = null;
      report("empty");
    } else
      pending = {
        swarm,
        instances: swarm.spots.map((_, index) => spawn(swarm, index, 0)),
        generations: swarm.spots.map(() => 0),
        time: 0,
      };
    scene.invalidate();
  }

  function schedule() {
    if (timer || disposed) return;
    timer = globalThis.setTimeout(rebuild, LEAF_REBUILD_MS);
  }

  /* Прогрев порцией: крона не стоит пустой, пока долетит первый лист, а кадр не ждёт. */
  function warm(budget) {
    if (!pending) return;
    /* Камера могла встать уже после сборки: прогрев сыплет столько, сколько видно с неё. */
    pending.instances.forEach((instance, index) => {
      instance.evolutions.LOD = lodOf(
        pending.swarm,
        pending.swarm.spots[index],
      );
    });
    const until = clock() + budget;
    while (pending.time < WARMUP_SECONDS) {
      for (const instance of pending.instances) instance.step(WARM_STEP);
      pending.time += WARM_STEP;
      if (clock() >= until) break;
    }
    if (pending.time < WARMUP_SECONDS) return;
    current = pending;
    pending = null;
    report("ready");
  }

  function setBase(next) {
    const wanted = next?.model ? next : null;
    if (wanted === held) return;
    held = wanted;
    revision += 1;
    bank.provideSheets(held?.sheets || null);
    rebuild();
  }

  const source = {
    get meshes() {
      return held?.model?.meshes || null;
    },
    get revision() {
      return revision;
    },
    get alive() {
      return Boolean(current || pending);
    },
    lookup(name) {
      if (!name) return null;
      const lower = String(name).toLowerCase();
      const sheet = FORM_SHEETS.get(lower);
      if (!sheet) return bank.game(lower);
      if (sheet.glyph)
        return bank.canvas(lower, glyphCanvas(sheet.glyph), {
          columns: 1,
          rows: 1,
        });
      const copied = bank.game(sheet.copy.source);
      return copied ? { texture: copied.texture, columns: 1, rows: 1 } : null;
    },
    step(seconds) {
      warm(LEAF_WARM_BUDGET_MS);
      if (!current) return;
      const dt = Math.min(Math.max(seconds || 0, 0), MAX_STEP);
      current.instances.forEach((instance, index) => {
        instance.evolutions.LOD = lodOf(
          current.swarm,
          current.swarm.spots[index],
        );
        instance.step(dt);
        if (!instance.finished) return;
        current.generations[index] += 1;
        current.instances[index] = spawn(
          current.swarm,
          index,
          current.generations[index],
        );
      });
    },
    batches(camera) {
      eye = camera?.position ? [...camera.position] : eye;
      const sprites = [];
      const models = [];
      for (const [index, instance] of (current?.instances || []).entries()) {
        const spot = current.swarm.spots[index];
        const shown = eye
          ? leafVisible(
              current.swarm.model,
              spot.effect,
              distance(eye, spot.origin),
            )
          : 1;
        if (!(shown > 0)) continue;
        const name = `tree-leaf:${index}`;
        const drawn = spriteBatches(
          instance,
          camera,
          (texture) => source.lookup(texture),
          name,
        );
        const solid = modelBatches(instance, name);
        if (shown < 1) {
          for (const batch of drawn) fade(batch.attributes.iColour, shown);
          for (const batch of solid) fade(batch.colours, shown);
        }
        sprites.push(...drawn);
        models.push(...solid);
      }
      return { sprites, models };
    },
    settle() {
      if (timer) {
        globalThis.clearTimeout(timer);
        rebuild();
      }
      warm(Infinity);
    },
  };

  const detach = scene.addParticles(source);

  if (base) setBase(base);
  else if (gameRoot) {
    report("loading");
    loadTreeLeafBase(gameRoot).then(
      (read) => {
        if (disposed || held) return;
        if (read?.model) setBase(read);
        else report("no-game");
      },
      (error) => {
        if (!disposed) report("failed", String(error?.message || error));
      },
    );
  } else report("no-game");

  return {
    source,
    setBase,
    /** Новая работа листопада: кадр обновится сам, если поменялось видимое. */
    update(next) {
      project = next;
      const wanted = leafPreviewKey(next, shownTree);
      if (wanted === key) return;
      key = wanted;
      schedule();
    },
    /** Другое дерево в кадре — рой встаёт на него сразу. */
    setTree(next) {
      if (next === shownTree) return;
      shownTree = next;
      key = leafPreviewKey(project, next);
      current = null;
      if (timer) globalThis.clearTimeout(timer);
      rebuild();
    },
    dispose() {
      disposed = true;
      if (timer) globalThis.clearTimeout(timer);
      timer = 0;
      current = null;
      pending = null;
      detach?.();
      bank.dispose();
      scene.invalidate();
    },
  };
}
