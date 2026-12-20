import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CaretLeft,
  CaretRight,
  ImageSquare,
  Play,
  Stop,
  YoutubeLogo,
} from "../../../../ui/icons.jsx";
import { PhotoSkeleton, skeletonDelay } from "../../../../ui/Skeleton.jsx";
import { useRenderFill } from "../../../../ui/frame-crop.js";
import { tr } from "../../../../../locales/ui.js";
import { coverThumbUrl } from "../../../../../utils/cover-thumb.js";
import { youtubePosterUrl } from "../../../../../features/catalog/youtube-video.js";
import {
  nativeThumbTier,
  useStageThumbWidth,
} from "../../../../../utils/stage-photo.js";
import { knownWeaponGroups, loopCardModeOfPart, useKnownWeaponGroups } from "../../../../../features/live-loop/loop-preview-source.js";
import { loopQueryOfMode, prepareCardLoop, useLoopPoster } from "../../../../../features/live-loop/loop-poster.js";
import { FxBarSlot } from "../../../../../features/live-loop/fx-bar-slot.js";
import { FrameCaption, FrameList } from "./big-slide/BigSlideParts.jsx";
import { tileBackdrop, tilePictureOf } from "../../ModOpeningFrame.jsx";
import "./big-slide/big-slide.css";

/*
 * Галерея страницы мода (21.11.2026, макет «карточки»): большой кадр и виден край следующего. Кадры стоят в один ряд по 76 % ширины, ряд сдвигается плавно (длительность и кривая —
 * токены), у первого и последнего кадра край следующего или прежнего остаётся виден. У мода с одним кадром кадр занимает всю ширину — пустого края нет. Тонкие стрелки, счётчик
 * «2 / 5», клавиши ←/→ на самой галерее; при «Движение: выкл» и `prefers-reduced-motion` ряд переезжает мгновенно.
 *
 * Кадр — кнопка: нажатие на выбранный кадр запускает его вид прямо в кадре (`onOpen`), нажатие на соседний — сдвигает к нему. Пока вид не запущен, в рамке стоит кадр-постер
 * со значком ▶ (ролик, YouTube, сутки) или меткой вида и подписью. Запись — `{ key, item, name, model }` сцены страницы мода.
 *
 * Вид в кадре (слово владельца 06.12.2026: «просто нажимать на картинку, и он должен быть сразу в этой картинке без доп окна»): `stage` — запущенный вид текущего кадра
 * (ролик, 3D, примерка, живой вид части или мода). Он лежит слоем ровно на месте текущего кадра, того же размера; вверху слева — метка вида, внизу справа — «Остановить
 * предпросмотр». Стрелки и счётчик остаются поверх; уход на другой кадр, Esc (`WideCard`) или «Остановить» снимают вид, и на месте снова картинка. Стрелки клавиатуры
 * внутри вида (ползунок часов, 3D) кадры не листают. Кадр без вида (просто фото) нажатием ничего не открывает: окна поверх страницы нет.
 *
 * Постер YouTube — картинка ролика с сервера YouTube (`youtubePosterUrl`: окно пускает её по `img-src`, больше туда не ходит ничего); нет «максимальной» — берётся средняя, нет и её — значок.
 * Стрелки — тонкие «‹ ›» без кругов (владелец, 22.11.2026).
 *
 * Кадр части с живой петлёй (11.12.2026): на нём стоит первый кадр того же ролика (`loop-poster.js`), а не обложка, — ролик проявляется без смены картинки.
 * Соседние кадры с роликом готовятся заранее. Постера в наборе нет — обложка, как раньше.
 *
 * Кадры одежды (14.12.2026, жалоба владельца: «первый кадр стоит идеально, а вторая расцветка приближена, видна середина футболки»): обложка вещи — 1200 × 675 (16 : 9), а кадры расцветок
 * — квадраты 512 × 512 (во всём каталоге: 4 967 обложек и 42 424 из 42 451 кадра). Оба рендера вписаны в свою рамку одним правилом, но квадрат в кадре 16 : 9 с `object-fit: cover`
 * резался сверху и снизу на 44 %. Теперь кадр-рендер вписывается по замеренной рамке предмета (`useRenderFill`, тот же замер, что у ленты старой карточки и пар «Загрузок»), с полем
 * `CLOTHING_FIT.margin` = 0,07 — это поля обложки (86 % высоты, 92 % ширины кадра): все расцветки стоят так же, как первый кадр. Пока замер идёт, кадр не виден; замер не вышел — виден
 * целиком (`contain`), никогда не обрезан. Фото без прозрачного поля (кадры из архива автора) остаются «cover».
 */

