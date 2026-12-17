import { MINIMAP_SCENE } from "@modovik/minimap-contract";
import { PREVIEW_ARMOR, PREVIEW_HEALTH, openMinimapFilm, paintMinimapFilm } from "../preview/minimap-gfx-scene.js";
import { MINIMAP_CLIP, clipFps, loopLength, playingBars } from "./minimap-clip-plan.js";

/*
 * Кадр и петля мини-карты для печи обложек (решение лида 14.12.2026: «печь рисует мини-карту тем же кодом, что слайды мастерской»). Это кадр слайда `MinimapGfxLive`: фильм `minimap.gfx`
 * автора исполняет проигрыватель `@modovik/gfx/player` (`createMinimapMovie`), здоровье 70 и броня 60 — вызовами игры `SET_PLAYER_HEALTH` / `SET_PLAYER_ARMOUR`, под фильмом радар печи,
 * поверх — стрелка игрока и «N» игры (`preview/minimap-gfx-scene.js`: тот же код, что у слайда). Фона у сцены нет: с чёрным фоном слайда пустые края сцены считались рисунком,
 * и мини-карта выходила на обложке мельче, чем у остальных карточек (TEIKO V2, STRUGGLE v1: 34 % кадра против 40 %, владелец 16.12.2026: «меньше и с чёрными полосками»).
 *
 * Откат — ровно как у слайда (`MinimapView`): файла нет или фильм не исполнился — `null` / `FILM_UNAVAILABLE`, и печь рисует прежний вид по описанию файла (`MinimapPreview`), как слайд рисует его
 * при `onFail`. Радар строгий: его проверку (нет радара — кадр не снимается) делает `shooter-service.js: minimapLayer`, здесь радар приходит готовым.
 */

/* Пикселей холста на точку сцены 191 × 136: холст ≈ 1146 × 816, обложка каталога 1200 × 800 берёт из него ~790 в ширину (поле 17 %) — с запасом на сжатие. */
export const GAME_SCALE = 6;
/* Тиков фильма до кадра: вспышка и хвост урона (`AWAKE_MS` слайда — 3,5 с) отыграли, полосы стоят. */
export const SETTLE_TICKS = 90;

/** Признак «фильм не исполнился» для петли: печь возвращается к прежней петле по описанию файла. */
export const FILM_UNAVAILABLE = Symbol("film-unavailable");

const projectOf = (state) => {
  try {
    return typeof state === "string" ? JSON.parse(state) : state;
  } catch {
    return null;
  }
};

/** Вид полос из состояния части (`minimapLook`) или `null`. */
export const lookOfState = (state) => {
  const look = projectOf(state)?.minimapLook;
  return look?.version === 1 ? look : null;
};

/** Значок севера: как у слайда — «N» есть, пока автор его не убрал (`look.north !== false`); вида нет — есть. */
export const northOfState = (state) => {
  const look = lookOfState(state);
  return look ? look.north !== false : true;
};

/** Есть ли у части играющие полосы (тогда у неё есть петля); радар для петли зря не строится. */
export const hasPlayingBars = (state) => playingBars(lookOfState(state)).length > 0;

const documentCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

const sizeOfScene = () => ({ width: Math.round(MINIMAP_SCENE.width * GAME_SCALE), height: Math.round(MINIMAP_SCENE.height * GAME_SCALE) });

/**
 * Кадр мини-карты как у слайда: холст сцены 191 × 136 × `GAME_SCALE` или `null`, если фильм не исполнился. `radar` — картинка радара печи (готовая), `palette` — цвета HUD части
 * (`hudcolor.dat`) поверх игры, `textures` — словарь `minimap.ytd` автора. `deps` — подставные части для тестов.
 */
