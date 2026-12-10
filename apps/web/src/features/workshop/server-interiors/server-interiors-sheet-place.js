/*
 * «Интерьеры серверов»: куда лететь камере к листу — к ближайшему крупному куску его поверхности, взглядом с его лица (01.12.2026). Рамка всей оболочки
 * для этого не годится: у большого зала камера летела в середину и листа не видела. Мелкий лист (хромовые зажимы стеклянных ограждений казино, у всего листа
 * 0,35 м² на три вещи — жалоба 02.12.2026, лист назывался «Стены у входа») собирается мелкими клетками и смотрится вблизи: с полутора–трёх метров зажим
 * в кадре — несколько точек, и залитый цвет не видно. Чистые функции без React и three.
 */

import { eyeInRoom, itemFocus, lineIsClear } from "../items-panel/items-focus.js";

/* Куски листа собираются по клеткам этого размера (м) и по стороне, в которую смотрит грань; у мелкого листа (самый крупный кусок меньше `SMALL_AREA` м²) — по клеткам `FINE_CELL`. */
const CELL = 2;
const FINE_CELL = 0.25;
const SMALL_AREA = 0.05;
/* Кусок меньше этого размера (диагональ рамки, м) смотрится вблизи. */
const TINY = 0.5;
/* Кусок меньше этой доли самого крупного не берётся; сколько ближайших пробовать. */
const MIN_SHARE = 0.15;
const TRIES = 12;
const FOV = 62;

const sideOf = (n) => {
  const [x, y, z] = n.map(Math.abs);
  const axis = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
  return `${axis}${n[axis] < 0 ? "-" : "+"}`;
};

/* Куски листа `sheet` в принятых сетках: `{ entity, area, centre, normal, min, max }`. */
function piecesOf(asset, sheet, accept, cell = CELL) {
  const name = String(sheet).toLowerCase();
  const found = new Map();
  for (const mesh of asset?.meshes || []) {
    if (String(asset.materials?.[mesh.material]?.name || "").toLowerCase() !== name) continue;
    if (!accept(mesh)) continue;
    const { positions, normals, indices } = mesh;
    for (let at = 0; at + 2 < indices.length; at += 3) {
      const [a, b, c] = [indices[at] * 3, indices[at + 1] * 3, indices[at + 2] * 3];
      const e1 = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
      const e2 = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
      const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const area = Math.hypot(...cross) / 2;
      if (!(area > 0)) continue;
      const corner = [a, b, c];
      const centre = [0, 1, 2].map((axis) => corner.reduce((sum, i) => sum + positions[i + axis], 0) / 3);
      const normal = normals ? [0, 1, 2].map((axis) => normals[a + axis] + normals[b + axis] + normals[c + axis]) : cross;
      const length = Math.hypot(...normal) || 1;
      const unit = normal.map((value) => value / length);
      const key = `${mesh.entity}|${sideOf(unit)}|${centre.map((value) => Math.floor(value / cell)).join(",")}`;
      let piece = found.get(key);
      if (!piece)
        found.set(key, (piece = { entity: mesh.entity, area: 0, centre: [0, 0, 0], normal: [0, 0, 0], min: [...centre], max: [...centre] }));
      piece.area += area;
      for (let axis = 0; axis < 3; axis += 1) {
        piece.centre[axis] += centre[axis] * area;
        piece.normal[axis] += unit[axis] * area;
        for (const i of corner) {
          piece.min[axis] = Math.min(piece.min[axis], positions[i + axis]);
          piece.max[axis] = Math.max(piece.max[axis], positions[i + axis]);
        }
      }
    }
  }
  return [...found.values()].map((piece) => {
    const length = Math.hypot(...piece.normal) || 1;
    return {
      ...piece,
      centre: piece.centre.map((value) => value / piece.area),
      normal: piece.normal.map((value) => value / length),
    };
  });
}

const pose = (eye, target) => {
  const look = target.map((value, axis) => value - eye[axis]);
  const span = Math.hypot(...look) || 1;
  return { eye, yaw: Math.atan2(look[0], look[1]), pitch: Math.asin(Math.max(-1, Math.min(1, look[2] / span))), fov: FOV };
};

/*
 * Глаза перед куском: у стены — от неё по нормали на высоте куска, у пола и потолка — сбоку со стороны дома, выше или ниже. Кусок меньше `TINY` — вблизи:
 * с полуметра, на его высоте, а у пола и потолка — в полуметре над или под ним.
 */
function eyesFor(piece, home) {
  const [x, y, z] = piece.centre;
  const [nx, ny, nz] = piece.normal;
  const size = Math.hypot(...[0, 1, 2].map((axis) => piece.max[axis] - piece.min[axis]));
  const tiny = size < TINY;
  const far = tiny ? Math.max(0.45, size * 1.5 + 0.35) : Math.max(1.6, Math.min(5, size * 1.1 + 0.8));
  const eyes = [];
  if (Math.abs(nz) > 0.7) {
    const toward = Math.atan2((home?.[1] ?? y - 1) - y, (home?.[0] ?? x) - x);
    const rise = tiny ? 0.5 : nz > 0 ? 1.7 : 1.5;
    for (const turn of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI])
      for (const away of tiny ? [0.4, 0.25] : [1.8, 1])
        eyes.push([x + Math.cos(toward + turn) * away, y + Math.sin(toward + turn) * away, z + (nz > 0 ? rise : -rise)]);
    return eyes;
  }
  const facing = Math.atan2(ny, nx);
  for (const turn of [0, Math.PI / 8, -Math.PI / 8, Math.PI / 4, -Math.PI / 4])
    for (const away of tiny ? [far, far * 0.7] : [far, far * 0.6, 1])
      eyes.push([x + Math.cos(facing + turn) * away, y + Math.sin(facing + turn) * away, z + (tiny ? 0 : 0.2)]);
  return eyes;
}

/**
 * `asset` — сцена кадра, `sheet` — имя листа; `home` — глаз помещения (ближе к нему — лучше), `accept(сетка)` — чьи куски брать. Ответ: `{ entity, pose }`
 * — вещь, на которой кусок, и поза камеры; листа в принятых сетках нет — `null`.
 */
export function sheetPlace(asset, sheet, { home = null, accept = () => true } = {}) {
  let pieces = piecesOf(asset, sheet, accept);
  if (!pieces.length) return null;
  if (Math.max(...pieces.map((piece) => piece.area)) < SMALL_AREA) pieces = piecesOf(asset, sheet, accept, FINE_CELL);
  const biggest = Math.max(...pieces.map((piece) => piece.area));
  const from = home || [0, 0, 1.7];
  const distance = (piece) => Math.hypot(...[0, 1, 2].map((axis) => piece.centre[axis] - from[axis]));
  const ordered = pieces.filter((piece) => piece.area >= biggest * MIN_SHARE).sort((a, b) => distance(a) - distance(b));
  const room = eyeInRoom(asset, from);
  for (const piece of ordered.slice(0, TRIES)) {
    /* Смотрим на точку чуть перед гранью: сама грань линию не закрывает. */
    const target = piece.centre.map((value, axis) => value + piece.normal[axis] * 0.08);
    for (const eye of eyesFor(piece, home))
      if (lineIsClear(asset, eye, target, null) && (!room || eyeInRoom(asset, eye))) return { entity: piece.entity, pose: pose(eye, piece.centre) };
  }
  /* Ни одно место не видно прямо — подлёт к рамке ближайшего куска, как к вещи. */
  const first = ordered[0];
  const flight = itemFocus(home, { min: first.min, max: first.max }, { asset });
  return flight ? { entity: first.entity, pose: flight } : null;
}
