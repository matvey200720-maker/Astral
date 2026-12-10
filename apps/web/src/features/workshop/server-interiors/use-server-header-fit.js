import { useLayoutEffect } from "react";

/*
 * Шапка редактора интерьера — то, чего нет у общей (`EditorShell`): выбранное помещение всегда на виду в ленте видов (открыли редактор, сменили помещение,
 * сузили окно), обрезанное имя пака показывает себя целиком по наведению, а от строки места не остаётся обрезка в букву-две.
 */

const EDITOR = ".server-interiors-editor";
const TRACK = `${EDITOR} .ui-editor-tabs .ui-rail-track`;
const CHOSEN = ".ui-editor-scene > .ui-segment.is-active";
const NAME = `${EDITOR} .ui-editor-title > h1`;
const PLACE = `${EDITOR} .ui-editor-title > small`;
/* Доли пикселя не двигаем: прокрутка всё равно округлит, и лента дрожала бы на каждом замере. */
const SLACK = 0.5;

/* Насколько прокрутить дорожку, чтобы пункт стал виден целиком; уже виден — 0. Пункт шире дорожки — по её левому краю. */
export function railShift(track, item) {
  if (item.left < track.left || item.width > track.width)
    return item.left - track.left;
  return Math.max(0, item.right - track.right);
}

/* Что должно быть видно: сам пункт, а у крайнего — и край рамки переключателя. Иначе остаются 2–3 px прокрутки, и стрелка ленты зовёт туда, где ничего нет. */
function visiblePart(chosen) {
  const item = chosen.getBoundingClientRect();
  const frame = chosen.parentElement.getBoundingClientRect();
  const list = chosen.parentElement.querySelectorAll(":scope > .ui-segment");
  const left = chosen === list[0] ? Math.min(item.left, frame.left) : item.left;
  const right =
    chosen === list[list.length - 1]
      ? Math.max(item.right, frame.right)
      : item.right;
  return { left, right, width: right - left };
}

/* Замер сейчас и при каждой перемене размера названных узлов. */
function follow(nodes, measure) {
  measure();
  if (typeof ResizeObserver !== "function") return undefined;
  const watcher = new ResizeObserver(measure);
  nodes.forEach((node) => watcher.observe(node));
  return () => watcher.disconnect();
}

/* `segment` — что выбрано, `count` — сколько пунктов в переключателе (появляются вместе с каталогом), `label` — имя пака на языке окна. */
export function useServerHeaderFit({ segment, count, label }) {
  useLayoutEffect(() => {
    const track = document.querySelector(TRACK);
    if (!track) return undefined;
    /* Дорожка меняется и без окна: появились поля под стрелки, пришли подписи — поэтому смотрим и за ней, и за переключателем. */
    return follow([track, ...track.children], () => {
      const chosen = track.querySelector(CHOSEN);
      if (!chosen) return;
      const shift = railShift(
        track.getBoundingClientRect(),
        visiblePart(chosen),
      );
      if (Math.abs(shift) > SLACK) track.scrollBy({ left: shift });
    });
  }, [segment, count, label]);

  useLayoutEffect(() => {
    const name = document.querySelector(NAME);
    if (!name) return undefined;
    return follow([name], () => {
      if (name.scrollWidth > name.clientWidth) name.title = name.textContent;
      else name.removeAttribute("title");
    });
  }, [label]);

  /* Обрезанная строка уже двух кеглей — это одна буква: не показываем. Ширина за ней остаётся, раскладка не прыгает. Одной шириной в CSS не обойтись:
     короткая строка («Зал»), помещающаяся целиком, тоже узкая. */
  useLayoutEffect(() => {
    const place = document.querySelector(PLACE);
    if (!place) return undefined;
    return follow([place], () => {
      const size = parseFloat(getComputedStyle(place).fontSize) || 12;
      const sliver =
        place.scrollWidth > place.clientWidth && place.clientWidth < 2 * size;
      place.style.visibility = sliver ? "hidden" : "";
    });
  }, [label, segment]);
}
