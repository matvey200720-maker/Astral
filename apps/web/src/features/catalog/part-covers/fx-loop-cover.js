/*
 * Плитки трассеров, попаданий и килл-эффектов — снимок того же живого предпросмотра, что стоит в карточке и в «Полном предпросмотре» (12.12.2026, слово владельца
 * «всё сделать в одной стилистике»): запись из игры с набора петель (`docs/fx-loops.md`, Сэнди-Шорс, стрелок со спины), эффект автора поверх, в полной загрузке.
 *
 * Кадр берёт не отдельный рисовальщик, а тот же `FxLoopStage` и тот же проигрыватель петли, что окно приложения: монтируется в скрытый блок окна-съёмщика, а часы
 * проигрывателя крутит сама печь по 1/60 с (`raf` подставной). Поэтому момент один и тот же у каждой карточки одного вида:
 *
 *   tracer — `TRACER_FRAMES` кадров после первого выстрела очереди: след автора на ходу у дула;
 *   hit    — `HIT_FRAMES` кадров после выстрела: эффект зоны автора раскрылся в точке попадания;
 *   kill   — плита на `KILL_COVER_MS` после падения (как кадр серии v1), экранный эффект автора на своём пике (`killEffectPeakFrame`).
 *
 * Запись у всех трёх видов одна и та же (рифл, вид от третьего лица), чтобы плитки различались только эффектом. Эффекта на кадре нет (клон не собрался, слой пуст) — `{ reason }`
 * и печь с `--fx-loops` обложку прежним путём не пишет (`cover-stage.js: SAY.fxLoopMissed`, станция: `loop-failed` в «доработать»): кадр без эффекта не обложка эффекта.
 */
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { loadBase, debugDump, debugEnabled, emptySlot, profileSlot, slotOf } from "./fx-frame-cover.js";
import FxLoopStage from "../../live-loop/FxLoopStage.jsx";
import { killAfterMs } from "../../live-loop/loop-burst.js";
import { createLoopFxStage } from "../../live-loop/loop-fx-layer.js";
import { pickLoop } from "../../live-loop/loop-pick.js";
import { createLoopPlayer } from "../../live-loop/loop-player.js";
import { manualClock, playFrames, until, windowLoopSource } from "./loop-stepping.js";

/* Размер обложки части — как у остальных кадров окна-съёмщика. */
export const LOOP_COVER = Object.freeze({ width: 1200, height: 800 });
/* Кадр плиты, на котором стоит рисовальщик: 16:9, как сама запись; обложка режет его до 3:2. */
const STAGE = Object.freeze({ width: 1920, height: 1080 });
/* Сколько кадров после первого выстрела очереди (мин. 0): следа на ходу у дула, эффекта зоны в точке попадания. */
export const TRACER_FRAMES = 2;
export const HIT_FRAMES = 14;
/* «Автор убрал эффект»: кадр выстрела без эффекта зоны — вспышка у ствола ещё горит. */
export const HIT_OFF_FRAME = 4;
/* Сколько кадров прогона смотрим, выбирая лучший миг. */
const TRACER_SERIES = 40;
const HIT_SERIES = 26;
/* Килл: плита через столько мс после падения — тело уже лежит (16.12.2026; на 450 мс оно ещё летело). В наборах v9 и v10 покой наступает к 1,3–1,5 с. */
export const KILL_COVER_MS = 1500;
/* Запас записи за мигом кадра: окно петли килла не должно кончиться раньше него, иначе перемотка уйдёт на начало круга. */
const KILL_TAIL_MS = 300;
/** Сколько мс эффекта просить у окна петли, чтобы миг кадра был внутри; длина неизвестна — окно по умолчанию, оно длиннее. */
export const killSpanOf = (duration) => (Number(duration) > 0 ? Math.max(Number(duration), KILL_COVER_MS + KILL_TAIL_MS) : duration);
/* Какая запись — одна на вид, группа оружия «рифл»: у каждого вида в наборе она есть, а нет — первая по порядку манифеста. */
export const LOOP_WEAPON = "rifle";
/* Запись вида, если нужна не первая (проба 12.12: у «дальней 07» след на тех же карточках виден ещё хуже, берём первую — 06). */
export const LOOP_ENTRY = Object.freeze({});
/* Центр обрезки до 3:2 по ширине записи: стрелок и цель в кадре у всех карточек одинаково. */
export const CROP_CENTER = 0.5;
/* Трассер на дальней цели — тонкий короткий штрих у дула: на плитку берём крупный план вокруг дула и пути пули, одинаковый у всех карточек вида (доли кадра 16:9). */
export const TRACER_WINDOW = Object.freeze({ zoom: 1.7, x: 0.46, y: 0.56 });
/* Попадание: жертва в записи далеко, эффект мелкий — крупный план по ней, одинаковый у всех карточек вида. */
export const HIT_WINDOW = Object.freeze({ zoom: 1.8, x: 0.5, y: 0.5 });
/* Плита кадров попадания — крупнее на 800 × 1,8 / 1080 = 1,333 (2560 × 1440): вырез окна HIT_WINDOW (высота плиты / 1,8 = 800, ширина 1200) ложится
   в обложку 1200 × 800 точка в точку, без растяжки. Окно замера `PROBE.hit` и порог `MIN_CHANGED.hit` считаются в точках обложки и не меняются. На плите 1920 × 1080 вырез 900 × 600 растягивался до 1200 × 800, и край раны и частиц размывался с 0,5 до 1,6 точки
   (разбор 19.12, `fx-frame/frame-wound.js`). Трассер и килл — на прежней плите. */
