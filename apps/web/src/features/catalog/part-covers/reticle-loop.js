/*
 * Петля прицела «как гифка» (05.12.2026, владелец): сетка оружий, у каждого прицел проходит состояния «обычный» → «нацелен» → «попадание» и по кругу.
 *
 * Прицел не перерисовывается заново: его рисует тот же код, что и редактор мастерской (`ReticleArt` по модели автора — `modules.crosshair`), цвет «нацелен» —
 * `targetColor` автора, отметка попадания — штатные отметки игры (`stockReticleOverlays`). Здесь только ход времени (`reticleLoopState`), раскладка сетки по видам
 * оружия (`RETICLE_VIEWS`) и слой рисования готовых картинок состояний (`createReticleLoopLayer`). Картинки состояний собирает `reticle-loop-clip.js`.
 *
 * Слой — самостоятельная функция `draw(ctx, f, params)`: годится для общего проигрывателя петель (`player.addLayer`, режим без плиты — слой рисует весь кадр),
 * для живого показа и для запекаемого ролика каталога. Кадр `f = { index, tMs, cycle, size }`; от проигрывателя могут приходить `f.aim` и `f.weapon`: если `f.aim`
 * есть, «нацелен» берётся из `f.aim.onPed`, иначе из часов петли.
 */

/** Состояния прицела по порядку и сколько каждое стоит на петле, мс. Сумма — длительность петли, на шве «попадание» → «обычный». */
export const RETICLE_LOOP_STATES = Object.freeze(["plain", "target", "hit"]);
export const RETICLE_LOOP = Object.freeze({
  stateMs: Object.freeze({ plain: 1300, target: 1400, hit: 1100 }),
  durationMs: 3800,
  fps: 20,
  width: 960,
  height: 540,
  /* Отметка попадания гаснет за эту долю времени состояния «попадание». */
  hitFadeShare: 0.45,
});

/**
 * Состояние прицела на времени `tMs` (по кругу петли): `{ state, index, progress, onTarget, hit, alpha }`. `alpha` — яркость отметки попадания: целая в первый миг
 * попадания и гаснет к концу. Шов: кадр `durationMs` равен кадру 0 (обычный), поэтому петля замкнута.
 */
export function reticleLoopState(tMs, durationMs = RETICLE_LOOP.durationMs) {
  const wrapped = (((Number(tMs) || 0) % durationMs) + durationMs) % durationMs;
  let from = 0;
  for (const [index, state] of RETICLE_LOOP_STATES.entries()) {
    const span = RETICLE_LOOP.stateMs[state];
    if (wrapped < from + span || index === RETICLE_LOOP_STATES.length - 1) {
      const progress = Math.min(1, (wrapped - from) / span);
      const hit = state === "hit";
      return {
        state,
        index,
        progress,
        onTarget: state !== "plain",
        hit,
        alpha: hit ? 1 - Math.min(1, progress / RETICLE_LOOP.hitFadeShare) * 0.85 : 0,
      };
    }
    from += span;
  }
  return { state: "plain", index: 0, progress: 0, onTarget: false, hit: false, alpha: 0 };
}

/**
 * Сетка оружий: по `RETICLE_VIEWS` (`packages/reticle-pack/scene.js`) — прицел винтовок, снайперка, хевик. `kind` и `scope` — как у `ReticleArt`.
 * Подписи — русские слова словаря, переводятся там, где рисуются (`tr`), а не здесь.
 */
export const RETICLE_LOOP_CELLS = Object.freeze([
  Object.freeze({ id: "ordinary", kind: "ordinary", scope: "heavy", label: "Обычный прицел" }),
  Object.freeze({ id: "sniper", kind: "sniper", scope: "sniper", label: "Снайперка" }),
  Object.freeze({ id: "heavy", kind: "sniper", scope: "heavy", label: "Хевик" }),
]);

/** Подписи состояний — русские слова словаря. */
export const RETICLE_LOOP_STATE_LABELS = Object.freeze({ plain: "Обычный", target: "Нацелен", hit: "Попадание" });

/** Прямоугольник ячейки `index` из `count` в кадре `size`: равные колонки с полями. */
export function reticleCellRect(index, count, size, gap = 0.04) {
  const margin = Math.round(size.width * gap);
  const width = Math.floor((size.width - margin * (count + 1)) / count);
  const height = Math.min(size.height - margin * 2, Math.round(width * 1.25));
  return {
    x: margin + index * (width + margin),
    y: Math.round((size.height - height) / 2),
    width,
    height,
  };
}

/** Фон мастерской под прицелом — тот же радиальный градиент, что у плитки (`WORKSHOP_MATTE`: тёмный край и мягкое пятно). */
export function paintMatte(ctx, size, matte) {
  const base = Math.round(matte.base);
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.save();
  ctx.translate(matte.x * size.width, matte.y * size.height);
  ctx.scale(matte.radiusX * size.width, matte.radiusY * size.height);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, matte.stop);
  glow.addColorStop(0, `rgba(255,255,255,${matte.glow})`);
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(-1 / matte.radiusX, -1 / matte.radiusY, 2 / matte.radiusX, 2 / matte.radiusY);
  ctx.restore();
}

/**
 * Слой петли прицела. `params.sprites` — `{ "<ячейка>:<состояние>": CanvasImageSource }` (готовые картинки `reticle-loop-clip.js`), `params.matte` — константа фона,
 * `params.cells` — ячейки (по умолчанию `RETICLE_LOOP_CELLS`). Правка прицела в мастерской — новые `sprites` через `setLayerParams`; следующий кадр уже новый.
 * @returns {{ id: "reticle", needsDepth: false, params: object, draw: (ctx: CanvasRenderingContext2D, f: object, params?: object) => { state: string } | null }}
 */
export function createReticleLoopLayer(params = {}) {
  const layer = {
    id: "reticle",
    needsDepth: false,
    params: { durationMs: RETICLE_LOOP.durationMs, cells: RETICLE_LOOP_CELLS, sprites: {}, matte: null, ...params },
    draw(ctx, f, given) {
      const use = { ...layer.params, ...(given || {}) };
      const size = f.size || { width: ctx.canvas.width, height: ctx.canvas.height };
      const clock = reticleLoopState(f.tMs, use.durationMs);
      /* Проигрыватель с плитой знает, стоит ли прицел на человеке: тогда «нацелен» — оттуда, «попадание» остаётся по часам. */
      const state = f.aim && !clock.hit ? (f.aim.onPed ? "target" : "plain") : clock.state;
      if (use.matte) paintMatte(ctx, size, use.matte);
      for (const [index, cell] of use.cells.entries()) {
        const sprite = use.sprites[`${cell.id}:${state}`];
        if (!sprite) continue;
        const rect = reticleCellRect(index, use.cells.length, size);
        /* Отметка попадания гаснет: поверх состояния «нацелен» картинка «попадание» входит с яркостью `alpha`. */
        const under = state === "hit" ? use.sprites[`${cell.id}:target`] : null;
        ctx.globalAlpha = 1;
        if (under) {
          ctx.drawImage(under, rect.x, rect.y, rect.width, rect.height);
          ctx.globalAlpha = clock.alpha;
        }
        ctx.drawImage(sprite, rect.x, rect.y, rect.width, rect.height);
        ctx.globalAlpha = 1;
      }
      return { state };
    },
  };
  return layer;
}
