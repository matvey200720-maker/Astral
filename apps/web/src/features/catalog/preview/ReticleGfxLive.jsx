import { useEffect, useRef, useState } from "react";
import { createCanvasPainter, createReticleMovie, filmBitmapPixels } from "@modovik/gfx/player";
import { useTr } from "../../../locales/ui.js";
import { hudColourOf, layerCanvas, pictureCanvas } from "./gfx-live-shared.js";
import { backingScale, backingSize, screenRatio, watchShownWidth } from "./shown-scale.js";

/*
 * Прицел «как в игре» (шаг 2 задачи владельца от 06.12.2026): сам `hud_reticle.gfx` автора исполняет проигрыватель `@modovik/gfx/player` (класс `HUD_RETICLE`),
 * а мы зовём его словами игры: `SET_RETICLE_TYPE` с хешем оружия, `SET_RETICLE_LOCKON_TYPE`, `SET_RETICLE_ACCURACY`, `SHOW_HITMARKER` / `SHOW_SNIPER_HIT`.
 * Сцена — экран 1280 × 720, прицел в середине, у снайперок окуляр на весь кадр. Фон чёрный, у снайперок — см. `backdropFor`. Разбор — `docs/reticle-gfx-live.md`.
 *
 * Пропы: `gfx` — байты `hud_reticle.gfx`; `weapon` — id из `RETICLE_WEAPONS`; `target` — на цели; `shots`, `hits` — счётчики: выросло — выстрел или
 * попадание; `onWeapons(ids)` — какое оружие есть в файле; `onFail` — файл не исполнился.
 */

/*
 * Сетка и окуляр снайперок у игры чёрные (`reticleSniperMC`, `bg_scope`): в игре они лежат поверх мира, а на чёрном фоне их не видно совсем.
 * Моды часто меняют оптику на белую точку, которая пропадает уже на сером. Поэтому у снайперок фон выбирается по самому кадру: он
 * рисуется мелко на чёрном и на ровном сером, и остаётся тот фон, на котором видно больше точек прицела. Серый — не кадр игры и не рисунок.
 */
const BLACK = "#000";
const SCOPE_GREY = "#7a7a7a";
const PROBE = { width: 320, height: 180, contrast: 40 };

function visiblePoints(painter, movie, fill, sceneWidth) {
  const canvas = layerCanvas(PROBE.width, PROBE.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = fill;
  context.fillRect(0, 0, PROBE.width, PROBE.height);
  painter.paint(context, movie, { scale: PROBE.width / sceneWidth, clear: false, fontFamily: () => "Arial" });
  const base = fill === BLACK ? 0 : parseInt(fill.slice(1, 3), 16);
  const { data } = context.getImageData(0, 0, PROBE.width, PROBE.height);
  let count = 0;
  for (let at = 0; at < data.length; at += 4) {
    if (Math.max(Math.abs(data[at] - base), Math.abs(data[at + 1] - base), Math.abs(data[at + 2] - base)) > PROBE.contrast) count += 1;
  }
  return count;
}

function backdropFor(painter, movie, sceneWidth) {
  return visiblePoints(painter, movie, SCOPE_GREY, sceneWidth) > visiblePoints(painter, movie, BLACK, sceneWidth) ? SCOPE_GREY : BLACK;
}

export default function ReticleGfxLive({ gfx, weapon = null, target = false, shots = 0, hits = 0, onWeapons = null, onReady = null, onFail = null }) {
  useTr();
  const canvasRef = useRef(null);
  const playerRef = useRef(null);
  const handlersRef = useRef({ onWeapons, onReady, onFail });
  handlersRef.current = { onWeapons, onReady, onFail };
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !gfx) return undefined;
    let player;
    try {
      player = createReticleMovie(gfx, { weapon, hudColour: (name) => hudColourOf(name) });
      player.start();
      if (!player.weapons().length) throw new Error("RETICLE_NO_WEAPONS");
    } catch {
      setFailed(true);
      handlersRef.current.onFail?.();
      return undefined;
    }
    playerRef.current = player;
    handlersRef.current.onWeapons?.(player.weapons());
    const pictures = new Map();
    const images = (id) => {
      if (!pictures.has(id)) {
        const own = filmBitmapPixels(player.gfx, id);
        pictures.set(id, own ? pictureCanvas(own) : null);
      }
      return pictures.get(id);
    };
    const painter = createCanvasPainter({ createLayer: layerCanvas, images });
    const sceneWidth = player.gfx.stage?.width || 1280;
    const sceneHeight = player.gfx.stage?.height || 720;
    const context = canvas.getContext("2d");
    const step = 1000 / (player.movie.frameRate || 30);
    let last = performance.now();
    let budget = 0;
    let frame = 0;
    let shown = false;
    const backdrops = new Map();
    let cssWidth = 0;
    const draw = () => {
      /* Холст — в размер кадра на экране × плотность (сцена 1280 × 720 — нижняя граница): прицел в 20 точек сцены не дотягивается браузером (`shown-scale.js`). */
      const ratio = backingScale(cssWidth, screenRatio(), sceneWidth);
      const { width, height } = backingSize({ width: sceneWidth, height: sceneHeight }, ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.setTransform(1, 0, 0, 1, 0, 0);
      if (!backdrops.has(player.weapon)) backdrops.set(player.weapon, player.sniper ? backdropFor(painter, player.movie, sceneWidth) : BLACK);
      context.fillStyle = backdrops.get(player.weapon);
      context.fillRect(0, 0, width, height);
      painter.paint(context, player.movie, { scale: ratio, clear: false, fontFamily: () => "'Arial Narrow', Arial, sans-serif" });
      if (!shown) {
        shown = true;
        handlersRef.current.onReady?.();
      }
    };
    const loop = (now) => {
      budget = Math.min(budget + now - last, step * 6);
      last = now;
      let ticked = false;
      while (budget >= step) {
        player.tick();
        budget -= step;
        ticked = true;
      }
      if (ticked || !shown) draw();
      frame = requestAnimationFrame(loop);
    };
    const unwatch = watchShownWidth(canvas, (next) => {
      cssWidth = next;
      if (shown) draw();
    });
    frame = requestAnimationFrame(loop);
    return () => {
      unwatch();
      cancelAnimationFrame(frame);
      playerRef.current = null;
    };
    // Фильм собирается заново только для другого файла; оружие, цель, выстрел и попадание идут вызовами ниже.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gfx]);

  useEffect(() => {
    const player = playerRef.current;
    if (player && weapon && player.weapon !== weapon) player.setWeapon(weapon);
  }, [weapon]);

  useEffect(() => {
    playerRef.current?.setTarget(target);
  }, [target]);

  useEffect(() => {
    if (shots) playerRef.current?.shoot();
  }, [shots]);

  useEffect(() => {
    if (hits) playerRef.current?.hit();
  }, [hits]);

  if (failed) return null;
  return <canvas ref={canvasRef} className="pv-reticle-gfx-canvas" data-reticle-gfx="" aria-hidden="true" />;
}
