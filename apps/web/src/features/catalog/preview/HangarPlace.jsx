import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KeyHints from "../../../components/ui/KeyHints.jsx";
import useEditorRoom from "../../../components/ui/useEditorRoom.js";
import { tr, useTr } from "../../../locales/ui.js";
import ModelStage from "../../workshop/model-stage/ModelStage.jsx";
import { cameraGuide } from "../../workshop/model-stage/stage-camera.js";
import { MOD_SCENE_FRAMES } from "../part-covers/scene-cover-shots.js";
import { usePlaceHangar } from "./place-preview.js";
import { placeRefusalText, sheetsRefusalText, useShotReport } from "./place-words.js";

/*
 * Предпросмотр ангара автора (WP5, P2, 28.11.2026): модели автора на местах штатного ангара и вещи ангара из игры игрока — тот же кадр, что снимает печь обложек (`MOD_SCENE_FRAMES["hangar-inside"]`,
 * глаз внутри ангара, стены держат сами), только живой: мышь осматривается, правая кнопка мыши (или W A S D над кадром) — полёт. В игру ничего не пишется.
 *
 * Сцену собирает Astral Desktop (`place-preview-hangar.js`: те же шаги и функции, что у печи); окно получает её Blob-адресом и листы автора источником (`place-preview.js: usePlaceHangar`), листы
 * игры кадр читает сам. Загрузка и отказы — как у штатных сцен (`PlacesView.jsx`): пока сцены нет, окно держит фото части; не будет (нет игры, на местах ангара нет моделей автора, не хватает
 * листов) — `onFail(слова)`, фото остаётся, ничего нарисованного вместо ангара нет; «готов» — когда кадр отчитался и все его листы на месте. Подписей-оговорок на кадре нет.
 */

/* Облик листов кадра ангара: как у `modSceneShot` печи (`shooter-service.js`) — цвет листа берётся как есть. */
const hangarLook = (_index, info) => ({ colour: info.colour });

export default function HangarPlace({ data, onReady = null, onFail = null, registerEscape = null }) {
  useTr();
  useEditorRoom();
  const place = usePlaceHangar(data.part);
  const url = place.status === "ready" ? place.hangar.url : "";
  const [frame, setFrame] = useState(null);
  useEffect(() => {
    setFrame(null);
    if (!url) return undefined;
    let live = true;
    /* Рамка — функция сцены: глаз внутри ангара считается по границам модели (`hangarInsideFrame`). */
    MOD_SCENE_FRAMES["hangar-inside"]({ view: null }).then(
      (made) => {
        if (live) setFrame(() => made);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [url]);
  const shot = useMemo(() => (url && frame ? { url, look: hangarLook, frame } : null), [url, frame]);
  const { answered, onMissingSheets } = useShotReport(shot);

  const stageRef = useRef(null);
  const [mode, setMode] = useState("orbit");
  const onCamera = useCallback((next) => setMode(next), []);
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

  const failure = place.status === "refused" ? placeRefusalText(place) : answered?.verdict ? sheetsRefusalText(answered.verdict) : "";
  const cleared = Boolean(shot) && Boolean(answered) && !answered.verdict;
  useEffect(() => {
    if (failure) onFail?.(failure);
    else if (cleared) onReady?.();
    // Окну говорим один раз на смену состояния: слова причины от него же и зависят.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleared, failure]);

  if (!shot || failure) return null;
  const items = [
    ...cameraGuide(mode, { fly: true }),
    mode === "fly" ? { keys: "Esc", text: tr("выйти из полёта") } : { keys: "Esc", text: tr("закрыть") },
  ];
  return (
    <div className="pv-places">
      <div className="fx-stage recolor-stage is-studio" data-backdrop="daylight">
        <ModelStage
          loadKit="building"
          ref={stageRef}
          scene={shot.url}
          look={shot.look}
          frame={shot.frame}
          frameKey={`hangar:${shot.url}`}
          onCamera={onCamera}
          onMissingSheets={onMissingSheets}
          label={tr("Ангар автора: мышь — оглядеться, правая кнопка или W A S D — полёт")}
        />
      </div>
      <KeyHints items={items} />
    </div>
  );
}
