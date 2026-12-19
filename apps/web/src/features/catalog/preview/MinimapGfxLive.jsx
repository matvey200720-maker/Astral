import { useEffect, useRef, useState } from "react";
import { MINIMAP_SCENE } from "@modovik/minimap-contract";
import { MINIMAP_RADAR_FIELD } from "../../../components/desktop/workshop/hud-preview/hud-map-field.js";
import { useTr } from "../../../locales/ui.js";
import { SETTLE_TICKS } from "../part-covers/minimap-gfx-cover.js";
import { RADAR_BOUNDS, inkBoundsOf, unionRect } from "./minimap-fit.js";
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
 *
 * Место в кадре (18.12.2026, баг размера из ролика владельца): `place` — `{ left, top, width, height }` холста в css px от угла кадра (`minimap-fit.js:
 * placeScene`), его считает `MinimapView` по рамке рисунка картинки карточки. Тогда фильм сразу отыгрывает те же тики, что печь (`SETTLE_TICKS`), фона
 * у сцены нет (как у картинки), рамку своего рисунка он сообщает `onBounds` (точки сцены), а первый кадр рисует только когда место известно: картинка
 * сменяется живой картой того же размера и там же. `place === null` — место ещё считается; без `place` холст стоит в потоке, как прежде (окно мастерской, тесты).
 */
/* Масштаб прорисовки для рамки рисунка: сцена × 2 = 382 × 272 точки, обход один раз на фильм. */
const BOUNDS_SCALE = 2;
/* Место ещё считается: холст не виден и места не занимает. */
const PLACE_WAIT = Object.freeze({ visibility: "hidden", width: 0, height: 0 });

/** Рамка рисунка фильма (точки сцены) с радаром: так же печь режет картинку по нарисованному (`coverPlacement`). */
function filmBounds(film, north) {
  try {
    const width = MINIMAP_SCENE.width * BOUNDS_SCALE;
    const height = MINIMAP_SCENE.height * BOUNDS_SCALE;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    paintMinimapFilm(context, { film, radar: null, scale: BOUNDS_SCALE, width, height, north, ground: null });
    const ink = inkBoundsOf(context.getImageData(0, 0, width, height)?.data, width, height, BOUNDS_SCALE);
    return ink ? unionRect(ink, RADAR_BOUNDS) : null;
  } catch {
    return null;
  }
}

/* Пикселей холста на точку сцены 191 × 136 не меньше этого; кадр на экране крупнее — холст растёт до его ширины × плотность экрана (`shown-scale.js`). */
const DETAIL = 4;

/* Стрелку игрока и «N» рисует `minimap-gfx-scene.js` (общий код слайда и печи). Кадры — только пока фильм что-то делает (удар, хвост, вспышка; `AWAKE_MS`), в покое холст стоит. */
const AWAKE_MS = 3500;

export default function MinimapGfxLive({
  gfx,
  textures = null,
  palette = null,
  health = 100,
  armour = 0,
  flashing = false,
  north = true,
  place = undefined,
  onBounds = null,
  onReady = null,
  onFail = null,
}) {
  useTr();
  const canvasRef = useRef(null);
  const playerRef = useRef(null);
  const handlersRef = useRef({ onReady, onFail, onBounds });
  handlersRef.current = { onReady, onFail, onBounds };
  const wakeRef = useRef(() => {});
  const northRef = useRef(north);
  northRef.current = north;
  /* Место задаёт кадр (`place` передан): до него холст не рисуется и не виден. */
  const placed = place !== undefined;
  const placedRef = useRef(placed);
  placedRef.current = placed;
  const waitingRef = useRef(placed && !place);
  waitingRef.current = placed && !place;
  const placeRef = useRef(place);
  placeRef.current = place;
  const drawRef = useRef(() => {});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !gfx) return undefined;
    let film;
    try {
      film = openMinimapFilm({ gfx, textures, palette, health, armour });
      /* На кадре карточки фильм стартует с того же такта, что картинка печи: полосы уже стоят, картинка сменяется без скачка. */
      if (placedRef.current) for (let at = 0; at < SETTLE_TICKS; at += 1) film.player.tick();
    } catch {
      setFailed(true);
      handlersRef.current.onFail?.();
      return undefined;
    }
    const { player } = film;
    playerRef.current = player;
    if (placedRef.current) handlersRef.current.onBounds?.(filmBounds(film, northRef.current));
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
    let radarSettled = false;
    const draw = () => {
      /* В кадре карточки первый кадр — только целиком: место известно и радар под фильмом загружен (иначе на смене мигнуло бы пустое поле радара). */
      if (waitingRef.current || (placedRef.current && !shown && !radarSettled)) return;
      const shownWidth = placeRef.current?.width || cssWidth;
      const scale = backingScale(shownWidth, screenRatio(), MINIMAP_SCENE.width, { min: DETAIL });
      const { width, height } = backingSize(MINIMAP_SCENE, scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      /* В кадре карточки фона нет, как у картинки печи (`ground: null`): вокруг карты — кадр, а не чёрный прямоугольник сцены. */
      paintMinimapFilm(context, { film, radar, scale, width, height, north: northRef.current, ...(placedRef.current ? { ground: null } : {}) });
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

    radar.onload = () => {
      radarSettled = true;
      draw();
    };
    radar.onerror = () => {
      radarSettled = true;
    };
    /* Кадр сменил ширину на экране — холст перерисовывается в новом размере, даже если фильм стоит. */
    const unwatch = watchShownWidth(canvas, (next) => {
      cssWidth = next;
      if (shown) draw();
    });
    drawRef.current = () => {
      if (shown) draw();
    };
    frame = requestAnimationFrame(loop);
    return () => {
      unwatch();
      cancelAnimationFrame(frame);
      playerRef.current = null;
      wakeRef.current = () => {};
      drawRef.current = () => {};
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

  /* Новое место (кадр сменил размер) — холст перерисовывается в нём, даже если фильм стоит. */
  const { left: placeLeft, top: placeTop, width: placeWidth, height: placeHeight } = place || {};
  useEffect(() => {
    drawRef.current();
  }, [placeLeft, placeTop, placeWidth, placeHeight]);

  if (failed) return null;
  return (
    <canvas
      ref={canvasRef}
      className={`pv-minimap-gfx-canvas${placed ? " is-placed" : ""}`}
      data-minimap-gfx=""
      aria-hidden="true"
      style={placed ? (place ? { left: place.left, top: place.top, width: place.width, height: place.height } : PLACE_WAIT) : undefined}
    />
  );
}