export function minimapGfxCanvas({ gfx, radar = null, north = true, textures = null, palette = null, health = PREVIEW_HEALTH, armour = PREVIEW_ARMOR }, deps = {}) {
  const { openFilm = openMinimapFilm, paint = paintMinimapFilm, makeCanvas = documentCanvas, ticks = SETTLE_TICKS } = deps;
  if (!gfx) return null;
  let film;
  try {
    film = openFilm({ gfx, textures, palette, health, armour });
    for (let at = 0; at < ticks; at += 1) film.player.tick();
  } catch {
    return null;
  }
  const { width, height } = sizeOfScene();
  const canvas = makeCanvas(width, height);
  paint(canvas.getContext("2d"), { film, radar, scale: GAME_SCALE, width, height, north, ground: null });
  return canvas;
}

const pngOf = async (canvas) => {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
};

/**
 * Петля мини-карты с играющими полосами тем же фильмом: каждый кадр ролика — тик фильма и кадр сцены (как у слайда), длина — наименьшее общее кратное длин клипов полос
 * (`minimap-clip-plan.js`, то же правило, что у прежней петли). Ответ: `{ clip, poster }`, `{ reason }` (окно не умеет кодировать видео), `null` — играющих полос нет,
 * `FILM_UNAVAILABLE` — фильм не исполнился (печь берёт прежнюю петлю).
 */
export async function minimapGfxMotion({ state, gfx, radar = null, textures = null, palette = null, margin, cover }, deps = {}) {
  const look = lookOfState(state);
  const bars = playingBars(look);
  if (!bars.length || !gfx) return null;
  const { openFilm = openMinimapFilm, paint = paintMinimapFilm, makeCanvas = documentCanvas, ticks = SETTLE_TICKS, record = null, place = null } = deps;
  const north = look.north !== false;
  let film;
  try {
    film = openFilm({ gfx, textures, palette, health: PREVIEW_HEALTH, armour: PREVIEW_ARMOR });
    for (let at = 0; at < ticks; at += 1) film.player.tick();
  } catch {
    return FILM_UNAVAILABLE;
  }
  const [{ recordClip }, { coverPlacement, paintedCover }] = await Promise.all([
    record ? { recordClip: record } : import("./fx-clip.js"),
    place ? place : import("./rasterize-cover.js"),
  ]);
  const { width, height } = sizeOfScene();
  const scene = makeCanvas(width, height);
  const sceneContext = scene.getContext("2d");
  const fps = clipFps(bars.map((bar) => bar.animation.fps));
  const frames = loopLength(
    bars.map((bar) => bar.animation.frames),
    Math.round(fps * MINIMAP_CLIP.maxSeconds),
  );
  let placement = null;
  let first = null;
  const frameAt = (index) => {
    if (index > 0) film.player.tick();
    paint(sceneContext, { film, radar, scale: GAME_SCALE, width, height, north, ground: null });
    if (index === 0) {
      first = makeCanvas(width, height);
      first.getContext("2d").drawImage(scene, 0, 0);
    }
    return scene;
  };
  const made = await recordClip({
    kind: "minimap",
    posterAt: 0,
    paint: async (index, context) => {
      const drawn = frameAt(index);
      placement ??= coverPlacement(drawn, MINIMAP_CLIP, { margin });
      /* Кадры ролика — на матовом поле (у видео прозрачности нет); постер ниже — без поля, как неподвижная обложка. */
      context.drawImage(paintedCover(drawn, MINIMAP_CLIP, placement, { bare: false }), 0, 0);
      /* Кодировщик не ждёт кадров вёрстки: короткая пауза отдаёт окну разобрать очередь. */
      if (index % 24 === 23) await new Promise((resolve) => setTimeout(resolve, 0));
    },
    spec: { ...MINIMAP_CLIP, fps, keyEvery: fps * 2, seconds: { minimap: frames / fps } },
  });
  if (!made.bytes) return { reason: made.reason };
  let poster = made.poster;
  if (cover && first) {
    const shot = coverPlacement(first, cover, { margin });
    if (shot) poster = await pngOf(paintedCover(first, cover, shot, { bare: true }));
  }
  return { clip: made, poster };
}
