/*
 * Кадр плитки «Деревья»: выбранное дерево из игры игрока, рой листьев и
 * гирлянда на нём. Модель читает главный процесс (`readTreeFrame`) — листва
 * вырезом по листу, теневая сетка не рисуется; рой — правила ядра игрока
 * (`leaf-swarm.js`), гирлянда — тем же расчётом, что соберёт модель для
 * игры (`garland-preview.js`). Без игры дерева в кадре нет — подпись это
 * говорит, нарисованного вместо него не ставим.
 *
 * Двигается, только пока на кадр смотрят (`watchFrameGate`); камера — общая
 * на всю мастерскую, она встаёт к кроне ближе пятнадцати метров.
 */

import { useEffect, useRef, useState } from "react";
import { ArrowCounterClockwise } from "../../../components/ui/icons.jsx";
import { readTreeFrame } from "../../../api.js";
import { watchFrameGate } from "../../../attention.js";
import { humanFailure } from "../../../utils/installFailure.js";
import Button from "../../../components/ui/Button.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import { StageBar, StageNote } from "../../../components/ui/StageOverlay.jsx";
import { StageStrip } from "../stage-loader/StageLoader.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { loadTreeLeafBase } from "./leaves/leaf-base.js";
import { attachLeafSwarm } from "./leaves/leaf-swarm.js";
import { createTreeScene } from "./tree-scene.js";

/* Час кадра: день и вечер; ночью листва тёмная, а листья роя не светятся. */
export const TREE_HOURS = Object.freeze([
  Object.freeze({ value: 13, label: "День" }),
  Object.freeze({ value: 20, label: "Вечер" }),
  Object.freeze({ value: 23, label: "Ночь" }),
]);

/* Что рой листьев говорит о себе: состояние `attachLeafSwarm`. */
const SWARM_NOTES = Object.freeze({
  loading: "Читаем листья и правила вашей GTA V…",
  empty: "Этому дереву сыпать нечем: листопад выключен или вид без листвы.",
  "no-game": "Подключите GTA V — листья берутся из её правил.",
  failed: "Листья не собрались.",
});

