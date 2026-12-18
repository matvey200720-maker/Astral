/*
 * Живая петля с эффектом автора поверх (`docs/fx-loops.md`): запись из игры — только фон, эффект рисует наш движок по `shots[]` петли и меняется сразу, как
 * человек двигает цвет или размер. Один проигрыватель (`loop-player.js`) и один рисовальщик (`loop-fx-layer.js`) на редактор мастерской, «Полный предпросмотр» и
 * карточку каталога; здесь — их оболочка для React: холст, органы («В тело / В голову», «Вблизи / Вдали», ракурс, «Повторить выстрел») и честный ход загрузки.
 *
 * Петли нет или она не открылась — компонент показывает `fallback` (хозяин: прежнюю сцену), и разницы для человека нет.
 * Пока ролик грузится (открытие, смена расстояния, ракурса или зоны), поверх холста стоит постер этой записи — первый кадр того же ролика, а не пустой холст.
 */
import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IMPACT_ZONES, placementLayers } from "@modovik/ptfx-studio";
import { tracerShape } from "@modovik/tracer-contract";
import { StageNote } from "../../components/ui/StageOverlay.jsx";
import { useEffectsCopy } from "../../components/desktop/workshop/effects-lang.js";
import { impactZoneSprites } from "../../components/desktop/workshop/impact-sim.js";
import { cloneName } from "../../components/desktop/workshop/ptfx/impact-clones.js";
import { tracerPreviewCanvas, tracerTextureKey } from "../../components/desktop/workshop/effects-preview.js";
import { tr, useTr } from "../../locales/ui.js";
import FxLoopBar from "./FxLoopBar.jsx";
import { FxBarSlot } from "./fx-bar-slot.js";
import FxSceneWait from "../workshop/fx-frame/FxSceneWait.jsx";
import { StageLoaderSkin } from "../workshop/stage-loader/stage-loader-skin.js";
import { FRAME_DISTANCE_OPTIONS, FRAME_VIEW_OPTIONS, FRAME_WEAPON_OPTIONS } from "../workshop/fx-frame/frame-choices.js";
import { useFrameBox } from "../workshop/fx-frame/useFrameBox.js";
import { burstLoop } from "./loop-burst.js";
import { createLoopFxStage } from "./loop-fx-layer.js";
import { createLoopPlayer } from "./loop-player.js";
import { screenPixelRatio, sharperPlate } from "./plate-size.js";
import { preloadModePosters, warmNeighbours } from "./loop-poster.js";
import { loopPosterUrl, loopSource } from "./loop-source.js";


const ZONE_OPTIONS = Object.freeze([
  { value: "body", label: "В тело" },
  { value: "head", label: "В голову" },
]);
const EFFECT_LAYER = "fx";

/* Рисовальщик плиты, который отмечает первый настоящий кадр записи на холсте (`end` проигрыватель зовёт после всех слоёв): тогда постер снимается. */
/** Копия кадра уходящей петли в слой удержания: он виден, пока новая петля не нарисовала свой кадр. `true` — кадр удержан. */
export function holdFrame(hold, canvas) {
  if (!hold || !canvas || !canvas.width || !canvas.height) return false;
  const context = hold.getContext?.("2d");
  if (!context) return false;
  if (hold.width !== canvas.width) hold.width = canvas.width;
  if (hold.height !== canvas.height) hold.height = canvas.height;
  try {
    context.drawImage(canvas, 0, 0);
  } catch {
    return false;
  }
  hold.dataset.hold = "on";
  return true;
}

/** Новая петля на экране: удержанный кадр растворяется (`effects-studio.css`, `.fx-frame-hold`). */
export function releaseHold(hold) {
  if (hold?.dataset.hold === "on") hold.dataset.hold = "fade";
}

/** Варианты группы строки: все, что бывают (`all`), а недоступные сейчас (`now`) — неактивные; меньше двух — группы нет. */
export function steadyOptions(options, all, now, translate) {
  const present = options.filter((item) => all.includes(item.value));
  return present.length > 1 ? present.map((item) => ({ ...item, label: translate(item.label), disabled: !now.includes(item.value) || undefined })) : [];
}

