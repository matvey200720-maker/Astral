import { useEffect, useRef, useState } from "react";
import {
  STAGE_IDLE,
  startStageLoop,
} from "../../../components/desktop/workshop/stage-loop.js";
import { useStageBusy } from "../../../components/ui/stage-busy.js";
import { markWheel } from "../../../components/ui/wheel-mark.js";
import { tr, useTr } from "../../../locales/ui.js";
import { createNpcScene } from "./npc-scene.js";
import { npcReadFailureText } from "./npc-read-text.js";

/*
 * Кадр редактора «NPC» (13.12.2026): тело педа из файлов игры игрока, с перекраской и прозрачностью, как они лягут в игру. Мышь:
 * левая кнопка — поворот, колесо — приближение, двойной щелчок — вернуть вид.
 *
 * Без Astral Desktop и без игры файлов Rockstar в окне нет (в поставку их не кладут): вместо модели стоит честная строка, образец
 * не рисуется. Откуда кадр — в подсказке к нему: это наш предпросмотр по файлам вашей игры, а не снимок игры.
 */

const MAX_STAGE_WIDTH = 3840;
const MAX_STAGE_HEIGHT = 2160;
/* Анимация идёт тридцать кадров в секунду: стоячим анимациям игры больше не нужно, а окно не нагружается. */
const ANIMATION_FPS = 30;

export default function NpcStage({ look, model, track = null, onReady }) {
  useTr();
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const viewRef = useRef(null);
  const loopRef = useRef(null);
  const sizeRef = useRef(null);
  const sceneRef = useRef(null);
  const [unavailable, setUnavailable] = useState(false);
  const [shown, setShown] = useState(null);
  const ready = model.status === "ready" && model.model;
  const sceneWanted = model.status === "ready" || model.status === "loading";
  /* Что в кадре: пед и донор, чтобы перекраска не легла на прежнее тело. */
  const shownKey = `${model.id}|${model.donor}`;
  /* Кадр грузит тело: оболочка приглушает колонку правок, а съёмщик обложек не снимает пустой кадр (`frame-ready.js`). */
  useStageBusy(
    model.status === "loading" || (ready && shown !== shownKey && !unavailable),
  );

  useEffect(() => {
    if (!sceneWanted) return undefined;
    const scene = createNpcScene({
      onChange: () => loopRef.current?.invalidate(),
    });
    sceneRef.current = scene;
    setUnavailable(!scene);
    return () => {
      sceneRef.current = null;
      setShown(null);
      scene?.dispose();
    };
  }, [sceneWanted]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!ready || !scene) return undefined;
    let cancelled = false;
    setShown(null);
    scene
      .load(model.model.glb, { id: model.id, bounds: model.model.bounds })
      .then(() => {
        if (cancelled) return;
        setShown(shownKey);
        onReady?.(model.model);
        loopRef.current?.invalidate();
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, shownKey, model.model]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Анимация: дорожка встаёт на скелет педа, и пед в кадре начинает её играть. Пока дорожки нет или скелета у педа нет — стойка привязки. */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || shown !== shownKey) return;
    scene.setTrack(track);
    loopRef.current?.invalidate();
  }, [track, shown, shownKey]);

  /* Перекраска и прозрачность следуют за обликом. */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || shown !== shownKey) return undefined;
    const timer = window.setTimeout(() => {
      scene.paint(look.colour);
      scene.fade(look.opacity);
      loopRef.current?.invalidate();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [look.colour, look.opacity, shown, shownKey]);

  useEffect(() => {
    const element = viewRef.current;
    const canvas = canvasRef.current;
    if (!sceneWanted || !element || !canvas) return undefined;
    const measure = () => {
      const width = Math.floor(element.clientWidth);
      const height = Math.floor(element.clientHeight);
      sizeRef.current =
        width > 40 && height > 40
          ? [
              Math.min(MAX_STAGE_WIDTH, width - (width % 2)),
              Math.min(MAX_STAGE_HEIGHT, height),
            ]
          : null;
      loopRef.current?.invalidate();
    };
    measure();
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    const loop = startStageLoop({
      element,
      maxFps: ANIMATION_FPS,
      frame(now) {
        const size = sizeRef.current;
        const scene = sceneRef.current;
        if (!size || !scene || !scene.hasBody()) return STAGE_IDLE;
        scene.advance(now);
        scene.render(canvas, size);
        /* Пока анимация идёт, кадр просит следующий; стоячий пед кадров не просит. */
        return scene.animating() ? 0 : STAGE_IDLE;
      },
    });
    loopRef.current = loop;
    return () => {
      observer?.disconnect();
      loop.stop();
      loopRef.current = null;
    };
  }, [sceneWanted, unavailable]);

  /* Мышь: поворот и приближение. Колесо слушается напрямую, чтобы отменять прокрутку страницы. */
  useEffect(() => {
    const element = wrapRef.current;
    if (!sceneWanted || !element) return undefined;
    const drag = { id: null, x: 0, y: 0 };
    const down = (event) => {
      if (event.button !== 0) return;
      drag.id = event.pointerId;
      drag.x = event.clientX;
      drag.y = event.clientY;
      element.setPointerCapture?.(event.pointerId);
    };
    const move = (event) => {
      if (drag.id !== event.pointerId) return;
      sceneRef.current?.orbit(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX;
      drag.y = event.clientY;
      loopRef.current?.invalidate();
    };
    const up = (event) => {
      if (drag.id === event.pointerId) drag.id = null;
    };
    const wheel = (event) => {
      event.preventDefault();
      sceneRef.current?.zoom(event.deltaY > 0 ? 1.1 : 0.9);
      loopRef.current?.invalidate();
    };
    const reset = () => {
      sceneRef.current?.reset();
      loopRef.current?.invalidate();
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    element.addEventListener("wheel", wheel, { passive: false });
    const unmarkWheel = markWheel(element);
    element.addEventListener("dblclick", reset);
    return () => {
      unmarkWheel();
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("dblclick", reset);
    };
  }, [sceneWanted]);

  return (
    <div
      className="npc-stage"
      ref={wrapRef}
      data-state={model.status}
      data-ready={shown === shownKey ? "" : undefined}
      title={tr(
        "Предпросмотр Astral по файлам вашей игры: модель и текстуры из GTA V, цвет и прозрачность наложены так, как лягут в игру",
      )}
    >
      {sceneWanted && !unavailable && (
        <div className="npc-view" ref={viewRef}>
          <canvas
            ref={canvasRef}
            className="npc-canvas"
            aria-label={tr("Модель NPC из вашей игры")}
          />
        </div>
      )}
      {model.status === "staged" && (
        <p className="npc-stage-note" role="status">
          {tr("Предпросмотр NPC появится, когда Astral найдёт вашу GTA V")}
        </p>
      )}
      {model.status === "loading" && (
        <p className="npc-stage-note" role="status">
          <i aria-hidden="true" />
          {tr("Читаю NPC из ваших файлов игры…")}
        </p>
      )}
      {model.status === "error" && (
        <p className="npc-stage-note is-error" role="alert">
          {tr("NPC не прочитался")}
          <small>{npcReadFailureText({ code: model.reason })}</small>
        </p>
      )}
      {sceneWanted && unavailable && (
        <p className="npc-stage-note is-error" role="alert">
          {tr("Кадр недоступен: рендерер окна занят другим редактором")}
        </p>
      )}
    </div>
  );
}
