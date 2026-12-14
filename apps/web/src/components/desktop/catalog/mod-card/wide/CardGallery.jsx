import { Suspense, lazy, useEffect, useRef, useState } from "react";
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
import { PartSign } from "../part-face.jsx";
import OptimizationNotes from "./OptimizationNotes.jsx";
import { optimizationPart } from "../../../../../features/catalog/optimization-part.js";
import { tr } from "../../../../../locales/ui.js";
import { coverThumbUrl } from "../../../../../utils/cover-thumb.js";
import { youtubePosterUrl } from "../../../../../features/catalog/youtube-video.js";
import {
  nativeThumbTier,
  useStageThumbWidth,
} from "../../../../../utils/stage-photo.js";
import { knownWeaponGroups, loopCardModeOfPart, useKnownWeaponGroups } from "../../../../../features/live-loop/loop-preview-source.js";
import { loopQueryOfMode, prepareCardLoop, useLoopPoster } from "../../../../../features/live-loop/loop-poster.js";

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

const SHARE = 76;
const GAP_PX = 12;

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

// Сдвиг ряда: у первого кадра ноль, у последнего — его правый край у края галереи, между ними — по кадру. Один сдвиг на весь ряд (`.xw-strip`), проценты — от ширины самого ряда (= ширины
// галереи), поэтому кадр — 76 % и шаг — «76 % + зазор» без замеров. Раньше сдвиг и анимацию имел каждый кадр отдельно (14 переходов сразу): под нагрузкой они отставали друг от друга, кадр
// «не вставал на место», а щелчок по виду «текущему» попадал в соседний (жалоба владельца 22.11.2026: пустота рядом с шестым кадром, предпросмотр не открывается, листание рывками).
export const shiftOf = (at, count) => {
  if (count < 2 || at === 0) return "0px";
  const step = `(${SHARE}% + ${GAP_PX}px)`;
  if (at === count - 1)
    return `calc(${-(count - 1)} * ${step} + ${100 - SHARE}%)`;
  return `calc(${-at} * ${step})`;
};

