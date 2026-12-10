/*
 * Где у дерева ствол — по сетке коры самой модели.
 *
 * Стволы изогнуты и наклонены (пальмы), в одной модели их бывает несколько,
 * а выше идут крона и развилки. Поэтому ось — не одна вертикаль, как у столба
 * фонаря (`pole-shape.js`): кора режется горизонтальными плоскостями, каждое
 * сечение собирается в контуры из отрезков, а контуры соседних высот
 * сшиваются снизу вверх в цепочки — по одной на ствол. Цепочка кончается там,
 * где ствол обрывается, резко толстеет (крона, «юбка») или раздваивается.
 *
 * Провод гирлянды не должен ни уходить в кору, ни висеть над ней, поэтому
 * радиус берётся не средний по высоте, а по лучу из оси по настоящему
 * сечению — на точной высоте точки и под её углом.
 *
 * Всё — в осях модели (Z вверх), в метрах. Чистые функции: их зовут и кадр
 * редактора, и установщик (по модели из игры игрока), и тесты.
 */

const TAU = Math.PI * 2;

export const TRUNK_DEFAULTS = Object.freeze({
  /* Шаг срезов по высоте, м. */
  step: 0.2,
  /* Концы отрезков ближе этого — один контур, м. */
  weld: 0.025,
  /* Ствол начинается не выше этого над низом модели, м. */
  startHeight: 1.6,
  /* Короче этого цепочка — не ствол, м. */
  minLength: 1.5,
  /* Центр следующего сечения — не дальше «радиус + это» от ожидаемого, м. */
  reach: 0.35,
  /* Контуры тоньше и толще этих радиусов — не ствол (травинки, крона), м. */
  minRadius: 0.03,
  maxRadius: 2.5,
  /* Пропущенных срезов подряд, что цепочка переживает (щели в коре). */
  gap: 2,
  /* Уход в ветку: за последний метр цепочка ушла вбок круче этого (м на м)
     и стала тонкой — тоньше этого радиуса или 0,55 обычного. */
  branchTilt: 0.5,
  branchRadius: 0.12,
});

/* Модель ниже этого — растение в горшке, а не дерево, м. */
const SMALL_MODEL = 2;
/* Ствол короче `TRUNK_DEFAULTS.minLength` (у малых деревьев) должен быть не тоньше этого радиуса, м. */
const SHORT_TRUNK_RADIUS = 0.06;

/* Всплеск радиуса провода над медианой соседей — не больше этого, м. */
const SPIKE = 0.035;
/* Кора ближе этого снаружи точки значит, что точка под корой, м. */
const BURIED = 0.08;
/* Провод режется, если кора снаружи ближе этого: на толщину трубки (до 1,4 см) больше, чтобы вершины трубки не легли глубже `BURIED`, м. */
const CUT_BURIED = 0.1;
/* Толщина трубки гирлянды у модели с несколькими стволами: на столько вокруг точки провода тоже не под корой, м. */
const TUBE = 0.014;
/* Провод дальше «зазор + это» от коры парит в воздухе, м. */
const FLOAT = 0.045;
/* Шаг, которым проверяется прямой кусок провода между двумя точками, м. */
const STRIDE = 0.03;
/* Кусок провода короче этого числа точек — не провод, а обрывок. */
const MIN_RUN = 3;

const median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/* Треугольники по корзинам высоты: срез на любой высоте смотрит только свои. */
export function bucketTriangles(triangles, step) {
  let min = Infinity;
  let max = -Infinity;
  for (const triangle of triangles)
    for (const point of triangle) {
      if (point[2] < min) min = point[2];
      if (point[2] > max) max = point[2];
    }
  const count = Math.max(1, Math.ceil((max - min) / step) + 1);
  const buckets = Array.from({ length: count }, () => []);
  const at = (z) =>
    Math.min(count - 1, Math.max(0, Math.floor((z - min) / step)));
  for (const triangle of triangles) {
    const low = Math.min(triangle[0][2], triangle[1][2], triangle[2][2]);
    const high = Math.max(triangle[0][2], triangle[1][2], triangle[2][2]);
    for (let index = at(low); index <= at(high); index += 1)
      buckets[index].push(triangle);
  }
  return {
    min,
    max,
    near: (z) => buckets[at(z)],
    /* Корзины в полосе высот (треугольник может повториться — это не мешает). */
    band: (low, high) => buckets.slice(at(low), at(high) + 1),
  };
}

