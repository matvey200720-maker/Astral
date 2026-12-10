/*
 * Проёмы помещения для полёта изнутри (`orbit-stage.js`, `collideWalls`): стены, пол и потолок камеру держат, а двери, стеклянные створки в
 * проёмах и сами проёмы пропускают (слово владельца 01.12.2026: «ходить через двери, не через стенки»). Проём — многоугольник портала
 * помещения (оси сцены). Пропускается то, что стоит в его толщине и смотрит вдоль него: створка и стекло — да, пол у порога, косяк и стена
 * рядом — нет. Вещь, привязанная к порталу (дверь, рама), — с любой гранью и дальше от плоскости (распахнутая створка), но тоже только внутри
 * контура: широкая рама с куском стены вне проёма держит. Так же — модель двери по имени (`doorModel`), даже не привязанная к порталу: у казино Majestic
 * двойная дверь Главного зала (`vw_prop_vw_casino_door_01a`) стоит в тамбуре на 0,8–0,9 м за плоскостью проёма, и камера в неё упиралась с обеих
 * сторон (пролёт стенда 02.12.2026). Чистый модуль без three.
 */

/* Насколько в обе стороны от плоскости проёма может стоять створка (толщина стены), м. */
const SLAB = 0.6;
/* Для вещи, привязанной к порталу: распахнутая створка стоит дальше от плоскости, м. */
const SWING = 1.5;
/* Насколько внутрь контура считать проёмом: косяк по самому краю держит, м. */
const MARGIN = 0.03;
/* Грань смотрит вдоль проёма, когда её нормаль не дальше ~45° от нормали проёма. */
const ALONG = 0.7;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const length = Math.hypot(...a);
  return length > 1e-6 ? a.map((value) => value / length) : null;
};

/* Плоскость контура (метод Ньюэлла — не зависит от первых трёх точек) и его точки в осях плоскости. */
function planeOf(corners) {
  if (!(corners?.length >= 3)) return null;
  const normal = [0, 0, 0];
  corners.forEach((a, at) => {
    const b = corners[(at + 1) % corners.length];
    normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
    normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
    normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
  });
  const n = unit(normal);
  const origin = corners[0];
  const u = unit(sub(corners[1], origin));
  if (!n || !u) return null;
  const v = unit(cross(n, u));
  if (!v) return null;
  const flat = corners.map((point) => {
    const d = sub(point, origin);
    return [dot(d, u), dot(d, v)];
  });
  return { n, origin, u, v, flat };
}

/* Точка внутри контура и не ближе `MARGIN` к его краю. */
function inside(flat, x, y) {
  let within = false;
  for (let at = 0, last = flat.length - 1; at < flat.length; last = at++) {
    const [ax, ay] = flat[at];
    const [bx, by] = flat[last];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      within = !within;
    const ex = bx - ax;
    const ey = by - ay;
    const length = ex * ex + ey * ey;
    const t = length ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / length)) : 0;
    if (Math.hypot(x - ax - t * ex, y - ay - t * ey) < MARGIN) return false;
  }
  return within;
}

/** Модель двери по имени (`v_ilev_cd_door`, `vw_prop_vw_casino_door_01a`, `v_ilev_gtdoor`): в проёме она проходится, как привязанная к порталу. */
export const doorModel = (name) => /door/i.test(String(name || ""));

/** `openings` — многоугольники проёмов; `through(точка, нормаль грани, привязана ли вещь к порталу)` — пропустить ли это попадание луча полёта. */
export function createPassages(openings) {
  const planes = (openings || []).map(planeOf).filter(Boolean);
  return {
    count: planes.length,
    through(point, normal, attached = false) {
      for (const plane of planes) {
        const d = sub(point, plane.origin);
        if (Math.abs(dot(d, plane.n)) > (attached ? SWING : SLAB)) continue;
        if (!attached && Math.abs(dot(normal, plane.n)) < ALONG) continue;
        if (inside(plane.flat, dot(d, plane.u), dot(d, plane.v))) return true;
      }
      return false;
    },
  };
}
