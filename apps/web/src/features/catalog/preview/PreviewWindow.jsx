import "./catalog-preview.css";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import DesktopOverlayPortal from "../../../components/desktop/overlays/DesktopOverlayPortal.jsx";
import { ImageSquare, X } from "../../../components/ui/icons.jsx";
import {
  LightFinder,
  LightSweep,
} from "../../../components/ui/light/LightContour.jsx";
import { currentUiLanguage, tr, useTr } from "../../../locales/ui.js";
import { placeProgressWords, usePlaceProgress } from "./place-progress.js";
import { partPreviewKey, partRevisionOf } from "./preview-revision.js";
import { LOOP_PREVIEW_MODES } from "../../live-loop/loop-availability.js";
import { usePreviewPoster } from "../../live-loop/loop-poster.js";
import { loadPartPreview } from "./preview-source.js";
import { formatSize } from "../../../catalog-utils.js";
import { trFill } from "../../../locales/tr-fill.js";

/*
 * Полный предпросмотр на весь экран окна (Каталог 2.0, часть 2, доски `Preview-*`): заголовок — имя мода, справа органы вида и ✕. Виды — миникарта, таймцикл (небо),
 * прицел, арена (зал автора с полётом, `ArenaView`, WP1 26.11.2026) и место (штатная сцена мастерской — дорога, растительность, мегамолл — с листами автора и полётом, `PlacesView`,
 * WP5 26.11.2026). Сцены — готовые из мастерской (`MinimapPreview`, `SkyStage`, `ReticleStage`, `ArenaModStage`, `ModelStage` с `SCENE_SHOTS`), только для
 * просмотра: проекта части в мастерской нет и в игру ничего не пишется. Каждый вид едет отдельным куском, когда его открыли. Органы вида ставятся в шапку окна через `slot`.
 *
 * Файлы части читаются по нажатию (грант на скачивание → файлы пакета, `preview-source.js`). Пока идёт чтение и собирается сцена, на месте стоит фото кадра (`poster`) и
 * по центру — загрузчик с подписью; когда сцена нарисовала первый кадр (`onReady` вида), она проявляется поверх фото, и оно уходит (владелец, 16.11.2026: «вместо фото —
 * живой предпросмотр, пока он не готов — фото и загрузчик по центру, потом плавная смена»). Нет фото — вместо него серая плита. Не вышло — слова и «Закрыть».
 * У видов петли вместо фото стоит первый кадр того же ролика (`loop-poster.js`, 11.12.2026: «не чёрный кадр и не старая картинка»); он не гаснет под
 * проявляющейся сценой — кадры одинаковые.
 *
 * Вид отвечает окну тремя способами (у каждого вида — ровно один раз): `onReady` — первый кадр есть; `onFail(слова)` — показывать нечем (арена без игры, без Desktop, без
 * сервера): вид снимается, фото остаётся, поверх него — слова вместо загрузчика; `registerEscape(страж)` — вид забирает Esc, пока ему есть что закрыть раньше окна (полёт по
 * залу: первый Esc выходит из полёта, второй закрывает окно).
 */

/* Сцена, что не отозвалась за это время, всё равно проявляется: у неба свой отказ («WebGL не запустился»), его надо показать, а не держать фото вечно. */
const ARRIVE_LIMIT_MS = 6000;
/* Срок по видам. Арена срока не имеет: зал первый раз собирается минуты (Astral Desktop), и окно, что проявило бы пустую сцену через шесть секунд, сняло бы фото и загрузчик на
   полпути. Вид арены всегда отвечает сам — `onReady` или `onFail`; закрыть окно можно в любой миг. У места (WP5) срока тоже нет: Desktop сперва качает файлы части и разбирает их листы,
   и пустая сцена, проявленная через шесть секунд, сняла бы фото и подпись раньше времени; вид места отвечает сам так же. */
const ARRIVE_LIMITS = Object.freeze({ arenas: 0, places: 0, tracer: 0, hit: 0, kill: 0 });
/* Длительность проявления сцены (`.pv-live` в листе) и запас, после которого фото снимают из документа. */
const FADE_MS = 420;

const VIEWS = {
  minimap: lazy(() => import("./MinimapView.jsx")),
  timecycle: lazy(() => import("./SkyView.jsx")),
  crosshair: lazy(() => import("./ReticleView.jsx")),
  arenas: lazy(() => import("./ArenaView.jsx")),
  places: lazy(() => import("./PlacesView.jsx")),
  /* Трассер, попадания и килл-эффект: живая запись из игры, эффект автора рисует Astral поверх (`features/live-loop`). Сроков нет: вид отвечает сам. */
  tracer: lazy(() => import("../../live-loop/LoopPreviewView.jsx")),
  hit: lazy(() => import("../../live-loop/LoopPreviewView.jsx")),
  kill: lazy(() => import("../../live-loop/LoopPreviewView.jsx")),
};