/* Живая петля эффекта на кадре части (трассер, попадания, килл-эффект): грузится, когда такой кадр стал текущим. */
const LoopCardFrame = lazy(() => import("../../../../../features/live-loop/LoopCardFrame.jsx"));
/* Городок с небом таймцикла на кадре части (14.12.2026): так же, только на текущем кадре. */
const SkyCardFrame = lazy(() => import("../../../../../features/catalog/preview/SkyCardFrame.jsx"));

const GAP_PX = 12;

/*
 * Живой вид в кадре нарисовал первый кадр петли (`.fx-frame-box` без `data-fx-undrawn`) или отказал (`data-refused`, `.pv-failure`): с этого такта картинка плитки
 * на входе больше не держится (`SlideView`, `held`). Слой вида — по ссылке, ответ — один раз на запуск.
 */
/* Вид не петли (небо, мини-карта, прицел, эффекты без петли) отмечает показ `.pv-stage[data-shown]`; петля внутри него — своим первым кадром. */
const LIVE_SETTLED = ".fx-frame-box:not([data-fx-undrawn]), [data-refused], .pv-failure, .weapon-viewer-embedded[data-ready]";
const liveSettledIn = (node) => Boolean(node.querySelector(LIVE_SETTLED) || (node.querySelector(".pv-stage[data-shown]") && !node.querySelector(".fx-frame-box[data-fx-undrawn]")));
function useLiveSettled() {
  const [node, setNode] = useState(null);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setSettled(false);
    if (!node) return undefined;
    const check = () => {
      if (!liveSettledIn(node)) return false;
      setSettled(true);
      return true;
    };
    if (check()) return undefined;
    const watch = new MutationObserver(() => {
      if (check()) watch.disconnect();
    });
    watch.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-fx-undrawn", "data-refused", "data-shown"] });
    return () => watch.disconnect();
  }, [node]);
  return [setNode, settled];
}

/*
 * Ряд строки выбора живой петли под кадром (17.12.2026, владелец: «карточки разных размеров»). Он стоит у всей галереи, где есть кадр с петлёй, — и пустым, пока вид не
 * запущен: картинка у всех слайдов одного размера, высота карточки при листании, запуске и остановке вида не меняется. Строка переносится на узком окне —
 * ряд держит наибольшую высоту при той же ширине, и снятие вида его не сжимает.
 */
function useHeldRow() {
  const [node, setNode] = useState(null);
  const [held, setHeld] = useState(0);
  useEffect(() => {
    if (!node || typeof ResizeObserver !== "function") return undefined;
    let width = -1;
    let best = 0;
    const measure = () => {
      const now = node.clientWidth;
      const bar = node.firstElementChild;
      const height = bar ? bar.offsetHeight : 0;
      if (now !== width) {
        width = now;
        best = height;
        setHeld(height);
        return;
      }
      if (height > best) {
        best = height;
        setHeld(height);
      }
    };
    const resize = new ResizeObserver(measure);
    resize.observe(node);
    /* Строка приходит порталом из вида и уходит вместе с ним: её размер меряется, когда она встала. */
    const children = new MutationObserver(() => {
      const bar = node.firstElementChild;
      if (bar) resize.observe(bar);
      measure();
    });
    children.observe(node, { childList: true });
    return () => {
      resize.disconnect();
      children.disconnect();
    };
  }, [node]);
  return [node, setNode, held];
}

