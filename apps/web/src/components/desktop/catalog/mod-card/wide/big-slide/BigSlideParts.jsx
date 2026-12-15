import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ImageSquare, YoutubeLogo } from "../../../../../ui/icons.jsx";
import { PartSign } from "../../part-face.jsx";
import { tr } from "../../../../../../locales/ui.js";
import { coverThumbUrl } from "../../../../../../utils/cover-thumb.js";
import { youtubePosterUrl } from "../../../../../../features/catalog/youtube-video.js";

/* Подписи и лента большого слайда: что на кадре и остальные кадры. Открывает вид щелчок по самому кадру, кнопок здесь нет. */

/* Название кадра: имя части, вид мода («Прицел»), иначе раздел. */
export const frameTitle = (view, entry, kindLabel) => entry?.name || kindLabel || view.kicker || view.mod.name;

const thumbOf = (entry, cover) => {
  const { item } = entry;
  if (item.type === "youtube") return youtubePosterUrl(item.id, "mqdefault");
  if (item.type === "sign") return "";
  const src = item.type === "sky" ? cover : item.type === "clip" ? item.poster || cover : item.type === "video" ? item.poster || item.thumbnail || cover : item.src || cover;
  return src ? coverThumbUrl(src, 360) : "";
};

/* Над названием — вид мода (у кадра с именем части), под ним — метка кадра. «Живой предпросмотр» словами не пишется (владелец, 12.12.2026): об этом говорит значок ▶ на кадре. */
const kindOf = (view, entry, kindLabel) => (entry.name && (kindLabel || view.kicker)) || "";
const metaOf = (view, entry, badge, kindLabel) => (badge?.label && !badge.live && badge.label !== frameTitle(view, entry, kindLabel) ? badge.label : "");

/* Строка, которой нет у этого кадра, но есть у соседнего, остаётся пустой: иначе при листании лента и страница под ней прыгают на строку. */
export function FrameCaption({ view, items, at, badges, kindLabel }) {
  const entry = items[at];
  const kind = kindOf(view, entry, kindLabel);
  const meta = metaOf(view, entry, badges[at], kindLabel);
  return (
    <div className="xw-cap">
      {kind || items.some((other) => kindOf(view, other, kindLabel)) ? (
        <span className="xw-cap-kind" data-audit-ignore="caps" aria-hidden={kind ? undefined : true}>
          {kind || "\u00a0"}
        </span>
      ) : null}
      <strong className="xw-cap-title">{frameTitle(view, entry, kindLabel)}</strong>
      {meta || items.some((other, index) => metaOf(view, other, badges[index], kindLabel)) ? (
        <span className="xw-cap-meta" aria-hidden={meta ? undefined : true}>
          {meta || "\u00a0"}
        </span>
      ) : null}
    </div>
  );
}

/* Картинки ленты приезжают после открытия страницы: десяток миниатюр в самом открытии добавлял долгие кадры (замер ×4, 14.12.2026). До этого на их месте ровная плитка с подписью. */
const FILM_WAIT_MS = 1200;

function useAfterOpen(key) {
  const [opened, setOpened] = useState(null);
  useEffect(() => {
    let idle = 0;
    const show = () => setOpened(key);
    const timer = setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(show, { timeout: FILM_WAIT_MS });
      else show();
    }, FILM_WAIT_MS);
    return () => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [key]);
  return opened === key;
}

/* Миниатюра перерисовывается, только когда меняется сама: при листании это прежняя и новая текущая. */
const Thumb = memo(function Thumb({ entry, index, current, name, src, onPick }) {
  return (
    <button
      type="button"
      role="listitem"
      className={`xw-thumb${current ? " is-current" : ""}`}
      aria-current={current ? "true" : undefined}
      title={name}
      onClick={() => onPick(index)}
    >
      <span className={`xw-thumb-picture${entry.item.type === "sign" ? " is-sign" : ""}`} aria-hidden="true">
        {src !== null ? (
          src && <img src={src} alt="" loading="lazy" decoding="async" draggable="false" />
        ) : entry.item.type === "sign" ? (
          <PartSign part={entry.item.part} />
        ) : entry.item.type === "youtube" ? (
          <YoutubeLogo weight="fill" />
        ) : (
          <ImageSquare />
        )}
      </span>
      <span className="xw-thumb-name">{name}</span>
    </button>
  );
});

export function FrameList({ view, items, at, cover, badges, onPick }) {
  const pictures = useAfterOpen(view.mod.id);
  const latest = useRef(onPick);
  latest.current = onPick;
  const pick = useCallback((index) => latest.current(index), []);
  /* Миниатюра под фокусом клавиатуры: лента показывает её, а не текущий кадр. */
  const [focused, setFocused] = useState(null);
  if (items.length < 2) return null;
  const shown = focused ?? at;
  const step = "(var(--xw-thumb-w) + var(--xw-thumb-gap))";
  /* Лента не прокручивается (прокрутка перерисовывала всю страницу): ряд сам едет сдвигом, чтобы показанная миниатюра стояла посередине; пока ряд влезает, сдвиг нулевой. */
  const shift = `translateX(calc(-1 * clamp(0px, ${shown} * ${step} + var(--xw-thumb-w) / 2 - 50cqw, ${items.length} * ${step} - var(--xw-thumb-gap) - 100cqw)))`;
  const follow = (event) => {
    let keyboard = false;
    try {
      keyboard = event.target.matches(":focus-visible");
    } catch {
      keyboard = false;
    }
    if (keyboard) setFocused(Array.prototype.indexOf.call(event.currentTarget.children, event.target));
  };
  const leave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
  };
  return (
    <div className="xw-film" role="list" aria-label={view.cardCopy.frames} data-audit-ignore="box-overflow">
      {/* Ряд шириной по миниатюрам: стоит по центру, пока влезает, и едет за текущим кадром, когда нет. */}
      <div className="xw-film-row" style={{ transform: shift }} onFocus={follow} onBlur={leave}>
        {items.map((entry, index) => {
          const src = thumbOf(entry, cover);
          const badge = badges[index];
          const name = entry.name || (badge && !badge.live ? badge.label : "") || `${tr("Кадр")} ${index + 1}`;
          /* `null` — картинки у кадра нет вовсе (значок), пустая строка — она ещё не пришла (ровная плитка). */
          return <Thumb key={entry.key} entry={entry} index={index} current={index === at} name={name} src={src ? (pictures ? src : "") : null} onPick={pick} />;
        })}
        {/* Подсветка текущей — одна рамка поверх ряда: при листании она переезжает сдвигом, а миниатюры не перерисовываются (перекраска плитки перерисовывала всю страницу). */}
        <span className="xw-film-mark" aria-hidden="true" style={{ transform: `translateX(calc(${at} * (100% + var(--xw-thumb-gap))))` }} />
      </div>
    </div>
  );
}
