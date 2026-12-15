import { useEffect, useMemo, useRef, useState } from "react";
import { WORKSHOP_MATTE } from "@modovik/gfx/workshop-matte";
import { tr, useTr } from "../../../locales/ui.js";
import {
  RETICLE_LOOP,
  RETICLE_LOOP_CELLS,
  RETICLE_LOOP_STATE_LABELS,
  paintMatte,
  reticleCellRect,
  reticleLoopState,
} from "../part-covers/reticle-loop.js";
import { createLoopPlayer } from "../../live-loop/loop-player.js";
import { loopSource } from "../../live-loop/loop-source.js";
import {
  centreCrop,
  openReticleLoops,
  ordinaryPlateZoom,
  reticleGridRects,
  reticleStateOfFrame,
} from "../../live-loop/hud-loop.js";
import "../../live-loop/hud-loop.css";
import { backingScale, backingSize, screenRatio, useShownWidth } from "./shown-scale.js";

/*
 * Живая петля прицела «как гифка» (05.12.2026): сетка оружий, у каждого прицел проходит «обычный» → «нацелен» → «попадание». Картинки состояний — те же, что у
 * запекаемого ролика каталога (`part-covers/reticle-loop-clip.js`): прицел рисует `ReticleArt` по модели автора, а не заново.
 *
 * На кадрах игры (06.12.2026, владелец: «прицел сделать также как в этом видео, чтобы он менялся также, но на другой сцене»): под каждой ячейкой — живая запись
 * стрельбы из игры (`aim` набора петель, `docs/fx-loops.md`). Обычный прицел — на записи от третьего лица, снайперка и хевик — на записи в оптику своего оружия (набор v4: стрельба по
 * манекену, `openReticleLoops`; камера в такой записи поворачивается, прицелу это не мешает — он всегда в середине кадра). Состояние берётся
 * из записи: «нацелен» — центр экрана на человеке (`f.aim.onPed`), «попадание» — пуля попала в человека (`shots`). Ячейки 16:9 сеткой по два в ряд
 * (`hud-loop.js`). Записей нет (набор не выложен) — всё как раньше: матовый фон и часы петли. Нарисованной петли песочницы под прицелом нет (`openReticleLoops`).
 *
 * Вид живёт в кадре любого размера: заполняет родителя и вписывает кадр 16:9 (`hud-loop.css`). Кадры по требованию: на матовом фоне холст перерисовывается, когда
 * сменилось состояние; на записи — когда проигрыватель дал новый кадр. Подписи оружий и состояний — словарь шести языков.
 *
 * Пропы: `data` — `{ gfx, config }` (`preview-source.js`); `size` — `"full"` (окно, страница мода) или `"card"` (плитка карусели: малые плиты, без подписи
 * состояния); `onReady` — первый кадр на холсте (хоть матовый); `onShown` — запись из игры на холсте (или записей нет и показан матовый кадр); `source` и
 * `createPlayer` — тестам.
 */

const MATTE_SIZE = Object.freeze({ width: RETICLE_LOOP.width, height: RETICLE_LOOP.height });
const PLATE_SIZE = Object.freeze({ full: Object.freeze({ width: 1280, height: 720 }), card: Object.freeze({ width: 960, height: 540 }) });
/* Холст и картинки состояний — не меньше размеров выше, а кадр на экране крупнее — в его ширину × плотность экрана, шагом в четверть
   (14.12.2026: сетка 960 × 540 на кадре 1860 пикселей мылила векторный прицел; `shown-scale.js`). */
const DETAIL_STEP = 0.25;
const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

/** Ячейка с картинками состояния: под «попаданием» — «нацелен», отметка входит с яркостью `alpha`. */
function drawSprites(context, sprites, cellId, rect, state, alpha) {
  const sprite = sprites[`${cellId}:${state}`];
  if (!sprite) return;
  const under = state === "hit" ? sprites[`${cellId}:target`] : null;
  context.globalAlpha = 1;
  if (under) {
    context.drawImage(under, rect.x, rect.y, rect.width, rect.height);
    context.globalAlpha = alpha;
  }
  context.drawImage(sprite, rect.x, rect.y, rect.width, rect.height);
  context.globalAlpha = 1;
}