function markingFirstFrame(plate, onFirst) {
  let done = false;
  return {
    ...plate,
    end(f) {
      plate?.end?.(f);
      if (done || !f?.color) return;
      done = true;
      onFirst();
    },
  };
}

/**
 * @param {object} props
 * @param {"tracer"|"hit"|"kill"|"screen-hit"} props.mode
 * @param {object} props.loop — `useFxLoop()`: `{ entry, weapon, view, distance, choices }`
 * @param {(weapon: string) => void} [props.onWeapon] — вкладка оружия (группа); без неё вкладок нет
 * @param {(view: string) => void} [props.onView]
 * @param {(distance: string) => void} [props.onDistance]
 * @param {"body"|"head"} [props.zone]
 * @param {(zone: string) => void} [props.onZone]
 * @param {object|null} [props.zones] — зоны автора (`project.impact.zones`)
 * @param {object|null} [props.pictures]
 * @param {object|null} [props.base] — база эффектов из игры игрока
 * @param {object|null} [props.tracer] — трассер автора: текстура и размер ложатся на слот следа
 * @param {"card"|"full"} [props.size] — с каких плит начать; рамка шире малых (карточка каталога) — проигрыватель переходит на большие на ходу (`plate-size.js`)
 * @param {boolean} [props.share] — общий контекст окна (карточка); редактор держит свой
 * @param {(shot: object, f: object) => void} [props.onShot] — выстрел наступил (экранное наложение хозяина)
 * @param {(death: object, f: object) => void} [props.onDeath]
 * @param {boolean} [props.controls] — органы редактора (в карточке и предпросмотре их нет)
 * @param {(state: object) => void} [props.onStatus]
 * @param {*} [props.fallback] — что показать, пока петля не открылась или не вышла
 * @param {object} [props.source] — источник петель (тесты подставляют свой)
 * @param {Function} [props.createStage] — фабрика рисовальщика (тесты подставляют свою)
 * @param {Function} [props.createPlayer] — фабрика проигрывателя (тесты подставляют свою)
 */
