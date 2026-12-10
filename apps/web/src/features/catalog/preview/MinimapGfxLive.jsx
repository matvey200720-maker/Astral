import { useEffect, useRef, useState } from "react";
import { createCanvasPainter, createMinimapMovie, filmBitmapPixels } from "@modovik/gfx/player";
import { MINIMAP_RADAR, MINIMAP_SCENE } from "@modovik/minimap-contract";
import { MINIMAP_RADAR_FIELD } from "../../../components/desktop/workshop/hud-preview/hud-map-field.js";
import { useTr } from "../../../locales/ui.js";
import { hudColourOf, layerCanvas as layer, pictureCanvas } from "./gfx-live-shared.js";

/*
 * Мини-карта «как в игре» (владелец, 06.12.2026: «научиться ставить сам minimap.gfx … на наш чёрный фон, вот как игра печёт его»): фильм автора исполняется
 * проигрывателем `@modovik/gfx/player` — его ActionScript (класс `MINIMAP`) сам ставит полосы, красит их, растягивает и анимирует, а мы зовём его теми же словами,
 * что игра (`SET_PLAYER_HEALTH`, `SET_PLAYER_ARMOUR`, `FLASH_HEALTH_BAR`). Под фильмом — радар каталога в окне радара (`MINIMAP_RADAR`): радар рисует игра сама,
 * в файле его нет. Фон чёрный. Разбор — `docs/minimap-gfx-live.md`.
 *
 * Пропы: `gfx` — байты `minimap.gfx`; `textures` — `Map` имя → `{ width, height, rgba }` из `minimap.ytd` автора (внешние картинки фильма: `health_hit` и др.);
 * `health`, `armour` — 0…100 (меньше прежнего — урон, как в игре); `flashing` — мигание полосы здоровья; `onReady` — первый кадр нарисован;
 * `onFail` — файл не исполнился.
 */

/* Пикселей холста на точку сцены 191 × 136 (сверх плотности экрана). */
const DETAIL = 4;

export default function MinimapGfxLive({ gfx, textures = null, palette = null, health = 100, armour = 0, flashing = false, onReady = null, onFail = null }) {
  useTr();
  const canvasRef = useRef(null);
  const playerRef = useRef(null);
  const handlersRef = useRef({ onReady, onFail });
  handlersRef.current = { onReady, onFail };
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !gfx) return undefined;
    let player;
    try {
      player = createMinimapMovie(gfx, {
        health,
        armour,
        hudColour: (name) => hudColourOf(name, palette),
      });
      player.start();
    } catch {
      setFailed(true);
      handlersRef.current.onFail?.();
      return undefined;
    }
    playerRef.current = player;
    const pictures = new Map();
    const images = (id, external) => {
      if (pictures.has(id)) return pictures.get(id);
      let source = null;
      const own = filmBitmapPixels(player.gfx, id);
      if (own) source = pictureCanvas(own);
      else if (external && textures?.get(external.exportName.toLowerCase())) source = pictureCanvas(textures.get(external.exportName.toLowerCase()));
      pictures.set(id, source);
      return source;
    };
    const painter = createCanvasPainter({ createLayer: layer, images });
    const radar = new Image();
    radar.src = MINIMAP_RADAR_FIELD;
    const context = canvas.getContext("2d");
    const step = 1000 / (player.movie.frameRate || 30);
    let last = performance.now();
    let budget = 0;
    let frame = 0;
    let shown = false;
    const draw = () => {
      const ratio = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
      const width = MINIMAP_SCENE.width * DETAIL * ratio;
      const height = MINIMAP_SCENE.height * DETAIL * ratio;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const scale = DETAIL * ratio;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = "#000";
      context.fillRect(0, 0, width, height);
      if (radar.complete && radar.naturalWidth) {
        context.drawImage(radar, MINIMAP_RADAR.x * scale, MINIMAP_RADAR.y * scale, MINIMAP_RADAR.width * scale, MINIMAP_RADAR.height * scale);
      }
      painter.paint(context, player.movie, { scale, clear: false, fontFamily: () => "'Arial Narrow', Arial, sans-serif" });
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
    radar.onload = draw;
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      playerRef.current = null;
    };
    // Фильм собирается заново только для другого файла или словаря; здоровье и броня идут вызовами ниже.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gfx, textures, palette]);

  useEffect(() => {
    const player = playerRef.current;
    if (player && player.health !== health) player.setHealth(health);
  }, [health]);

  useEffect(() => {
    const player = playerRef.current;
    if (player && player.armour !== armour) player.setArmour(armour);
  }, [armour]);

  useEffect(() => {
    playerRef.current?.flashHealth(flashing);
  }, [flashing]);

  if (failed) return null;
  return <canvas ref={canvasRef} className="pv-minimap-gfx-canvas" data-minimap-gfx="" aria-hidden="true" />;
}