export default function ReticleLoopView({ data, onReady, onShown = null, size = "full", source = null, createPlayer = createLoopPlayer }) {
  useTr();
  const canvasRef = useRef(null);
  const frameRef = useRef(null);
  const shownWidth = useShownWidth(frameRef);
  const handlersRef = useRef({ onReady, onShown });
  handlersRef.current = { onReady, onShown };
  /* Записи под ячейками: `undefined` — манифест ещё читается, `{ [ячейка]: петля | null }` — открытые петли (`openReticleLoops`). */
  const [plates, setPlates] = useState(undefined);
  const [built, setBuilt] = useState(null);
  const [failure, setFailure] = useState("");
  const [state, setState] = useState("plain");
  const plateSize = size === "card" ? "card" : "full";

  /* Записи стрельбы: обычному прицелу — от третьего лица, оптике — запись её оружия (`openReticleLoops`). Ничего, кроме `loop.json`, не качается, пока проигрыватель
     не попросит плиту. */
  useEffect(() => {
    let alive = true;
    const opened = new Set();
    const cancel = (loop) => loop?.plates?.cancel?.();
    openReticleLoops(source || loopSource(), RETICLE_LOOP_CELLS.map((cell) => cell.id))
      .then((loops) => {
        for (const loop of Object.values(loops)) if (loop) opened.add(loop);
        if (alive) setPlates(loops);
        else opened.forEach(cancel);
      })
      .catch(() => alive && setPlates({}));
    return () => {
      alive = false;
      opened.forEach(cancel);
    };
  }, [source]);

  const onGame = Boolean(plates && Object.values(plates).some(Boolean));
  const base = onGame ? PLATE_SIZE[plateSize] : MATTE_SIZE;
  const detail = backingScale(shownWidth, screenRatio(), base.width, { step: DETAIL_STEP });

  /* Картинки состояний: модель и файл автора → слой. Собираются мимо первого кадра окна и заново на каждую правку. */
  useEffect(() => {
    if (plates === undefined) return undefined;
    let alive = true;
    const frameSize = backingSize(onGame ? PLATE_SIZE[plateSize] : MATTE_SIZE, detail);
    (async () => {
      const kit = await import("../part-covers/reticle-loop-clip.js");
      const grid = onGame ? reticleGridRects(RETICLE_LOOP_CELLS.length, frameSize) : null;
      const zoom = onGame ? ordinaryPlateZoom(kit.ordinaryReachOf(data?.config ?? {}), plateSize) : 0;
      const sprites = await kit.buildReticleSprites({
        bytes: data?.gfx ?? null,
        config: data?.config ?? null,
        size: frameSize,
        ...(grid ? { cell: grid[0], zoom } : {}),
      });
      if (!alive) return;
      if (sprites.reason) {
        setFailure(sprites.reason);
        return;
      }
      setFailure("");
      const rects = onGame
        ? reticleGridRects(sprites.cells.length, frameSize)
        : sprites.cells.map((_, index) => reticleCellRect(index, sprites.cells.length, frameSize));
      setBuilt({ onGame, size: frameSize, cells: sprites.cells, sprites: sprites.sprites, rects, zoom, layer: onGame ? null : kit.reticleLoopLayerOf(sprites) });
    })().catch((error) => alive && setFailure(String(error?.message || error)));
    return () => {
      alive = false;
    };
  }, [data?.gfx, data?.config, plates, onGame, plateSize, detail]);

  /* Матовый фон: часы петли считает `reticleLoopState`, рисует слой. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!built || built.onGame || !canvas) return undefined;
    const context = canvas.getContext("2d");
    const reduced = prefersReducedMotion();
    const started = performance.now();
    let frame = 0;
    let last = "";
    let alive = true;
    const paint = (tMs) => {
      const clock = reticleLoopState(tMs);
      /* Холст зависит от состояния и, в «попадании», от яркости отметки: без них перерисовка ничего не меняет. */
      const key = clock.hit ? `hit:${clock.alpha.toFixed(2)}` : clock.state;
      if (key !== last) {
        last = key;
        built.layer.draw(context, { index: 0, tMs, cycle: 0, size: built.size });
        setState((held) => (held === clock.state ? held : clock.state));
      }
    };
    paint(0);
    handlersRef.current.onReady?.();
    handlersRef.current.onShown?.();
    const step = (now) => {
      if (!alive) return;
      paint(now - started);
      frame = requestAnimationFrame(step);
    };
    if (!reduced) frame = requestAnimationFrame(step);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [built]);

  /* Кадры игры: по проигрывателю на запись, каждый рисует свои ячейки, когда даёт новый кадр. До первого кадра записи ячейка стоит на матовом фоне. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!built?.onGame || !canvas || !plates) return undefined;
    const context = canvas.getContext("2d");
    const box = built.size;
    const reduced = prefersReducedMotion();
    let alive = true;
    let ordinaryState = "";
    const drawCell = (index, f) => {
      const rect = built.rects[index];
      const cell = built.cells[index];
      context.save();
      context.beginPath();
      context.rect(rect.x, rect.y, rect.width, rect.height);
      context.clip();
      if (f?.color) {
        const crop = centreCrop(f.color.width, f.color.height, rect, cell.id === "ordinary" ? built.zoom : 1);
        context.drawImage(f.color, crop.sx, crop.sy, crop.sw, crop.sh, rect.x, rect.y, rect.width, rect.height);
      } else {
        paintMatte(context, box, WORKSHOP_MATTE);
      }
      const now = f ? reticleStateOfFrame(f) : { state: "plain", alpha: 0 };
      drawSprites(context, built.sprites, cell.id, rect, now.state, now.alpha);
      context.restore();
      if (cell.id === "ordinary" && now.state !== ordinaryState) {
        ordinaryState = now.state;
        setState(now.state);
      }
    };
    paintMatte(context, box, WORKSHOP_MATTE);
    built.cells.forEach((_, index) => drawCell(index, null));
    handlersRef.current.onReady?.();
    const players = [];
    const waiting = new Set();
    /* Один проигрыватель на запись: ячейки с одной и той же записью (нет своей у хевика — та же, что у снайперки) рисует один. */
    const cellsOfLoop = new Map();
    built.cells.forEach((cell, index) => {
      const loop = plates[cell.id];
      if (loop) cellsOfLoop.set(loop, [...(cellsOfLoop.get(loop) || []), index]);
    });
    for (const [loop, mine] of cellsOfLoop) {
      const player = createPlayer({ host: canvas, loop, size: plateSize, renderer: {} });
      waiting.add(player);
      player.addLayer({
        id: "reticle",
        needsDepth: false,
        draw: (_gl, f) => {
          if (!alive) return;
          for (const index of mine) drawCell(index, f);
          if (f.color && waiting.delete(player) && waiting.size === 0) handlersRef.current.onShown?.();
        },
      });
      player.ready.then(() => alive && (reduced ? player.drawNow() : player.play())).catch(() => {});
      players.push(player);
    }
    if (!waiting.size) handlersRef.current.onShown?.();
    return () => {
      alive = false;
      for (const player of players) player.dispose();
    };
  }, [built, plates, plateSize, createPlayer]);

  const labels = useMemo(() => (built ? built.cells.map((cell, index) => ({ cell, rect: built.rects[index] })) : []), [built]);
  /* Отказ — слова в кадре, а не пустое место: вкладки окна остаются, «Прицел» открывается как прежде. Причина сборки для разбора — в `data-reason`. */
  if (failure)
    return (
      <div className="pv-reticle-loop hud-loop is-empty" data-reason={failure}>
        <p className="pv-refusal" role="status">
          {tr("Анимацию прицела не собрать: файл прицела не прочитался")}
        </p>
      </div>
    );
  const box = built?.size || MATTE_SIZE;
  return (
    <div className={`pv-reticle-loop hud-loop${built?.onGame ? " is-game" : ""}`} data-reticle-loop={built ? (built.onGame ? "game" : "matte") : undefined}>
      <div ref={frameRef} className="hud-loop-frame">
        <canvas ref={canvasRef} width={box.width} height={box.height} aria-hidden="true" />
        {labels.map(({ cell, rect }) => (
          <span
            key={cell.id}
            className="hud-loop-label"
            style={{ left: `${((rect.x + rect.width / 2) / box.width) * 100}%`, top: `${((rect.y + rect.height) / box.height) * 100}%` }}
          >
            {tr(cell.label)}
          </span>
        ))}
        {size === "card" ? null : (
          <span className="hud-loop-state" data-state={state} aria-live="off">
            {tr(RETICLE_LOOP_STATE_LABELS[state])}
          </span>
        )}
      </div>
    </div>
  );
}
