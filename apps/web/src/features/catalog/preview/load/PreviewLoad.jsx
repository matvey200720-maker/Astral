import "./preview-load.css";
import { useEffect, useState } from "react";
import { currentUiLanguage, tr, useTr } from "../../../../locales/ui.js";
import { stageWords } from "./preview-load-words.js";

/*
 * Загрузка предпросмотра, единая для всех вкладок каталога (14.12.2026, выбор владельца из четырёх вариантов — «строка снизу»: «везде сделай такую загрузку»). Стоит поверх фото кадра в окне предпросмотра и в кадре
 * страницы мода (`PreviewWindow.jsx`, `Waiting`), а когда вид уже проявился и сцена догружает листы — вместо карточки мастерской (`PreviewStageLoad` ниже, шкурка
 * `StageLoader`). Что говорить — `preview-load-words.js`; здесь только вид.
 *
 * Прогресс понятен: доля, когда она настоящая (байты файлов, листы сцены), — процент и полоса; доли нет — шаг из шагов и сколько уже идёт. Кадр не притушен и не
 * закрыт плашкой посреди: внизу тень, подпись и проценты, по нижнему краю — полоса хода.
 *
 * ПРАВИЛА (docs/3D.md): движение — только transform и opacity; доля меняет `scaleX` полосы, а не ширину; бегущие куски конечны (как у «Контура и света»); при «меньше
 * движения» стоят. Своих таймеров нет, кроме счётчика секунд, пока доли нет.
 */

const percentOf = (fraction) =>
  new Intl.NumberFormat(currentUiLanguage(), { style: "percent", maximumFractionDigits: 0 }).format(Math.floor(fraction * 100) / 100);

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/* Секунды с показа, пока доли нет: «идёт 0:42» отличает долгую сборку от зависания. С долей счётчик стоит. */
function useWaitSeconds(active) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const started = Date.now() - seconds * 1000;
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- отсчёт продолжается с того места, где встал
  }, [active]);
  return seconds;
}

/* Полоса хода: доля — `scaleX` внутренней черты; доли нет — черта бежит. */
function Bar({ fraction }) {
  const known = fraction !== null;
  return (
    <i className="pvl-bar" data-known={known ? "" : undefined} aria-hidden="true">
      <b style={known ? { transform: `scaleX(${fraction.toFixed(3)})` } : undefined} />
    </i>
  );
}

/* Строка под подписью: шаг (когда процент стоит рядом — у шагов свой список), объём («12 МБ из 38 МБ»), подсказка и, пока доли нет, время. */
function subOf(words, seconds) {
  const parts = [];
  if (words.fraction !== null) parts.push(stepText(words));
  if (words.amount) parts.push(words.amount);
  if (words.hint) parts.push(words.hint);
  if (words.fraction === null && seconds >= 2) parts.push(clock(seconds));
  return parts.join(" · ");
}

const stepText = (words) => tr("Шаг {0} из {1}").replace("{0}", String(words.step + 1)).replace("{1}", String(words.steps.length));

function Foot({ words, seconds }) {
  const sub = subOf(words, seconds);
  return (
    <>
      <span className="pvl-foot">
        <span className="pvl-text">
          <b>{words.title}</b>
          {sub ? <small>{sub}</small> : null}
        </span>
        <span className="pvl-num">{words.fraction === null ? stepText(words) : percentOf(words.fraction)}</span>
      </span>
      <Bar fraction={words.fraction} />
    </>
  );
}

/**
 * Загрузка поверх кадра. `words` — ответ `preview-load-words.js`.
 * @param {{ words: object, leaving?: boolean }} props
 */
export default function PreviewLoad({ words, leaving = false }) {
  useTr();
  const seconds = useWaitSeconds(words.fraction === null && !leaving);
  return (
    <div className="pvl" data-known={words.fraction === null ? undefined : ""} data-leaving={leaving ? "" : undefined} role="status" aria-live="polite">
      <Foot words={words} seconds={seconds} />
    </div>
  );
}

/**
 * Шкурка карточки сцены (`StageLoaderSkin`): вид проявился, а кадр ещё собирает сцену или накладывает листы. Под загрузкой — то же фото кадра, что стояло до
 * проявления, поэтому смена «окно → сцена» не мигает пустым холстом.
 */
export function makeStageSkin({ kind, poster }) {
  return function PreviewStageLoad({ progress = null, stage = "", phase = "in" }) {
    const words = stageWords({ kind, progress, stage });
    return (
      <div className="pvl-stage" data-phase={phase}>
        {poster ? <img className="pvl-stage-poster" src={poster} alt="" draggable="false" /> : null}
        <PreviewLoad words={words} leaving={phase === "out"} />
      </div>
    );
  };
}
