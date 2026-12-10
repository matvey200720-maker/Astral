import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import Garland from "./Garland.jsx";
import { LineGrove } from "./LineFir.jsx";

// Гирлянды «местами» (владелец 22.11: не одной ниткой под заголовком): нить поперёк верха или низа блока (вертикальная спираль рейки —
// `RailSpiral.jsx`). Нить — тот же `Garland`, что под шапкой окна (неровные провисы, мелкие цветные диоды, вспышки по очереди);
// блок-хозяин даёт позицию (`useAnchored`), нить абсолютная и мимо мыши, раскладку не двигает. Здесь же угловая сценка с ёлками.
function useSize(host) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!host) return undefined;
    const measure = () => {
      const next = {
        w: Math.round(host.offsetWidth),
        h: Math.round(host.offsetHeight),
      };
      setSize((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const watcher = new ResizeObserver(measure);
    watcher.observe(host);
    return () => watcher.disconnect();
  }, [host]);
  return size;
}

/** Нить поперёк блока: `edge` — "top" (провисает вниз от верхней кромки) или "bottom" (над нижней кромкой). */
export function HostGarland({ host, edge = "top", inset = 0 }) {
  useAnchored(host);
  const { w } = useSize(host);
  if (!host || w < 120) return null;
  return createPortal(
    <Garland
      width={w - inset * 2}
      className={`xw-strand is-${edge}`}
      style={{ left: inset }}
    />,
    host,
  );
}

const CORNER_CARDS = ".catalog-mod-card, .ui-media-card, .selective-tile";

/**
 * Две контурные ёлки на волне сугроба в правом нижнем углу страницы, где карточки кончились раньше низа (каталог с малым числом модов).
 * Рисуется, только пока под самой нижней карточкой остаётся не меньше 190 px: иначе углом займутся карточки.
 */
export function CornerGrove({ host }) {
  useAnchored(host);
  const [free, setFree] = useState(false);
  useLayoutEffect(() => {
    if (!host) return undefined;
    let timer = 0;
    const measure = () => {
      const box = host.getBoundingClientRect();
      let lowest = box.top;
      for (const card of host.querySelectorAll(CORNER_CARDS))
        lowest = Math.max(lowest, card.getBoundingClientRect().bottom);
      setFree(box.height > 420 && box.bottom - lowest >= 190);
    };
    const queue = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 120);
    };
    measure();
    const mutations = new MutationObserver(queue);
    mutations.observe(host, { childList: true, subtree: true });
    const watcher =
      typeof ResizeObserver === "function" ? new ResizeObserver(queue) : null;
    watcher?.observe(host);
    return () => {
      window.clearTimeout(timer);
      mutations.disconnect();
      watcher?.disconnect();
    };
  }, [host]);
  if (!host || !free) return null;
  return createPortal(
    <LineGrove
      seed="catalog"
      grove="two"
      height={104}
      className="xw-firs-corner"
    />,
    host,
  );
}