function FxLoopStage({
  mode,
  loop,
  onWeapon = null,
  onView = null,
  onDistance = null,
  zone = "body",
  onZone = null,
  zones = null,
  pictures = null,
  base = null,
  tracer = null,
  slot = null,
  size: plateSize = "full",
  share = false,
  onShot = null,
  onDeath = null,
  onDraw = null,
  killAfterMs = undefined,
  children = null,
  frameClass = "fx-range fx-frame",
  barExtra = null,
  onPlayer = null,
  autoplay = true,
  controls = true,
  onStatus = null,
  fallback = null,
  source = null,
  createStage = createLoopFxStage,
  createPlayer = createLoopPlayer,
  fill = false,
}) {
  useTr();
  const copy = useEffectsCopy();
  const entry = loop.entry;
  const loops = source || loopSource();
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const playerRef = useRef(null);
  const picturesRef = useRef(pictures);
  picturesRef.current = pictures;
  const handlersRef = useRef({ onShot, onDeath, onDraw, onPlayer, autoplay, killAfterMs });
  handlersRef.current = { onShot, onDeath, onDraw, onPlayer, autoplay, killAfterMs };
  const [opened, setOpened] = useState({ id: "", loop: null, error: "" });
  const [state, setState] = useState({ status: "loading", done: 0, total: 0, stalled: false });
  const [hasRules, setHasRules] = useState(false);
  const [failures, setFailures] = useState([]);
  /* Запись, чей кадр уже нарисован на холсте: пока это не выбранная — поверх стоит её постер. */
  const [drawn, setDrawn] = useState("");
  /*
   * Смена петли кнопками строки (оружие, вблизи/вдали, ракурс; владелец 17.12.2026: «камера очень прыгает, как пролаг»): постер новой записи — снимок другого
   * мгновения и другой камеры, а не её первый кадр, и на смене кадр прыгал дважды (старая петля → постер → новая петля). Постер стоит до самого первого кадра и
   * на смене, если удержать нечего; иначе держится последний кадр прежней петли (`holdRef`: копия холста), пока новая не нарисовала свой, и уходит коротким растворением.
   */
  const holdRef = useRef(null);
  const [holding, setHolding] = useState(false);
  /* Записи остальных вкладок оружия: греются заранее вместе с соседними вариантами. */
  const tabsRef = useRef([]);
  tabsRef.current = loop.neighbours || [];
  const aspect = 16 / 9;
  const live = state.status === "ready";
  /* Хозяин дал место строки выбора вне кадра (страница мода): картинка занимает рамку целиком, строка уходит туда. Рамка там уже 16 : 9 — кадр покрывает её, а не вписывается
     в целые пиксели на пиксель уже картинки слайда. */
  const barSlot = useContext(FxBarSlot);
  const { boxRef, size } = useFrameBox({ ready: Boolean(entry), aspect, fit: fill || (controls && barSlot) ? "cover" : "contain" });

  /* Петля и проигрыватель живут, пока выбрана запись манифеста; другая запись — всё заново, хозяин при этом держит `fallback` или прежний кадр. */
  useEffect(() => {
    if (!entry || !canvasRef.current) return undefined;
    let alive = true;
    setState({ status: "loading", done: 0, total: 0, stalled: false });
    const leaving = canvasRef.current;
    const holdLayer = holdRef.current;
    setDrawn("");
    if (plateSize === "full") void preloadModePosters(entry.mode, loops);
    const stage = createStage({
      canvas: canvasRef.current,
      share,
      sprites: (zoneId, settings) => impactZoneSprites(zoneId, settings, picturesRef.current),
      onShot: (shot, f) => handlersRef.current.onShot?.(shot, f),
      onDeath: (death, f) => handlersRef.current.onDeath?.(death, f),
      onDraw: (glCanvas) => handlersRef.current.onDraw?.(glCanvas),
    });
    stageRef.current = stage;
    if (import.meta.env?.DEV) window.__astralLoopStage = stage;
    let player = null;
    loops
      .open(entry)
      .then((recorded) => {
        if (!alive) return;
        /* Предпросмотр стрельбы идёт без пауз: у трассера и попадания — очередь и шаг ствола вместо секунд покоя записи (`loop-burst.js`). */
        /* У килла окно вокруг падения по длине эффекта автора; длина берётся на открытии, ползунок петлю не переоткрывает. */
        const opening = burstLoop(recorded, mode, { killAfterMs: handlersRef.current.killAfterMs });
        stage.setLoop(opening);
        const renderer = markingFirstFrame(stage.plateRenderer, () => alive && setDrawn(entry.id));
        /* Плита мертва посреди показа (декодер падает на каждом кадре): хозяин получает ту же ошибку, что при неоткрывшейся петле, — и показывает прежнюю сцену, которая идёт сама. */
        const onState = (next) => {
          if (!alive) return;
          setState(next);
          if (next.status === "failed") setOpened({ id: entry.id, loop: null, error: String(next.error || "петля не играет") });
        };
        player = createPlayer({ host: boxRef.current, loop: opening, size: plateSize, renderer, onState });
        player.addLayer(stage.layer({ id: EFFECT_LAYER }));
        playerRef.current = player;
        if (import.meta.env?.DEV) window.__astralLoopPlayer = player;
        setOpened({ id: entry.id, loop: opening, error: "" });
        handlersRef.current.onPlayer?.(player, opening);
        player.ready
          .then(() => {
            if (!alive) return;
            if (handlersRef.current.autoplay !== false) player.play();
            if (plateSize === "full") void warmNeighbours(entry, { tabs: tabsRef.current, source: loops });
          })
          .catch((error) => alive && setOpened({ id: entry.id, loop: null, error: String(error?.message || error) }));
      })
      .catch((error) => alive && setOpened({ id: entry.id, loop: null, error: String(error?.message || error) }));
    return () => {
      alive = false;
      if (player) handlersRef.current.onPlayer?.(null, null);
      playerRef.current = null;
      stageRef.current = null;
      if (import.meta.env?.DEV) {
        if (window.__astralLoopStage === stage) window.__astralLoopStage = null;
        if (window.__astralLoopPlayer === player) window.__astralLoopPlayer = null;
      }
      /*
       * Последний кадр уходящей петли — в слой удержания, до первого кадра следующей. У холста свой WebGL без `preserveDrawingBuffer`: вне задачи кадра он
       * читается пустым, поэтому кадр рисуется заново (`drawNow`) и копируется в той же задаче. Петля не нарисовала ничего — копировать нечего.
       */
      if (player?.drawNow?.() && holdFrame(holdLayer, leaving)) setHolding(true);
      player?.dispose();
      stage.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- запись, размер плиты и общий контекст; остальное доходит до живой сцены отдельными эффектами
  }, [entry?.id, entry?.path, plateSize, share, createStage, createPlayer]);

  /* Новая петля нарисовала свой кадр (или не открылась — держать прежний кадр над отказом незачем): удержанный кадр растворяется. */
  const failedOpen = Boolean(entry && opened.id === entry.id && opened.error);
  useEffect(() => {
    if (!entry || (drawn !== entry.id && !failedOpen)) return;
    setHolding(false);
    releaseHold(holdRef.current);
  }, [drawn, entry, failedOpen]);

  const ready = opened.id === entry?.id && Boolean(opened.loop);
  const failed = opened.id === entry?.id && Boolean(opened.error);

  useEffect(() => {
    onStatus?.({ status: failed ? "error" : ready && live ? "ready" : "loading", hasRules, entry, shown: ready && live, view: loop.view, distance: loop.distance, loop: true });
  }, [onStatus, failed, ready, live, hasRules, entry, loop.view, loop.distance]);
  useEffect(() => () => onStatus?.({ status: "off", hasRules: false, entry: null, shown: false }), [onStatus]);

  /* База правил из игры игрока — в рисовальщик; без неё поверх плиты ничего нет, и подпись говорит об этом. */
  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage) return;
    stage.setBase(base);
    setHasRules(Boolean(stage.ready));
    playerRef.current?.setLayerParams(EFFECT_LAYER, { base });
  }, [ready, base]);

  /* Зоны автора: клон пересобирается, идущий выстрел доигрывает; плита не перезагружается. */
  const enabledKey = zones ? IMPACT_ZONES.filter((item) => zones[item.id]?.enabled).map((item) => item.id).join(",") : "";
  const playlist = useMemo(() => (enabledKey ? enabledKey.split(",") : []), [enabledKey]);
  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage || mode !== "hit" || !zones) return;
    stage.setZones(zones, playlist);
    setHasRules(Boolean(stage.ready));
    setFailures(stage.zoneFailures);
    playerRef.current?.setLayerParams(EFFECT_LAYER, { zones });
  }, [ready, mode, zones, playlist, pictures, base]);

  /* След автора: текстура слота и размер по ползункам. */
  const textureKey = tracer ? tracerTextureKey(tracer) : "";
  const slotCanvas = useMemo(
    () => (tracer ? tracerPreviewCanvas(tracer) : null),
    // Текстура зависит только от вида и цвета (`tracerTextureKey`), не от кадра анимации и не от размера.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [textureKey],
  );
  const shape = tracer ? tracerShape(tracer) : null;
  /* Готовый слот (`slot`: картинка автора из файла части) главнее профиля мастерской (`tracer`). */
  const slotCanvasNow = slot?.canvas || slotCanvas;
  const slotWidth = slot ? slot.width : shape?.width;
  const slotLength = slot ? slot.length : shape?.length;
  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage || !slotCanvasNow || mode !== "tracer") return;
    stage.setSlot({ canvas: slotCanvasNow, width: slotWidth, length: slotLength });
    playerRef.current?.setLayerParams(EFFECT_LAYER, { slot: slot ? "slot" : textureKey, width: slotWidth, length: slotLength });
  }, [ready, mode, slotCanvasNow, slotWidth, slotLength, base, textureKey, slot]);

  useEffect(() => {
    if (!size.width || !stageRef.current) return;
    stageRef.current.resize(size.width, size.height, Math.min(2, window.devicePixelRatio || 1));
    playerRef.current?.invalidate();
  }, [size.width, size.height, ready]);

  /*
   * Плиты под рамку: карточка начинает с малых (640, быстро качаются), а широкой рамке их мало — мыло (владелец, 12.12.2026). Когда малые уже играют,
   * большие качаются рядом и встают на ходу: часы и эффект не сбрасываются, кадр не пустеет. Рамка не шире малых (плитка) — остаются малые.
   */
  const sharper = sharperPlate(plateSize, size.width, screenPixelRatio());
  useEffect(() => {
    if (!sharper || !ready || !live) return;
    void playerRef.current?.upgrade?.(sharper);
  }, [sharper, ready, live]);

  const again = useCallback(() => playerRef.current?.seek(0), []);
  /* В предпросмотре каталога ролик качается под его загрузкой («строка снизу», одна во всех вкладках), а не под своей подписью. */
  const Skin = useContext(StageLoaderSkin);

  if (!entry) return fallback;
  if (failed) return fallback;
  const waiting = !ready || !live;
  const undrawn = drawn !== entry.id;
  /*
   * Постер новой записи не встаёт и на первой отрисовке после смены: там `drawn` ещё id прежней петли (её кадр на холсте), а `holding` поднимется только в
   * уборке эффекта, на кадр позже. Без этого условия постер успевал загрузиться и стоял над старым кадром ~100 мс (окно владельца 17.12, GRAY WORLD: три прыжка).
   */
  const leavingDrawn = Boolean(drawn) && drawn !== entry.id;
  /* На смене держится прежний кадр (или вот-вот встанет): ни постера записи, ни загрузки хозяина с её снимком поверх него. */
  const keepsOld = holding || leavingDrawn;
  const poster = undrawn && !keepsOld ? loopPosterUrl(entry) : "";
  const weaponOptions = steadyOptions(FRAME_WEAPON_OPTIONS, loop.choices.allWeapons || loop.choices.weapons || [], loop.choices.weapons || [], tr);
  const viewOptions = steadyOptions(FRAME_VIEW_OPTIONS, loop.choices.allViews || loop.choices.views, loop.choices.views, tr);
  /* Ракурсы и расстояния — все, что бывают у стволов мода, а не у текущей записи: у пистолета или вида от лица жертвы их меньше, и строка теряла группу и прыгала. Чего нет сейчас — недоступно, место то же. */
  const distanceOptions = steadyOptions(FRAME_DISTANCE_OPTIONS, loop.choices.allDistances || loop.choices.distances, loop.choices.distances, tr);
  const synthetic = ready && opened.loop?.stand === "synthetic";
  /* Правило автора из кита на выходе пули играет клоном базы (`author-hit-base.js`), слоёв у зоны при этом нет. */
  const ownExit = Boolean(base?.impact?.model?.core?.effects?.[cloneName(zone, "back")]);
  const noExit = mode === "hit" && loop.view === "victim" && Boolean(zones) && playlist.includes(zone) && !ownExit && !placementLayers(zones[zone], "back").length;
  const zoneOptions = ZONE_OPTIONS.map((item) => ({ ...item, label: tr(item.label) }));
  const groups = [
    weaponOptions.length > 0 && onWeapon && { id: "weapon", label: tr("Оружие в кадре"), options: weaponOptions, value: loop.weapon, onChange: onWeapon },
    mode === "hit" && onZone && { id: "zone", label: tr("Куда попадает пуля"), options: zoneOptions, value: zone, onChange: onZone },
    distanceOptions.length > 0 && onDistance && { id: "distance", label: tr("Расстояние до цели"), options: distanceOptions, value: loop.distance, onChange: onDistance },
    viewOptions.length > 0 && onView && { id: "view", label: tr("Ракурс кадра"), options: viewOptions, value: loop.view, onChange: onView },
  ].filter(Boolean);
  const frameBox = (
    <div className="fx-frame-box" data-fx-undrawn={undrawn ? "" : undefined} style={{ width: size.width || undefined, height: size.height || undefined }}>
      <canvas ref={canvasRef} className="fx-frame-canvas" role="img" aria-label={tr("Выстрел поверх кадра игры: вспышка, след и попадание. Правила — из вашей игры.")} />
      {poster ? <img className="fx-frame-poster" src={poster} alt="" draggable="false" decoding="sync" data-fx-poster="" /> : null}
      {/* Удержанный кадр — над постером: если оба есть, виден прежний кадр, а не снимок новой записи. */}
      <canvas ref={holdRef} className="fx-frame-hold" aria-hidden="true" />
      {/* Экранные слои хозяина (килл-эффект, следы урона) — поверх кадра, в той же рамке. */}
      {children}
    </div>
  );
  /* С постером кадр уже на месте: непрозрачная заставка закрыла бы его, остаётся только подпись поверх. */
  /*
   * Загрузка хозяина (`StageLoaderSkin`: снимок записи карточки и строка снизу) — только на первом входе. На смене кнопками строки она вставала над удержанным
   * кадром на один кадр (~160 мс после клика, общий снимок карточки — винтовка вблизи, облака): тот самый «ближе, с облаками» из записи владельца 17.12.
   */
  const wait =
    !waiting || plateSize === "card" || keepsOld ? null : Skin ? (
      <Skin progress={state.total > 0 ? { done: state.done, total: state.total } : null} />
    ) : poster ? (
      <span className="fx-poster-wait" role="status">{tr("Загружаем живой кадр игры…")}</span>
    ) : (
      <FxSceneWait title="Загружаем живой кадр игры…" progress={{ known: state.total > 0, done: state.done, total: state.total }} />
    );
  const marks = { "data-fx-loop": "", "data-fx-weapon": loop.weapon || undefined, "data-fx-view": loop.view || undefined, "data-fx-distance": loop.distance || undefined, "data-fx-fill": fill ? "" : undefined };
  /* Без органов (карточка, обложка, кадр килла в бою) — кадр как был: рамка, картинка в ней. */
  if (!controls)
    return (
      <div className={frameClass} ref={boxRef} {...marks}>
        {frameBox}
        {wait}
      </div>
    );
  const bar = <FxLoopBar groups={groups} label={tr("Параметры кадра")} onAgain={again} extra={barExtra} />;
  const notes = (
    <>
      <StageNote>{tr("Живая запись из игры: эффект рисует Astral поверх, правки видны сразу.")}</StageNote>
      {synthetic ? <StageNote>{tr("Нарисованная петля Astral — не запись из GTA V")}</StageNote> : null}
      {noExit ? (
        <StageNote tone="warning">
          {tr("У этой зоны нет слоёв со стороной «Сзади»: с этого ракурса эффекта не видно — добавьте такой слой или вернитесь к виду от третьего лица.")}
        </StageNote>
      ) : null}
      {hasRules ? null : <StageNote tone="warning">{tr("Правила эффектов из вашей игры ещё не прочитаны — поверх кадра пока ничего не рисуется.")}</StageNote>}
      {failures.length ? <StageNote tone="warning">{copy.notBuilt(failures[0])}</StageNote> : null}
    </>
  );
  /*
   * Место строки вне кадра (страница мода, 17.12.2026): рамка та же, что без органов, — картинка во весь прямоугольник кадра, как у соседних слайдов и у постера под
   * ней; строка выбора — в ряду под галереей (`FxBarSlot`).
   */
  if (barSlot)
    return (
      <div className={frameClass} ref={boxRef} {...marks} data-fx-bar-out="">
        {frameBox}
        {wait}
        {createPortal(bar, barSlot)}
        {notes}
      </div>
    );
  /*
   * С органами панель выбора стоит строкой под картинкой, а не на ней (владелец 17.12.2026, вид A: «строка под кадром, кадр чистый»). Рамка хозяина (`frameClass`) та же и
   * держит прежнее место; внутри — колонка: место картинки (его мерит `useFrameBox`) и строка `FxLoopBar` под ним.
   */
  return (
    <div className={frameClass} {...marks} data-fx-under="">
      <div className="fx-frame-column">
        <div className="fx-frame-area" ref={boxRef}>
          {frameBox}
          {wait}
        </div>
        {bar}
      </div>
      {notes}
    </div>
  );
}

export default memo(FxLoopStage);