export default function TreesStage({
  tree,
  leaves,
  garlands = null,
  gameRoot = "",
  tool = "leaves",
  onCamera = null,
  /* Что гирлянда говорит о месте на дереве: `{ state, place?, lost? }` из `garland-preview.js`; `null` — гирлянды в кадре нет. */
  onGarlandStatus = null,
}) {
  const tr_ = useTr();
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const swarmRef = useRef(null);
  const garlandRef = useRef(null);
  const cameraRef = useRef(onCamera);
  cameraRef.current = onCamera;
  const garlandStatusRef = useRef(onGarlandStatus);
  garlandStatusRef.current = onGarlandStatus;
  const [failure, setFailure] = useState("");
  const [hour, setHour] = useState(13);
  const [frame, setFrame] = useState({
    state: gameRoot ? "loading" : "no-game",
    reason: "",
    drawable: null,
  });
  const [swarm, setSwarm] = useState({ state: "loading", message: "" });
  const leavesRef = useRef(leaves);
  leavesRef.current = leaves;
  const garlandsRef = useRef(garlands);
  garlandsRef.current = garlands;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let scene;
    try {
      scene = createTreeScene({
        canvas,
        onCamera: (mode, info) => cameraRef.current?.(mode, info),
      });
      setFailure("");
    } catch (error) {
      setFailure(humanFailure(error));
      return undefined;
    }
    sceneRef.current = scene;
    if (import.meta.env?.DEV) window.__astralTreeScene = scene;
    const measure = () => {
      const box = canvas.getBoundingClientRect();
      scene.resize(box.width, box.height, window.devicePixelRatio || 1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    measure();
    const stopGate = watchFrameGate(canvas, (open) => {
      if (open) scene.start();
      else scene.stop();
    });
    return () => {
      stopGate();
      observer.disconnect();
      swarmRef.current?.dispose();
      swarmRef.current = null;
      garlandRef.current?.dispose?.();
      garlandRef.current = null;
      scene.dispose();
      sceneRef.current = null;
      if (import.meta.env?.DEV && window.__astralTreeScene === scene)
        delete window.__astralTreeScene;
    };
  }, []);

  /* Свет таймцикла игрока — из той же базы, что и листы роя: чтение одно на всех (`loadTreeLeafBase`). */
  useEffect(() => {
    if (!gameRoot) return undefined;
    let live = true;
    Promise.resolve(loadTreeLeafBase(gameRoot))
      .then((next) => {
        if (live) sceneRef.current?.setLight(next?.light || null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [gameRoot]);

  /* Дерево: модель из игры, крона из описи. */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !tree) return undefined;
    let live = true;
    setFrame({
      state: gameRoot ? "loading" : "no-game",
      reason: "",
      drawable: null,
    });
    garlandRef.current?.dispose?.();
    garlandRef.current = null;
    if (!gameRoot) {
      scene.setTree(tree, null);
      return undefined;
    }
    Promise.resolve(readTreeFrame({ gameRoot, model: tree.model }))
      .then((reply) => {
        if (!live) return;
        if (reply?.status === "ready") {
          scene.setTree(tree, reply);
          setFrame({
            state: "ready",
            reason: "",
            drawable: reply.drawable || null,
          });
        } else {
          scene.setTree(tree, reply?.reason ? { reason: reply.reason } : null);
          setFrame({
            state: "unavailable",
            reason: reply?.reason || "",
            drawable: null,
          });
        }
      })
      .catch((error) => {
        if (!live) return;
        scene.setTree(tree, { reason: humanFailure(error) });
        setFrame({
          state: "unavailable",
          reason: humanFailure(error),
          drawable: null,
        });
      });
    return () => {
      live = false;
    };
  }, [tree, gameRoot]);

  /* Рой листьев на выбранном дереве: в кадре — то, что действует на него (общие ← группа ← модель). */
  useEffect(() => {
    const scene = sceneRef.current;
    swarmRef.current?.dispose();
    swarmRef.current = null;
    if (!scene || !tree) return undefined;
    setSwarm({ state: "loading", message: "" });
    swarmRef.current = attachLeafSwarm(scene, {
      leaves: leavesRef.current,
      tree: { ...tree },
      gameRoot,
      onStatus: (status) =>
        setSwarm({ state: status.state, message: status.message || "" }),
    });
    return () => {
      swarmRef.current?.dispose();
      swarmRef.current = null;
    };
  }, [tree, gameRoot]);

  useEffect(() => {
    swarmRef.current?.update(leaves);
  }, [leaves]);

  /* Гирлянда — модуль соседней работы: подключается, только если он есть в сборке. */
  useEffect(() => {
    const scene = sceneRef.current;
    garlandRef.current?.dispose?.();
    garlandRef.current = null;
    /* Гирлянды в кадре нет — и сказать о месте нечего. */
    garlandStatusRef.current?.(null);
    if (!scene || !tree || !frame.drawable || !garlandsRef.current)
      return undefined;
    let live = true;
    import("./garlands/garland-preview.js")
      .then(({ attachGarland }) => {
        if (!live) return;
        garlandRef.current = attachGarland(scene, {
          garlands: garlandsRef.current,
          tree: { ...tree },
          drawable: frame.drawable,
          onStatus: (status) => {
            if (live) garlandStatusRef.current?.(status);
          },
        });
      })
      .catch(() => {});
    return () => {
      live = false;
      garlandRef.current?.dispose?.();
      garlandRef.current = null;
    };
  }, [tree, frame.drawable]);

  useEffect(() => {
    garlandRef.current?.update?.(garlands);
  }, [garlands]);

  useEffect(() => {
    sceneRef.current?.setHour(hour);
  }, [hour]);

  const notes = [];
  if (frame.state === "no-game")
    notes.push(tr_("Подключите GTA V — дерево берётся из вашей игры."));
  else if (frame.state === "unavailable")
    /* Причина бывает пустой: пустой кадр без слов не оставляем. */
    notes.push(
      tr_(frame.reason || "Дерево из вашей игры не прочиталось — кадр пуст."),
    );
  if (tool === "leaves" && frame.state === "ready" && SWARM_NOTES[swarm.state])
    notes.push(tr_(SWARM_NOTES[swarm.state]));

  return (
    <div className="fx-stage trees-stage">
      <div className="trees-frame">
        {failure ? (
          <p className="trees-frame-failure">
            {tr_("Предпросмотр деревьев недоступен:")} {failure}
          </p>
        ) : (
          <canvas
            ref={canvasRef}
            tabIndex={0}
            aria-label={tr_(
              "Предпросмотр: дерево из игры, листопад и гирлянда. Стрелки — повернуть, плюс и минус — приблизить, правая кнопка — полёт.",
            )}
          />
        )}
        {!failure && frame.state === "loading" && <StageStrip />}
      </div>
      <StageBar className="trees-stage-bar">
        <SegmentedControl
          size="sm"
          label={tr_("Время суток")}
          value={hour}
          onChange={setHour}
          options={TREE_HOURS.map((item) => ({
            value: item.value,
            label: tr(item.label),
          }))}
        />
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowCounterClockwise />}
          aria-label={tr_("Вид по умолчанию")}
          title={tr_("Вид по умолчанию (двойной щелчок по кадру)")}
          onClick={() => sceneRef.current?.resetView()}
        />
      </StageBar>
      <StageNote>{notes.join(" ")}</StageNote>
    </div>
  );
}
