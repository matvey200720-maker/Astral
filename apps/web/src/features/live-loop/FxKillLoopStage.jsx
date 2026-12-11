/*
 * Килл-эффект автора на живой петле (`docs/fx-loops.md`, режим `kill`): запись из игры идёт сама, в миг, когда в петле игрок падает (`death.frame`), экранный эффект автора
 * включается с нуля и играет по часам, а потом гаснет до следующего круга. Тот же проход рисует эффект, что у кадра серии (`FxKillFrameStage`): снимок холста плиты кладётся под
 * размытие, свечение и кайму (`scene-source.js`), поэтому экспозиция и размытие ложатся на настоящую улицу.
 *
 * Время ведёт петля, а не шкала редактора: шкала правки (перемотка, «один раз / по кругу») на петле не работает, это сказано хозяину в `onStatus.loop`. Петли нет или она не
 * открылась — хозяин держит `fallback` (кадр серии v1 или прежнюю сцену).
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import KillEffectStage from "../../components/desktop/workshop/KillEffectStage.jsx";
import { createPlayhead } from "../../components/desktop/workshop/KillEffectPlayback.jsx";
import { prefetchPtfxBase, usePtfxBase } from "../../components/desktop/workshop/ptfx/ptfx-base-store.js";
import { tr, useTr } from "../../locales/ui.js";
import { createSceneSource } from "../workshop/combat-stage/scene-source.js";
import FxLoopStage from "./FxLoopStage.jsx";
import { KILL_EFFECT_MS, killAfterMs } from "./loop-burst.js";
import { killEffectEnvelope } from "@modovik/kill-effects";

/* Сколько играет эффект после падения, мс, и положение «после конца»: вспышка догорела, экран чистый. */
export const KILL_LOOP_MS = KILL_EFFECT_MS;
export const KILL_AFTER_MS = 600000;

/** Миг падения в петле, мс от начала показа: кадр `death.frame`; нет кадра — `death.tMs`, иначе начало. */
const deathTimeOf = (loop) => loop?.frames?.[loop?.death?.frame]?.tMs ?? loop?.death?.tMs ?? 0;

/**
 * @param {object} props
 * @param {object|null} [props.playhead] — шкала редактора (`createPlayhead`): положение внутри килла, мс после падения
 * @param {"once"|"loop"|"paused"} [props.playback] — режим шкалы: `loop` — петля идёт сама, эффект с каждого падения; иначе (при заданной шкале) ведёт шкала
 * @param {object} props.project — проект килл-эффекта
 * @param {object} props.loop — `useFxLoop({ mode: "kill" })`
 * @param {boolean} [props.bypass] — «как было»: экран без эффекта
 * @param {object|null} [props.markerSequence] — кадры знака на килле
 * @param {number} [props.endMs] — сколько играет эффект после падения; без него — длина эффекта автора, не меньше `KILL_LOOP_MS`
 * @param {"card"|"full"} [props.size]
 * @param {boolean} [props.controls]
 * @param {string} [props.frameClass] — классы рамки кадра (редактор даёт рамку прежнего кадра)
 * @param {(status: object) => void} [props.onStatus]
 * @param {*} [props.fallback]
 * @param {object} [props.source] — источник петель (тесты подставляют свой)
 */
function FxKillLoopStage({ project, loop, playhead = null, playback = "loop", bypass = false, markerSequence = null, endMs = null, size = "full", controls = true, frameClass = undefined, share = false, onWeapon = null, onView = null, onDistance = null, onStatus = null, fallback = null, source = null, createStage, createPlayer }) {
  useTr();
  /* База эффектов игры игрока: вспышка и пуля выстрела собираются из её правил. */
  const ptfx = usePtfxBase();
  useEffect(() => {
    prefetchPtfxBase();
  }, []);
  const capture = useMemo(() => createSceneSource(), []);
  useEffect(() => () => capture.dispose(), [capture]);
  const head = useMemo(() => createPlayhead(KILL_AFTER_MS), []);
  const frame = useRef(0);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  /* Шкала редактора ведёт, когда не «по кругу» (перемотка, пауза, «один раз»): петля на паузе стоит на миге падения + положение шкалы, эффект рисуется на положении шкалы. */
  const lead = Boolean(playhead) && playback !== "loop";
  const leadRef = useRef(lead);
  leadRef.current = lead;
  const [bound, setBound] = useState({ player: null, loop: null });
  const onPlayer = useCallback((player, opened) => setBound({ player, loop: opened }), []);
  useEffect(() => {
    const { player, loop: opened } = bound;
    if (!player) return undefined;
    let alive = true;
    let unsubscribe = () => {};
    player.ready.then(
      () => {
        if (!alive) return;
        if (!lead) {
          player.play();
          return;
        }
        player.pause();
        const deathMs = deathTimeOf(opened);
        const go = (ms) => player.seek(deathMs + Math.max(0, Number(ms) || 0));
        go(playhead.get());
        unsubscribe = playhead.subscribe(go);
      },
      () => {},
    );
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [bound, lead, playhead]);
  const shown = lead ? playhead : head;

  /* Длина килла автора — вспышка или знак, что дольше (как шкала редактора): по ней окно петли после падения. */
  const effectMs = Math.max(killEffectEnvelope(project).duration, project?.marker?.enabled ? Number(project.marker.duration) || 0 : 0);
  /* Без явного endMs эффект играет не меньше своей длины (до 5 с), а не обрезается на 4 с. */
  const shownEndMs = endMs ?? Math.max(KILL_LOOP_MS, effectMs);
  /* Падение в петле: часы эффекта с нуля; закончились — «после конца». Пока шкала ведёт, падения петли эффект не запускают. */
  const onDeath = useCallback(() => {
    if (leadRef.current) return;
    cancelAnimationFrame(frame.current);
    const started = performance.now();
    const step = () => {
      const ms = performance.now() - started;
      if (ms >= shownEndMs) {
        head.set(KILL_AFTER_MS);
        return;
      }
      head.set(ms);
      frame.current = requestAnimationFrame(step);
    };
    step();
  }, [head, shownEndMs]);
  const onDraw = useCallback((glCanvas) => capture.capture(glCanvas), [capture]);

  return (
    <FxLoopStage
      mode="kill"
      loop={loop}
      base={ptfx.base}
      size={size}
      share={share}
      controls={controls}
      /* Редактор килл-эффекта даёт рамку прежнего кадра (`.fx-range` растягивает только каркас `.effects-studio`); карточка и предпросмотр — общую. */
      frameClass={frameClass}
      onWeapon={onWeapon}
      onView={onView}
      onDistance={onDistance}
      onDeath={onDeath}
      onDraw={onDraw}
      /* Окно вокруг падения — только без шкалы редактора (карточка, каталог): в редакторе автор удлиняет эффект, и шкала ушла бы за окно. */
      killAfterMs={playhead ? undefined : killAfterMs(effectMs)}
      onPlayer={onPlayer}
      autoplay={!lead}
      onStatus={onStatus}
      fallback={fallback}
      source={source}
      createStage={createStage}
      createPlayer={createPlayer}
    >
      <KillEffectStage project={project} playhead={shown} bypass={bypass} markerSequence={markerSequence} scene={capture} label={tr("Предпросмотр килл-эффекта на кадре игры")} className="kill-frame-effect" />
    </FxLoopStage>
  );
}

export default memo(FxKillLoopStage);