/*
 * Отрезки сечения плоскостью z = h: `[x0, y0, x1, y1]`. Вершина на самой
 * плоскости считается «выше» — тогда пересекающий треугольник даёт ровно две
 * точки.
 */
function sliceSegments(triangles, h) {
  const segments = [];
  for (const triangle of triangles) {
    const found = [];
    for (let edge = 0; edge < 3; edge += 1) {
      const p = triangle[edge];
      const q = triangle[(edge + 1) % 3];
      const above = p[2] >= h;
      if (above === q[2] >= h) continue;
      const t = (h - p[2]) / (q[2] - p[2]);
      found.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
    }
    if (found.length === 4) segments.push(found);
  }
  return segments;
}

/* Круг по отрезкам: центр взвешен длиной (густота вершин его не тянет). */
function circleOf(segments) {
  let length = 0;
  let x = 0;
  let y = 0;
  for (const [x0, y0, x1, y1] of segments) {
    const size = Math.hypot(x1 - x0, y1 - y0);
    length += size;
    x += ((x0 + x1) / 2) * size;
    y += ((y0 + y1) / 2) * size;
  }
  if (!(length > 0)) return null;
  x /= length;
  y /= length;
  const radius = median(
    segments.flatMap(([x0, y0, x1, y1]) => [
      Math.hypot(x0 - x, y0 - y),
      Math.hypot(x1 - x, y1 - y),
    ]),
  );
  return { x, y, radius, length, segments };
}

/* Контуры сечения: отрезки с общими концами (в пределах `weld`) — одно целое. */
function contours(segments, weld) {
  const parent = segments.map((_, index) => index);
  const root = (index) => {
    let at = index;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at]];
      at = parent[at];
    }
    return at;
  };
  const cells = new Map();
  const key = (i, j) => `${i},${j}`;
  segments.forEach(([x0, y0, x1, y1], index) => {
    for (const [x, y] of [
      [x0, y0],
      [x1, y1],
    ]) {
      const i = Math.floor(x / weld);
      const j = Math.floor(y / weld);
      for (let di = -1; di <= 1; di += 1)
        for (let dj = -1; dj <= 1; dj += 1)
          for (const other of cells.get(key(i + di, j + dj)) || [])
            if (Math.hypot(other.x - x, other.y - y) <= weld)
              parent[root(index)] = root(other.index);
      if (!cells.has(key(i, j))) cells.set(key(i, j), []);
      cells.get(key(i, j)).push({ x, y, index });
    }
  });
  const groups = new Map();
  segments.forEach((segment, index) => {
    const group = root(index);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(segment);
  });
  return [...groups.values()].map(circleOf).filter(Boolean);
}

/*
 * Кора пальмы — не одна гладкая труба: «пеньки» черешков и вторая оболочка
 * дают мелкие контуры вокруг главного. Контур, центр которого внутри другого,
 * принадлежит тому же стволу.
 */
function mergeNested(rings) {
  const sorted = [...rings].sort((a, b) => b.radius - a.radius);
  const kept = [];
  for (const ring of sorted) {
    const host = kept.find(
      (other) =>
        Math.hypot(other.x - ring.x, other.y - ring.y) < other.radius * 1.15,
    );
    if (host) host.parts.push(ring);
    else kept.push({ ...ring, parts: [ring] });
  }
  return kept.map((ring) =>
    ring.parts.length === 1
      ? ring
      : circleOf(ring.parts.flatMap((part) => part.segments)),
  );
}

/* Куда ствол пойдёт дальше — по наклону последних сечений. */
function predict(chain, z) {
  const last = chain.points[chain.points.length - 1];
  const back = chain.points[Math.max(0, chain.points.length - 4)];
  const rise = last.z - back.z;
  if (!(rise > 0)) return [last.x, last.y];
  const k = (z - last.z) / rise;
  return [last.x + (last.x - back.x) * k, last.y + (last.y - back.y) * k];
}

