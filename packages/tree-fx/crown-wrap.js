/*
 * Огоньки по кроне: спираль по внешней оболочке листвы.
 *
 * У лиственных и хвойных ствол кончается низко, а дерево — это крона. Её
 * оболочка берётся из самой модели: листва нарезается по высоте и по кругу, и
 * в каждом секторе радиус — дальние листья (без случайных выбросов). Огоньки
 * идут по спирали вокруг оболочки с разбросом, как гирлянды на фонарях, и
 * садятся на настоящие листья: между огоньком и листом не больше пары
 * сантиметров. Где листвы рядом нет, огонька нет. Разброс — по зерну: тот же
 * вход даёт ту же модель.
 *
 * Всё — в осях игры (Z вверх), в метрах.
 */

import { barkAhead, bucketTriangles, nearestBark } from "./trunk-axis.js";

const TAU = Math.PI * 2;
const ROW = 0.4;
const SECTORS = 24;
/* Дальше этого листа от точки оболочки — дыра в кроне: огонька не будет. */
const REACH = 0.6;

const quantile = (values, share) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
};

const areaOf = ([a, b, c]) => {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  return (
    Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  );
};

/* Малый предсказуемый генератор (mulberry32). */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Крона по треугольникам листвы: `{ bottom, top, centreAt(z), radiusAt(z, угол),
 * seat(point, gap) }` или `null`, если листвы почти нет.
 */
export function findCrown(triangles) {
  if (!Array.isArray(triangles) || triangles.length < 4) return null;
  const leaves = triangles
    .map((triangle) => ({
      triangle,
      area: areaOf(triangle),
      x: (triangle[0][0] + triangle[1][0] + triangle[2][0]) / 3,
      y: (triangle[0][1] + triangle[1][1] + triangle[2][1]) / 3,
      z: (triangle[0][2] + triangle[1][2] + triangle[2][2]) / 3,
    }))
    .filter((leaf) => leaf.area > 0);
  const total = leaves.reduce((sum, leaf) => sum + leaf.area, 0);
  if (total < 0.5) return null;
  /* Низ и верх — по площади: случайный листок у земли крону не растягивает. */
  const byHeight = [...leaves].sort((a, b) => a.z - b.z);
  const at = (share) => {
    let passed = 0;
    for (const leaf of byHeight) {
      passed += leaf.area;
      if (passed >= total * share) return leaf.z;
    }
    return byHeight[byHeight.length - 1].z;
  };
  const bottom = at(0.01);
  const top = at(0.99);
  if (!(top - bottom > 0.4)) return null;
  const rows = Math.max(1, Math.ceil((top - bottom) / ROW));
  const rowOf = (z) =>
    Math.min(rows - 1, Math.max(0, Math.floor((z - bottom) / ROW)));
  /* Середина кроны по высоте — взвешенная площадью, сглаженная соседями. */
  const sums = Array.from({ length: rows }, () => [0, 0, 0]);
  for (const leaf of leaves) {
    const row = sums[rowOf(leaf.z)];
    row[0] += leaf.x * leaf.area;
    row[1] += leaf.y * leaf.area;
    row[2] += leaf.area;
  }
  const all = leaves.reduce(
    (sum, leaf) => [sum[0] + leaf.x * leaf.area, sum[1] + leaf.y * leaf.area],
    [0, 0],
  );
  const centres = sums.map((_, index) => {
    let x = 0;
    let y = 0;
    let weight = 0;
    for (let near = index - 2; near <= index + 2; near += 1) {
      const row = sums[near];
      if (!row) continue;
      x += row[0];
      y += row[1];
      weight += row[2];
    }
    return weight > 0
      ? [x / weight, y / weight]
      : [all[0] / total, all[1] / total];
  });
  const centreAt = (z) => {
    const t = Math.min(rows - 1, Math.max(0, (z - bottom) / ROW - 0.5));
    const low = Math.floor(t);
    const high = Math.min(rows - 1, low + 1);
    const k = t - low;
    return {
      x: centres[low][0] + (centres[high][0] - centres[low][0]) * k,
      y: centres[low][1] + (centres[high][1] - centres[low][1]) * k,
    };
  };
  const sectorOf = (angle) =>
    Math.floor((((angle % TAU) + TAU) % TAU) / (TAU / SECTORS)) % SECTORS;
  const cells = Array.from({ length: rows * SECTORS }, () => []);
  for (const { triangle } of leaves)
    for (const [x, y, z] of triangle) {
      if (z < bottom - ROW || z > top + ROW) continue;
      const centre = centreAt(z);
      const dx = x - centre.x;
      const dy = y - centre.y;
      cells[rowOf(z) * SECTORS + sectorOf(Math.atan2(dy, dx))].push(
        Math.hypot(dx, dy),
      );
    }
  /* Радиус клетки с соседями: дальние листья, но не одинокий вылет. */
  const shell = Array.from({ length: rows * SECTORS }, (_, index) => {
    const row = Math.floor(index / SECTORS);
    const sector = index % SECTORS;
    const found = [];
    for (const dr of [-1, 0, 1])
      for (const ds of [-1, 0, 1]) {
        if (row + dr < 0 || row + dr >= rows) continue;
        found.push(
          ...cells[(row + dr) * SECTORS + ((sector + ds + SECTORS) % SECTORS)],
        );
      }
    return quantile(found, 0.85);
  });
  const radiusAt = (z, angle) =>
    shell[rowOf(z) * SECTORS + sectorOf(angle)] ?? 0;
  const buckets = bucketTriangles(
    leaves.map((leaf) => leaf.triangle),
    ROW,
  );
  return {
    bottom,
    top,
    centreAt,
    radiusAt,
    /** Посадить огонёк на лист рядом с `point`: точка в `gap` от листа или `null`. */
    seat(point, gap) {
      const near = nearestBark(buckets, point, REACH);
      if (!near) return null;
      const { point: q, distance } = near;
      const centre = centreAt(point[2]);
      let out = [point[0] - centre.x, point[1] - centre.y, 0];
      if (distance > 1e-4) out = point.map((value, axis) => value - q[axis]);
      const size = Math.hypot(...out) || 1;
      return {
        point: q.map((value, axis) => value + (out[axis] / size) * gap),
        outward: out.map((value) => value / size),
      };
    },
    /**
     * Виден ли огонёк снаружи: по горизонтали наружу от него в `EXPOSED_REACH`
     * нет листа (сам лист, на котором он сидит, — позади). Огонёк, закрытый
     * листвой, в кадре не виден и не ставится.
     */
    exposed(point, outward) {
      const flat = Math.hypot(outward[0], outward[1]);
      /* Лист смотрит почти вверх или вниз: «наружу по горизонтали» не определено, огонёк виден сверху или снизу. */
      if (flat < 0.3) return true;
      const direction = [outward[0] / flat, outward[1] / flat, 0];
      const start = point.map(
        (value, axis) => value + direction[axis] * EXPOSED_FROM,
      );
      return barkAhead(buckets, start, direction, EXPOSED_REACH) === null;
    },
  };
}

