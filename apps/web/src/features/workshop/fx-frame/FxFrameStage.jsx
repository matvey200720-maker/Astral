/*
 * Эффект автора поверх настоящего кадра GTA V с картой глубины (`docs/fx-scenes.md`).
 *
 * Кадры выкладывает наш стенд, окно берёт их через локальный API (`frame-loader.js`). Пока для режима нет сцен (набор не выложен,
 * нет медиа-хоста, кадр не прошёл проверку), компонент показывает `fallback` — прежний кадр редактора, и разницы для человека нет.
 * Правило поставки (CLAUDE.md): это кадр игры, и подпись называет его кадром игры, а не рендером.
 *
 * Все кадры сняты с карабином: оружие, выбранное в редакторе, кадр не меняет, трассер любого ствола показан на нём очередью.
 * Попадание — два кадра, в тело и в голову: переключатель «В тело / В голову» выбирает зону редактора (`zone` / `onZone`), эффект
 * этой зоны лежит в точку попадания на кадре.
 *
 * Эффект играет правилами ядра из игры игрока (`base`): без базы поверх кадра пока ничего нет, и подпись говорит об этом.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IMPACT_ZONES, placementLayers } from "@modovik/ptfx-studio";
import { tracerHangRule, tracerShape } from "@modovik/tracer-contract";
import { ArrowCounterClockwise } from "../../../components/ui/icons.jsx";
import Button from "../../../components/ui/Button.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import { useColorPaced } from "../../../components/ui/use-color-settled.js";
import { StageBar, StageNote } from "../../../components/ui/StageOverlay.jsx";
import { useEffectsCopy } from "../../../components/desktop/workshop/effects-lang.js";
import { onBloodSheetReady } from "../../../components/desktop/workshop/effects-sheets.js";
import { impactZoneSprites } from "../../../components/desktop/workshop/impact-sim.js";
import { tracerPreviewCanvas, tracerTextureKey } from "../../../components/desktop/workshop/effects-preview.js";
import { tr, useTr } from "../../../locales/ui.js";
import { useRememberedState } from "../../../section-memory.js";
import { grabCanvas, registerFrameShot } from "../frame-shot.js";
import { StageStrip } from "../stage-loader/StageLoader.jsx";
import { coverShotOf } from "../works/cover-shots.js";
import FxSceneWait from "./FxSceneWait.jsx";
import { FRAME_DISTANCE_OPTIONS, FRAME_VIEW_OPTIONS, choiceOptions } from "./frame-choices.js";
import { createFrameStage } from "./frame-stage.js";
import { BONE_OF_ZONE } from "./frame-shot-plan.js";
import { useFrameBox } from "./useFrameBox.js";
import { useFxScene } from "./useFxScene.js";
import FxLoopStage from "../../live-loop/FxLoopStage.jsx";
import { useFxLoop } from "../../live-loop/useFxLoop.js";

const ZONE_BONES = Object.freeze(Object.values(BONE_OF_ZONE));

const ZONE_OPTIONS = Object.freeze([
  { value: "body", label: "В тело" },
  { value: "head", label: "В голову" },
]);

/**
 * @param {object} props
 * @param {"tracer"|"hit"|"kill"|"screen-hit"} props.mode
 * @param {"side"|"third"|"victim"} [props.view] — ракурс кадра; не задан — выбор запоминается самим кадром (переключатель «Сбоку / От третьего лица»; у попадания — «От третьего лица / От лица жертвы»)
 * @param {(view: string) => void} [props.onView] — хозяин ведёт ракурс сам
 * @param {"close"|"far"} [props.distance] — для `hit`: «вблизи» / «вдали»; не задано — запоминается самим кадром
 * @param {(distance: string) => void} [props.onDistance] — хозяин ведёт расстояние сам
 * @param {"body"|"head"} [props.zone] — для `hit`: куда попадает пуля (зона редактора попаданий)
 * @param {(zone: string) => void} [props.onZone] — для `hit`: переключатель «В тело / В голову»
 * @param {object|null} [props.zones] — для `hit`: зоны автора (`project.impact.zones`)
 * @param {object|null} [props.pictures] — картинки слоёв автора
 * @param {object|null} [props.base] — база эффектов из игры игрока (`readPtfxBase`)
 * @param {object|null} [props.tracer] — трассер автора (`rangeTracer`): его текстура и размер ложатся на слот следа
 * @param {*} [props.fallback] — что показать, пока кадра нет
 * @param {object} [props.source] — источник сцен (тесты подставляют свой)
 * @param {Function} [props.createStage] — фабрика сцены (тесты подставляют свою)
 */