const usualRadius = (chain) =>
  median(chain.points.slice(-6).map((point) => point.radius));

/*
 * Ушла ли цепочка в ветку. Если да — хвост, что идёт вбок, отрезается: ствол
 * кончается там, где она свернула.
 */
function leftTheTrunk(chain, options) {
  const points = chain.points;
  if (points.length < 7) return false;
  const last = points[points.length - 1];
  const back = points[points.length - 6];
  const rise = last.z - back.z;
  const drift = Math.hypot(last.x - back.x, last.y - back.y);
  const usual = median(points.slice(0, -5).map((point) => point.radius));
  if (!(drift > options.branchTilt * rise)) return false;
  if (!(last.radius < Math.max(options.branchRadius, usual * 0.55)))
    return false;
  while (points.length > 2) {
    const a = points[points.length - 2];
    const b = points[points.length - 1];
    if (
      !(
        Math.hypot(b.x - a.x, b.y - a.y) >
        options.branchTilt * 0.7 * (b.z - a.z)
      )
    )
      break;
    points.pop();
  }
  return true;
}

/*
 * Сшить сечения в цепочки снизу вверх. Новая цепочка начинается только внизу:
 * то, что появляется выше, — ветки и крона.
 */
function trace(slices, base, options) {
  const chains = [];
  for (const { z, rings } of slices) {
    const taken = new Set();
    const open = chains.filter((chain) => !chain.closed);
    const offers = [];
    for (const chain of open) {
      const [x, y] = predict(chain, z);
      const usual = usualRadius(chain);
      const near = rings
        .map((ring) => ({ ring, distance: Math.hypot(ring.x - x, ring.y - y) }))
        .filter((item) => item.distance <= usual + options.reach);
      const fits = near.filter(
        (item) =>
          item.ring.radius >= usual * 0.55 && item.ring.radius <= usual * 1.6,
      );
      /* Два похожих сечения рядом — развилка: дальше это уже ветки. */
      const forked =
        chain.points.length >= 3 &&
        near.filter((item) => item.ring.radius >= usual * 0.45).length >= 2 &&
        near.every((item) => item.ring.radius <= usual * 0.9);
      if (forked) {
        chain.closed = true;
        continue;
      }
      for (const item of fits) offers.push({ chain, ...item });
    }
    offers.sort((a, b) => a.distance - b.distance);
    const served = new Set();
    for (const { chain, ring } of offers) {
      if (served.has(chain) || taken.has(ring)) continue;
      served.add(chain);
      taken.add(ring);
      chain.points.push({ z, x: ring.x, y: ring.y, radius: ring.radius });
      chain.missed = 0;
      if (leftTheTrunk(chain, options)) chain.closed = true;
    }
    for (const chain of open) {
      if (served.has(chain) || chain.closed) continue;
      chain.missed += 1;
      if (chain.missed > options.gap) chain.closed = true;
    }
    if (z - base > options.startHeight) continue;
    for (const ring of rings) {
      if (taken.has(ring)) continue;
      const inside = chains.some((chain) => {
        const last = chain.points[chain.points.length - 1];
        return (
          !chain.closed &&
          Math.hypot(last.x - ring.x, last.y - ring.y) < last.radius
        );
      });
      if (!inside)
        chains.push({
          points: [{ z, x: ring.x, y: ring.y, radius: ring.radius }],
          missed: 0,
          closed: false,
        });
    }
  }
  return chains.filter((chain) => {
    const points = chain.points;
    const length = points[points.length - 1].z - points[0].z;
    if (length < options.minLength) return false;
    /* Короткая цепочка — ствол, только если она толстая: тонкая короче полутора метров — прутик ветки. */
    return (
      length >= TRUNK_DEFAULTS.minLength ||
      median(points.map((point) => point.radius)) >= SHORT_TRUNK_RADIUS
    );
  });
}

/*
 * Сглаживание оси: в каждой точке — прямая по соседям (±2 среза). Изгиб и
 * наклон она не спрямляет, а дрожь от щелей и выступов убирает.
 */
