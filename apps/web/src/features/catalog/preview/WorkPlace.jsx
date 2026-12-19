import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KeyHints from "../../../components/ui/KeyHints.jsx";
import useEditorRoom from "../../../components/ui/useEditorRoom.js";
import { tr, useTr } from "../../../locales/ui.js";
import ModelStage from "../../workshop/model-stage/ModelStage.jsx";
import { cameraGuide } from "../../workshop/model-stage/stage-camera.js";
import { PLACE_LOAD_KITS } from "./place-kind.js";
import { usePlaceShot } from "./place-preview.js";
import {
  placeRefusalText,
  sheetsRefusalText,
  useShotReport,
} from "./place-words.js";
import { sceneOfSlide, useVegetationWork } from "./work-place.js";

/*
 * Живой вид работы растительности в карточке каталога (18.12.2026, «как с банкоматами»): штатная сцена мастерской — земля, дуб или куст — с цветами работы, та же, что печь сняла кадром
 * (`work-place.js`). Мышь вращает, колесо приближает, правая кнопка (или W A S D над кадром) — полёт; камера та же, что в мастерской (`ModelStage`). Кадр ведёт себя как место
 * (`PlacesView`): пока сцена строится и листы игры читаются — фото кадра и загрузчик окна; листы на месте — `onReady`, окно проявляет кадр; листов нет — `onFail(слова)`, фото остаётся.
 * Один контекст WebGL — у окна; уход со слайда снимает вид, кадр отпускает свои листы (`usePlaceShot`: `release`).
 */
export default function WorkPlace({
  data,
  poster = "",
  onReady = null,
  onFail = null,
  registerEscape = null,
}) {
  useTr();
  useEditorRoom();
  const work = useVegetationWork(data.part);
  const project = work.work?.project || null;
  const scene =
    work.status === "ready"
      ? sceneOfSlide(data.part, poster, work.work.scenes)
      : "";
  /* Одна ссылка на заявку кадру, пока работа та же: новая ссылка — новый кадр. */
  const request = useMemo(() => (project ? { project } : undefined), [project]);
  const built = usePlaceShot(scene, {}, request);
  const stageRef = useRef(null);
  const [mode, setMode] = useState("orbit");
  const onCamera = useCallback((next) => setMode(next), []);
  const { shot } = built;
  const { answered, onMissingSheets } = useShotReport(shot);

  useEffect(
    () =>
      registerEscape?.(() => {
        const stage = stageRef.current;
        if (stage?.mode !== "fly") return false;
        stage.toggleFly();
        return true;
      }),
    [registerEscape],
  );

  const failure =
    work.status === "refused"
      ? placeRefusalText(work)
      : built.status === "failed"
        ? placeRefusalText({ reason: "failed", detail: "" })
        : answered?.verdict
          ? sheetsRefusalText(answered.verdict)
          : "";
  const cleared =
    built.status === "ready" && Boolean(answered) && !answered.verdict;
  useEffect(() => {
    if (failure) onFail?.(failure);
    else if (cleared) onReady?.();
    // Окну говорим один раз на смену состояния.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleared, failure]);

  if (!shot || failure) return null;
  const items = [
    ...cameraGuide(mode, { fly: true }),
    mode === "fly"
      ? { keys: "Esc", text: tr("выйти из полёта") }
      : { keys: "Esc", text: tr("закрыть") },
  ];
  return (
    <div className="pv-places">
      {/* Тёмная студия, как у печи кадров работы и у ряда банкоматов: фото кадра и живая сцена на одном фоне, смена без рывка. */}
      <div className="fx-stage recolor-stage is-studio">
        <ModelStage
          loadKit={PLACE_LOAD_KITS[shot.scene] || "nature"}
          ref={stageRef}
          scene={shot.url}
          look={shot.look}
          frame={shot.frame}
          frameKey={`work:${shot.scene}:${shot.url}`}
          objects={shot.objects}
          onCamera={onCamera}
          onMissingSheets={onMissingSheets}
          label={tr(
            "Работа мастерской в сцене игры: мышь — вращение, колесо — приближение, правая кнопка — полёт",
          )}
        />
      </div>
      <KeyHints items={items} />
    </div>
  );
}