function FxSceneFrameStage({
  mode,
  view: viewProp,
  onView = null,
  distance: distanceProp,
  onDistance = null,
  zone = "body",
  onZone = null,
  zones: zonesNow = null,
  pictures = null,
  base = null,
  tracer: tracerNow = null,
  fallback = null,
  source = null,
  createStage = createFrameStage,
  onStatus = null,
  hold = false,
  fill = false,
}) {
  useTr();
  const copy = useEffectsCopy();
  /* Палитру водят — зоны и след доходят до сцены не чаще раза в 120 мс: клоны частиц пересобираются заметно дольше кадра. */
  const zones = useColorPaced(zonesNow);
  const tracer = useColorPaced(tracerNow);
  const bone = mode === "hit" ? BONE_OF_ZONE[zone] || "chest" : undefined;
  /* Ракурс и расстояние: хозяин ведёт сам или кадр помнит выбор человека до конца сеанса (пусто — как лучше: от третьего лица, вблизи). */
  const [rememberedView, setRememberedView] = useRememberedState(`fxFrame:${mode}:view`, "");
  const [rememberedDistance, setRememberedDistance] = useRememberedState(`fxFrame:${mode}:distance`, "");
  const wantedView = viewProp ?? (rememberedView || undefined);
  const wantedDistance = distanceProp ?? (rememberedDistance || undefined);
  const scene = useFxScene({ mode, bone, view: wantedView, distance: wantedDistance, hold, source });
  const changeView = useCallback((next) => (onView ? onView(next) : setRememberedView(next)), [onView, setRememberedView]);
  const changeDistance = useCallback((next) => (onDistance ? onDistance(next) : setRememberedDistance(next)), [onDistance, setRememberedDistance]);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const picturesRef = useRef(pictures);
  picturesRef.current = pictures;
  const [hasRules, setHasRules] = useState(false);
  const [failures, setFailures] = useState([]);
  const [sheetTick, setSheetTick] = useState(0);
  useEffect(() => onBloodSheetReady(() => setSheetTick((value) => value + 1)), []);
  /* Пока грузится соседняя сцена, прежний кадр остаётся (`useFxScene`). */
  const ready = Boolean(scene.frame);

  /* `shown` — на экране кадр игры (а не прежний кадр редактора): хозяину сцены от этого зависят подсказки управления. */
  useEffect(() => {
    onStatus?.({ status: scene.status, hasRules, entry: scene.entry, shown: ready, view: scene.view, distance: scene.distance });
  }, [onStatus, scene.status, scene.entry, hasRules, ready, scene.view, scene.distance]);
  useEffect(() => () => onStatus?.({ status: "off", hasRules: false, entry: null, shown: false }), [onStatus]);

  /* Сцена WebGL живёт, пока есть кадр. */
  useEffect(() => {
    if (!ready || !canvasRef.current) return undefined;
    const stage = createStage({
      canvas: canvasRef.current,
      share: false,
      sprites: (zoneId, settings) => impactZoneSprites(zoneId, settings, picturesRef.current),
    });
    stageRef.current = stage;
    /* Песочница (только dev): сцена выстрела — съёмщику штатных обложек и проверкам кадра, как `__astralModelStage`. */
    if (import.meta.env?.DEV) window.__astralFxStage = stage;
    stage.start();
    /* Снимок работы (`frame-shot.js`): выстрел на том моменте, где эффект раскрылся, а не там, где кончилась очередь. Холст забирается в этой же задаче: человек ничего не видит. */
    const stopShot = registerFrameShot({
      shoot: (kind) => {
        const moment = coverShotOf(kind)?.moment;
        if (moment === undefined || !stage.ready) return null;
        stage.setPaused(true);
        stage.shoot();
        stage.seek(moment);
        const shot = grabCanvas(canvasRef.current);
        stage.setPaused(false);
        return shot;
      },
    });
    return () => {
      stopShot();
      stageRef.current = null;
      if (import.meta.env?.DEV && window.__astralFxStage === stage) window.__astralFxStage = null;
      stage.dispose();
    };
  }, [ready, createStage]);

  /* Кадр и база — в сцену. База раньше кадра: частицы собираются из её правил, а кадр запускает первый выстрел. */
  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage) return;
    stage.setBase(base);
    setHasRules(Boolean(stage.ready));
    if (scene.frame) stage.setFrame(scene.frame);
  }, [ready, scene.frame, base, createStage]);

  /* Зоны автора: клон пересобирается, висящие попадания встают на него тем же кадром, очередь не перезапускается — следующий выстрел уже по-новому. */
  const enabledKey = zones ? IMPACT_ZONES.filter((item) => zones[item.id]?.enabled).map((item) => item.id).join(",") : "";
  const playlist = useMemo(() => (enabledKey ? enabledKey.split(",") : []), [enabledKey]);
  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage || mode !== "hit" || !zones) return;
    stage.setZones(zones, playlist);
    setHasRules(Boolean(stage.ready));
    setFailures(stage.zoneFailures);
  }, [ready, mode, zones, playlist, pictures, sheetTick, base, scene.frame, createStage]);

  /* След автора: текстура слота и размер по ползункам. Очередь не перезапускается: летящие штрихи встают на новый слот тем же кадром (`setSlot`). */
  const textureKey = tracer ? tracerTextureKey(tracer) : "";
  const slotCanvas = useMemo(
    () => (tracer ? tracerPreviewCanvas(tracer) : null),
    // Текстура зависит только от вида и цвета (`tracerTextureKey`) — не от кадра анимации и не от размера.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [textureKey],
  );
  const shape = tracer ? tracerShape(tracer) : null;
  /* «Сколько висит»: жизнь частицы слота по секундам автора; без поля — штатная. */
  const hangLife = tracer?.hangSeconds > 0 ? tracerHangRule(tracer.hangSeconds).life : 0;
  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage || !slotCanvas || mode !== "tracer") return;
    stage.setSlot({ canvas: slotCanvas, width: shape.width, length: shape.length, hang: hangLife > 0 ? { life: hangLife } : null });
  }, [ready, mode, slotCanvas, shape?.width, shape?.length, hangLife, scene.frame, base]);

  /* Рамка по пропорции кадра, вписанная в место, которое дал редактор. */
  const aspect = scene.frame ? scene.frame.scene.resolution.width / scene.frame.scene.resolution.height : 16 / 9;
  const { boxRef, size } = useFrameBox({ ready, aspect, fit: fill ? "cover" : "contain" });
  const target = scene.frame?.scene?.target?.screen || scene.frame?.scene?.bones?.[bone]?.screen || null;
  const zoom = mode === "hit" ? hitZoomBox({ zone, point: target, width: size.width, height: size.height }) : null;
  const canvasWidth = zoom ? zoom.width : size.width;
  const canvasHeight = zoom ? zoom.height : size.height;
  const zoomed = Boolean(zoom);
  useEffect(() => {
    if (!canvasWidth) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    /* Крупный холст — плотность точек ниже, но не меньше одной точки на пиксель. */
    stageRef.current?.resize(canvasWidth, canvasHeight, zoomed ? Math.max(1, Math.min(ratio, ZOOM_MAX_PIXELS / canvasWidth)) : ratio);
  }, [canvasWidth, canvasHeight, ready, zoomed]);

  const again = useCallback(() => stageRef.current?.shoot(), []);

  /* Сцена скачивается — карточка загрузки, а не прежняя сцена редактора; кадра нет совсем (не выложен, не прошёл проверку) — прежний кадр редактора. */
  if (!ready) return scene.loading ? <FxSceneWait progress={scene.progress} /> : fallback;
  const idle = mode === "hit" && Boolean(zones) && !playlist.length;
  /* От лица жертвы виден только выход пули (вход закрыт её телом): у играющей зоны слоёв «Сзади» нет — на кадре эффекта не будет, и строка состояния говорит об этом. */
  const noExit = mode === "hit" && scene.view === "victim" && Boolean(zones) && playlist.includes(zone) && !placementLayers(zones[zone], "back").length;
  const viewOptions = choiceOptions(FRAME_VIEW_OPTIONS, scene.choices.views, tr);
  const distanceOptions = choiceOptions(FRAME_DISTANCE_OPTIONS, scene.choices.distances, tr);
  return (
    <div className="fx-range fx-frame" ref={boxRef} data-fx-view={scene.view || undefined} data-fx-distance={scene.distance || undefined} data-fx-fill={fill ? "" : undefined}>
      <div className={zoom ? "fx-frame-box is-zoomed" : "fx-frame-box"} data-fx-zoom={zoom ? zone : undefined} style={{ width: size.width || undefined, height: size.height || undefined }}>
        <canvas
          ref={canvasRef}
          className="fx-frame-canvas"
          role="img"
          aria-label={tr("Выстрел поверх кадра игры: вспышка, след и попадание. Правила — из вашей игры.")}
          style={zoom ? { position: "absolute", width: zoom.width, height: zoom.height, left: zoom.left, top: zoom.top } : undefined}
        />
      </div>
      {scene.switching && <StageStrip phase="in" />}
      <StageBar label={tr("Параметры кадра")}>
        {mode === "hit" && onZone && (
          <SegmentedControl
            size="sm"
            label={tr("Куда попадает пуля")}
            options={ZONE_OPTIONS.map((item) => ({ ...item, label: tr(item.label) }))}
            value={zone}
            onChange={onZone}
          />
        )}
        {/* Переключатели только там, где в наборе есть из чего выбирать: у набора с одним ракурсом и одним расстоянием их нет. */}
        {distanceOptions.length > 0 && <SegmentedControl size="sm" label={tr("Расстояние до цели")} options={distanceOptions} value={scene.distance} onChange={changeDistance} />}
        {viewOptions.length > 0 && <SegmentedControl size="sm" label={tr("Ракурс кадра")} options={viewOptions} value={scene.view} onChange={changeView} />}
        <Button variant="ghost" size="sm" icon={<ArrowCounterClockwise />} aria-label={tr("Повторить выстрел")} title={tr("Повторить выстрел")} onClick={again} />
      </StageBar>
      {/* Строки состояния кадра — в панели редактора, не на картинке. */}
      <StageNote>{tr("Частица за колонной или телом не видна, как в игре. Вспышку, след и попадание рисует Astral правилами ядра из вашей игры.")}</StageNote>
      {mode === "tracer" ? (
        <StageNote>{tr("Все кадры сняты с карабином, поэтому след любого оружия показан на нём; каждая пуля очереди летит в свою точку.")}</StageNote>
      ) : null}
      {mode === "hit" ? (
        <StageNote>{tr("Эффект выбранной зоны лежит в точке попадания; «В тело» и «В голову» — два разных кадра.")}</StageNote>
      ) : null}
      {mode === "hit" && scene.view === "victim" ? (
        <StageNote>
          {tr("Вид от лица жертвы: камера стоит за спиной того, в кого стреляют, стрелок впереди. Вход пули закрыт телом жертвы — видны слои со стороной «Сзади» (выход).")}
        </StageNote>
      ) : null}
      {noExit ? (
        <StageNote tone="warning">
          {tr("У этой зоны нет слоёв со стороной «Сзади»: с этого ракурса эффекта не видно — добавьте такой слой или вернитесь к виду от третьего лица.")}
        </StageNote>
      ) : null}
      {mode === "tracer" || mode === "hit" ? (
        <StageNote>{tr("Стреляют без пауз, в темпе ствола, как ролик по кругу. Правки видны сразу — со следующего выстрела.")}</StageNote>
      ) : null}
      {idle ? <StageNote>{tr("Сейчас в игре — штатная кровь: добавьте слой инструментом «Слои» — кровь, эффект игры или картинку. ").trim()}</StageNote> : null}
      {hasRules ? null : (
        <StageNote tone="warning">{tr("Правила эффектов из вашей игры ещё не прочитаны — поверх кадра пока ничего не рисуется.")}</StageNote>
      )}
      {failures.length ? <StageNote tone="warning">{copy.notBuilt(failures[0])}</StageNote> : null}
    </div>
  );
}

