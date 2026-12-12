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
/* Правка, пока эффект не идёт, перематывает петлю на столько мс до падения: новый вид виден почти сразу, а не через остаток круга и 1,2 с «стоит» (замер 11.12: до 2,4 с). */
export const KILL_REPLAY_LEAD_MS = 400;
/* В редакторе круг идёт по длине эффекта автора (слово владельца 12.12): встал, выстрел, эффект на всю длину — и сразу заново. Запас — дать телу
   упасть, пол — чтобы при совсем коротком эффекте кадр не мигал. Карточки и предпросмотр идут окном петли, как раньше. */
export const KILL_EDITOR_TAIL_MS = 200;
export const KILL_EDITOR_MIN_MS = 600;

/** Миг падения в петле, мс от начала показа: кадр `death.frame`; нет кадра — `death.tMs`, иначе начало. */
const deathTimeOf = (loop) => loop?.frames?.[loop?.death?.frame]?.tMs ?? loop?.death?.tMs ?? 0;

/**
 * @param {object} props
 * @param {object|null} [props.playhead] — шкала редактора (`createPlayhead`): положение внутри килла, мс после падения
 * @param {number} [props.restart] — номер нажатия «Повтор»/«Килл» редактора: сменился — петля встаёт к мигу перед падением и эффект идёт заново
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
function FxKillLoopStage({ project, loop, playhead = null, playback = "loop", restart = 0, bypass = false, markerSequence = null, endMs = null, size = "full", controls = true, frameClass = undefined, share = false, onWeapon = null, onView = null, onDistance = null, onStatus = null, fallback = null, source = null, createStage, createPlayer }) {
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
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const [bound, setBound] = useState({ player: null, loop: null });
  const boundRef = useRef(bound);
  boundRef.current = bound;
  const onPlayer = useCallback((player, opened) => setBound({ player, loop: opened }), []);
  /* Эффект «после конца», петля за 0,4 с до падения: падение запустит его с нуля. */
  const rewind = useCallback(() => {
    const { player, loop: opened } = boundRef.current;
    if (!player) return;
    cancelAnimationFrame(frame.current);
    head.set(KILL_AFTER_MS);
    player.seek(Math.max(0, deathTimeOf(opened) - KILL_REPLAY_LEAD_MS));
  }, [head]);
  /* Вела ли шкала до этого: вернулись «по кругу» (после «один раз», перемотки или паузы) — эффект идёт заново, а не с места остановки. */
  const wasLead = useRef(false);
  useEffect(() => {
    const { player, loop: opened } = bound;
    if (!player) return undefined;
    let alive = true;
    let unsubscribe = () => {};
    player.ready.then(
      () => {
        if (!alive) return;
        if (!lead) {
          if (wasLead.current) rewind();
          wasLead.current = false;
          player.play();
          return;
        }
        wasLead.current = true;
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
  }, [bound, lead, playhead, rewind]);
  const shown = lead ? playhead : head;

  /* «Повтор» и «Килл» редактора: заново с начала, даже если петля и так идёт по кругу. */
  const seenRestart = useRef(restart);
  useEffect(() => {
    if (seenRestart.current === restart) return;
    seenRestart.current = restart;
    if (!leadRef.current) rewind();
  }, [restart, rewind]);

  /* Правка (готовый эффект, ползунок, «как было») при остановленном эффекте: петля идёт сама, и новый вид ждал бы следующего падения. Перематываем к
     мигу чуть до него — запись та же, пропущен только кусок «стоит»; пока эффект играет, ничего не трогаем: новый вид ложится прямо на него. */
  const signature = useMemo(() => JSON.stringify([project, bypass]), [project, bypass]);
  const seenSignature = useRef(signature);
  useEffect(() => {
    if (seenSignature.current === signature) return;
    seenSignature.current = signature;
    const { player, loop: opened } = bound;
    if (!player || leadRef.current || head.get() < KILL_AFTER_MS) return;
    const deathMs = deathTimeOf(opened);
    const at = Number(player.frame?.tMs);
    if (Number.isFinite(at) && at >= deathMs - KILL_REPLAY_LEAD_MS && at < deathMs) return;
    player.seek(Math.max(0, deathMs - KILL_REPLAY_LEAD_MS));
  }, [signature, bound, head]);

  /* Длина килла автора — вспышка или знак, что дольше (как шкала редактора): по ней окно петли после падения. */
  const effectMs = Math.max(killEffectEnvelope(project).duration, project?.marker?.enabled ? Number(project.marker.duration) || 0 : 0);
  /* Без явного endMs эффект играет не меньше своей длины (до 5 с), а не обрезается на 4 с. */
  const shownEndMs = endMs ?? (playhead ? Math.max(effectMs, KILL_EDITOR_MIN_MS) + KILL_EDITOR_TAIL_MS : Math.max(KILL_LOOP_MS, effectMs));
  /* Падение в петле: часы эффекта с нуля; закончились — «после конца». Пока шкала ведёт, падения петли эффект не запускают. */
  const onDeath = useCallback(() => {
    if (leadRef.current) return;
    cancelAnimationFrame(frame.current);
    const started = performance.now();
    const step = () => {
      const ms = performance.now() - started;
      if (ms >= shownEndMs) {
        head.set(KILL_AFTER_MS);
        if (playheadRef.current) rewind();
        return;
      }
      head.set(ms);
      frame.current = requestAnimationFrame(step);
    };
    step();
  }, [head, shownEndMs, rewind]);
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
