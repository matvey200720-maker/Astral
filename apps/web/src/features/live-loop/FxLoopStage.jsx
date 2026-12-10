/*
 * Живая петля с эффектом автора поверх (`docs/fx-loops.md`): запись из игры — только фон, эффект рисует наш движок по `shots[]` петли и меняется сразу, как
 * человек двигает цвет или размер. Один проигрыватель (`loop-player.js`) и один рисовальщик (`loop-fx-layer.js`) на редактор мастерской, «Полный предпросмотр» и
 * карточку каталога; здесь — их оболочка для React: холст, органы («В тело / В голову», «Вблизи / Вдали», ракурс, «Повторить выстрел») и честный ход загрузки.
 *
 * Петли нет или она не открылась — компонент показывает `fallback` (хозяин: прежнюю сцену), и разницы для человека нет.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IMPACT_ZONES, placementLayers } from "@modovik/ptfx-studio";
import { tracerShape } from "@modovik/tracer-contract";
import { ArrowCounterClockwise } from "../../components/ui/icons.jsx";
import Button from "../../components/ui/Button.jsx";
import SegmentedControl from "../../components/ui/SegmentedControl.jsx";
import { StageBar, StageNote } from "../../components/ui/StageOverlay.jsx";
import { useEffectsCopy } from "../../components/desktop/workshop/effects-lang.js";
import { impactZoneSprites } from "../../components/desktop/workshop/impact-sim.js";
import { tracerPreviewCanvas, tracerTextureKey } from "../../components/desktop/workshop/effects-preview.js";
import { tr, useTr } from "../../locales/ui.js";
import FxSceneWait from "../workshop/fx-frame/FxSceneWait.jsx";
import { FRAME_DISTANCE_OPTIONS, FRAME_VIEW_OPTIONS, choiceOptions } from "../workshop/fx-frame/frame-choices.js";
import { useFrameBox } from "../workshop/fx-frame/useFrameBox.js";
import { burstLoop } from "./loop-burst.js";
import { createLoopFxStage } from "./loop-fx-layer.js";
import { createLoopPlayer } from "./loop-player.js";
import { loopSource } from "./loop-source.js";

const ZONE_OPTIONS = Object.freeze([
  { value: "body", label: "В тело" },
  { value: "head", label: "В голову" },
]);
const EFFECT_LAYER = "fx";

/**
 * @param {object} props
 * @param {"tracer"|"hit"|"kill"|"screen-hit"} props.mode
 * @param {object} props.loop — `useFxLoop()`: `{ entry, view, distance, choices }`
 * @param {(view: string) => void} [props.onView]
 * @param {(distance: string) => void} [props.onDistance]
 * @param {"body"|"head"} [props.zone]
 * @param {(zone: string) => void} [props.onZone]
 * @param {object|null} [props.zones] — зоны автора (`project.impact.zones`)
 * @param {object|null} [props.pictures]
 * @param {object|null} [props.base] — база эффектов из игры игрока
 * @param {object|null} [props.tracer] — трассер автора: текстура и размер ложатся на слот следа
 * @param {"card"|"full"} [props.size]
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
  const handlersRef = useRef({ onShot, onDeath, onDraw, onPlayer, autoplay });
  handlersRef.current = { onShot, onDeath, onDraw, onPlayer, autoplay };
  const [opened, setOpened] = useState({ id: "", loop: null, error: "" });
  const [state, setState] = useState({ status: "loading", done: 0, total: 0, stalled: false });
  const [hasRules, setHasRules] = useState(false);
  const [failures, setFailures] = useState([]);
  const aspect = 16 / 9;
  const live = state.status === "ready";
  const { boxRef, size } = useFrameBox({ ready: Boolean(entry), aspect });

  /* Петля и проигрыватель живут, пока выбрана запись манифеста; другая запись — всё заново, хозяин при этом держит `fallback` или прежний кадр. */
  useEffect(() => {
    if (!entry || !canvasRef.current) return undefined;
    let alive = true;
    setState({ status: "loading", done: 0, total: 0, stalled: false });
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
        const opening = burstLoop(recorded, mode);
        stage.setLoop(opening);
        player = createPlayer({ host: boxRef.current, loop: opening, size: plateSize, renderer: stage.plateRenderer, onState: (next) => alive && setState(next) });
        player.addLayer(stage.layer({ id: EFFECT_LAYER }));
        playerRef.current = player;
        if (import.meta.env?.DEV) window.__astralLoopPlayer = player;
        setOpened({ id: entry.id, loop: opening, error: "" });
        handlersRef.current.onPlayer?.(player, opening);
        player.ready.then(() => alive && handlersRef.current.autoplay !== false && player.play()).catch((error) => alive && setOpened({ id: entry.id, loop: null, error: String(error?.message || error) }));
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
      player?.dispose();
      stage.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- запись, размер плиты и общий контекст; остальное доходит до живой сцены отдельными эффектами
  }, [entry?.id, entry?.path, plateSize, share, createStage, createPlayer]);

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

  const again = useCallback(() => playerRef.current?.seek(0), []);

  if (!entry) return fallback;
  if (failed) return fallback;
  const waiting = !ready || !live;
  const viewOptions = choiceOptions(FRAME_VIEW_OPTIONS, loop.choices.views, tr);
  const distanceOptions = choiceOptions(FRAME_DISTANCE_OPTIONS, loop.choices.distances, tr);
  const synthetic = ready && opened.loop?.stand === "synthetic";
  const noExit = mode === "hit" && loop.view === "victim" && Boolean(zones) && playlist.includes(zone) && !placementLayers(zones[zone], "back").length;
  return (
    <div className={frameClass} ref={boxRef} data-fx-loop="" data-fx-view={loop.view || undefined} data-fx-distance={loop.distance || undefined}>
      <div className="fx-frame-box" style={{ width: size.width || undefined, height: size.height || undefined }}>
        <canvas ref={canvasRef} className="fx-frame-canvas" role="img" aria-label={tr("Выстрел поверх кадра игры: вспышка, след и попадание. Правила — из вашей игры.")} />
        {/* Экранные слои хозяина (килл-эффект, следы урона) — поверх кадра, в той же рамке. */}
        {children}
      </div>
      {waiting && plateSize !== "card" ? <FxSceneWait title="Загружаем живой кадр игры…" progress={{ known: state.total > 0, done: state.done, total: state.total }} /> : null}
      {controls ? (
        <>
          <StageBar label={tr("Параметры кадра")}>
            {barExtra}
            {mode === "hit" && onZone && (
              <SegmentedControl size="sm" label={tr("Куда попадает пуля")} options={ZONE_OPTIONS.map((item) => ({ ...item, label: tr(item.label) }))} value={zone} onChange={onZone} />
            )}
            {distanceOptions.length > 0 && onDistance && <SegmentedControl size="sm" label={tr("Расстояние до цели")} options={distanceOptions} value={loop.distance} onChange={onDistance} />}
            {viewOptions.length > 0 && onView && <SegmentedControl size="sm" label={tr("Ракурс кадра")} options={viewOptions} value={loop.view} onChange={onView} />}
            <Button variant="ghost" size="sm" icon={<ArrowCounterClockwise />} aria-label={tr("Повторить выстрел")} title={tr("Повторить выстрел")} onClick={again} />
          </StageBar>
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
      ) : null}
    </div>
  );
}

export default memo(FxLoopStage);