/*
 * Камера вкладки попаданий (слово владельца 11.12, альфа 156): «Голова» — крупно голова, «Тело» — корпус. Обе сцены сняты с
 * одного места, поэтому приближение — холст крупнее рамки, рамка режет его вокруг точки попадания: кадр игры и частицы
 * рисуются в полном разрешении, а не растягиваются. Точка — посередине рамки, насколько пускают края кадра.
 */
export const HIT_ZOOM = Object.freeze({ head: 2, body: 1.35 });
/* Холст приближения не шире этого числа точек (кроме случая, когда сама рамка шире): на слабых ПК кадр не тяжелеет без меры. */
const ZOOM_MAX_PIXELS = 2048;

/** Холст приближения в рамке `width × height`: `{ scale, width, height, left, top }` (пиксели CSS) или `null` — без приближения. */
export function hitZoomBox({ zone, point, width, height }) {
  const scale = HIT_ZOOM[zone] || 1;
  if (scale <= 1 || !width || !height) return null;
  const [u, v] = Array.isArray(point) && point.every(Number.isFinite) ? point : [0.5, 0.5];
  const w = width * scale;
  const h = height * scale;
  const clamp = (value, min) => Math.min(0, Math.max(min, value));
  return {
    scale,
    width: w,
    height: h,
    left: clamp(width / 2 - u * w, width - w),
    top: clamp(height / 2 - v * h, height - h),
  };
}