function smooth(points) {
  return points.map((point, index) => {
    const window = points.slice(Math.max(0, index - 2), index + 3);
    const mean = (pick) =>
      window.reduce((sum, item) => sum + pick(item), 0) / window.length;
    const mz = mean((item) => item.z);
    const spread = window.reduce((sum, item) => sum + (item.z - mz) ** 2, 0);
    const fit = (pick) => {
      const m = mean(pick);
      if (!(spread > 0)) return m;
      const slope =
        window.reduce(
          (sum, item) => sum + (item.z - mz) * (pick(item) - m),
          0,
        ) / spread;
      return m + slope * (point.z - mz);
    };
    const radii = window.map((item) => item.radius);
    return {
      z: point.z,
      x: fit((item) => item.x),
      y: fit((item) => item.y),
      radius: median(radii),
    };
  });
}

function interpolate(points, z) {
  const last = points.length - 1;
  if (z <= points[0].z) return points[0];
  if (z >= points[last].z) return points[last];
  let low = 0;
  let high = last;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (points[middle].z <= z) low = middle;
    else high = middle;
  }
  const a = points[low];
  const b = points[high];
  const t = (z - a.z) / (b.z - a.z || 1);
  return {
    z,
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    radius: a.radius + (b.radius - a.radius) * t,
  };
}

/* Дальнее пересечение луча из (cx, cy) под углом с отрезками, не дальше `limit`. */
function rayReach(segments, cx, cy, angle, limit) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = null;
  for (const [x0, y0, x1, y1] of segments) {
    const ex = x1 - x0;
    const ey = y1 - y0;
    const cross = dx * ey - dy * ex;
    if (Math.abs(cross) < 1e-12) continue;
    const t = ((x0 - cx) * ey - (y0 - cy) * ex) / cross;
    const u = ((x0 - cx) * dy - (y0 - cy) * dx) / cross;
    if (t <= 0 || t > limit || u < -1e-6 || u > 1 + 1e-6) continue;
    if (best === null || t > best) best = t;
  }
  return best;
}

/* Ближайшая к `p` точка треугольника. */
function closestOnTriangle(p, [a, b, c]) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const acx = c[0] - a[0];
  const acy = c[1] - a[1];
  const acz = c[2] - a[2];
  const apx = p[0] - a[0];
  const apy = p[1] - a[1];
  const apz = p[2] - a[2];
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  const along = (o, x, y, z, t) => [o[0] + x * t, o[1] + y * t, o[2] + z * t];
  if (d1 <= 0 && d2 <= 0) return a;
  const bpx = p[0] - b[0];
  const bpy = p[1] - b[1];
  const bpz = p[2] - b[2];
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0)
    return along(a, abx, aby, abz, d1 / (d1 - d3));
  const cpx = p[0] - c[0];
  const cpy = p[1] - c[1];
  const cpz = p[2] - c[2];
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0)
    return along(a, acx, acy, acz, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return along(b, c[0] - b[0], c[1] - b[1], c[2] - b[2], t);
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return [
    a[0] + abx * v + acx * w,
    a[1] + aby * v + acy * w,
    a[2] + abz * v + acz * w,
  ];
}

