/*
 * Отсечение комнат по порталам для общей сцены пака (замер 01.12.2026: казино целиком при ×4 не держало кадр — из лобби рисовалось всё).
 * Клетка — комната помещения из типов игры, дверь — портал между комнатами (в общей сцене — и между помещениями). Как в игре: из комнаты камеры
 * соседняя видна только сквозь проём, и прямоугольник проёма на экране сужает то, что в ней рисуется. Камера вне всех комнат (вылетела
 * наружу) — рисуется всё. Комнату без единой двери не прячем: по ней не понять, откуда её видно.
 *
 * `cells`: `{ boxes: [[комната, min, max]], doors: [[комната, комната, углы] | null], limbo: [комнаты улицы] }`, номер двери — номер портала
 * части (`part.portal`), оси — оси сцены. Чистый модуль: вид — по матрицам камеры three.
 */

import { Vector3, Vector4 } from "three";

/* Комната камеры — по рамке комнаты с запасом: рамки в типах стоят вплотную к стенам. */
const MARGIN = 0.35;
/* Вне всех рамок, но не дальше этого (перелёт сквозь стену) — ближайшая комната; дальше — вылетела наружу. */
const NEAR_ROOM = 2.5;
/* Камера в самом проёме или у него: прямоугольник не сужается — за плечом проём шире, чем на экране. */
const CLOSE = 0.8;
const NEAR_W = 0.05;
const STEPS = 400;
/* Рамка комнаты из файла, чьей доли геометрии её частей меньше этой, считается не на своём месте и заменяется рамкой геометрии. */
const AGREE = 0.5;
const FULL = Object.freeze([-1, -1, 1, 1]);
const EVERYTHING = Object.freeze({ all: true, here: new Set(), shows: () => true });

const intersect = (a, b) => {
  const out = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return out[0] < out[2] && out[1] < out[3] ? out : null;
};
const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const same = (a, b) => a.every((value, k) => Math.abs(value - b[k]) < 1e-4);
/* Доля геометрии `g` (рамка частей комнаты), что лежит внутри рамки `box`: по осям, плоская геометрия (длина 0) — внутри или нет целиком. */
const insideShare = (box, g) =>
  [0, 1, 2].reduce((share, k) => {
    const length = g.max[k] - g.min[k];
    const overlap = Math.min(box.max[k], g.max[k]) - Math.max(box.min[k], g.min[k]);
    if (length <= 1e-6) return share * (g.min[k] >= box.min[k] && g.min[k] <= box.max[k] ? 1 : 0);
    return share * Math.max(0, overlap) / length;
  }, 1);
const gapTo = (point, { min, max }) => Math.hypot(...point.map((value, k) => Math.max(min[k] - value, 0, value - max[k])));

/* Рамка с нулевой толщиной по какой-то оси — у комнаты без вещей (в типах рамку считают по вещам комнаты). */
const FLAT = 1e-3;
const EMPTY = Object.freeze({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
/* Нулевую рамку вдавливаем дверью внутрь комнаты на полторы ширины двери (не глубже `INWARD`) и раздаём вбок на долю ширины: ниша VIP — 6 м двери, 8,7 м вглубь, 9,4 м поперёк. */
const INWARD = 9;
const DEEPER = 1.5;
const WIDER = 0.3;
const centreOf = ({ min, max }) => min.map((value, k) => (value + max[k]) / 2);
const grow = (box, point) => {
  for (let k = 0; k < 3; k += 1) {
    box.min[k] = Math.min(box.min[k], point[k]);
    box.max[k] = Math.max(box.max[k], point[k]);
  }
};

/*
 * Где стоит камера, решают рамки комнат, а у части комнат рамка из типов не про комнату (VIP казино Majestic, замер 03.12.2026): у центра «клевера» — рамка
 * подвесных ламп (0,7 м по высоте, камера под ней — «вне»), у его ниш — нулевая (вещей нет), а рамка коридора накрывает нишу. Камеру в нише окно ставило
 * в коридор, и столы ниши видело только сквозь двери коридора — они пропадали. Двери комнаты лежат на её границе, поэтому рамка дополняется ими; нулевая —
 * ещё и каждой дверью, вдавленной внутрь комнаты (от рамки соседа) вглубь и вбок. Лишняя комната в «камера здесь» стоит только лишних вызовов, а
 * недостающая прячет видимое.
 */
function withDoors(boxes, doors, limbo) {
  const byRoom = new Map(boxes.map((box) => [box.room, box]));
  const centres = new Map(boxes.filter((box) => !box.flat).map((box) => [box.room, centreOf(box)]));
  for (const door of doors || []) {
    const [a, b, corners] = door || [];
    if (!corners || corners.length < 3) continue;
    for (const [room, other] of [
      [a, b],
      [b, a],
    ]) {
      const box = byRoom.get(room);
      if (!box || limbo.has(room)) continue;
      for (const corner of corners) grow(box, corner);
      const across = centres.get(other);
      if (!box.flat || !across) continue;
      const [p, q, r] = corners;
      const u = [0, 1, 2].map((k) => q[k] - p[k]);
      const v = [0, 1, 2].map((k) => r[k] - p[k]);
      const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(...normal);
      if (length < 1e-9) continue;
      const middle = centreOf({ min: [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k]))), max: [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k]))) });
      /* Внутрь — в сторону от середины рамки соседа. */
      const toward = normal.reduce((sum, value, k) => sum + value * (across[k] - middle[k]), 0);
      if (Math.abs(toward) < 1e-9) continue;
      const width = Math.hypot(...[0, 1].map((k) => Math.max(...corners.map((c) => c[k])) - Math.min(...corners.map((c) => c[k]))));
      const depth = Math.min(INWARD, width * DEEPER) * (toward > 0 ? -1 : 1);
      const n = normal.map((value) => value / length);
      /* Вбок, вдоль двери по горизонтали: комната за дверью обычно шире самой двери. */
      const side = Math.hypot(n[0], n[1]) > 1e-6 ? [-n[1] / Math.hypot(n[0], n[1]), n[0] / Math.hypot(n[0], n[1]), 0] : [0, 0, 0];
      for (const corner of corners)
        for (const sway of [-WIDER, 0, WIDER]) grow(box, corner.map((value, k) => value + n[k] * depth + side[k] * sway * width));
    }
  }
}

