// Сцена живого фона «Орбиты» (17.12.2026, выбор владельца из четырёх видов): три наклонные тонкие орбиты вокруг звезды в кольце хода, на каждой
// своя светлая дуга с огоньком. Цвета нет: белый, красный — только у ошибки (DANGER). Сцена — объект { create(env) → состояние,
// frame(env, состояние, модель) } плюс настройки (fx.js). Модель кадра (m): t — время, dt — шаг, p — показанная доля хода 0…1, kind — вид
// кольца, geom — где кольцо, head — где голова дуги, burstAt — миг вспышки «Готово», uninstall — идёт удаление, still — кадр без движения (?motion=off).

const TAU = Math.PI * 2;

// [большая полуось в радиусах кольца хода, сплюснутость, наклон, оборотов в секунду (знак — направление), длина светлой дуги в долях круга, яркость]
const ORBITS = [
  [1.55, 0.34, -0.42, 0.045, 0.2, 1],
  [1.95, 0.4, 0.5, -0.03, 0.16, 0.8],
  [2.4, 0.28, -0.08, 0.02, 0.12, 0.6],
];
const TAIL = 10;

export const orbits = {
  seed: 41,
  sparkCount: 40,
  create({ rand }) {
    return { phase: ORBITS.map(() => rand() * TAU), speed: 1 };
  },
  frame({ ctx, glow, DANGER }, st, m) {
    if (!m.geom.ok) return;
    const rgb = m.danger ? DANGER : [255, 255, 255];
    const paint = (alpha) =>
      `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
    // Ход установки раскручивает орбиты, удаление крутит их назад, ошибка почти останавливает.
    const working = m.kind === "progress" || m.kind === "wait";
    const goal =
      (m.kind === "error" ? 0.25 : working ? 3 : 1) * (m.uninstall ? -1 : 1);
    st.speed += (goal - st.speed) * (1 - Math.exp(-m.dt * 2));
    // «Готово»: орбиты на миг светлеют.
    const age = m.t - m.burstAt;
    const lift =
      m.kind === "done" && age >= 0 && age < 1.6
        ? 1 + 1.4 * (1 - age / 1.6)
        : 1;
    const { cx, cy, r } = m.geom;
    const soft = glow(rgb);
    ctx.lineCap = "round";
    ORBITS.forEach(([reach, flat, tilt, rev, span, weight], at) => {
      st.phase[at] += rev * TAU * st.speed * m.dt;
      const rx = r * reach;
      const ry = rx * flat;
      const turn = tilt + Math.sin(m.t * 0.07 + at * 2) * 0.05;
      const dir = rev * st.speed >= 0 ? 1 : -1;
      // Сама орбита: волосяная линия.
      ctx.lineWidth = 1;
      ctx.strokeStyle = paint((0.07 + 0.04 * weight) * lift);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, turn, 0, TAU);
      ctx.stroke();
      // Светлая дуга с хвостом за огоньком.
      const step = (span * TAU) / TAIL;
      ctx.lineWidth = 1.5;
      for (let j = 0; j < TAIL; j += 1) {
        const from = st.phase[at] - dir * (j + 1) * step;
        const to = st.phase[at] - dir * j * step;
        ctx.strokeStyle = paint(
          Math.pow(1 - j / TAIL, 1.6) * 0.55 * weight * lift,
        );
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          rx,
          ry,
          turn,
          Math.min(from, to),
          Math.max(from, to),
        );
        ctx.stroke();
      }
      // Огонёк на голове дуги.
      const [hx, hy] = [
        Math.cos(st.phase[at]) * rx,
        Math.sin(st.phase[at]) * ry,
      ];
      const px = cx + hx * Math.cos(turn) - hy * Math.sin(turn);
      const py = cy + hx * Math.sin(turn) + hy * Math.cos(turn);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.85 * weight;
      ctx.drawImage(soft, px - 9, py - 9, 18, 18);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = paint(0.95 * weight);
      ctx.beginPath();
      ctx.arc(px, py, 1.7, 0, TAU);
      ctx.fill();
    });
  },
};