export const HIT_STAGE = Object.freeze({
  width: Math.round((STAGE.width * LOOP_COVER.height * HIT_WINDOW.zoom) / STAGE.height),
  height: Math.round(LOOP_COVER.height * HIT_WINDOW.zoom),
});
const stageOf = (mode) => (mode === "hit" ? HIT_STAGE : STAGE);

const MODE_OF_KIND = Object.freeze({ tracers: "tracer", "hit-effects": "hit", "kill-effects": "kill" });
export const loopModeOfSlot = (slot) => MODE_OF_KIND[slot] || "";

/* Источник петель окна печи и ход часов — `loop-stepping.js`. */
const loops = windowLoopSource;

/** Запись набора для вида: рифл, от третьего лица (`view` — другая камера), у попаданий — вблизи в грудь (кость задаёт зона). */
export async function loopEntryFor(mode, bone = "chest", view = "third") {
  const all = await loops().list({ mode, bone: mode === "hit" ? bone : undefined });
  const picked = pickLoop(all, { weaponGroups: null, weapon: LOOP_WEAPON, view, distance: mode === "hit" ? "close" : undefined });
  /* Какую запись вида брать: нужная по номеру, если есть в наборе, иначе первая по выбору проигрывателя. */
  const wanted = LOOP_ENTRY[mode] ? all.find((item) => item.id === LOOP_ENTRY[mode]) : null;
  const entry = wanted || picked.entry;
  return entry ? { loop: { status: "ready", ...picked, entry, neighbours: [] }, all } : null;
}

const copyOf = (canvas, size = null) => {
  const out = document.createElement("canvas");
  out.width = size?.width ?? canvas.width;
  out.height = size?.height ?? canvas.height;
  out.getContext("2d").drawImage(canvas, 0, 0, out.width, out.height);
  return out;
};

async function pngOf(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

/* Окно 3:2 из кадра 16:9: центр по ширине — `CROP_CENTER`, и до размера обложки (только уменьшение). */
function covered(canvas, window = null) {
  const { width: outWidth, height: outHeight } = LOOP_COVER;
  const zoom = window?.zoom ?? 1;
  const cropWidth = Math.round((canvas.height * outWidth) / outHeight / zoom);
  const cropHeight = Math.round(canvas.height / zoom);
  const centre = window?.x ?? CROP_CENTER;
  const left = Math.max(0, Math.min(canvas.width - cropWidth, Math.round(canvas.width * centre - cropWidth / 2)));
  const top = window ? Math.max(0, Math.min(canvas.height - cropHeight, Math.round(canvas.height * window.y - cropHeight / 2))) : 0;
  const out = document.createElement("canvas");
  out.width = outWidth;
  out.height = outHeight;
  const context = out.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, left, top, cropWidth, cropHeight, 0, 0, outWidth, outHeight);
  return out;
}

/**
 * Смонтировать петлю в скрытый блок и отдать управление: `{ player, opened, canvas(), dispose }`. `props` — то, что рисовальщику даёт карточка (`slot`, `zones`, …).
 */
