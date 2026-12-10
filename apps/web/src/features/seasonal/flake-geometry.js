// Снежинки зимнего оформления: геометрия трёх рисунков, общая у холста падающего снега и у значков (`Flake.jsx`).
// Один язык линий на всё окно: шесть лучей, штрих 1 px при размере 24, концы скруглены. Чистые функции без DOM.
//
// Рисунки (радиус 10 в квадрате −12…12):
//   a — «ёлочка»: шесть лучей с одной парой боковых веточек;
//   b — «звезда»: две пары веточек и маленькие «усы» на концах — самая узнаваемая;
//   c — «пластинка»: шестиугольное кольцо внутри лучей, короткие засечки.
export const FLAKE_DESIGNS = Object.freeze(["a", "b", "c"]);

const RADIUS = 10;
const round1 = (value) => Math.round(value * 10) / 10;

const DESIGNS = {
  a: { reach: 1, twigs: [{ at: 0.56, len: 0.34 }], ring: 0, tip: 0 },
  b: {
    reach: 1,
    twigs: [
      { at: 0.36, len: 0.22 },
      { at: 0.64, len: 0.32 },
    ],
    ring: 0,
    tip: 0.16,
  },
  c: { reach: 0.94, twigs: [{ at: 0.8, len: 0.16 }], ring: 0.5, tip: 0 },
};

// Точка на расстоянии `distance` от центра по направлению `angle` (радианы, 0 — вправо, вверх — отрицательное y).
const polar = (distance, angle) => [
  distance * Math.cos(angle),
  distance * Math.sin(angle),
];

const segment = (from, to) =>
  `M${round1(from[0])} ${round1(from[1])}L${round1(to[0])} ${round1(to[1])}`;

/** Путь снежинки `design` (a, b, c) в квадрате −12…12: только штрихи, без заливки. */
export function flakePath(design = "b") {
  const spec = DESIGNS[design] ?? DESIGNS.b;
  const parts = [];
  for (let arm = 0; arm < 6; arm += 1) {
    const angle = (arm * Math.PI) / 3 - Math.PI / 2;
    const end = polar(RADIUS * spec.reach, angle);
    parts.push(segment([0, 0], end));
    for (const twig of spec.twigs) {
      const root = polar(RADIUS * spec.reach * twig.at, angle);
      for (const side of [-1, 1]) {
        const away = angle + (side * Math.PI) / 3;
        const tip = [
          root[0] + RADIUS * twig.len * Math.cos(away),
          root[1] + RADIUS * twig.len * Math.sin(away),
        ];
        parts.push(segment(root, tip));
      }
    }
    if (spec.tip) {
      for (const side of [-1, 1]) {
        const away = angle + (side * Math.PI * 3) / 4;
        const tip = [
          end[0] + RADIUS * spec.tip * Math.cos(away),
          end[1] + RADIUS * spec.tip * Math.sin(away),
        ];
        parts.push(segment(end, tip));
      }
    }
  }
  if (spec.ring) {
    const ring = [];
    for (let corner = 0; corner < 6; corner += 1) {
      const angle = (corner * Math.PI) / 3 - Math.PI / 2;
      ring.push(polar(RADIUS * spec.ring, angle));
    }
    parts.push(
      `${ring.map((p, i) => `${i ? "L" : "M"}${round1(p[0])} ${round1(p[1])}`).join("")}Z`,
    );
  }
  return parts.join("");
}

/** Рисунок для места: детерминированно по числу (seed), чтобы соседние снежинки не повторяли друг друга. */
export const designOf = (seed) =>
  FLAKE_DESIGNS[Math.abs(Math.trunc(seed)) % FLAKE_DESIGNS.length];
