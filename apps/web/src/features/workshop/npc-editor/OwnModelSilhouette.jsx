/*
 * Контур «спереди» (14.12.2026): штатный NPC и своя модель одной мерой, рядом — на глаз видно рост и ширину.
 * Контур — это сетка низкой детализации самой модели (главный процесс присылает её готовой), а не рисунок от руки.
 * Треугольники приведены к одному обходу, поэтому весь контур — один путь без швов.
 */

import { useMemo } from "react";
import { tr, useTr } from "../../../locales/ui.js";

const pathOf = ({ xy, indices }) => {
  const parts = [];
  for (let at = 0; at + 2 < indices.length; at += 3) {
    const a = indices[at] * 2;
    const b = indices[at + 1] * 2;
    const c = indices[at + 2] * 2;
    parts.push(
      `M${xy[a]} ${-xy[a + 1]}L${xy[b]} ${-xy[b + 1]}L${xy[c]} ${-xy[c + 1]}Z`,
    );
  }
  return parts.join("");
};

const extent = (shapes) => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { xy } of shapes)
    for (let at = 0; at + 1 < xy.length; at += 2) {
      minX = Math.min(minX, xy[at]);
      maxX = Math.max(maxX, xy[at]);
      minY = Math.min(minY, xy[at + 1]);
      maxY = Math.max(maxY, xy[at + 1]);
    }
  return { minX, maxX, minY, maxY };
};

/* `ratio` — рост, который показывает ползунок сейчас; контур нарисован при `custom.ratio`, разницу окно масштабирует само. */
export default function OwnModelSilhouette({ stock, custom, pivot, ratio }) {
  useTr();
  const stockPath = useMemo(() => (stock ? pathOf(stock) : ""), [stock]);
  const customPath = useMemo(() => (custom ? pathOf(custom) : ""), [custom]);
  const box = useMemo(() => {
    const shapes = [stock, custom].filter(Boolean);
    if (!shapes.length) return null;
    const { minX, maxX, minY, maxY } = extent(shapes);
    if (![minX, maxX, minY, maxY].every(Number.isFinite)) return null;
    const margin = 0.16;
    return `${minX - margin} ${-maxY - margin} ${maxX - minX + margin * 2} ${maxY - minY + margin * 2}`;
  }, [stock, custom]);
  if (!box) return null;
  const factor = custom?.ratio > 0 && ratio > 0 ? ratio / custom.ratio : 1;
  const transform =
    pivot && Math.abs(factor - 1) > 1e-6
      ? `translate(${pivot.x} ${-pivot.floor}) scale(${factor}) translate(${-pivot.x} ${pivot.floor})`
      : undefined;
  return (
    <figure className="npc-own-figure">
      <svg
        className="npc-own-silhouette"
        viewBox={box}
        preserveAspectRatio="xMidYMax meet"
        role="img"
        aria-label={tr("Контур модели рядом с контуром штатного NPC")}
      >
        <path className="npc-own-stock" d={stockPath} />
        <g transform={transform}>
          <path className="npc-own-custom" d={customPath} />
        </g>
      </svg>
      <figcaption className="npc-own-legend">
        <span className="npc-own-key npc-own-key-stock">
          {tr("Штатный NPC")}
        </span>
        <span className="npc-own-key npc-own-key-custom">
          {tr("Ваша модель")}
        </span>
      </figcaption>
    </figure>
  );
}