/* Доля ряда с кадром в окне, с которой он «целиком виден»: ведение в поле зрения не нужно (`reelInView`). */
const REEL_SHOWN = 0.98;

/* Городок на кадре таймцикла не запускается, пока открывается страница мода и пока кадры листают: раньше этих сроков его кадр не ставится вовсе. */
const SKY_QUIET_MS = 1600;
const SKY_SETTLE_MS = 1500;

/*
 * Пора ли ставить тяжёлый кадр (городок): страница открылась и кадры не листают. Срок лежит в `quiet.until` (его отодвигает галерея) и перечитывается по таймеру; ушёл кадр из соседних —
 * в следующий раз ждём снова, чтобы городок не строился посреди листания.
 */
function useCalm(quiet, wanted) {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    if (!wanted) {
      setCalm(false);
      return undefined;
    }
    let timer = 0;
    const wait = () => {
      const left = (quiet?.until ?? 0) - performance.now();
      if (left > 0) timer = setTimeout(wait, left);
      else setCalm(true);
    };
    timer = setTimeout(wait, 0);
    return () => clearTimeout(timer);
  }, [quiet, wanted]);
  return wanted && calm;
}

/* Рендер вещи в кадре 16 : 9: `margin` — доля высоты кадра с каждой стороны (в `fitInset` она же берётся от ширины при одинаковых полях), 0,07 даёт 86 % по высоте и 92 % по ширине, как у обложки; `contain` — пока замера нет. */
export const CLOTHING_FIT = Object.freeze({ fallback: "contain", margin: 0.07 });

// Картинка кадра: постер ролика, фото, обложка шапки у суток; у YouTube постера нет — стоит значок.
const posterOf = (item, cover) => {
  if (item.type === "youtube") return "";
  if (item.type === "sky") return cover;
  if (item.type === "clip") return item.poster || cover;
  if (item.type === "video") return item.poster || item.thumbnail || cover;
  return item.src;
};

/*
 * Картинка, близкая к 16 : 9 (от 3 : 2 до 16 : 9 с запасом), заполняет рамку кадра (`data-frame="fill"`, `big-slide.css`): у слайдов одной карточки один
 * прямоугольник — 3 : 2 обложки частей (прицел, мини-карта, Timecycle, арена) стояли уже живых 16 : 9 видов и лента «дёргалась» (владелец 17.12.2026). Срез — не больше
 * ~16 % по высоте; дальше от 16 : 9 (4 : 3, вертикальные) картинка стоит целиком, как раньше.
 */
export const FILL_ASPECT = Object.freeze({ min: 1.45, max: 1.85 });
export function markFrameFill(image) {
  const { naturalWidth: width, naturalHeight: height } = image || {};
  if (!width || !height) return;
  const aspect = width / height;
  if (aspect >= FILL_ASPECT.min && aspect <= FILL_ASPECT.max) image.dataset.frame = "fill";
  else delete image.dataset.frame;
}

/* Сдвиг ряда: текущий кадр стоит по центру, соседние выглядывают по бокам; ширина кадра — переменная `--bs-w` (`big-slide/big-slide.css`). Один сдвиг на весь ряд (`.xw-strip`). */
export const centredShift = (at) => `calc((100% - var(--bs-w)) / 2 - ${at} * (var(--bs-w) + ${GAP_PX}px))`;

