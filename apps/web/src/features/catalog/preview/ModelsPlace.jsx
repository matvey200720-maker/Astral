import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KeyHints from "../../../components/ui/KeyHints.jsx";
import useEditorRoom from "../../../components/ui/useEditorRoom.js";
import { tr, useTr } from "../../../locales/ui.js";
import ModelStage from "../../workshop/model-stage/ModelStage.jsx";
import { cameraGuide } from "../../workshop/model-stage/stage-camera.js";
import { MOD_SCENE_FRAMES } from "../part-covers/scene-cover-shots.js";
import HallPlace from "./HallPlace.jsx";
import { usePlaceModels } from "./place-preview.js";
import { placeRefusalText, sheetsRefusalText, useShotReport } from "./place-words.js";

/*
 * Место из моделей автора (WP5, P3, 28.11.2026): маппинг, мегамолл, растительность со своими моделями и картами — та сцена и тот кадр, что снимает печь обложек (`MOD_SCENE_FRAMES.models`
 * или `.sky`, взгляд — `head.view` плана), только живой: мышь осматривается, правая кнопка мыши (или W A S D над кадром) — полёт. В игру ничего не пишется.
 *
 * Сцену собирает Astral Desktop (`place-preview-models.js`: шаги печи `buildModelPlace`); окно получает её Blob-адресом, листы — источником (`place-preview.js: usePlaceModels`). Сюда попадает часть, у которой
 * штатная сцена не сошлась (`StatPlaces`). Загрузка и отказы — как у ангара: пока сцены нет, окно держит фото части; не будет (нет игры, закрытая оболочка — её зал строится как интерьер, позже;
 * серые модели, слишком большая сцена, не хватает листов) — `onFail(слова)`, фото остаётся; «готов» — когда кадр отчитался и все его листы на месте. Подписей-оговорок на кадре нет.
 */

/* Облик листов: как у `modSceneShot` печи (`shooter-service.js`) — цвет листа берётся как есть. */
const modelsLook = (_index, info) => ({ colour: info.colour });

/* Свет ночного неба объектов в небе: копия `SKY_DAYLIGHT` печи (`shooter-service.js`) — солнца почти нет, ровный холодный свет. */
const SKY_DAYLIGHT = Object.freeze({
  sun: 0.05,
  ambient: 0.55,
  environment: 0.25,
  exposure: 1.0,
  sunColour: "#bcd0ff",
  fillColour: "#7f9cff",
  skyColour: "#9fb4ff",
  groundColour: "#1c2748",
  sunDirection: [0, -0.3, 0.9],
});

/*
 * `usePlace`, `refusalText`, `label`, `studio` — подмена для ряда мастерской (банкоматы и остановки, `PropsPlace.jsx`, 16.12.2026): та же сцена моделей автора и тот же кадр, только заявка к Desktop
 * своя (`usePlaceProps`), свои слова и сцена мастерской (`studio`: тёмный матовый пол и набор света вещей, как у `AtmsStage`/`BusStopsStage`, без неба места). Хук не меняется за жизнь вида.
 */
export default function ModelsPlace({
  data,
  onReady = null,
  onFail = null,
  registerEscape = null,
  usePlace = usePlaceModels,
  refusalText = placeRefusalText,
  label = "",
  studio = false,
}) {
  useTr();
  useEditorRoom();
  const place = usePlace(data.part);
  const found = place.status === "ready" ? place.models : null;
  const [frame, setFrame] = useState(null);
  useEffect(() => {
    setFrame(null);
    const make = found ? MOD_SCENE_FRAMES[found.frame] : null;
    if (typeof make !== "function") return undefined;
    let live = true;
    /* Рамка — функция сцены и взгляда плана: у здания — его фасад, у объектов в небе — взгляд с земли. */
    make({ view: found.view || null }).then(
      (made) => {
        if (live) setFrame(() => made);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [found]);
  const shot = useMemo(() => (found && frame ? { url: found.url, look: modelsLook, frame, sky: found.frame === "sky" } : null), [found, frame]);
  const { answered, onMissingSheets } = useShotReport(shot);

  const stageRef = useRef(null);
  const [mode, setMode] = useState("orbit");
  const onCamera = useCallback((next) => setMode(next), []);
  /* Закрытая оболочка (`PLACE_ENCLOSED`, P4): зал строится как интерьер — страж Esc и слова отказа у `HallPlace`. */
  const toHall = place.status === "refused" && place.reason === "enclosed";
  useEffect(
    () =>
      toHall
        ? undefined
        : registerEscape?.(() => {
            const stage = stageRef.current;
            if (stage?.mode !== "fly") return false;
            stage.toggleFly();
            return true;
          }),
    [registerEscape, toHall],
  );

  const failure = toHall ? "" : place.status === "refused" ? refusalText(place) : answered?.verdict ? sheetsRefusalText(answered.verdict) : "";
  const cleared = Boolean(shot) && Boolean(answered) && !answered.verdict;
  useEffect(() => {
    if (failure) onFail?.(failure);
    else if (cleared) onReady?.();
    // Окну говорим один раз на смену состояния: слова причины от него же и зависят.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleared, failure]);

  if (toHall) return <HallPlace data={data} variant="enclosed" onReady={onReady} onFail={onFail} registerEscape={registerEscape} />;
  if (!shot || failure) return null;
  const items = [
    ...cameraGuide(mode, { fly: true }),
    mode === "fly" ? { keys: "Esc", text: tr("выйти из полёта") } : { keys: "Esc", text: tr("закрыть") },
  ];
  return (
    <div className="pv-places">
      <div className="fx-stage recolor-stage is-studio" data-backdrop={studio ? undefined : "daylight"}>
        <ModelStage
          loadKit={studio ? "props" : "building"}
          ref={stageRef}
          scene={shot.url}
          look={shot.look}
          frame={shot.frame}
          frameKey={`models:${shot.url}`}
          daylight={shot.sky ? SKY_DAYLIGHT : null}
          onCamera={onCamera}
          onMissingSheets={onMissingSheets}
          label={label || tr("Место из моделей автора: мышь — оглядеться, правая кнопка или W A S D — полёт")}
        />
      </div>
      <KeyHints items={items} />
    </div>
  );
}