async function mount({ mode, loop, base, props, clock, killAfter = undefined }) {
  const host = document.createElement("div");
  const { width, height } = stageOf(mode);
  host.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px;overflow:hidden;z-index:-1;background:#000`;
  const style = document.createElement("style");
  style.textContent = ".fx-loop-cover,.fx-loop-cover .fx-frame-box{position:relative;width:100%;height:100%}.fx-loop-cover canvas{position:absolute;left:0;top:0;width:100%;height:100%}.fx-loop-cover img{display:none}";
  document.body.append(style, host);
  const root = createRoot(host);

  let player = null;
  let opened = null;
  let last = null;
  const onPlayer = (next, loopOpened) => {
    player = next;
    opened = loopOpened;
  };
  let layer = null;
  const createStage = (options) => {
    layer = createLoopFxStage(options);
    return layer;
  };
  let draws = 0;
  const onDraw = (glCanvas) => {
    last = copyOf(glCanvas);
    draws += 1;
  };
  root.render(
    createElement(FxLoopStage, {
      mode,
      loop,
      base,
      size: "full",
      controls: false,
      share: false,
      autoplay: false,
      frameClass: "fx-loop-cover",
      source: loops(),
      createStage,
      createPlayer: (options) => createLoopPlayer({ ...options, raf: clock.raf, caf: clock.caf }),
      onPlayer,
      onDraw,
      killAfterMs: killAfter,
      ...props,
    }),
  );
  await until(() => player && opened, "петля не открылась");
  await player.ready;
  return {
    get player() {
      return player;
    },
    get opened() {
      return opened;
    },
    last: () => last,
    inspect: () => layer?.inspect?.() ?? null,
    draws: () => draws,
    dispose() {
      root.unmount();
      host.remove();
      style.remove();
    },
  };
}


const BLANK = (reason) => ({ reason });

/* Контекст съёмки: запись вида, смонтированный рисовальщик и первый кадр на холсте; `after` ведёт часы и отдаёт кадр. */
async function shoot({ mode, bone = "chest", view = undefined, base, stageProps, killDuration = undefined, after }) {
  const found = await loopEntryFor(mode, bone, view);
  if (!found) return BLANK("в наборе петель нет записи этого вида");
  const clock = manualClock();
  const stage = await mount({ mode, loop: found.loop, base, props: stageProps, clock, killAfter: killDuration === undefined ? undefined : killAfterMs(killDuration) });
  try {
    /* Первый кадр показа: проигрыватель рисует его сам, как только плита и глубина готовы; у «после начала» выстрел этого кадра уже в слое эффекта. */
    await until(() => {
      clock.tick(false);
      return stage.draws() > 0;
    }, "первый кадр петли не нарисован");
    const made = await after({ stage, clock, player: stage.player, opened: stage.opened });
    return { entry: found.loop.entry, ...made };
  } finally {
    stage.dispose();
  }
}

/* ---------- измерение: эффект автора против прогона без него (одни и те же кадры петли — отличие только от эффекта) ---------- */

/* Замер — в окне плитки: тонкий след автора теряется при уменьшении всего кадра. Точки окна 1200×800 (трассер) или его половины (попадание). */
const PROBE = Object.freeze({ tracer: { width: 1200, height: 800 }, hit: { width: 600, height: 400 } });
/* Порог отличия канала (0–255) и наименьшая площадь отличия (точек окна), с которой эффект считается видимым. */
const DIFF_LEVEL = 30;
/* У трассера порог нулевой: тонкий след — честная плитка того же ракурса и мига (вспышка у дула есть всегда); площадь отличия пишется в подпись для разбора. */
/* След — не исключение: нулевой порог пропускал кадр без следа (STRUGGLE v1, 15.12.2026: картинка следа автора — чёрный лист с прозрачностью до 22 %, отличие 0 на всех кадрах, а обложка писалась как «след»).
   Настоящий тонкий след на плитке даёт сотни–тысячи точек (TEIKO V2: 1583), тот же порог 30, что у попадания, оставляет двукратный запас на самый тонкий. Пустой кадр отказывает (`unseen`). */
export const MIN_CHANGED = Object.freeze({ tracer: 30, hit: 30 });

/* Картинка следа автора рисует хоть что-то: точки заметной яркости и непрозрачности. Лист автора из чёрных точек с прозрачностью ≤ 22 % (STRUGGLE v1) следа не даёт —
   это «автор убрал трассер», кадр снимается как у профиля «без трассера», а не отказом «след не виден». */
const PICTURE_LEVEL = 32;
const PICTURE_MIN_PIXELS = 16;
export function pictureVisible(rgba) {
  let count = 0;
  for (let at = 0; at < rgba.length; at += 4) {
    if (rgba[at + 3] >= PICTURE_LEVEL && Math.max(rgba[at], rgba[at + 1], rgba[at + 2]) >= PICTURE_LEVEL && (count += 1) >= PICTURE_MIN_PIXELS) return true;
  }
  return false;
}

const canvasVisible = (canvas) => pictureVisible(canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data);

function probeOf(canvas, window, size) {
  const small = document.createElement("canvas");
  small.width = size.width;
  small.height = size.height;
  const context = small.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(covered(canvas, window), 0, 0, size.width, size.height);
  return context.getImageData(0, 0, size.width, size.height).data;
}

function changedPixels(now, before, level = DIFF_LEVEL) {
  let count = 0;
  for (let at = 0; at < now.length; at += 4) {
    const diff = Math.max(Math.abs(now[at] - before[at]), Math.abs(now[at + 1] - before[at + 1]), Math.abs(now[at + 2] - before[at + 2]));
    if (diff > level) count += 1;
  }
  return count;
}

