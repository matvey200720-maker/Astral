import { useCallback, useEffect, useRef, useState } from "react";
import KeyHints from "../../../components/ui/KeyHints.jsx";
import useEditorRoom from "../../../components/ui/useEditorRoom.js";
import { tr, useTr } from "../../../locales/ui.js";
import ModelStage from "../../workshop/model-stage/ModelStage.jsx";
import { cameraGuide } from "../../workshop/model-stage/stage-camera.js";
import HallPlace from "./HallPlace.jsx";
import HangarPlace from "./HangarPlace.jsx";
import ModelsPlace from "./ModelsPlace.jsx";
import { PLACE_LOAD_KITS, isHangarPart, isInteriorPart, isVegetationWork, propsFamilyOf } from "./place-kind.js";
import PropsPlace from "./PropsPlace.jsx";
import WorkPlace from "./WorkPlace.jsx";
import { usePlacePreview, usePlaceShot } from "./place-preview.js";
import { placeRefusalText, sheetsRefusalText, useShotReport } from "./place-words.js";

/*
 * Предпросмотр места части (WP5, P1, 26.11.2026): штатная сцена мастерской — дорога, дуб, куст, изгородь, земля, мегамолл — с листами автора части поверх листов игры игрока. Кадр
 * тот же, что у печи обложек (`SCENE_SHOTS`: сцена, облик и рамка), только живой: мышь осматривается, правая кнопка мыши (или W A S D над кадром) — полёт по сцене. В игру ничего не пишется,
 * правок и выбора нет. Часть-ангар (P2, 28.11.2026) открывает свой вид — ангар автора (`HangarPlace.jsx`), остальное — этот.
 *
 * Загрузка в три стадии. Пока Desktop разбирает файлы части (`place-preview.js`), этот вид ничего не рисует, а окно (`PreviewWindow`) держит фото части и подпись; срока у вида
 * нет — окно ждёт его слова. Кадр построен — вид ставит `ModelStage` под окно (оно держит его прозрачным: `.pv-live`) и ждёт отчёт кадра о листах (`onMissingSheets`: один раз на сцену, в миг,
 * когда заставка отпускает холст). Все три списка отчёта пусты — листы сцены на месте, и только тогда `onReady`: окно проявляет кадр. Не пусты — `onFail(слова)`, кадр снимается: фото остаётся,
 * поверх него причина; частичного кадра и запасного цвета вместо листа нет (правило «один к одному с игрой»). Причины три: листов нет нигде (`missing`), игра не отдала листы (`unavailable`), читатель не ответил
 * вовремя (`pending`); имена листов человеку не показываются, их пишет `console.warn` — журнал окна. Места не будет и до кадра — `onFail(слова)` так же. Подписей-оговорок на кадре нет.
 * Отчёт и слова — `place-words.js` (общие с ангаром).
 *
 * Esc: окно ловит его раньше камеры и закрылось бы сразу, поэтому вид регистрирует у окна стража (`registerEscape`): в полёте первый Esc выводит из полёта, второй закрывает окно. Пока вид
 * открыт, окно «в комнате редактора» (`useEditorRoom`): печь обложек не печёт невидимое — её кадры читали бы листы через чужой источник. Один контекст WebGL — у окна (`ModelStage`).
 */

export { REPORT_LIMIT_MS, placeRefusalText, sheetsRefusalText, sheetsVerdictOf } from "./place-words.js";

function StatPlaces({ data, onReady = null, onFail = null, registerEscape = null }) {
  useTr();
  useEditorRoom();
  const place = usePlacePreview(data.part);
  const scene = place.status === "ready" ? place.scenes[0] || "" : "";
  const built = usePlaceShot(scene);
  const stageRef = useRef(null);
  const [mode, setMode] = useState("orbit");
  const onCamera = useCallback((next) => setMode(next), []);

  const { shot } = built;
  const { answered, onMissingSheets } = useShotReport(shot);
  /* Штатная сцена не сошлась, а у части свои модели и карта (`PLACE_MODELS`): место собирается из её файлов, как у печи обложек (`ModelsPlace.jsx`, P3). Страж Esc и слова отказа — у того вида. */
  const toModels = place.status === "refused" && place.reason === "models";

  /* Страж Esc: в полёте нажатие забирается и выводит из полёта; вне полёта — окну (оно закроется). */
  useEffect(
    () =>
      toModels
        ? undefined
        : registerEscape?.(() => {
            const stage = stageRef.current;
            if (stage?.mode !== "fly") return false;
            stage.toggleFly();
            return true;
          }),
    [registerEscape, toModels],
  );

  const failure =
    toModels ? "" : place.status === "refused"
      ? placeRefusalText(place)
      : built.status === "failed"
        ? placeRefusalText({ reason: "failed", detail: "" })
        : answered?.verdict
          ? sheetsRefusalText(answered.verdict)
          : "";
  /* «Готов» — только когда кадр отчитался и все его листы на месте: до этого окно держит фото и загрузчик. */
  const cleared = built.status === "ready" && Boolean(answered) && !answered.verdict;
  useEffect(() => {
    if (failure) onFail?.(failure);
    else if (cleared) onReady?.();
    // Окну говорим один раз на смену состояния: слова причины от него же и зависят.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleared, failure]);

  if (toModels) return <ModelsPlace data={data} onReady={onReady} onFail={onFail} registerEscape={registerEscape} />;
  if (!shot || failure) return null;
  const items = [
    ...cameraGuide(mode, { fly: true }),
    mode === "fly" ? { keys: "Esc", text: tr("выйти из полёта") } : { keys: "Esc", text: tr("закрыть") },
  ];
  return (
    <div className="pv-places">
      <div className="fx-stage recolor-stage is-studio" data-backdrop="daylight">
        <ModelStage
          loadKit={PLACE_LOAD_KITS[shot.scene] || "terrain"}
          ref={stageRef}
          scene={shot.url}
          look={shot.look}
          frame={shot.frame}
          frameKey={`place:${shot.scene}:${shot.url}`}
          objects={shot.objects}
          onCamera={onCamera}
          onMissingSheets={onMissingSheets}
          label={tr("Место из файлов части: мышь — оглядеться, правая кнопка или W A S D — полёт")}
        />
      </div>
      <KeyHints items={items} />
    </div>
  );
}

/** Вид места: ангар автора у части-ангара, зал изнутри у интерьера редукса (P4), штатная сцена с листами автора у остальных. */
export default function PlacesView(props) {
  const part = props.data?.part;
  if (isHangarPart(part)) return <HangarPlace {...props} />;
  if (isInteriorPart(part)) return <HallPlace {...props} variant="interior" />;
  /* Банкоматы и остановки (16.12.2026): ряд их редактора мастерской с моделями автора. */
  if (propsFamilyOf(part)) return <PropsPlace {...props} />;
  /* Работа растительности из каталога (18.12.2026): пакета нет — сцена мастерской с цветами работы. */
  if (isVegetationWork(part)) return <WorkPlace {...props} />;
  return <StatPlaces {...props} />;
}
