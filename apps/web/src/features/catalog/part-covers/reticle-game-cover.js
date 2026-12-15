import { ORDINARY_RETICLE_DEFAULTS } from "@modovik/reticle-contract";
import { openReticleLoops } from "../../live-loop/hud-loop.js";
import { createLoopPlayer } from "../../live-loop/loop-player.js";
import { LOUPE, configExtent, feedFilm, loupeMagnification, openGfxReticle, paintGameFrame } from "../preview/reticle-game-paint.js";
import { STEP_MS, manualClock, playFrames, until, windowLoopSource } from "./loop-stepping.js";

/*
 * Кадр прицела для печи обложек (решение лида 14.12.2026: «печь рисует прицел тем же кодом, что слайды мастерской»). Это кадр слайда `ReticleGameView`: запись стрельбы `aim`
 * набора петель (`docs/fx-loops.md`) на весь кадр 16:9, поверх — `hud_reticle.gfx` автора, исполненный проигрывателем `@modovik/gfx/player` в размере игры (сцена 1280 × 720 на кадр),
 * в правом нижнем углу лупа 30 % с прицелом крупнее. Кадры и лупу ставит общий код слайда и печи (`preview/reticle-game-paint.js`), запись ведёт тот же проигрыватель петли
 * (`live-loop/loop-player.js`), часы крутит печь по 1/60 с (`loop-stepping.js`), как у плиток трассеров и попаданий.
 *
 * Мгновение кадра одно на все части: попадание в человека записи (прицел «нацелен», отметка попадания горит), а если в записи его нет — первый кадр «на цели», иначе начало записи.
 *
 * Прицела из настроек части (векторного, как у слайда без файла) печь не подставляет: нет записи `aim` или `hud_reticle.gfx` не исполнился — ответ `{ reason }`, и печь отказывает
 * кадру с причиной (`cover-stage.js`: «живая петля не легла: …»), а не рисует матовый вид молча.
 */

/** Размер кадра печи: 16:9, как сама запись (плита 1920 × 1080); сцена прицела 1280 × 720 ложится на него в 1,25 раза. */
export const GAME_COVER = Object.freeze({ width: 1600, height: 900 });

/* Сколько мс записи идёт до попадания (прицел успевает «навестись») и сколько после него (отметка попадания горит). */
export const MOMENT = Object.freeze({ leadMs: 500, afterHitMs: 150, afterAimMs: 250, plainMs: 600 });

/* Лупа на кадре: те же поля, что у слайда (`catalog-preview.css: .pv-reticle-game-loupe`) — справа 2,5 %, снизу 4 %. */
const LOUPE_RIGHT = 0.025;
const LOUPE_BOTTOM = 0.04;
const LOUPE_LINE = "rgba(255, 255, 255, 0.34)";
const LOUPE_VOID = "#05070a";

export const SAY = Object.freeze({
  noLoop: "в наборе петель нет записи aim от третьего лица: кадр прицела без записи игры не снимается, матовый вид не подставляется",
  noFilm: "hud_reticle.gfx автора не исполнился (или в нём нет оружия): прицел из настроек не подставляется",
  noDraw: "кадр записи не нарисован: плита не декодировалась",
});

/**
 * Мгновение кадра по записи `loop`: `{ state, startMs, endMs }` — с какого мс записи играть и на каком снимать.
 * `hit` — первое попадание в человека (`shots[].surface === "ped"`), `target` — первый кадр «на цели» (`frames[].aim.onPed`), `plain` — начало записи.
 */
export function reticleMoment(loop) {
  const fps = Number(loop?.fps) > 0 ? Number(loop.fps) : 30;
  const at = (frame) => (frame * 1000) / fps;
  const hits = (loop?.shots || []).filter((shot) => shot?.surface === "ped" && Number.isFinite(shot.frame)).sort((a, b) => a.frame - b.frame);
  const aimed = (loop?.frames || []).findIndex((frame) => frame?.aim?.onPed === true);
  const last = Number.isFinite(loop?.loopTo) && loop.loopTo > 0 ? at(loop.loopTo - 1) : Infinity;
  if (hits.length) {
    const hitMs = at(hits[0].frame);
    return { state: "hit", startMs: Math.max(0, hitMs - MOMENT.leadMs), endMs: Math.min(last, hitMs + MOMENT.afterHitMs) };
  }
  if (aimed >= 0) {
    const aimMs = at(aimed);
    return { state: "target", startMs: Math.max(0, aimMs - MOMENT.leadMs), endMs: Math.min(last, aimMs + MOMENT.afterAimMs) };
  }
  return { state: "plain", startMs: 0, endMs: Math.min(last, MOMENT.plainMs) };
}

const documentCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

const configReach = async (config) => {
  const { reticleReach } = await import("../../../components/desktop/workshop/reticle/ReticleArt.jsx");
  return reticleReach("ordinary", { ...ORDINARY_RETICLE_DEFAULTS, ...(config || {}) });
};

/* Лупа с рамкой и подписью «×N» (про прицел) поверх кадра — как лупа слайда. */
function stampLoupe(context, { frame, loupe, magnification }) {
  const x = Math.round(frame.width * (1 - LOUPE_RIGHT) - loupe.width);
  const y = Math.round(frame.height * (1 - LOUPE_BOTTOM) - loupe.height);
  const radius = Math.round(frame.width * 0.007);
  const shape = () => {
    context.beginPath();
    if (typeof context.roundRect === "function") context.roundRect(x, y, loupe.width, loupe.height, radius);
    else context.rect(x, y, loupe.width, loupe.height);
  };
  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.5)";
  context.shadowBlur = Math.round(frame.width * 0.012);
  context.fillStyle = LOUPE_VOID;
  shape();
  context.fill();
  context.restore();
  context.save();
  shape();
  context.clip();
  context.drawImage(loupe, x, y);
  const font = Math.round(frame.width * 0.0135);
  context.font = `${font}px 'Arial Narrow', Arial, sans-serif`;
  const label = `×${magnification}`;
  const width = Math.ceil(context.measureText(label).width) + Math.round(font * 1.1);
  context.fillStyle = "rgba(5, 7, 10, 0.72)";
  context.fillRect(x + Math.round(font * 0.6), y + Math.round(font * 0.45), width, Math.round(font * 1.5));
  context.fillStyle = "#f0f0f0";
  context.textBaseline = "middle";
  context.fillText(label, x + Math.round(font * 1.15), y + Math.round(font * 1.2));
  context.restore();
  context.save();
  shape();
  context.lineWidth = Math.max(2, Math.round(frame.width / 800));
  context.strokeStyle = LOUPE_LINE;
  context.stroke();
  context.restore();
}

/**
 * Кадр прицела на записи игры. `gfx` — байты `hud_reticle.gfx` части, `config` — настройки обычного прицела (`modules.crosshair`, нужны только если фильм ничего не нарисовал).
 * Ответ — `{ canvas, note }` или `{ reason }`. `deps` — подставные части для тестов.
 */
export async function reticleGameCover({ gfx, config = null }, deps = {}) {
  const {
    source = windowLoopSource(),
    openLoops = openReticleLoops,
    openFilm = openGfxReticle,
    createPlayer = createLoopPlayer,
    makeCanvas = documentCanvas,
    reachOf = configReach,
    clock = manualClock(),
    play = playFrames,
  } = deps;
  const opened = await openLoops(source, ["ordinary"]).catch(() => null);
  const loop = opened?.ordinary || null;
  if (!loop) return { reason: SAY.noLoop };
  let player = null;
  try {
    const film = await openFilm(gfx);
    if (!film) return { reason: SAY.noFilm };
    const magnification = loupeMagnification(film.extent || configExtent(await reachOf(config)));
    const frame = makeCanvas(GAME_COVER.width, GAME_COVER.height);
    const loupeWidth = Math.round(GAME_COVER.width * LOUPE.share);
    const loupe = makeCanvas(loupeWidth, Math.round(loupeWidth / LOUPE.aspect));
    const moment = reticleMoment(loop);
    let drawn = 0;
    player = createPlayer({ host: null, loop, size: "full", renderer: {}, raf: clock.raf, caf: clock.caf });
    player.addLayer({
      id: "reticle-game-cover",
      needsDepth: false,
      draw: (_gl, f) => {
        if (!f?.color) return;
        feedFilm(film, f);
        paintGameFrame({ f, frame, loupe, film, magnification });
        drawn += 1;
      },
    });
    await player.ready;
    player.seek(moment.startMs);
    await play(clock, player, moment.endMs / STEP_MS);
    if (!drawn) return { reason: SAY.noDraw };
    stampLoupe(frame.getContext("2d"), { frame, loupe, magnification });
    return { canvas: frame, note: `${loop.id || "aim"} · ${moment.state} · ×${magnification}` };
  } finally {
    player?.dispose();
    loop.plates?.cancel?.();
  }
}

/** Ролик карточки: размер, частота и потолок длины (до 4 с записи вокруг попадания). */
export const GAME_CLIP = Object.freeze({ width: 960, height: 540, fps: 24, maxSeconds: 4, leadMs: 1800, bitrate: 900_000 });