/**
 * Оболочка: есть живая петля (`docs/fx-loops.md`) — показывает её (запись из игры, эффект автора рисуется поверх по её выстрелам); петли нет (набор не выложен, режим не
 * записан, петля не открылась) — прежний кадр сцены, как раньше. Ракурс и расстояние ведутся теми же ключами памяти, что у кадра сцены.
 * @param {object} props — те же, что у кадра сцены; плюс `weaponGroups` (группы оружия правки: по ним вкладки и запись; без них — любое оружие),
 *   `loopSource` (тесты подставляют источник петель) и `loops` (`false` — петли не искать)
 */
function FxFrameStage(props) {
  const { mode, zone = "body", view, onView = null, distance, onDistance = null, source = null, loops, loopSource: loopsSource = null, weaponGroups = null } = props;
  const [rememberedWeapon, setRememberedWeapon] = useRememberedState(`fxFrame:${mode}:weapon`, "");
  const [rememberedView, setRememberedView] = useRememberedState(`fxFrame:${mode}:view`, "");
  const [rememberedDistance, setRememberedDistance] = useRememberedState(`fxFrame:${mode}:distance`, "");
  /* Тесты кадра сцены подставляют свой источник сцен: тогда петли не ищем, если не просили. */
  const wantLoops = loops !== undefined ? Boolean(loops) : !source;
  const loop = useFxLoop({
    mode,
    bone: mode === "hit" ? BONE_OF_ZONE[zone] || "chest" : undefined,
    /* Оси строки выбора — по записям всех зон: состав кнопок не меняется от «В тело» / «В голову». */
    axisBones: mode === "hit" ? ZONE_BONES : null,
    weaponGroups,
    weapon: rememberedWeapon || undefined,
    view: view ?? (rememberedView || undefined),
    distance: distance ?? (rememberedDistance || undefined),
    enabled: wantLoops,
    source: loopsSource,
  });
  const changeView = useCallback((next) => (onView ? onView(next) : setRememberedView(next)), [onView, setRememberedView]);
  const changeDistance = useCallback((next) => (onDistance ? onDistance(next) : setRememberedDistance(next)), [onDistance, setRememberedDistance]);
  /* Пока читается список петель, кадр сцены не качается: есть петля — его не покажут, а канал нужен ей. */
  if (loop.status !== "ready") return <FxSceneFrameStage {...props} hold={loop.status === "listing"} />;
  return (
    <FxLoopStage
      mode={mode}
      loop={loop}
      onWeapon={setRememberedWeapon}
      onView={changeView}
      onDistance={changeDistance}
      zone={zone}
      onZone={props.onZone}
      zones={props.zones}
      pictures={props.pictures}
      base={props.base}
      tracer={props.tracer}
      onStatus={props.onStatus}
      source={loopsSource}
      createStage={props.createLoopStage}
      createPlayer={props.createLoopPlayer}
      fill={props.fill}
      fallback={<FxSceneFrameStage {...props} />}
    />
  );
}

export default memo(FxFrameStage);