/* Ближайшая кора к точке не дальше `limit`: `{ point, distance }` или `null`. */
export function nearestBark(buckets, p, limit) {
  let best = null;
  let bestSquare = limit * limit;
  for (const bucket of buckets.band(p[2] - limit, p[2] + limit))
    for (const triangle of bucket) {
      const q = closestOnTriangle(p, triangle);
      const square =
        (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
      if (square < bestSquare) {
        bestSquare = square;
        best = q;
      }
    }
  return best ? { point: best, distance: Math.sqrt(bestSquare) } : null;
}

/*
 * Насколько далеко по горизонтали `d` от точки первая кора, не дальше `limit`;
 * с `count` — сколько раз луч пересёк кору (чётность говорит, внутри ли точка).
 */
export function barkAhead(buckets, p, d, limit, count = false) {
  let best = null;
  let crossings = 0;
  for (const [a, b, c] of buckets.near(p[2])) {
    const e1x = b[0] - a[0];
    const e1y = b[1] - a[1];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    const hx = d[1] * e2z - d[2] * e2y;
    const hy = d[2] * e2x - d[0] * e2z;
    const hz = d[0] * e2y - d[1] * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-12) continue;
    const sx = p[0] - a[0];
    const sy = p[1] - a[1];
    const sz = p[2] - a[2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (t > 1e-5 && t < limit) {
      crossings += 1;
      if (best === null || t < best) best = t;
    }
  }
  return count ? crossings : best;
}

/* Внутри ли коры: луч наружу и луч назад пересекают её нечётное число раз (кора — оболочка ствола и веток). */
const INSIDE_REACH = 1.2;
function insideBark(buckets, p, outward) {
  if (barkAhead(buckets, p, outward, INSIDE_REACH, true) % 2 === 0)
    return false;
  const back = [-outward[0], -outward[1], 0];
  return barkAhead(buckets, p, back, INSIDE_REACH, true) % 2 === 1;
}

function trunkOf(points, buckets, hard = buckets) {
  const axis = smooth(points);
  const bottom = axis[0].z;
  const top = axis[axis.length - 1].z;
  /* Длина вдоль оси: витки на наклонном стволе идут с тем же шагом. */
  const lengths = [0];
  for (let index = 1; index < axis.length; index += 1) {
    const a = axis[index - 1];
    const b = axis[index];
    lengths.push(
      lengths[index - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
    );
  }
  const length = lengths[lengths.length - 1];
  const heightAt = (along) => {
    const s = Math.min(length, Math.max(0, along));
    let index = 1;
    while (index < lengths.length - 1 && lengths[index] < s) index += 1;
    const t =
      (s - lengths[index - 1]) / (lengths[index] - lengths[index - 1] || 1);
    return axis[index - 1].z + (axis[index].z - axis[index - 1].z) * t;
  };
  const centreAt = (z) => interpolate(axis, z);
  const cache = new Map();
  const segmentsAt = (z) => {
    const key = Math.round(z * 500);
    let found = cache.get(key);
    if (!found) {
      const centre = centreAt(z);
      /* Только свой ствол: соседний в той же модели луч не должен зацепить. */
      const gate = centre.radius * 1.7 + 0.1;
      found = {
        gate,
        centre,
        segments: sliceSegments(buckets.near(key / 500), key / 500).filter(
          ([x0, y0, x1, y1]) =>
            Math.hypot((x0 + x1) / 2 - centre.x, (y0 + y1) / 2 - centre.y) <=
            gate,
        ),
      };
      cache.set(key, found);
    }
    return found;
  };
  /* Наружу от оси на высоте точки, по горизонтали. */
  const outwardAt = (p) => {
    const centre = centreAt(p[2]);
    const dx = p[0] - centre.x;
    const dy = p[1] - centre.y;
    const size = Math.hypot(dx, dy) || 1;
    return [dx / size, dy / size, 0];
  };
  /*
   * Посадить точку на кору: середина вещи в `gap` от ближайшего треугольника.
   * Движение к ближайшей коре её не пересекает; точка под корой выносится
   * наружу.
   */
  /*
   * Соседние стволы той же модели (у оливы и железного дерева их два): точка
   * внутри соседнего ствола — под его корой, хотя от оси своего ствола кора
   * ближе 8 см не видна. `margin` — на сколько глубже поверхности соседа.
   */
  let others = [];
  const insideOther = (p, margin) =>
    others.find((other) => {
      if (p[2] < other.bottom || p[2] > other.top) return false;
      const centre = other.centreAt(p[2]);
      const dx = p[0] - centre.x;
      const dy = p[1] - centre.y;
      return (
        Math.hypot(dx, dy) < other.surfaceAt(p[2], Math.atan2(dy, dx)) + margin
      );
    });
  /* Вынести точку из соседнего ствола наружу от его оси: на `gap` от его коры. */
  const evict = (given, gap) => {
    let p = given;
    for (let step = 0; step < 3; step += 1) {
      const other = insideOther(p, gap * 0.5);
      if (!other) break;
      const centre = other.centreAt(p[2]);
      const dx = p[0] - centre.x;
      const dy = p[1] - centre.y;
      const size = Math.hypot(dx, dy) || 1;
      const reach = other.surfaceAt(p[2], Math.atan2(dy, dx)) + gap;
      p = [
        centre.x + (dx / size) * reach,
        centre.y + (dy / size) * reach,
        p[2],
      ];
    }
    return p;
  };
  const settle = (given, gap) => {
    let p = given;
    for (let step = 0; step < 6; step += 1) {
      const outward = outwardAt(p);
      const ahead = barkAhead(buckets, p, outward, BURIED);
      if (ahead !== null) {
        p = p.map((value, axis) => value + outward[axis] * (ahead + gap));
        continue;
      }
      /* Почти всегда кора в паре сантиметров — широко ищем, только если нет. */
      const near =
        nearestBark(buckets, p, 0.12) || nearestBark(buckets, p, 0.7);
      if (!near) break;
      const { point: q, distance } = near;
      if (distance <= gap + 0.006 && distance >= gap * 0.85) break;
      const away =
        distance > 1e-5
          ? p.map((value, axis) => (value - q[axis]) / distance)
          : outward;
      p = q.map((value, axis) => value + away[axis] * gap);
    }
    return evict(p, gap);
  };
  /* Не оторвался ли и не нырнул ли прямой кусок посередине. */
  const loose = (p, gap) => {
    if (barkAhead(buckets, p, outwardAt(p), BURIED) !== null) return true;
    if (insideOther(p, 0.004)) return true;
    const near = nearestBark(buckets, p, gap + 0.02);
    return near === null || near.distance < gap * 0.35;
  };
  /* Наружу от ближайшей оси модели — не обязательно своей: между двумя стволами «наружу» считается от того, что ближе. */
  const outwardFromNearest = (p) => {
    let direction = outwardAt(p);
    const own = centreAt(p[2]);
    let best = Math.hypot(p[0] - own.x, p[1] - own.y);
    for (const other of others) {
      if (p[2] < other.bottom || p[2] > other.top) continue;
      const centre = other.centreAt(p[2]);
      const distance = Math.hypot(p[0] - centre.x, p[1] - centre.y);
      if (distance < best) {
        best = distance;
        direction = other.outwardAt(p);
      }
    }
    return direction;
  };
  /* Точка под корой: кора снаружи ближе `CUT_BURIED`, она внутри коры или внутри соседнего ствола. */
  const buriedAt = (p) =>
    barkAhead(hard, p, outwardAt(p), CUT_BURIED) !== null ||
    (others.length > 0 &&
      (barkAhead(hard, p, outwardFromNearest(p), CUT_BURIED) !== null ||
        Boolean(insideOther(p, 0.004)))) ||
    insideBark(buckets, p, outwardAt(p));
  /*
   * Провод в этой точке не годится: она под корой или парит над ней. У модели
   * с несколькими стволами проверяются ещё точки на толщину трубки выше, ниже и
   * ближе к коре — вершины трубки не должны уйти глубже самого провода.
   */
  const unfit = (p, gap) => {
    if (buriedAt(p) || nearestBark(buckets, p, gap + FLOAT) === null)
      return true;
    /* Твёрдое сверх коры (ветки-карточки, «юбки») — тонкие листы, что провод по центру обходит, а край трубки цепляет. */
    const extra = hard !== buckets;
    if (!others.length && !extra) return false;
    const out = outwardAt(p);
    const side = [-out[1], out[0], 0];
    const toward = Math.min(TUBE, gap * 0.5);
    const probes = [
      [p[0], p[1], p[2] + TUBE],
      [p[0], p[1], p[2] - TUBE],
      [p[0] - out[0] * toward, p[1] - out[1] * toward, p[2]],
      [p[0] + side[0] * TUBE, p[1] + side[1] * TUBE, p[2]],
      [p[0] - side[0] * TUBE, p[1] - side[1] * TUBE, p[2]],
    ];
    if (others.length) return probes.some(buriedAt);
    return probes.some(
      (q) => barkAhead(hard, q, outwardAt(q), CUT_BURIED) !== null,
    );
  };
  /* Прямой кусок между двумя точками годится по всей длине: он не ныряет под кору и не парит. */
  const fits = (a, b, gap) => {
    const size = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const count = Math.max(1, Math.ceil(size / STRIDE));
    for (let step = 1; step < count; step += 1) {
      const t = step / count;
      if (
        unfit(
          [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t,
          ],
          gap,
        )
      )
        return false;
    }
    return true;
  };
  const trunk = {
    outwardAt,
    settle,
    loose,
    unfit,
    fits,
    /** Назвать стволы этой же модели: свои точки не лягут в соседний ствол (`findTrunks` вызывает сам). */
    link(all) {
      others = all.filter((one) => one !== trunk);
    },
    bottom,
    top,
    length,
    radius: median(axis.map((point) => point.radius)),
    axis: axis.map((point) => [point.x, point.y, point.z, point.radius]),
    heightAt,
    centreAt,
    /** Радиус коры на высоте `z` под углом `angle` (луч из оси по сечению). */
    surfaceAt(z, angle) {
      const { centre, segments, gate } = segmentsAt(z);
      const reach = rayReach(segments, centre.x, centre.y, angle, gate);
      return reach === null ? centre.radius : reach;
    },
  };
  return trunk;
}

/**
 * Стволы модели по треугольникам коры (`[[a, b, c], …]`, точки `[x, y, z]`):
 * список от самого длинного. `given.obstacles` — все твёрдые треугольники
 * модели (кора, ветки-карточки, «юбки»): провод рвётся и о них. Каждый — `{ bottom, top, length, radius,
 * axis: [[x, y, z, r], …], heightAt(s), centreAt(z), surfaceAt(z, угол) }`.
 */
export function findTrunks(triangles, given = {}) {
  if (!Array.isArray(triangles) || !triangles.length) return [];
  const buckets = bucketTriangles(triangles, given.step ?? TRUNK_DEFAULTS.step);
  /*
   * Размеры ствола — от размера модели: у девяностометрового ствола низ
   * сечения выше полутора метров, у берёзы в два метра ствол короче полутора.
   * Заданное вызовом не трогается.
   */
  const height = buckets.max - buckets.min;
  const options = {
    ...TRUNK_DEFAULTS,
    startHeight: Math.max(TRUNK_DEFAULTS.startHeight, 0.08 * height),
    /* Комнатные растения до двух метров стволов не получают: у них гирлянда — по кроне. */
    minLength:
      height >= SMALL_MODEL
        ? Math.min(TRUNK_DEFAULTS.minLength, Math.max(0.6, 0.22 * height))
        : TRUNK_DEFAULTS.minLength,
    ...given,
  };
  const slices = [];
  for (
    let z = buckets.min + options.step / 2;
    z < buckets.max;
    z += options.step
  ) {
    const rings = mergeNested(
      contours(sliceSegments(buckets.near(z), z), options.weld),
    ).filter(
      (ring) =>
        ring.radius >= options.minRadius && ring.radius <= options.maxRadius,
    );
    slices.push({ z, rings });
  }
  /* Твёрдое сверх коры (ветки-карточки, «юбки» пальм): ось по ним не строится, но провод им не пересекает. */
  const hard =
    Array.isArray(given.obstacles) && given.obstacles.length
      ? bucketTriangles(given.obstacles, options.step)
      : buckets;
  const trunks = trace(slices, buckets.min, options)
    .map((chain) => trunkOf(chain.points, buckets, hard))
    .sort((a, b) => b.length - a.length);
  for (const trunk of trunks) trunk.link(trunks);
  return trunks;
}

/**
 * Витки вокруг ствола: от `from` до `to` метров по длине оси, виток каждые
 * `pitch` м, `perTurn` точек на виток, `gap` — от коры до середины провода,
 * `phase` — угол первой точки. Ответ: `[{ point, outward, along }]`.
 */
export function wrapTrunk(
  trunk,
  { from = 0, to, pitch, perTurn = 28, gap = 0.02, phase = 0 },
) {
  const end = Math.min(trunk.length, to ?? trunk.length);
  const start = Math.max(0, from);
  if (!(end - start > 0) || !(pitch > 0)) return [];
  const turns = (end - start) / pitch;
  const count = Math.max(2, Math.ceil(turns * perTurn));
  const halfAngle = Math.PI / perTurn;
  const halfRise = (pitch / perTurn) * 0.5;
  const points = [];
  for (let index = 0; index <= count; index += 1) {
    const along = start + ((end - start) * index) / count;
    const z = trunk.heightAt(along);
    const angle = phase + TAU * ((along - start) / pitch);
    /* Самое дальнее из соседних лучей: прямой кусок провода между точками не ныряет в выступ. */
    let reach = 0;
    for (const dz of [-halfRise, 0, halfRise])
      for (const da of [
        -halfAngle,
        -halfAngle / 2,
        0,
        halfAngle / 2,
        halfAngle,
      ])
        reach = Math.max(
          reach,
          trunk.surfaceAt(
            Math.min(trunk.top, Math.max(trunk.bottom, z + dz)),
            angle + da,
          ),
        );
    points.push({ angle, z, radius: reach + gap, along });
  }
  return hugTrunk(trunk, points, gap, Math.max(2, Math.round(perTurn / 7)));
}

/*
 * Уложить провод по коре. `samples` — `[{ angle, z, radius, along }]` по
 * порядку провода. Всплеск радиуса над медианой соседей (ветка или нарост
 * рядом с лучом) срезается, каждая точка садится в `gap` от ближайшей коры,
 * а где прямой кусок между точками отрывается или ныряет — встаёт ещё точка.
 */
export function hugTrunk(trunk, samples, gap, window = 3) {
  const raw = samples.map((sample, index) => {
    const around = samples.slice(
      Math.max(0, index - window),
      index + window + 1,
    );
    const radius = Math.min(
      sample.radius,
      median(around.map((item) => item.radius)) + SPIKE,
    );
    const centre = trunk.centreAt(sample.z);
    return {
      point: trunk.settle(
        [
          centre.x + Math.cos(sample.angle) * radius,
          centre.y + Math.sin(sample.angle) * radius,
          sample.z,
        ],
        gap,
      ),
      along: sample.along,
    };
  });
  const between = (a, b, depth, into) => {
    const middle = a.point.map((value, axis) => (value + b.point[axis]) / 2);
    if (depth > 2 || !trunk.loose(middle, gap)) return;
    const extra = {
      point: trunk.settle(middle, gap),
      along: (a.along + b.along) / 2,
    };
    between(a, extra, depth + 1, into);
    into.push(extra);
    between(extra, b, depth + 1, into);
  };
  const wire = [];
  raw.forEach((item, index) => {
    if (index > 0) between(raw[index - 1], item, 1, wire);
    wire.push(item);
  });
  /*
   * На развилках и в щелях между ветками провод не тянется «по прямой»: точка
   * под корой или над пустотой выбрасывается, прямой кусок, что ныряет под
   * кору или парит, рвётся. У точки после разрыва `cut` — провод к
   * предыдущей не ведёт. Обрывки короче `MIN_RUN` точек не остаются.
   */
  const runs = [];
  let run = null;
  for (const item of wire) {
    if (trunk.unfit(item.point, gap)) {
      run = null;
      continue;
    }
    const last = run?.[run.length - 1];
    if (!last || !trunk.fits(last.point, item.point, gap)) {
      run = [];
      runs.push(run);
    }
    run.push(item);
  }
  return runs
    .filter((part) => part.length >= MIN_RUN)
    .flatMap((part, index) =>
      part.map((item, at) => ({
        ...item,
        outward: trunk.outwardAt(item.point),
        cut: index > 0 && at === 0,
      })),
    );
}

/** Куски провода: точки между разрывами (`cut` — первая точка следующего куска). */
export function wireRuns(wire) {
  const runs = [];
  for (const item of wire || []) {
    if (!runs.length || item.cut) runs.push([]);
    runs[runs.length - 1].push(item);
  }
  return runs;
}