/* Огонёк закрыт, если наружу от него ближе этого лежит лист; ближайшие 3 см (свой лист) не считаются, м. */
const EXPOSED_REACH = 0.2;
const EXPOSED_FROM = 0.03;

/**
 * Точки огоньков по кроне. `turn` — между витками по высоте, `step` — между
 * огоньками вдоль спирали, `from`/`to` — доли высоты кроны, `rings: true` —
 * не спираль, а обручи. Ответ: `[{ point, outward, run }]`; `run` растёт по
 * пути, а прыжок через дыру виден по расстоянию между соседями.
 */
export function wrapCrown(
  crown,
  { from = 0, to = 1, turn, step, gap = 0.02, seed = 1, rings = false },
) {
  if (!crown || !(turn > 0) || !(step > 0)) return [];
  const height = crown.top - crown.bottom;
  const z0 = crown.bottom + height * Math.max(0, Math.min(1, from));
  const z1 = crown.bottom + height * Math.max(0, Math.min(1, to));
  if (!(z1 - z0 > 0.2)) return [];
  const random = seeded(seed);
  const lights = [];
  let run = 0;
  const place = (z, angle) => {
    const wobbleAngle = angle + (random() - 0.5) * 0.35;
    const wobbleZ = z + (random() - 0.5) * turn * 0.35;
    const radius = crown.radiusAt(wobbleZ, wobbleAngle) * (1 - random() * 0.1);
    run += step;
    if (!(radius > 0.05)) return;
    const centre = crown.centreAt(wobbleZ);
    const seated = crown.seat(
      [
        centre.x + Math.cos(wobbleAngle) * radius,
        centre.y + Math.sin(wobbleAngle) * radius,
        wobbleZ,
      ],
      gap,
    );
    if (
      seated &&
      (!crown.exposed || crown.exposed(seated.point, seated.outward))
    )
      lights.push({ ...seated, run });
  };
  if (rings) {
    for (let z = z0 + turn / 2; z < z1; z += turn) {
      let angle = random() * TAU;
      const end = angle + TAU;
      while (angle < end) {
        place(z, angle);
        angle += step / Math.max(0.3, crown.radiusAt(z, angle));
      }
    }
    return lights;
  }
  let angle = 0;
  let z = z0;
  /* Витки по высоте равные, шаг вдоль спирали — по длине дуги. */
  for (let guard = 0; z < z1 && guard < 100000; guard += 1) {
    place(z, angle);
    const advance = step / Math.max(0.3, crown.radiusAt(z, angle));
    angle += advance;
    z += (turn * advance) / TAU;
  }
  return lights;
}

/** Длина спирали по оболочке без построения — для расчёта шага под предел огоньков. */
export function crownLength(crown, { from = 0, to = 1, turn }) {
  if (!crown || !(turn > 0)) return 0;
  const height = crown.top - crown.bottom;
  const z0 = crown.bottom + height * from;
  const z1 = crown.bottom + height * to;
  let length = 0;
  const samples = 12;
  for (let z = z0 + turn / 2; z < z1; z += turn) {
    let around = 0;
    for (let k = 0; k < samples; k += 1)
      around += crown.radiusAt(z, (k / samples) * TAU);
    length += Math.hypot((around / samples) * TAU, turn);
  }
  return length;
}
