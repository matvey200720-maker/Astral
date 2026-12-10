/*
 * Кадр раздела «Проблесковые маячки»: полицейская машина из игры игрока, на
 * ней мигают маячки по записи игры с настройками работы. Работа применяется к
 * кадру сразу — той же функцией, что значения для игры (`applyVehicleSirens`).
 * Спокойный режим окна открывает кадр на паузе: вспышки не мигают сами.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  applyVehicleSirens,
  normalizeVehicleSirens,
  vehicleSirenGroup,
} from "@modovik/ptfx-studio/vehicle-sirens.js";
import {
  ArrowCounterClockwise,
  Pause,
  Play,
} from "../../../../components/ui/icons.jsx";
import { watchFrameGate } from "../../../../attention.js";
import { motionEnabled } from "../../../../motion-preference.js";
import { humanFailure } from "../../../../utils/installFailure.js";
import Button from "../../../../components/ui/Button.jsx";
import {
  StageBar,
  StageNote,
} from "../../../../components/ui/StageOverlay.jsx";
import { StageStrip } from "../../stage-loader/StageLoader.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import { createVehicleSirensScene } from "./siren-scene.js";

export default function VehicleSirensStage({
  settings,
  data = null,
  pending = false,
  onCamera = null,
}) {
  useTr();
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(onCamera);
  const [failure, setFailure] = useState("");
  const [carFailure, setCarFailure] = useState("");
  const [carShown, setCarShown] = useState(false);
  const [paused, setPaused] = useState(() => !motionEnabled());
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  cameraRef.current = onCamera;
  const stock = data?.entry || null;
  const entry = useMemo(
    () => (stock ? applyVehicleSirens(stock, settings) : null),
    [stock, settings],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let scene;
    try {
      scene = createVehicleSirensScene({
        canvas,
        paused: pausedRef.current,
        onStatus: (status) => {
          setCarShown(status.car);
          setCarFailure(status.failure || "");
        },
        onCamera: (cameraMode, info) => cameraRef.current?.(cameraMode, info),
      });
      setFailure("");
    } catch (error) {
      setFailure(humanFailure(error));
      return undefined;
    }
    sceneRef.current = scene;
    /* Стенд разработки видит сцену: огни, стёкла, что не собралось. */
    if (import.meta.env?.DEV) window.__astralVehicleSirensScene = scene;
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
      scene.dispose();
      sceneRef.current = null;
      if (import.meta.env?.DEV && window.__astralVehicleSirensScene === scene)
        delete window.__astralVehicleSirensScene;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setCar(data?.status === "ready" ? data : null);
  }, [data]);

  useEffect(() => {
    sceneRef.current?.setEntry(entry);
  }, [entry]);

  useEffect(() => {
    sceneRef.current?.setPaused(paused);
  }, [paused]);

  /* Группа машины кадра выключена в «На каких машинах» — в кадре маячки игры, и это сказано словами. */
  const groupOff = stock
    ? !normalizeVehicleSirens(settings)[vehicleSirenGroup(stock) || "police"]
    : false;
  return (
    <div className="fx-stage wheel-smoke-stage vehicle-sirens-stage">
      <div className="wheel-smoke-frame">
        {failure ? (
          <p className="wheel-smoke-frame-failure">
            {tr("Предпросмотр маячков недоступен:")} {failure}
          </p>
        ) : (
          <canvas
            ref={canvasRef}
            tabIndex={0}
            aria-label={tr(
              "Предпросмотр: полицейская машина с проблесковыми маячками. Стрелки — повернуть, плюс и минус — приблизить, правая кнопка — полёт.",
            )}
          />
        )}
        {!failure && !carShown && pending && <StageStrip />}
      </div>
      <StageBar className="wheel-smoke-stage-bar">
        <Button
          size="sm"
          variant="ghost"
          icon={paused ? <Play /> : <Pause />}
          aria-pressed={paused}
          title={paused ? tr("Маячки мигают") : tr("Остановить вспышки")}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? tr("Мигать") : tr("Пауза")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowCounterClockwise />}
          aria-label={tr("Вид по умолчанию")}
          title={tr("Вид по умолчанию (двойной щелчок по кадру)")}
          onClick={() => sceneRef.current?.resetView()}
        />
      </StageBar>
      <StageNote>
        {carFailure
          ? `${tr("Машина с маячками не разобралась:")} ${carFailure}`
          : ""}
      </StageNote>
      <StageNote>
        {groupOff
          ? tr("Полиция выключена в «На каких машинах» — в кадре маячки игры.")
          : ""}
      </StageNote>
    </div>
  );
}