/* Кадры прогона `0…total`: малые снимки для замера и, если надо, полные копии (их по кадру 8 МБ — держим только у прогона с эффектом). */
const collectSeries = (total, keep, window, size) => async ({ stage, clock, player }) => {
  const small = [probeOf(stage.last(), window, size)];
  const full = keep ? [stage.last()] : [];
  await playFrames(clock, player, total, (index) => {
    small[index] = probeOf(stage.last(), window, size);
    if (keep) full[index] = stage.last();
  });
  return { small, full };
};

/* Сколько кадров подряд эффект держится у «устойчивого» мига: по два с каждой стороны. */
const STEADY_SPAN = 2;

/**
 * Устойчивый миг: отличие держится и на соседних кадрах. У дыма NICK V4 первые 2–3 кадра выстрела — белые лучи (частицы растянуты по скорости), и наибольшее отличие
 * снимало их, а в игре и в ролике автора видно клуб. Отличия подряд нет нигде — обычный наибольший кадр.
 */
export function steadyMoment(scores, from) {
  /* Наименьшее отличие окна; сам кадр, что выбивается над окном (вспышка рождения), во столько же раз дешевле. */
  const held = (index) => {
    const least = Math.min(...scores.slice(index - STEADY_SPAN, index + STEADY_SPAN + 1));
    return least > 0 ? (least * least) / scores[index] : 0;
  };
  let at = -1;
  for (let index = Math.max(from, STEADY_SPAN); index < scores.length - STEADY_SPAN; index += 1) if (at < 0 || held(index) > held(at)) at = index;
  return at >= 0 && held(at) > 0 ? at : loudestMoment(scores, from);
}

function loudestMoment(scores, from) {
  let at = from;
  for (let index = from; index < scores.length; index += 1) if (scores[index] > scores[at]) at = index;
  return at;
}

/**
 * Два прогона одной записи: без эффекта автора (`plain`) и с ним (`withEffect`); кадр — где отличие наибольшее среди `from…total` (`steady` — где оно держится,
 * `steadyMoment`). `{ base, props }` — рисовальщику записи. Результат — `{ entry, frame, at, area, scores }`.
 */
async function measuredShot({ mode, bone = "chest", view = undefined, plain, withEffect, total, from, prefix, window = null, steady = false }) {
  const size = PROBE[mode === "tracer" ? "tracer" : "hit"];
  const without = await shoot({ mode, bone, view, base: plain.base, stageProps: plain.props, after: collectSeries(total, false, window, size) });
  if (!without.small) return without;
  const shot = await shoot({ mode, bone, view, base: withEffect.base, stageProps: withEffect.props, after: collectSeries(total, true, window, size) });
  if (!shot.small) return shot;
  const scores = shot.small.map((item, index) => (without.small[index] ? changedPixels(item, without.small[index]) : 0));
  const at = (steady ? steadyMoment : loudestMoment)(scores, from);
  if (await debugEnabled()) {
    await debugDump(`${prefix}-scores.json`, JSON.stringify({ at, scores }));
    for (const index of new Set([0, 1, 2, 3, 4, 6, 8, 10, 14, 18, 24, at])) if (shot.full[index]) await debugDump(`${prefix}-f${String(index).padStart(2, "0")}.png`, covered(shot.full[index], window));
  }
  return { entry: shot.entry, frame: shot.full[at], frames: shot.full, at, area: scores[at], scores };
}

const unseen = (what, shot) => BLANK(`${what} на кадре не видно (отличие ${shot.area} точек окна, кадр ${shot.at}, запись ${shot.entry.id})`);

/** Кадр трассера: след автора. След — картинка автора (`dds`), профиль мастерской (`tracer`) или «без трассера» (`off`). */
export async function fxLoopTracerCover({ tracer = null, dds = null, off = false }) {
  const base = await loadBase();
  if (!base) return BLANK("базы эффектов игры нет");
  const bare = emptySlot(base);
  const quiet = async (why) => {
    /* Нечего измерять: тот же ракурс и момент, вспышка без следа. */
    const shot = await shoot({ mode: "tracer", base, stageProps: { slot: bare }, after: afterOne(TRACER_FRAMES) });
    return shot.frame ? { png: await pngOf(covered(shot.frame, TRACER_WINDOW)), note: `${shot.entry.id} · вспышка без следа${why}`, framed: "tracer-off" } : shot;
  };
  if (off) return quiet("");
  const slot = dds ? slotOf(dds, base) : tracer ? profileSlot(tracer) : null;
  if (!slot) return BLANK("у трассера нет ни картинки следа, ни профиля");
  if (dds && !canvasVisible(slot.canvas)) return quiet(" · картинка следа автора пустая");
  const shot = await measuredShot({ mode: "tracer", plain: { base, props: { slot: bare } }, withEffect: { base, props: { slot } }, total: TRACER_SERIES, from: 1, prefix: "loop-tracer", window: TRACER_WINDOW });
  if (!shot.frame) return shot;
  if (shot.area < MIN_CHANGED.tracer) return unseen("след", shot);
  return { png: await pngOf(covered(shot.frame, TRACER_WINDOW)), note: `${shot.entry.id} · кадр ${shot.at} · отличие ${shot.area}`, framed: true };
}

