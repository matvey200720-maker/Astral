import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import Frost from "./Frost.jsx";
import Garland from "./Garland.jsx";
import Snow from "./Snow.jsx";
import SnowDrift from "./SnowDrift.jsx";

// Зимний набор окна и выезжающей панели (владелец 25.11: «вставить в интерьер… чтобы оно соответствовало Astral, а не просто, что
// открываешь — это как другое окно»): нить огней по верхней кромке, сугроб по нижней, иней там, где нет текста, у выезжающей
// панели — свой падающий снег. Всё лежит внутри самой панели, поэтому появляется, едет и пропадает вместе с ней.
//
// `strand: "window"` — нить той же длины и в том же положении, что верхняя гирлянда окна: у подложки замка она заменяет нить
// окна без шва. `strand: false` — своей нити нет (у корзины над панелью стоит сама гирлянда окна). Без `strand` нить своя,
// по ширине окна.

// Место хозяина в окне без учёта сдвигов анимации въезда: по раскладке, а не по экранному прямоугольнику.
function layoutBox(element) {
  let x = 0;
  let node = element;
  while (node) {
    x += node.offsetLeft;
    node = node.offsetParent;
  }
  return { left: x, width: element.offsetWidth };
}

function useBox(host) {
  const [box, setBox] = useState({ left: 0, width: 0, view: 0 });
  useLayoutEffect(() => {
    if (!host) return undefined;
    const measure = () => {
      const next = { ...layoutBox(host), view: window.innerWidth };
      setBox((prev) =>
        prev.left === next.left &&
        prev.width === next.width &&
        prev.view === next.view
          ? prev
          : next,
      );
    };
    measure();
    window.addEventListener("resize", measure);
    const watcher =
      typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    watcher?.observe(host);
    return () => {
      window.removeEventListener("resize", measure);
      watcher?.disconnect();
    };
  }, [host]);
  return box;
}

/** Где висит нить: у `strand: "window"` — вся ширина окна со сдвигом на левый край панели, иначе своя по ширине панели. */
export function strandPlace(box, strand) {
  if (strand === "window")
    return { width: box.view, left: -Math.round(box.left) };
  return { width: Math.max(0, box.width - 24), left: 12 };
}

function Strand({ host, strand }) {
  const box = useBox(host);
  const place = strandPlace(box, strand);
  if (box.width < 160 || place.width < 140) return null;
  return createPortal(
    <div className="xw-window-strand" aria-hidden="true">
      <Garland width={place.width} style={{ left: place.left }} />
    </div>,
    host,
  );
}

export default function WindowKit({ host, spec, seed, garland = true }) {
  useAnchored(host);
  // метка на хозяине даёт место под нить и сугроб (`winter.css`); снимается вместе с набором
  useLayoutEffect(() => {
    if (!host) return undefined;
    host.setAttribute("data-xw-window", spec.kind);
    return () => host.removeAttribute("data-xw-window");
  }, [host, spec.kind]);
  if (!host) return null;
  return (
    <>
      {garland && spec.strand !== false && (
        <Strand host={host} strand={spec.strand} />
      )}
      {spec.drift
        ? createPortal(<SnowDrift seed={seed} height={spec.drift} clip />, host)
        : null}
      {spec.frost && (
        <Frost host={host} seed={seed} variant={spec.frost} avoid />
      )}
      {spec.kind === "drawer" &&
        createPortal(<Snow className="xmas-snow-page" single />, host)}
    </>
  );
}
