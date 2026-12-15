import { useCallback, useEffect, useMemo, useState } from "react";
import { referenceKeyframeDocument, resolveSkyState, weatherConditions } from "@modovik/timecycle";
import SkyStage from "../../../components/desktop/workshop/SkyStage.jsx";

/*
 * Кадр таймцикла на слайде открытой карточки (владелец, 14.12.2026: «для превью лучше юзать тот городок, а не скрин из игры»): тот же квартал и тот же шейдер неба,
 * что в предпросмотре (`SkyStage`), с таймциклом части, без ленты суток и органов. Погода ясная, час вечерний (`CARD_HOUR`): на нём разница неба у модов видна.
 * Кадр ставит галерея, когда открытие страницы и листание кончились (`useCalm`, `CardGallery.jsx`): до этого ни код городка, ни файлы части не грузятся; здесь запуск — в простое окна.
 * Разбирается только ясная погода и облака (`card-sky-source.js`); файлы части читаются один раз на двоих с «Предпросмотром».
 * Не прочиталось — `onState("failed")`, и слайд остаётся с прежним кадром: образец вместо неба мода не рисуется.
 */

export const CARD_HOUR = 18;
const START_AFTER_MS = 350;
/* Простоя не дождались (окно занято) — запуск всё равно через столько. */
const IDLE_LIMIT_MS = 1500;
const WEATHER = "CLEAR";
const NONE = Object.freeze([]);
const noop = () => {};

async function loadSky(part) {
  const { loadCardSky } = await import("./card-sky-source.js");
  return loadCardSky(part);
}

// Выполнить в простое окна; где простоя не бывает (тесты) — следующим тиком. Возвращает отмену.
function whenIdle(run) {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: IDLE_LIMIT_MS });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 0);
  return () => clearTimeout(id);
}

export default function SkyCardFrame({ part, still = false, onState = noop, load = loadSky }) {
  const [data, setData] = useState(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    let alive = true;
    setData(null);
    setShown(false);
    let cancelIdle = noop;
    const run = () => {
      load(part).then(
        (next) => alive && setData(next),
        () => alive && onState("failed"),
      );
    };
    const timer = setTimeout(() => {
      cancelIdle = whenIdle(run);
    }, START_AFTER_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
      cancelIdle();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- читается часть, что стояла при показе; новая запись той же части вид не трогает
  }, [part?.id]);

  const state = useMemo(
    () =>
      data
        ? resolveSkyState({ document: referenceKeyframeDocument(WEATHER), project: data.project, weather: WEATHER, region: "GLOBAL", hour: CARD_HOUR })
        : null,
    [data],
  );
  const conditions = useMemo(() => weatherConditions(WEATHER), []);
  const ready = useCallback(() => {
    setShown(true);
    onState("ready");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [part?.id]);

  if (!state) return null;
  return (
    <div className="xw-slide-live" aria-hidden="true" data-sky-card="" data-shown={shown ? "" : undefined}>
      <SkyStage state={state} hour={CARD_HOUR} onHourChange={noop} band={NONE} selected={NONE} conditions={conditions} share bare still={still} onReady={ready} />
    </div>
  );
}