const afterOne = (frames) => async ({ stage, clock, player }) => {
  await playFrames(clock, player, frames);
  return { frame: stage.last() };
};

/** Зона без эффекта: тот же выстрел, у зоны ничего не играет. */
const silenceOf = (zone) => ({ ...(zone || {}), enabled: false, layers: [] });

/* Шаблоны зоны из словаря миссии Rockstar (клоунские `muz_clown`, `scr_clown_bul`) в плитку не идут — как в живой петле (`loop-preview-source.js: withoutDictionaryLayers`, тот же отбор; там же страница тянет разбор частей, который в страницу печи не собирается). */
async function withoutDictionaryLayers(zones) {
  const { IMPACT_TEMPLATES } = await import("@modovik/ptfx-studio");
  const ids = new Set(IMPACT_TEMPLATES.filter((item) => item.file).map((item) => item.id));
  const dropped = (layer) => layer?.kind === "template" && ids.has(layer.template);
  return { zones: Object.fromEntries(Object.entries(zones).map(([id, zone]) => [id, Array.isArray(zone?.layers) ? { ...zone, layers: zone.layers.filter((layer) => !dropped(layer)) } : zone])) };
}

/**
 * Выстрел попадания с эффектом автора. Со стороны стрелка его не видно — та же пуля снимается от спины жертвы: у автора бывает пустой вход и кровь только на
 * выходе (ENEMY V2, 17.12.2026: вход погашен у всех оружий, его правило стоит на выходе), и спереди её честно закрывает тело. Не видно и оттуда или записи
 * от спины в наборе нет — остаётся кадр спереди со своим отличием.
 * @param {object} request — вход `measuredShot`
 * @param {Function} [measure] — `measuredShot` (подставной в тесте)
 */
export async function hitShotSeen(request, measure = measuredShot) {
  const front = await measure(request);
  if (!front.frame || front.area >= MIN_CHANGED.hit) return front;
  const behind = await measure({ ...request, view: "victim", prefix: `${request.prefix}-victim` });
  return behind.frame && behind.entry.view === "victim" && behind.area >= MIN_CHANGED.hit ? behind : front;
}

/**
 * Эффект автора только на выходе пули (`merge.side: "exit"`: на входе пусто, правило стоит на выходе): спереди его закрывает тело — у NICK REDUX V4 дым за мишенью,
 * из-за плеч видны клочья, а отличие кадра (270) порог `hitShotSeen` проходит, и запись от спины не бралась (решение лида 1, 19.12.2026: правило по смыслу,
 * а не порог отличия). Такой кадр снимается записью от спины сразу; нет её в наборе или кадр не вышел — прежний путь `hitShotSeen`.
 * @param {object} request — вход `measuredShot`
 * @param {Function} [measure] — `measuredShot` (подставной в тесте)
 */
export async function exitOnlyShot(request, measure = measuredShot) {
  const behind = await measure({ ...request, view: "victim", prefix: `${request.prefix}-victim` });
  /* От спины — только если эффект на кадре виден (тот же порог, что у `hitShotSeen`): у kl0my и makesizegreatagain (effects_size, 19.12.2026) эффекта не видно
     ни с какой стороны, и пустой кадр от спины терял то, что было спереди, — попадание в футболку. */
  if (behind.frame && behind.entry?.view === "victim" && behind.area >= MIN_CHANGED.hit) return behind;
  return hitShotSeen(request, measure);
}

/**
 * Кадр попадания: эффект зоны автора в точке попадания. `zone` — зона «тело» (`coverBodyZone`), `head` — своя зона головы автора или `null`; `bodyOwn` — у тела эффект
 * автора, а не штатный образец: если его нет, а на голове свой есть, снимается голова.
 */
