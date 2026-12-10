import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KeyHints from "../../../components/ui/KeyHints.jsx";
import useEditorRoom from "../../../components/ui/useEditorRoom.js";
import { tr, useTr } from "../../../locales/ui.js";
import ArenaModStage from "../../workshop/arena-editor/ArenaModStage.jsx";
import { cameraGuide } from "../../workshop/model-stage/stage-camera.js";
import { usePlaceHall } from "./place-preview.js";
import { placeRefusalText, sheetsRefusalText, useShotReport } from "./place-words.js";

/*
 * Зал места (WP5, P4, 28.11.2026): интерьер редукса и закрытая оболочка маппинга (казино внутри глухого короба) — та же сцена и тот же глаз, что снимает печь обложек (лучший кадр плана ракурсов
 * изнутри, `plan.cover`), только живой: мышь осматривается, правая кнопка мыши (или W A S D над кадром) — полёт по залу. В игру ничего не пишется.
 *
 * Кадр — общий кусок `ArenaModStage` (зал изнутри, свет ламп моделей, глаз на месте плана) без листов мода: `mod={null}`, листы кадра берёт источник листов окна (листы автора из ответа, остальное —
 * читатель игры). Сцену собирает Astral Desktop (`place-preview-hall.js`: ход печи через перехват окна-съёмщика); загрузка и отказы — как у ангара и моделей: пока сцены нет, окно держит фото части; не будет
 * (нет игры, печь зал не собрала, не хватает листов) — `onFail(слова)`, фото остаётся, ничего нарисованного вместо зала нет; «готов» — когда кадр отчитался и все его листы на месте. Подписей-оговорок на кадре нет.
 * `variant`: `interior` (часть-интерьер) или `enclosed` (маппинг в закрытой оболочке, сюда его переводит `ModelsPlace`).
 */

export default function HallPlace({ data, variant = "interior", onReady = null, onFail = null, registerEscape = null }) {
  useTr();
  useEditorRoom();
  const place = usePlaceHall(data.part, variant);
  const found = place.status === "ready" ? place.hall : null;
  const shot = useMemo(() => (found ? { url: found.url, pose: found.pose } : null), [found]);
  const { answered, onMissingSheets } = useShotReport(shot);

  const stageRef = useRef(null);
  const [mode, setMode] = useState("inside");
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
    <div className="pv-arena">
      <ArenaModStage
        mod={null}
        hall={{ url: shot.url, server: "" }}
        pose={shot.pose}
        stageRef={stageRef}
        onCamera={onCamera}
        onMissingSheets={onMissingSheets}
        loadTitle={tr("Открываю зал места")}
        label={tr("Зал места изнутри: мышь — оглядеться, правая кнопка или W A S D — полёт")}
      />
      <KeyHints items={items} />
    </div>
  );
}