/* Подпись загрузчика по виду: у арены — честно про минуты (подпись берётся при показе, язык окна уже известен). */
const waitText = (kind) => {
  if (kind === "arenas") return tr("Собираем зал арены — в первый раз это занимает несколько минут");
  return LOOP_PREVIEW_MODES.includes(kind) ? tr("Загружаем живой кадр игры…") : tr("Загружаем живой предпросмотр");
};

/* Ход чтения файлов части: «0,2 МБ из 0,4 МБ»; размера в манифесте нет — строки нет. */
const progressText = (progress) =>
  progress && progress.total > 0 ? trFill("{0} из {1}", formatSize(progress.done, currentUiLanguage()), formatSize(progress.total, currentUiLanguage())) : "";

// Часть читается один раз за показ: статус и данные. Часть — по номеру и версии, а не по объекту записи: каталог обновляет записи на ходу, и новая запись той же части с тем
// же релизом не должна пересобирать вид (у арены это зал на минуты и сцена в видеокарте), а вышедшая новая версия — должна (`partRevisionOf`).
export function usePartData(part, kind) {
  const [state, setState] = useState({ status: "loading", data: null, progress: null });
  const id = part?.id;
  const revision = partRevisionOf(part);
  useEffect(() => {
    let alive = true;
    setState({ status: "loading", data: null, progress: null });
    /* Ход чтения («из … из …») ведут только виды петли: у остальных читаются крошечные файлы, и вызов прежний. */
    const reading = LOOP_PREVIEW_MODES.includes(kind)
      ? loadPartPreview(part, kind, {
          onProgress: (progress) => alive && setState((now) => (now.status === "loading" ? { ...now, progress } : now)),
        })
      : loadPartPreview(part, kind);
    reading.then(
      (data) => alive && setState({ status: "ready", data, progress: null }),
      (error) => alive && setState({ status: "failed", data: null, progress: null, reason: error?.message }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- читается часть, что стояла при открытии; новая запись той же части и того же релиза вид не трогает
  }, [id, revision, kind]);
  return state;
}

/* Подпись плашки: у места — честный ход Desktop («МБ из МБ» пока качает, «Разбираем файлы» после); пока он молчит (нет Desktop, часть из кэша) — общая подпись.
   У видов петли — ход чтения файлов части (`progress`, «0,2 МБ из 0,4 МБ») рядом с подписью. */
function WaitChip({ kind, progress = null }) {
  const words = placeProgressWords(usePlaceProgress(kind === "places"));
  const reading = progressText(progress);
  return (
    <span className="pv-loader-chip" data-long={kind === "arenas" ? "" : undefined}>
      <ImageSquare aria-hidden="true" />
      {words?.key === "download"
        ? trFill("Загружаем файлы части: {0} МБ из {1} МБ", words.done, words.total)
        : words?.key === "read"
          ? tr("Разбираем файлы части")
          : waitText(kind)}
      {reading ? <span className="pv-loader-progress">{reading}</span> : null}
      <i
        className="pv-loader-bar"
        aria-hidden="true"
        data-determinate={words?.key === "download" ? "" : undefined}
        style={words?.key === "download" ? { "--pv-fraction": words.fraction.toFixed(3) } : undefined}
      />
    </span>
  );
}

// Фото кадра (или серая плита) и загрузчик по центру: стоят, пока живая сцена не нарисовала первый кадр. Вид отказался (`note`) — вместо загрузчика слова, фото остаётся.
function Waiting({ poster, shown, kind, note = "", progress = null }) {
  return (
    <div className="pv-wait" aria-hidden={shown ? "true" : undefined}>
      {poster ? (
        <img
          className="pv-poster"
          src={poster}
          alt=""
          data-photo=""
          draggable="false"
        />
      ) : (
        <Skeleton className="pv-skeleton" />
      )}
      {note ? (
        <div className="pv-loader">
          <p className="pv-refusal" role="alert">
            {note}
          </p>
        </div>
      ) : (
        <>
          {/* Ожидание кадра — язык «контур и свет» (макеты r8/loaders): видоискатель, светлый проход по кадру, подпись-плашка с бегущей чертой. */}
          <LightFinder />
          <LightSweep period={2.6} />
          <div className="pv-loader" role="status">
            <WaitChip kind={kind} progress={progress} />          </div>
        </>
      )}
    </div>
  );
}

/* Почему вида нет: «файлы не прочитаны» — только когда это правда. Эффект из своих частиц автора прочитан, но показать его пока нечем. */
const failureText = (reason) =>
  reason === "PREVIEW_OWN_EFFECT"
    ? tr("Попадание этого мода — свои частицы автора: предпросмотр их пока не показывает")
    : tr("Файлы части не удалось прочитать — предпросмотра нет");

/* Тело вида: его же ставит в кадр страницы мода `InlinePreview.jsx` (06.12.2026), без окна вокруг. */
export function Body({ state, kind, language, slot, poster, shown, onShown, registerEscape }) {
  useTr();
  const [photoGone, setPhotoGone] = useState(false);
  /* Вид отказался показывать: слова причины. Вид при этом снимается, а фото части остаётся. */
  const [note, setNote] = useState("");
  const fail = useCallback((text) => setNote(String(text || tr("Файлы части не удалось прочитать — предпросмотра нет"))), []);
  const ready = state.status === "ready";
  const limit = ARRIVE_LIMITS[kind] ?? ARRIVE_LIMIT_MS;
  const still = usePreviewPoster(LOOP_PREVIEW_MODES.includes(kind) ? kind : "", state.data?.weaponGroups);
  const picture = still.url || (still.status === "pending" ? "" : poster);

  // Сцена не отозвалась — проявляем её всё равно (отказ сцены виден на ней самой). Виды без срока (арена) отвечают сами.
  useEffect(() => {
    if (!ready || shown || !limit) return undefined;
    const timer = window.setTimeout(onShown, limit);
    return () => window.clearTimeout(timer);
  }, [ready, shown, limit, onShown]);

  // Сцена проявилась — фото и загрузчик снимаются из документа после перехода.
  useEffect(() => {
    if (!shown) return undefined;
    const timer = window.setTimeout(() => setPhotoGone(true), FADE_MS + 80);
    return () => window.clearTimeout(timer);
  }, [shown]);

  if (state.status === "failed")
    return (
      <p className="pv-failure">{failureText(state.reason)}</p>
    );
  const View = VIEWS[kind];
  return (
    <div className="pv-stage" data-shown={shown ? "" : undefined} data-loop-poster={still.url ? "" : undefined}>
      {!photoGone && <Waiting poster={picture} shown={shown} kind={kind} note={note} progress={state.progress} />}
      {ready && !note && (
        <Suspense fallback={null}>
          <div className="pv-live">
            <View
              data={state.data}
              language={language}
              slot={slot}
              onReady={onShown}
              onFail={fail}
              registerEscape={registerEscape}
            />
          </div>
        </Suspense>
      )}
    </div>
  );
}

/**
 * Окно одной части в одной версии. Вышла новая версия (тот же номер, другой релиз) или сменился вид — окно собирается заново целиком: старых данных, вида и «показано» не остаётся,
 * на месте снова фото и загрузчик. Новая запись того же релиза (каталог обновил список) окно не трогает.
 */
export default function PreviewWindow(props) {
  return <PreviewSession key={partPreviewKey(props.part, props.kind)} {...props} />;
}

function PreviewSession({
  title,
  kind,
  part,
  language,
  poster = "",
  onClose,
}) {
  useTr();
  const state = usePartData(part, kind);
  const [slot, setSlot] = useState(null);
  // Живая сцена нарисовала первый кадр: органы вида в шапке встают, фото уходит.
  const [shown, setShown] = useState(false);
  const arrive = useCallback(() => setShown(true), []);
  const closeRef = useRef(null);
  const closing = useRef(onClose);
  closing.current = onClose;
  /* Страж Escape от вида: пока ему есть что закрыть раньше окна (полёт по залу арены), нажатие его, а не окна. Один страж на окно. */
  const guard = useRef(null);
  const registerEscape = useCallback((next) => {
    guard.current = next;
    return () => {
      if (guard.current === next) guard.current = null;
    };
  }, []);

  // Escape закрывает (если вид не забрал его себе: полёт — первое нажатие выходит из полёта); фокус — на «Закрыть», при уходе возвращается туда, где был.
  useEffect(() => {
    const returnTo = document.activeElement;
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      /* Окно ловит Escape в фазе перехвата, раньше камеры (она слушает окно на всплытии): стража спрашиваем мы, а камера своё нажатие уже не получит. */
      event.stopPropagation();
      /* Удержанный Escape повторяется: повтор не должен закрыть окно сразу вслед за выходом из полёта. */
      if (event.repeat) return;
      if (guard.current?.(event)) {
        event.preventDefault();
        return;
      }
      closing.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      returnTo?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <DesktopOverlayPortal>
      <div
        className="pv-window"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-kind={kind}
        data-shown={shown ? "" : undefined}
      >
        <header className="pv-head">
          <h2 className="pv-title" data-no-translate="">
            {title}
          </h2>
          <div className="pv-controls" ref={setSlot} />
          <button
            ref={closeRef}
            type="button"
            className="pv-close"
            aria-label={tr("Закрыть предпросмотр")}
            title={tr("Закрыть предпросмотр")}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="pv-body">
          <Body
            state={state}
            kind={kind}
            language={language}
            slot={slot}
            poster={poster}
            shown={shown}
            onShown={arrive}
            registerEscape={registerEscape}
          />
        </div>
      </div>
    </DesktopOverlayPortal>
  );
}