function SlideView({
  entry,
  index,
  current,
  near,
  view,
  badge,
  cover,
  width,
  live = null,
  loopPart = null,
  sky = null,
  skyQuiet = null,
  playing = false,
  fit = false,
  onPick,
  onDead,
  frameRef,
  tile = "",
  liveSettled = false,
  tileWait = false,
}) {
  const { item } = entry;
  const tube = item.type === "youtube";
  const [tubeSize, setTubeSize] = useState("maxresdefault");
  const tubeSrc = tube && tubeSize ? youtubePosterUrl(item.id, tubeSize) : "";
  const src = tube ? tubeSrc : posterOf(item, cover);
  const sized = tube
    ? tubeSrc
    : src && width !== null
      ? coverThumbUrl(src, Math.min(width, nativeThumbTier(item.width)))
      : "";
  // У ролика без «максимальной» картинки YouTube отдаёт серую заглушку 120 × 90: берём среднюю, потом значок.
  const nextTube = () =>
    setTubeSize((size) => (size === "maxresdefault" ? "hqdefault" : ""));
  const loopMode = loopPart ? loopCardModeOfPart(loopPart) : "";
  const still = useLoopPoster({ ...loopQueryOfMode(loopMode), weaponGroups: useKnownWeaponGroups(loopPart, loopMode) });
  const [brokenStill, setBrokenStill] = useState("");
  const clip = still.url !== brokenStill ? still.url : "";
  /* Кадр-рендер вещи: вписан по рамке предмета; у остальных карточек адрес пуст — замера нет, картинка стоит как стояла. */
  const art = useRenderFill(fit && !clip && !tube ? sized : "", CLOTHING_FIT);
  /* Манифест ещё не ответил: серое место, но не обложка, которая тут же сменится роликом. */
  const awaiting = still.status === "pending";
  const label = badge?.label || view.captionOf?.(item) || "";
  /*
   * Городок с небом вместо фото (14.12.2026): на кадре таймцикла фото из игры не стоит вовсе, соседний кадр нарисован один раз, облака плывут только на текущем.
   * Файлы части не прочитались — стоит прежняя картинка.
   */
  /*
   * Живая петля нарисовала кадр (16.12.2026, шов в 1 px): рамка петли — кадр 16 : 9 целых пикселей, обложка под ней — `contain` дробного размера, и по краю
   * выглядывала полоска обложки (на ч/б килле — цветная). Пока петля на экране, обложка спрятана; петля снята или не открылась — обложка снова видна.
   */
  const [liveShown, setLiveShown] = useState(false);
  const [skyState, setSkyState] = useState("wait");
  const skyWanted = Boolean(sky) && skyState !== "failed";
  /*
   * Картинка плитки, по которой щёлкнули (`tile`, 17.12.2026, «пролаг»): стоит в рамке с первого кадра — ровно там, где стояла в каркасе, — пока своя картинка кадра
   * (постер петли, фото) не загрузилась. Свою кладёт поверх в тот такт, когда она готова; чёрной или серой рамки на входе нет.
   */
  const shownSrc = clip || (sized && !awaiting && !skyWanted ? sized : "");
  /* У ролика (постер YouTube) — так же: картинка плитки, пока постер ролика не доехал из сети. */
  const [loadedSrc, setLoadedSrc] = useState("");
  const [tileDead, setTileDead] = useState("");
  /*
   * Кадр с автозапуском петли (`tileWait` от `WideCard`: вид встанет сам или манифест петель ещё не ответил; 17.12.2026, «мигание»): плитка держится, пока живой вид не нарисовал первый кадр петли, — постер петли между ними не
   * показывается, смена одна: плитка → вид. Вид отказал — его фото встаёт поверх плитки (тоже одна смена, `big-slide.css`). Вид на этом кадре сняли (кнопкой или
   * листанием) — плитка отпущена насовсем: дальше кадр как обычно, со своей картинкой.
   */
  const [released, setReleased] = useState(false);
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (playing) wasPlaying.current = true;
    else if (wasPlaying.current) setReleased(true);
  }, [playing]);
  useEffect(() => {
    if (liveSettled && current) setReleased(true);
  }, [liveSettled, current]);
  const held = current && tileWait && !released && !liveSettled;
  const tileShown = Boolean(tile) && tile !== tileDead && !skyWanted && (held || (tile !== shownSrc && !(shownSrc && loadedSrc === shownSrc)));
  const skyMounted = useCalm(skyQuiet, skyWanted && near && !playing);
  useEffect(() => setSkyState("wait"), [sky?.id]);
  /* Кадр ушёл из соседних или в нём открылся живой вид: следующий городок рисуется заново, и до первого кадра снова стоит скелет. */
  useEffect(() => {
    if (!skyMounted) setSkyState((now) => (now === "failed" ? now : "wait"));
  }, [skyMounted]);
  return (
    <button
      ref={frameRef}
      type="button"
      className={`xw-slide${current ? " is-current" : ""}${badge?.play ? " is-video" : ""}${badge ? "" : " is-still"}`}
      aria-label={
        badge?.play
          ? badge.label || view.cardCopy.watchVideo
          : entry.name ||
            (badge?.live
              ? tr("Открыть живой предпросмотр")
              : `${tr("Кадр")} ${index + 1}`)
      }
      aria-current={current ? "true" : undefined}
      /* Почему у кадра нет живого вида (`entry.note`, попадание из своих частиц автора) — в подсказке, если подпись печи о кадре не сказала своего. */
      title={[entry.name || view.captionOf?.(item), view.captionOf?.(item) ? "" : entry.note].filter(Boolean).join(" — ") || undefined}
      onClick={() => onPick(index)}
      data-audit-ignore="box-overflow"
      data-live-shown={live && current && liveShown ? "" : undefined}
      /* Кадр с петлёй (трассер, попадания, килл): его картинка стоит в прямоугольнике живого вида, а не во всю ширину одиночного кадра (`big-slide.css`). */
      data-loop={loopMode || undefined}
    >
      {src || clip || awaiting || skyWanted ? (
        <>
          {/* Серое место, пока кадр едет: плиты идут волной слева направо (скелет, `docs/3D.md`, правило 22). */}
          {/* Под картинкой плитки серой плиты нет: она шире картинки и светлела по бокам (17.12.2026). */}
          {!(skyMounted && skyState === "ready") && !tileShown && <PhotoSkeleton delay={skeletonDelay(index)} />}
          {clip && (
            <img
              key="clip"
              className="xw-slide-image"
              src={clip}
              alt={current ? view.mod.name : ""}
              data-photo=""
              data-loop-poster=""
              draggable="false"
              loading={near ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={current ? "high" : "low"}
              onLoad={(event) => {
                markFrameFill(event.currentTarget);
                setLoadedSrc(clip);
              }}
              onError={() => setBrokenStill(clip)}
            />
          )}
          {sized && !clip && !awaiting && !skyWanted && (
            <img
              ref={fit ? art.ref : undefined}
              className="xw-slide-image"
              data-fit={fit ? art.mode : undefined}
              data-fit-ready={fit ? String(art.ready) : undefined}
              style={fit && art.mode === "fill" ? art.style : undefined}
              src={sized}
              alt={current ? view.mod.name : ""}
              data-photo=""
              draggable="false"
              loading={near ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={current ? "high" : "low"}
              onLoad={
                tube
                  ? (event) => {
                      markFrameFill(event.currentTarget);
                      setLoadedSrc(sized);
                      if (event.currentTarget.naturalWidth > 120) return;
                      /* Заглушка и вместо средней картинки — ролика на YouTube нет: слайд мёртвый. */
                      if (tubeSize === "hqdefault") onDead?.(entry.key);
                      nextTube();
                    }
                  : (event) => {
                      markFrameFill(event.currentTarget);
                      setLoadedSrc(sized);
                    }
              }
              onError={(event) => {
                /* Постер YouTube не доехал по сети (`error`) — ролик, может быть, жив: берётся другой размер, слайд остаётся. */
                if (tube) return nextTube();
                view.dropMedia?.(item.src);
                if (item.type === "image" && event.currentTarget.dataset.photoDead) onDead?.(entry.key);
              }}
            />
          )}
          {/* Плитка — последней, поверх своей картинки кадра: пока держится (`held`), под ней может доехать постер петли, но на экране его нет. */}
          {tileShown && <img key="tile" className="xw-slide-image" data-tile="" src={tile} style={tileBackdrop(tile)} alt="" draggable="false" decoding="sync" onError={() => setTileDead(tile)} />}
        </>
      ) : (
        <span className="xw-slide-empty" aria-hidden="true">
          {item.type === "youtube" ? (
            <YoutubeLogo weight="fill" />
          ) : (
            <ImageSquare />
          )}
        </span>
      )}
      {skyMounted ? (
        <Suspense fallback={null}>
          <SkyCardFrame part={sky} still={!current} onState={setSkyState} />
        </Suspense>
      ) : null}
      {live && current ? (
        <Suspense fallback={null}>
          <LoopCardFrame part={live} onShown={setLiveShown} />
        </Suspense>
      ) : null}
      {badge?.play && (
        <span className="xw-slide-play" aria-hidden="true">
          <Play weight="fill" />
        </span>
      )}
      {/* Значка ▶ «открыть вид» на кадре нет: вид любого кадра встаёт сам (владелец 17.12.2026: «без ▶»; прежние слова 14.12 о значке под курсором и 16.12 о значке в углу у прицела этим заменены). */}
      {/* На кадре с живой петлёй плашки нет (владелец, 12.12.2026): что за кадр — только в подсказке (`title`), надпись на картинке не нужна. */}
      {label && badge && !loopPart && !skyWanted && (
        <span className="xw-slide-chip" data-audit-ignore="caps">
          {label}
        </span>
      )}
      {entry.part && entry.name && !entry.bare && (
        <span className="xw-slide-name">{entry.name}</span>
      )}
    </button>
  );
}

/* Кадр перерисовывается, только когда меняется то, что на нём: при листании это два-три кадра из всей ленты, а не все (замер листания ×4, 14.12.2026). */
const sameBadge = (a, b) => (!a && !b) || (Boolean(a && b) && a.label === b.label && a.play === b.play && a.live === b.live);
const Slide = memo(SlideView, (before, after) => Object.keys(after).every((key) => (key === "badge" ? sameBadge(before.badge, after.badge) : Object.is(before[key], after[key]))));

export default function CardGallery({
  view,
  items,
  active,
  onActive,
  onOpen,
  badgeOf,
  liveOf = null,
  tileWait = false,
  skyOf = null,
  cover = "",
  stage = null,
  onStop = null,
  onDead = null,
  kindLabel = "",
  fit = false,
}) {
  const count = items.length;
  const at = Math.min(Math.max(active, 0), Math.max(count - 1, 0));
  const first = useRef(null);
  const root = useRef(null);
  const width = useStageThumbWidth(first, count > 0);
  const playing = Boolean(stage);
  const [barSlot, setBarSlot, barHeld] = useHeldRow();
  const [setLiveNode, liveSettled] = useLiveSettled();
  /* Картинка плитки, по которой открыли страницу: в первом кадре, пока его своя картинка едет (`SlideView`, `tile`). */
  const tile = tilePictureOf(view.mod);
  /* Кадр с живой петлёй в галерее есть — под кадрами стоит ряд её строки выбора (`useHeldRow`). */
  const barRow = Boolean(liveOf) && items.some((entry) => liveOf(entry));
  /* Один кадр, и это петля (трассер, попадания, килл): галерея без своей рамки и подсветки — кадр стоит сам, не в коробке (владелец 18.12.2026, «карточка в карточке»). */
  const loneLoop = count === 1 && Boolean(liveOf) && Boolean(loopCardModeOfPart(liveOf(items[0]) || null));
  const quiet = useMemo(() => ({ mod: view.mod.id, until: performance.now() + SKY_QUIET_MS }), [view.mod.id]);
  /* Кадр сменили — городок ждёт, пока листание не кончится: срок сдвигается, `useCalm` перечитывает его по своему таймеру. */
  const settled = useRef(at);
  useEffect(() => {
    if (settled.current === at) return;
    settled.current = at;
    quiet.until = Math.max(quiet.until, performance.now() + SKY_SETTLE_MS);
  }, [at, quiet]);
  /* Нажатие на кадр читает свежие обработчики, а сама функция для кадров не меняется: иначе каждый кадр перерисовывался бы при каждом листании. */
  const latestPick = useRef(null);
  const onPick = useCallback((index) => latestPick.current(index), []);
  /*
   * Вид запустили из панели «Состав», когда страница прокручена ниже галереи: кадр выезжает в поле зрения. В поле зрения ведётся сам ряд с кадром (`.xw-reel`),
   * а не вся галерея: лента миниатюр под кадром на 1600 × 900 в окно не входит, и `nearest` по всей галерее сдвигал страницу на ~40 px при каждом запуске,
   * уводя строку «Каталог · Редуксы / Установить» под гирлянду (16.12.2026). Кадр и так виден — страница стоит.
   */
  /*
   * Ряд с кадром целиком в окне — ехать некуда, и `scrollIntoView` не зовётся: он сам считает раскладку посреди смены кадра, а у ганпака вид встаёт на каждой
   * смене ствола (профиль 19.12.2026: ~9 мс раскладки на смену при ×1, до ~36 мс при ×4 — тот самый долгий кадр смены). Виден ли ряд, знает наблюдатель
   * пересечений: он отвечает после отрисовки и раскладку не дёргает. Нет наблюдателя или ответа ещё не было — по-старому, ряд ведётся в поле зрения.
   */
  const reelInView = useRef(false);
  const hasFrames = count > 0;
  useEffect(() => {
    const frame = root.current?.querySelector(".xw-reel") || root.current;
    if (!frame || typeof IntersectionObserver !== "function") return undefined;
    const watch = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        reelInView.current = Boolean(entry?.isIntersecting) && entry.intersectionRatio >= REEL_SHOWN;
      },
      { threshold: [0, REEL_SHOWN] },
    );
    watch.observe(frame);
    return () => {
      watch.disconnect();
      reelInView.current = false;
    };
  }, [hasFrames]);
  useEffect(() => {
    if (!playing || reelInView.current) return;
    const frame = root.current?.querySelector(".xw-reel") || root.current;
    frame?.scrollIntoView?.({ block: "nearest" });
  }, [playing]);
  /* Соседние кадры с роликом — заранее: переход на них не ждёт сети. */
  const nearbyLoops = JSON.stringify(
    (liveOf && count > 1 ? [(at + 1) % count, (at + count - 1) % count] : []).flatMap((index) => {
      const part = liveOf(items[index]);
      const mode = part ? loopCardModeOfPart(part) : "";
      return mode ? [[mode, knownWeaponGroups(part, mode)]] : [];
    }),
  );
  useEffect(() => {
    for (const [mode, weaponGroups] of JSON.parse(nearbyLoops)) void prepareCardLoop(mode, { weaponGroups });
  }, [nearbyLoops, at]);
  if (count === 0) return null;
  /* Метка кадра считается один раз на всю галерею: её читают кадр, подпись и лента. */
  const badges = items.map(badgeOf);

  const step = (shift) => onActive((at + shift + count) % count);
  const onKeyDown = (event) => {
    if (count < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight"))
      return;
    /* Стрелки внутри вида (ползунок часов неба, переключатель прицела, 3D) — его, а не галереи. */
    if (event.target?.closest?.(".xw-live, .xw-bar-row")) return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  };
  latestPick.current = (index) => (index === at ? onOpen(index) : onActive(index));
  const stop = () => {
    onStop?.();
    root.current?.focus({ preventScroll: true });
  };
  return (
    <div
      ref={root}
      /* Вид идёт — признаком `data-playing`, а не классом `is-playing`: на этот класс в мастерской есть правило `.studio-preview-stage:not(.is-playing) *`,
         и по нему смена класса у любого узла пересчитывает стили всего его поддерева. У галереи это ~450 узлов дважды на каждой смене ствола
         (трасса 19.12.2026: 7–11 мс при ×1 на смену кадра — почти весь долгий кадр смены). */
      className={`xw-gallery is-stage${count === 1 ? " is-single" : ""}${loneLoop ? " is-lone-loop" : ""}`}
      data-playing={playing ? "" : undefined}
      role="group"
      aria-roledescription="carousel"
      aria-label={view.cardCopy.frames}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      {/* Ряд кадров со стрелками: стрелки стоят по середине кадра, а подпись и лента идут ниже. */}
      <div className="xw-reel">
      {/* Ряд режет лишнее сам (`overflow: hidden`): кадры не «вылезают» за ячейку, как их видит сверка экрана. */}
      <div className="xw-track">
        <div
          className="xw-strip"
          style={{ "--xw-shift": centredShift(at) }}
          data-audit-ignore="box-overflow"
        >
          {items.map((entry, index) => {
            const part = liveOf ? liveOf(entry) : null;
            return (
              <Slide
                key={entry.key}
                entry={entry}
                index={index}
                current={index === at}
                near={Math.abs(index - at) <= 1}
                view={view}
                badge={badges[index]}
                /* Запущенный вид закрывает кадр целиком: петля под ним не крутится зря. */
                live={playing && index === at ? null : part}
                loopPart={part}
                sky={skyOf ? skyOf(entry) : null}
                skyQuiet={quiet}
                playing={playing && index === at}
                fit={fit}
                cover={cover}
                width={width}
                onPick={onPick}
                onDead={onDead}
                frameRef={index === 0 ? first : undefined}
                tile={index === 0 ? tile : ""}
                liveSettled={liveSettled}
                tileWait={tileWait}
              />
            );
          })}
          {/*
           * Слой вида — внутри ряда, над своим слайдом (`left` в `big-slide.css` вычитает сдвиг ряда): едет вместе с рядом, а не встаёт на место
           * сразу, пока ряд ещё листается (17.12.2026, «два кадра сразу»). Пока ряд едет, на месте старого кадра — старый кадр, на месте нового — новый.
           */}
          {stage && (
            <div
              ref={setLiveNode}
              className="xw-live"
              role="region"
              aria-label={stage.label || view.mod.name}
              data-kind={stage.kind || undefined}
              data-view={stage.view || undefined}
              data-audit-ignore="box-overflow"
            >
              <FxBarSlot.Provider value={barSlot}>{stage.node}</FxBarSlot.Provider>
              {stage.label && (
                <span className="xw-live-chip" data-audit-ignore="caps">
                  {stage.label}
                </span>
              )}
              {stage.stoppable !== false && (
                <button
                  type="button"
                  className="xw-live-stop"
                  aria-label={tr("Остановить предпросмотр")}
                  title={tr("Остановить предпросмотр")}
                  onClick={stop}
                >
                  <Stop weight="fill" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {count > 1 && (
        <>
          <button
            type="button"
            className="xw-arrow is-left"
            aria-label={view.copy.previous}
            onClick={() => step(-1)}
          >
            <CaretLeft weight="light" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="xw-arrow is-right"
            aria-label={view.copy.next}
            onClick={() => step(1)}
          >
            <CaretRight weight="light" aria-hidden="true" />
          </button>
          <span
            className="xw-counter"
            aria-live="polite"
          >{`${at + 1} / ${count}`}</span>
        </>
      )}
      </div>
      {barRow ? <div className="xw-bar-row" ref={setBarSlot} style={barHeld ? { minHeight: barHeld } : undefined} /> : null}
      <FrameCaption view={view} items={items} at={at} badges={badges} kindLabel={kindLabel} />
      <FrameList view={view} items={items} at={at} cover={cover} badges={badges} onPick={onActive} />
    </div>
  );
}