/**
 * Отрезок записи для ролика: начинается за `GAME_CLIP.leadMs` до мига кадра (прицел наводится, попадание, отметка гаснет) и идёт не дольше `maxSeconds` и не дальше конца записи.
 * `{ startMs, seconds }`.
 */
export function reticleClipSpan(loop) {
  const moment = reticleMoment(loop);
  const startMs = Math.max(0, moment.endMs - GAME_CLIP.leadMs);
  const fps = Number(loop?.fps) > 0 ? Number(loop.fps) : 30;
  const last = Number.isFinite(loop?.loopTo) && loop.loopTo > 0 ? ((loop.loopTo - 1) * 1000) / fps : Infinity;
  const seconds = Math.max(1, Math.min(GAME_CLIP.maxSeconds, (Math.min(last, startMs + GAME_CLIP.maxSeconds * 1000) - startMs) / 1000));
  return { startMs, seconds };
}

/**
 * Ролик прицела: та же запись `aim`, тот же `hud_reticle.gfx` автора и та же лупа, что в кадре (`reticleGameCover`), играет отрезок записи кадр за кадром (часы ведёт печь).
 * Ответ — `{ clip }` (как у `recordClip`) или `{ reason }`: нет записи, фильм не исполнился, кадр не нарисован, окно не умеет кодировать видео. Матовый вид не подставляется.
 */
export async function reticleGameClip({ gfx, config = null }, deps = {}) {
  const {
    source = windowLoopSource(),
    openLoops = openReticleLoops,
    openFilm = openGfxReticle,
    createPlayer = createLoopPlayer,
    makeCanvas = documentCanvas,
    reachOf = configReach,
    clock = manualClock(),
    wait = until,
    record = null,
  } = deps;
  const opened = await openLoops(source, ["ordinary"]).catch(() => null);
  const loop = opened?.ordinary || null;
  if (!loop) return { reason: SAY.noLoop };
  let player = null;
  try {
    const film = await openFilm(gfx);
    if (!film) return { reason: SAY.noFilm };
    const magnification = loupeMagnification(film.extent || configExtent(await reachOf(config)));
    const frame = makeCanvas(GAME_COVER.width, GAME_COVER.height);
    const loupeWidth = Math.round(GAME_COVER.width * LOUPE.share);
    const loupe = makeCanvas(loupeWidth, Math.round(loupeWidth / LOUPE.aspect));
    const { startMs, seconds } = reticleClipSpan(loop);
    const { fps } = GAME_CLIP;
    let drawn = 0;
    let stamped = 0;
    player = createPlayer({ host: null, loop, size: "full", renderer: {}, raf: clock.raf, caf: clock.caf });
    player.addLayer({
      id: "reticle-game-clip",
      needsDepth: false,
      draw: (_gl, f) => {
        if (!f?.color) return;
        feedFilm(film, f);
        paintGameFrame({ f, frame, loupe, film, magnification });
        drawn += 1;
      },
    });
    await player.ready;
    player.seek(startMs);
    player.play();
    const recordClip = record || (await import("./fx-clip.js")).recordClip;
    const made = await recordClip({
      kind: "reticle",
      posterAt: 0.5,
      paint: async (index, context) => {
        const at = startMs + (index * 1000) / fps;
        await wait(() => {
          /* Кадр ролика — 1/24 с, тик часов — 1/60: за один заход часы делают столько тиков, сколько нужно, пока декодер не отстал (тогда `tick` ответит `false`). */
          for (let step = 0; step < 4 && player.timeMs < at - 1e-6; step += 1) if (!clock.tick(true)) break;
          if (!drawn && player.timeMs >= at - 1e-6) clock.tick(false);
          return player.timeMs >= at - 1e-6 && drawn > 0;
        }, "ролик прицела: петля не доиграла");
        /* Лупа ложится на свежий кадр записи: каждый новый кадр перерисовывает холст целиком. */
        if (stamped !== drawn) {
          stampLoupe(frame.getContext("2d"), { frame, loupe, magnification });
          stamped = drawn;
        }
        context.drawImage(frame, 0, 0, GAME_CLIP.width, GAME_CLIP.height);
      },
      spec: { width: GAME_CLIP.width, height: GAME_CLIP.height, fps, seconds: { reticle: seconds }, keyEvery: fps * 2, bitrate: GAME_CLIP.bitrate },
    });
    if (made?.bytes && drawn) return { clip: made };
    return { reason: made?.reason || (drawn ? "окно не умеет кодировать видео" : SAY.noDraw) };
  } finally {
    player?.dispose();
    loop.plates?.cancel?.();
  }
}