export async function fxLoopHitCover({ zone, head = null, bodyOwn = true, kit = null }) {
  const base = await loadBase();
  if (!base) return BLANK("базы эффектов игры нет");
  /* Ядро автора из кита: правило играет клоном зоны в базе (`author-hit-base.js`), слои мастерской не нужны. Кита нет или он не собрался — зоны по маршрутам без штатных шаблонов словаря миссии (клоунская звезда Rockstar вместо правила автора — брак). */
  const { authorCardOf, authorHitBase, authorZones } = await import("../../live-loop/author-hit-base.js");
  const card = kit?.length ? authorCardOf(kit) : null;
  const authored = card ? await authorHitBase(base, card).catch(() => ({ reason: "кит не собрался" })) : null;
  if (authored?.base) {
    /* Автор убрал попадание — искать его со спины незачем. */
    const shot = await (authored.blank ? measuredShot : hitShotSeen)({
      mode: "hit",
      bone: "chest",
      plain: { base, props: { zones: { body: silenceOf(authorZones().body) }, zone: "body" } },
      withEffect: { base: authored.base, props: { zones: authorZones(), zone: "body" } },
      total: HIT_SERIES,
      from: 2,
      prefix: "loop-hit",
      window: HIT_WINDOW,
    });
    if (!shot.frame) return shot;
    if (shot.area >= MIN_CHANGED.hit) return { png: await pngOf(covered(shot.frame, HIT_WINDOW)), note: `${shot.entry.id} · правило автора из ядра · кадр ${shot.at} · отличие ${shot.area}`, framed: true };
    if (!authored.blank) return unseen("правило автора", shot);
    const quiet = shot.frames[HIT_OFF_FRAME] || shot.frame;
    return { png: await pngOf(covered(quiet, HIT_WINDOW)), note: `${shot.entry.id} · эффекта попадания у автора нет · кадр ${HIT_OFF_FRAME}`, framed: "hit-off" };
  }
  /* Зон мастерской нет (часть без разобранного редактором попадания, одно ядро автора), а кит не собрался — молчащий кадр «автор убрал эффект» был бы враньём. */
  if (!zone && !head) return BLANK(authored?.reason || "кит ядра автора не собрался");
  const onHead = !bodyOwn && head;
  const id = onHead ? "head" : "body";
  const { zones } = await withoutDictionaryLayers({ [id]: { ...(onHead ? head : zone), enabled: true } });
  const own = zones[id];
  const shot = await (own.layers?.length ? hitShotSeen : measuredShot)({
    mode: "hit",
    bone: onHead ? "head" : "chest",
    plain: { base, props: { zones: { [id]: silenceOf(own) }, zone: id } },
    withEffect: { base, props: { zones: { [id]: own }, zone: id } },
    total: HIT_SERIES,
    from: 2,
    prefix: "loop-hit",
    window: HIT_WINDOW,
  });
  if (!shot.frame) return shot;
  if (shot.area < MIN_CHANGED.hit) {
    /* Слоёв нет — автор убрал эффект совсем или его правило из штатного шаблона словаря (кита нет): тот же ракурс и выстрел без эффекта, без звезды. */
    if (own.layers?.length) return unseen("попадание", shot);
    const quiet = shot.frames[HIT_OFF_FRAME] || shot.frame;
    return { png: await pngOf(covered(quiet, HIT_WINDOW)), note: `${shot.entry.id} · эффекта попадания у автора нет · кадр ${HIT_OFF_FRAME}`, framed: "hit-off" };
  }
  return { png: await pngOf(covered(shot.frame, HIT_WINDOW)), note: `${shot.entry.id} · ${onHead ? "в голову" : "в тело"} · кадр ${shot.at} · отличие ${shot.area}`, framed: true };
}

/**
 * Зоны, с которыми петля играет выстрел «с эффектом» карточки ядра. Петля играет только включённые зоны (`FxLoopStage`: плейлист — `enabled`), а план кадра
 * (`coreCoverPlan`, общий со сценой fx-scenes) для правила автора даёт зону «тело» выключенной: сцена fx-scenes играла клон зоны из ядра и так. В петле такая зона
 * молчит — правило автора не играло вовсе, и кадр «с эффектом» был байт в байт выстрелом без него (STRUGGLE v1 leks11k_body, 15.12.2026: отличие 0 на всех кадрах,
 * подпись «эффекта на кадре нет»). Правило автора (стратегия author-hit, не `blank`) играет, как в живой петле карточки (`author-hit-base.js: authorZones`):
 * зона включена, своих слоёв нет — играет клон в ядре сцены. Автор убрал попадание (`blank`) — зона молчит, и это правда.
 */
export function playedZones(card, plan, authorHit) {
  const zones = plan?.withZones || {};
  if (!authorHit || card?.strategy !== authorHit || card?.merge?.blank) return zones;
  return Object.fromEntries(Object.entries(zones).map(([id, zone]) => [id, { ...zone, enabled: true, layers: [] }]));
}

