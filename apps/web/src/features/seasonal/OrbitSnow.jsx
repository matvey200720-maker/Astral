import { useMemo } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import { rng, seedOf } from "./snow-kit.js";

// Снег на кольце знака обновления (экран «Обновление», карточка в углу, замок): лежит сверху по дуге кольца радиуса 92 в тех же
// координатах, что и кольцо (0…208), и повторяет его изгиб; толще у вершины, к краям дуги сходит на нет. Две-три короткие сосульки
// свисают внутрь кольца. Свет сверху слева: тень под снегом чуть правее. Кольцо и знак не двигаются, клики не ловит.
const CENTRE = 104;
const RING = 92;
const round1 = (value) => Math.round(value * 10) / 10;
const point = (radius, degrees) => {
  const a = (degrees * Math.PI) / 180;
  return [CENTRE + radius * Math.sin(a), CENTRE - radius * Math.cos(a)];
};

/** Геометрия дуги снега: тело, кромка и сосульки. Чистая функция по seed. */
export function orbitSnowShape(seed = 1) {
  const rand = rng(seedOf(`orbit:${seed}`));
  const span = 46 + rand() * 8;
  const lean = (rand() - 0.5) * 16;
  const phases = [rand() * 6.28, rand() * 6.28];
  const steps = 56;
  const outer = [];
  const inner = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = (i / steps) * 2 - 1;
    const degrees = lean + u * span;
    const bell = (1 - u * u) ** 0.8;
    const lump =
      1 +
      0.2 * Math.sin(i * 0.55 + phases[0]) +
      0.1 * Math.sin(i * 1.3 + phases[1]);
    const t = Math.max(0.6, 8.2 * bell * lump);
    outer.push(point(RING + 1.6 + t, degrees));
    inner.push(point(RING - 1.8, degrees));
  }
  const pts = [...outer, ...inner.reverse()];
  const body = `M${pts.map((p) => `${round1(p[0])} ${round1(p[1])}`).join("L")}Z`;
  const rim = `M${outer.map((p) => `${round1(p[0])} ${round1(p[1])}`).join("L")}`;
  const icicles = [];
  for (const at of [-0.45 + rand() * 0.2, 0.15 + rand() * 0.25]) {
    const [x, y] = point(RING - 1.6, lean + at * span);
    const w = 2.4 + rand() * 1.6;
    const len = 5 + rand() * 6;
    icicles.push(
      `M${round1(x - w / 2)} ${round1(y)}Q${round1(x - w * 0.2)} ${round1(y + len * 0.62)} ${round1(x + 0.4)} ${round1(y + len)}Q${round1(x + w * 0.22)} ${round1(y + len * 0.62)} ${round1(x + w / 2)} ${round1(y)}Z`,
    );
  }
  return { body, rim, icicles };
}

export default function OrbitSnow({ host }) {
  useAnchored(host);
  const shape = useMemo(
    () => orbitSnowShape(host?.dataset?.size || "lg"),
    [host],
  );
  if (!host) return null;
  return createPortal(
    <svg
      className="xw-orbit-snow"
      viewBox="0 0 208 208"
      focusable="false"
      aria-hidden="true"
    >
      <path
        d={shape.rim}
        fill="none"
        stroke="rgba(10,20,52,.5)"
        strokeWidth="2.2"
        transform="translate(1.2 2.6)"
      />
      <path d={shape.body} fill="url(#xs-orbit)" />
      <path d={shape.icicles.join("")} fill="url(#xs-ice)" />
      <path
        d={shape.rim}
        fill="none"
        stroke="#fff"
        strokeWidth="1"
        strokeLinecap="round"
        opacity=".8"
      />
    </svg>,
    host,
  );
}