function Slide({
  entry,
  index,
  at,
  view,
  badge,
  cover,
  width,
  live = null,
  loopPart = null,
  fit = false,
  onPick,
  onDead,
  frameRef,
}) {
  const { item } = entry;
  const tube = item.type === "youtube";
  const [tubeSize, setTubeSize] = useState("maxresdefault");
  const tubeSrc = tube && tubeSize ? youtubePosterUrl(item.id, tubeSize) : "";
  /* Часть без своей картинки (оптимизация): в кадре плитка программы, картинки по адресу у неё нет. */
  const sign = item.type === "sign";
  const src = tube ? tubeSrc : sign ? "" : posterOf(item, cover);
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
  const near = Math.abs(index - at) <= 1;
  return (
    <button
      ref={frameRef}
      type="button"
      className={`xw-slide${index === at ? " is-current" : ""}${badge?.play ? " is-video" : ""}${badge ? "" : " is-still"}`}
      aria-label={
        badge?.play
          ? badge.label || view.cardCopy.watchVideo
          : entry.name ||
            (badge?.live
              ? tr("Открыть живой предпросмотр")
              : `${tr("Кадр")} ${index + 1}`)
      }
      aria-current={index === at ? "true" : undefined}
      title={entry.name || view.captionOf?.(item) || undefined}
      onClick={() => onPick(index)}
      data-audit-ignore="box-overflow"
    >
      {sign ? (
        <span className="xw-slide-sign" aria-hidden="true">
          {optimizationPart(item.part) ? <OptimizationNotes part={item.part} language={view.language} /> : <PartSign part={item.part} />}
        </span>
      ) : src || clip || awaiting ? (
        <>
          {/* Серое место, пока кадр едет: плиты идут волной слева направо (скелет, `docs/3D.md`, правило 22). */}
          <PhotoSkeleton delay={skeletonDelay(index)} />
          {clip && (
            <img
              key="clip"
              className="xw-slide-image"
              src={clip}
              alt={index === at ? view.mod.name : ""}
              data-photo=""
              data-loop-poster=""
              draggable="false"
              loading={near ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={index === at ? "high" : "low"}
              onError={() => setBrokenStill(clip)}
            />
          )}
          {sized && !clip && !awaiting && (
            <img
              ref={fit ? art.ref : undefined}
              className="xw-slide-image"
              data-fit={fit ? art.mode : undefined}
              data-fit-ready={fit ? String(art.ready) : undefined}
              style={fit && art.mode === "fill" ? art.style : undefined}
              src={sized}
              alt={index === at ? view.mod.name : ""}
              data-photo=""
              draggable="false"
              loading={near ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={index === at ? "high" : "low"}
              onLoad={
                tube
                  ? (event) => {
                      if (event.currentTarget.naturalWidth > 120) return;
                      /* Заглушка и вместо средней картинки — ролика на YouTube нет: слайд мёртвый. */
                      if (tubeSize === "hqdefault") onDead?.(entry.key);
                      nextTube();
                    }
                  : undefined
              }
              onError={(event) => {
                /* Постер YouTube не доехал по сети (`error`) — ролик, может быть, жив: берётся другой размер, слайд остаётся. */
                if (tube) return nextTube();
                view.dropMedia?.(item.src);
                if (item.type === "image" && event.currentTarget.dataset.photoDead) onDead?.(entry.key);
              }}
            />
          )}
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
      {live && index === at ? (
        <Suspense fallback={null}>
          <LoopCardFrame part={live} />
        </Suspense>
      ) : null}
      {badge?.play && (
        <span className="xw-slide-play" aria-hidden="true">
          <Play weight="fill" />
        </span>
      )}
      {/* На кадре с живой петлёй плашки нет (владелец, 12.12.2026): что за кадр — только в подсказке (`title`), надпись на картинке не нужна. */}
      {label && badge && !loopPart && (
        <span className="xw-slide-chip" data-audit-ignore="caps">
          {label}
        </span>
      )}
      {entry.optimization && !sign ? <OptimizationNotes part={entry.optimization} language={view.language} band /> : null}
      {entry.part && entry.name && !entry.bare && (
        <span className="xw-slide-name">{entry.name}</span>
      )}
    </button>
  );
}

export default function CardGallery({
  view,
  items,
  active,
  onActive,
  onOpen,
  badgeOf,
  liveOf = null,
  cover = "",
  stage = null,
  onStop = null,
  onDead = null,
  fit = false,
}) {
  const count = items.length;
  const at = Math.min(Math.max(active, 0), Math.max(count - 1, 0));
  const first = useRef(null);
  const root = useRef(null);
  const width = useStageThumbWidth(first, count > 0);
  const playing = Boolean(stage);
  /* Вид запустили из панели «Состав», когда страница прокручена ниже галереи: кадр выезжает в поле зрения. */
  useEffect(() => {
    if (playing) root.current?.scrollIntoView?.({ block: "nearest" });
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

  const step = (shift) => onActive((at + shift + count) % count);
  const onKeyDown = (event) => {
    if (count < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight"))
      return;
    /* Стрелки внутри вида (ползунок часов неба, переключатель прицела, 3D) — его, а не галереи. */
    if (event.target?.closest?.(".xw-live")) return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  };
  const pick = (index) => (index === at ? onOpen(index) : onActive(index));
  const stop = () => {
    onStop?.();
    root.current?.focus({ preventScroll: true });
  };
  /* Слой вида — ровно на месте текущего кадра: у последнего из нескольких кадр прижат к правому краю (`shiftOf`), у остальных — к левому. */
  const place = count > 1 && at === count - 1 ? " is-end" : "";

  return (
    <div
      ref={root}
      className={`xw-gallery${count === 1 ? " is-single" : ""}${playing ? " is-playing" : ""}`}
      role="group"
      aria-roledescription="carousel"
      aria-label={view.cardCopy.frames}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      {/* Ряд режет лишнее сам (`overflow: hidden`), а сдвиг стоит на каждом кадре: кадры не «вылезают» за ячейку, как их видит сверка экрана. */}
      <div className="xw-track">
        <div
          className="xw-strip"
          style={{ "--xw-shift": shiftOf(at, count) }}
          data-audit-ignore="box-overflow"
        >
          {items.map((entry, index) => {
            const part = liveOf ? liveOf(entry) : null;
            return (
              <Slide
                key={entry.key}
                entry={entry}
                index={index}
                at={at}
                view={view}
                badge={badgeOf(entry)}
                /* Запущенный вид закрывает кадр целиком: петля под ним не крутится зря. */
                live={playing && index === at ? null : part}
                loopPart={part}
                fit={fit}
                cover={cover}
                width={width}
                onPick={pick}
                onDead={onDead}
                frameRef={index === 0 ? first : undefined}
              />
            );
          })}
        </div>
        {stage && (
          <div
            className={`xw-live${place}`}
            role="region"
            aria-label={stage.label || view.mod.name}
            data-kind={stage.kind || undefined}
            data-audit-ignore="box-overflow"
          >
            {stage.node}
            {stage.label && (
              <span className="xw-live-chip" data-audit-ignore="caps">
                {stage.label}
              </span>
            )}
            <button
              type="button"
              className="xw-live-stop"
              aria-label={tr("Остановить предпросмотр")}
              title={tr("Остановить предпросмотр")}
              onClick={stop}
            >
              <Stop weight="fill" aria-hidden="true" />
            </button>
          </div>
        )}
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
  );
}