/**
 * Карточка ядра эффектов («Эффекты»): правка из файлов карточки (`coreCoverPlan`) играет на записи попадания (или трассера — если правка задевает вспышку и след).
 * Автор убрал эффект — выстрел без него, честная подпись `hit-off`.
 */
export async function fxLoopCoreCover({ card }) {
  const [{ AUTHOR_HIT, coreCoverPlan }, { coreCardSheets }, base] = await Promise.all([import("./core-cover.js"), import("./fx-frame-cover.js"), loadBase()]);
  if (!base?.impact?.model && !base?.tracerScene?.exports?.length) return BLANK("правил эффектов из игры нет (--game, --keys)");
  const plan = coreCoverPlan(base, { ...card, sheets: await coreCardSheets(base, card) });
  if (!plan.scene) return BLANK(plan.reason);
  const tracer = plan.scene === "tracer";
  const withZones = playedZones(card, plan, AUTHOR_HIT);
  const mode = tracer ? "tracer" : "hit";
  const window = tracer ? TRACER_WINDOW : HIT_WINDOW;
  /* Правило автора только на выходе — запись от спины (`exitOnlyShot`); вход или вход с выходом — как было. */
  const exitOnly = !tracer && !card.merge?.blank && card.merge?.side === "exit";
  const shot = await (tracer || card.merge?.blank ? measuredShot : exitOnly ? exitOnlyShot : hitShotSeen)({
    mode,
    plain: { base, props: tracer ? {} : { zones: plan.withoutZones || {}, zone: "body" } },
    withEffect: { base: plan.base, props: tracer ? {} : { zones: withZones, zone: "body" } },
    total: tracer ? TRACER_SERIES : HIT_SERIES,
    from: tracer ? 1 : 2,
    prefix: "loop-core",
    window,
    /* Правило автора на выходе пули: дым за спиной, а не миг рождения. */
    steady: card.merge?.side === "exit",
  });
  if (!shot.frame) return shot;
  const least = MIN_CHANGED[mode];
  if (shot.area >= least) return { png: await pngOf(covered(shot.frame, window)), note: `${shot.entry.id} · ${plan.label} · кадр ${shot.at} · отличие ${shot.area}`, framed: true };
  if (plan.blankOk) return { png: await pngOf(covered(shot.frame, window)), note: `${shot.entry.id} · ${plan.label} · эффекта на кадре нет`, framed: "hit-off" };
  return unseen("правка карточки", shot);
}

/* Номер прогона в именах отладочных кадров: у каждой карточки свои. */
let authorTracerRuns = 0;

/**
 * Второй кадр карточки ядра автора: выстрел, где правило `bullet_tracer` играет из ядра автора целиком — все его излучатели со своими листами, как в игре при
 * стоящем ядре (а не слот следа карточки «Трейсеры»: там один излучатель). Что на кадре, решает замер, а не файл печи:
 *   `own`   — отличие от выстрела без правила следа ≥ `MIN_CHANGED.tracer`, и оно держится на одном следе (излучатели следа без дыма дают то же отличие);
 *   `smoke` — правило что-то рисует, но след без дыма на кадре не виден: виден только дым («Дым от пули автора, следа нет»);
 *   `off`   — правило ничего не рисует (лист — пустышка, у STRUGGLE v1/v2 — заглушка 4×4, у TEIKO — пустышка при отдельной части следа);
 *   в ядре правила нет вовсе — кадр штатного правила игры (оно и играет), подпись как у `off`.
 * Ответ `{ png, note, framed, seen }` или `{ reason }`; `note` начинается с вида кадра — по нему печь выбирает подпись (`part-covers.js: tracerFrameSeen`).
 */