export function createPortalCells({ parts, cells }) {
  if (!cells?.boxes?.length || !cells.doors?.length) return null;
  const limbo = new Set(cells.limbo || []);
  /*
   * Рамки комнат из файла типов бывают не на своём месте (Марабунта, Бар и Теплица: у всех комнат центр в начале осей помещения, а стены в другом месте; замер 02.12.2026): камера
   * Теплицы тогда «стояла» в комнатах Бара, и отсечение прятало вещи её комнаты. Рамка сверяется с геометрией частей комнаты (`part.bounds`, оси сцены): не сошлась — берётся рамка геометрии.
   * Комната без частей, как и улица, проверить нечем: её рамка из файла.
   */
  const built = new Map();
  for (const part of parts || []) {
    const room = part?.room;
    if (!Number.isInteger(room) || limbo.has(room) || !part.bounds?.min || !part.bounds?.max) continue;
    const found = built.get(room) || { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let k = 0; k < 3; k += 1) {
      found.min[k] = Math.min(found.min[k], part.bounds.min[k]);
      found.max[k] = Math.max(found.max[k], part.bounds.max[k]);
    }
    built.set(room, found);
  }
  const boxes = cells.boxes
    .filter(([room]) => !limbo.has(room))
    .map(([room, min, max]) => {
      const geometry = built.get(room);
      /* Нулевая рамка стоит точкой в начале осей помещения, а не в комнате: из неё не берётся ничего, рамку дают вещи и двери. */
      const flat = [0, 1, 2].some((k) => max[k] - min[k] < FLAT);
      const from = flat ? geometry || EMPTY : geometry && insideShare({ min, max }, geometry) < AGREE ? geometry : { min, max };
      return { room, min: [...from.min], max: [...from.max], flat, file: { min, max } };
    });
  withDoors(boxes, cells.doors, limbo);
  /* Нулевой рамке без вещей и дверей взять нечего — остаётся как в файле. */
  for (const box of boxes)
    if (!(box.min[0] <= box.max[0])) {
      box.min = [...box.file.min];
      box.max = [...box.file.max];
    }
  const links = new Map();
  for (const door of cells.doors) {
    const [a, b, corners] = door || [];
    if (!corners || corners.length < 3 || limbo.has(a) || limbo.has(b)) continue;
    const points = corners.map((corner) => new Vector3(...corner));
    const low = [0, 1, 2].map((k) => Math.min(...corners.map((corner) => corner[k])) - CLOSE);
    const high = [0, 1, 2].map((k) => Math.max(...corners.map((corner) => corner[k])) + CLOSE);
    for (const [from, other] of [
      [a, b],
      [b, a],
    ]) {
      if (!links.has(from)) links.set(from, []);
      links.get(from).push({ other, points, low, high });
    }
  }
  const lonely = new Set(boxes.map(({ room }) => room).filter((room) => !links.has(room)));
  /* Комнаты части: дверная вещь видна, пока видна любая из сторон её двери; улица и часть без комнаты — всегда (`null`). */
  const home = (parts || []).map((part) => {
    const door = Number.isInteger(part?.portal) ? cells.doors[part.portal] : null;
    const rooms = (door ? [door[0], door[1]] : [part?.room]).filter((room) => Number.isInteger(room) && !limbo.has(room));
    return rooms.length ? rooms : null;
  });

  const clip = new Vector4();

  const rectOf = (list) => {
    const out = [Infinity, Infinity, -Infinity, -Infinity];
    for (const v of list) {
      const x = v.x / v.w;
      const y = v.y / v.w;
      out[0] = Math.min(out[0], x);
      out[1] = Math.min(out[1], y);
      out[2] = Math.max(out[2], x);
      out[3] = Math.max(out[3], y);
    }
    return out;
  };

  /* Прямоугольник проёма на экране: многоугольник режется по ближней плоскости; весь позади — проёма не видно. */
  const doorRect = (matrix, points) => {
    const corners = points.map(({ x, y, z }) => new Vector4(x, y, z, 1).applyMatrix4(matrix));
    const kept = [];
    for (let k = 0; k < corners.length; k += 1) {
      const a = corners[k];
      const b = corners[(k + 1) % corners.length];
      if (a.w >= NEAR_W) kept.push(a);
      if (a.w >= NEAR_W !== b.w >= NEAR_W) kept.push(new Vector4().lerpVectors(a, b, (NEAR_W - a.w) / (b.w - a.w)));
    }
    return kept.length ? rectOf(kept) : null;
  };

  /* Прямоугольник коробки вещи: часть позади камеры — не судим (весь экран), вся позади — не видна. */
  const boxRect = (matrix, { min, max }) => {
    const out = [Infinity, Infinity, -Infinity, -Infinity];
    let behind = 0;
    for (let corner = 0; corner < 8; corner += 1) {
      clip.set(corner & 1 ? max.x : min.x, corner & 2 ? max.y : min.y, corner & 4 ? max.z : min.z, 1).applyMatrix4(matrix);
      if (clip.w < NEAR_W) {
        behind += 1;
        continue;
      }
      const x = clip.x / clip.w;
      const y = clip.y / clip.w;
      out[0] = Math.min(out[0], x);
      out[1] = Math.min(out[1], y);
      out[2] = Math.max(out[2], x);
      out[3] = Math.max(out[3], y);
    }
    if (behind === 8) return null;
    return behind ? FULL : out;
  };

  /* Комнаты точки: рамки с запасом, а вне всех — ближайшая, если она рядом; далеко от всех — никакие. */
  const roomsAt = (point) => {
    const gaps = boxes.map((box) => gapTo(point, box));
    const nearest = Math.min(...gaps);
    if (!(nearest <= NEAR_ROOM)) return new Set();
    return new Set(boxes.filter((_, k) => gaps[k] <= Math.max(MARGIN, nearest + MARGIN)).map(({ room }) => room));
  };

  return {
    /** Комнаты части, по которым её судит отсечение, или `null` — рисуется всегда. */
    homeOf: (part) => home[part] || null,
    at: roomsAt,
    /** Соседи комнат `from` через двери, куда бы ни смотрела камера: по одной двери и по две. */
    near(from) {
      const seen = new Set(from);
      let edge = [...from];
      return [0, 1].map(() => {
        const next = new Set();
        for (const room of edge)
          for (const { other } of links.get(room) || [])
            if (!seen.has(other)) {
              seen.add(other);
              next.add(other);
            }
        edge = [...next];
        return next;
      });
    },
    /** Что видно этой камерой: `{ here, shows(часть, коробка) }`. Матрицы камеры должны быть свежими. */
    look(camera) {
      const at = camera.position;
      const here = roomsAt([at.x, at.y, at.z]);
      if (!here.size) return EVERYTHING;
      const matrix = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
      const rects = new Map([...here].map((room) => [room, FULL]));
      const queue = [...here];
      for (let step = 0; queue.length && step < STEPS; step += 1) {
        const room = queue.shift();
        const from = rects.get(room);
        for (const { other, points, low, high } of links.get(room) || []) {
          const near = [at.x, at.y, at.z].every((value, k) => value >= low[k] && value <= high[k]);
          const door = near ? from : doorRect(matrix, points);
          const rect = door && intersect(door, from);
          if (!rect) continue;
          const known = rects.get(other);
          const next = known ? union(known, rect) : rect;
          if (known && same(known, next)) continue;
          rects.set(other, next);
          queue.push(other);
        }
      }
      return {
        all: false,
        here,
        shows(part, box) {
          const rooms = home[part];
          if (!rooms) return true;
          let mine = null;
          for (const room of rooms) {
            if (here.has(room) || lonely.has(room)) return true;
            const rect = rects.get(room);
            if (!rect) continue;
            mine ||= boxRect(matrix, box);
            if (mine && intersect(mine, rect)) return true;
          }
          return false;
        },
      };
    },
  };
}
