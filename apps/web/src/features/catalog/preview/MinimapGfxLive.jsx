import { useEffect, useRef, useState } from "react";
import { MINIMAP_SCENE } from "@modovik/minimap-contract";
import { MINIMAP_RADAR_FIELD } from "../../../components/desktop/workshop/hud-preview/hud-map-field.js";
import { useTr } from "../../../locales/ui.js";
import { openMinimapFilm, paintMinimapFilm } from "./minimap-gfx-scene.js";
import { backingScale, backingSize, screenRatio, watchShownWidth } from "./shown-scale.js";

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

/* Пикселей холста на точку сцены 191 × 136 не меньше этого; кадр на экране крупнее — холст растёт до его ширины × плотность экрана (`shown-scale.js`). */
const DETAIL = 4;

/* Стрелку игрока и «N» рисует `minimap-gfx-scene.js` (общий код слайда и печи). Кадры — только пока фильм что-то делает (удар, хвост, вспышка; `AWAKE_MS`), в покое холст стоит. */
const AWAKE_MS = 3500;

export default function MinimapGfxLive({ gfx, textures = null, palette = null, health = 100, armour = 0, flashing = false, north = true, onReady = null, onFail = null }) {
  useTr();
  const canvasRef = useRef(null);
  const playerRef = useRef(null);
  const handlersRef = useRef({ onReady, onFail });
  handlersRef.current = { onReady, onFail };
  const wakeRef = useRef(() => {});
  const northRef = useRef(north);
  northRef.current = north;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !gfx) return undefined;
    let film;
    try {
      film = openMinimapFilm({ gfx, textures, palette, health, armour });
    } catch {
      setFailed(true);
      handlersRef.current.onFail?.();
      return undefined;
    }
    const { player } = film;
    playerRef.current = player;
    const radar = new Image();
    radar.src = MINIMAP_RADAR_FIELD;
    const context = canvas.getContext("2d");
    const step = 1000 / (player.movie.frameRate || 30);
    let last = performance.now();
    let awakeUntil = last + AWAKE_MS;
    let budget = 0;
    let frame = 0;
    let shown = false;
    let cssWidth = 0;
    const draw = () => {
      const scale = backingScale(cssWidth, screenRatio(), MINIMAP_SCENE.width, { min: DETAIL });
      const { width, height } = backingSize(MINIMAP_SCENE, scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      paintMinimapFilm(context, { film, radar, scale, width, height, north: northRef.current });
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
      /* В покое кадров нет: фильм стоит, пока его не позовут снова (`wake`). */
      frame = now < awakeUntil || !shown ? requestAnimationFrame(loop) : 0;
    };
    wakeRef.current = () => {
      awakeUntil = performance.now() + AWAKE_MS;
      if (frame) return;
      last = performance.now();
      budget = 0;
      frame = requestAnimationFrame(loop);
    };

    radar.onload = draw;
    /* Кадр сменил ширину на экране — холст перерисовывается в новом размере, даже если фильм стоит. */
    const unwatch = watchShownWidth(canvas, (next) => {
      cssWidth = next;
      if (shown) draw();
    });
    frame = requestAnimationFrame(loop);
    return () => {
      unwatch();
      cancelAnimationFrame(frame);
      playerRef.current = null;
      wakeRef.current = () => {};
    };
    // Фильм собирается заново только для другого файла или словаря; здоровье и броня идут вызовами ниже.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gfx, textures, palette]);

  useEffect(() => {
    const player = playerRef.current;
    if (player && player.health !== health) {
      player.setHealth(health);
      wakeRef.current();
    }
  }, [health]);

  useEffect(() => {
    const player = playerRef.current;
    if (player && player.armour !== armour) {
      player.setArmour(armour);
      wakeRef.current();
    }
  }, [armour]);

  useEffect(() => {
    playerRef.current?.flashHealth(flashing);
    if (flashing) wakeRef.current();
  }, [flashing]);

  if (failed) return null;
  return <canvas ref={canvasRef} className="pv-minimap-gfx-canvas" data-minimap-gfx="" aria-hidden="true" />;
}