export async function fxLoopAuthorTracerCover({ card }) {
  const [{ authorTracerPlan }, { coreCardSheets }, base] = await Promise.all([import("./core-cover.js"), import("./fx-frame-cover.js"), loadBase()]);
  if (!base?.tracerScene?.exports?.length) return BLANK("правил эффектов из игры нет (--game, --keys)");
  const plan = authorTracerPlan(base, card, await coreCardSheets(base, card));
  if (!plan.rule) {
    const shot = await shoot({ mode: "tracer", base, stageProps: {}, after: afterOne(TRACER_FRAMES) });
    return shot.frame ? { png: await pngOf(covered(shot.frame, TRACER_WINDOW)), note: `вспышка без следа · ${shot.entry.id} · в ядре нет правила следа пули, играет штатное`, framed: "tracer-off", seen: "off" } : shot;
  }
  const size = PROBE.tracer;
  const run = (scene, keep) => shoot({ mode: "tracer", base: scene, stageProps: {}, after: collectSeries(TRACER_SERIES, keep, TRACER_WINDOW, size) });
  const bestOf = (series, without) => {
    const scores = series.small.map((item, index) => (without.small[index] ? changedPixels(item, without.small[index]) : 0));
    let at = 1;
    for (let index = 1; index < scores.length; index += 1) if (scores[index] > scores[at]) at = index;
    return { scores, at, area: scores[at] };
  };
  const without = await run(plan.plain, false);
  if (!without.small) return without;
  const full = await run(plan.full, true);
  if (!full.small) return full;
  const seen = bestOf(full, without);
  const debugging = await debugEnabled();
  const tag = `loop-author-tracer-${(authorTracerRuns += 1)}`;
  if (debugging) {
    /* Контроль отладки: то же сравнение с ШТАТНЫМ правилом игры — видно ли след этой плитки вообще (выстрел без слота играет правило по кадрам игры). */
    const control = await run(base, true);
    if (control.small) {
      const stock = bestOf(control, without);
      await debugDump(`${tag}-stock-scores.json`, JSON.stringify({ at: stock.at, scores: stock.scores }));
      for (const index of new Set([1, 2, 4, 8, stock.at])) if (control.full[index]) await debugDump(`${tag}-stock-f${String(index).padStart(2, "0")}.png`, covered(control.full[index], TRACER_WINDOW));
    }
    /* Слабое отличие (порог 4 из 255): тёмное пятнышко дыма, что порогом плитки не считается. */
    const weak = full.small.map((item, index) => (without.small[index] ? changedPixels(item, without.small[index], 4) : 0));
    await debugDump(`${tag}-scores.json`, JSON.stringify({ at: seen.at, scores: seen.scores, weak }));
    for (const index of new Set([0, 1, 2, 3, 4, 6, 8, 10, 14, 18, 24, seen.at])) if (full.full[index]) await debugDump(`${tag}-f${String(index).padStart(2, "0")}.png`, covered(full.full[index], TRACER_WINDOW));
  }
  const picture = async (index, what) => ({ png: await pngOf(covered(full.full[index] || full.full[seen.at], TRACER_WINDOW)), note: what.replace(" · ", ` · ${full.entry.id} · `) });
  if (seen.area < MIN_CHANGED.tracer) return { ...(await picture(TRACER_FRAMES, `вспышка без следа · правило автора ничего не рисует · кадр ${TRACER_FRAMES} · отличие ${seen.area}`)), framed: "tracer-off", seen: "off" };
  const frame = `кадр ${seen.at} · отличие ${seen.area}`;
  /* След без дыма: правило без дыма — след и есть; с дымом — снимаем ещё раз только излучатели следа и смотрим, держится ли отличие на них. */
  let traced = !plan.smoke;
  if (plan.smoke && plan.trace) {
    const alone = await run(plan.trace, false);
    if (!alone.small) return alone;
    const only = bestOf(alone, without);
    if (debugging) await debugDump(`${tag}-trace-scores.json`, JSON.stringify({ at: only.at, scores: only.scores }));
    traced = only.area >= MIN_CHANGED.tracer;
  }
  return { ...(await picture(seen.at, `${traced ? "след пули автора" : "дым от пули автора, следа нет"} · ${frame}`)), framed: true, seen: traced ? "own" : "smoke" };
}

/* Время падения в записи, мс от начала окна: кадр `death.frame`, а нет кадра — `death.tMs`. */
const deathTimeOf = (loop) => loop?.frames?.[loop?.death?.frame]?.tMs ?? loop?.death?.tMs ?? 0;

/** Кадр килла: плита через `KILL_COVER_MS` после падения, экранный эффект автора на пике поверх. `paint` — `(args) => void` рисовальщика килла, `duration` — длина эффекта, мс. */
export async function fxLoopKillCover({ paint, duration }) {
  const base = await loadBase();
  if (!base) return BLANK("базы эффектов игры нет");
  const shot = await shoot({
    mode: "kill",
    base,
    stageProps: {},
    killDuration: killSpanOf(duration),
    after: async ({ stage, clock, player, opened }) => {
      const before = stage.draws();
      player.pause();
      player.seek(deathTimeOf(opened) + KILL_COVER_MS);
      await until(() => {
        clock.tick(false);
        return stage.draws() > before;
      }, "кадр падения не нарисован");
      const scene = stage.last();
      const effect = document.createElement("canvas");
      effect.width = scene.width;
      effect.height = scene.height;
      paint({ context: effect.getContext("2d"), width: scene.width, height: scene.height, scene });
      const out = copyOf(scene);
      out.getContext("2d").drawImage(effect, 0, 0);
      return { frame: out };
    },
  });
  if (!shot.frame) return shot;
  return { png: await pngOf(covered(shot.frame)), note: `${shot.entry.id} · падение +${KILL_COVER_MS} мс`, framed: true };
}
