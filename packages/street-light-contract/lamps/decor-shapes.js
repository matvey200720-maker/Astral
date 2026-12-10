/*
 * Примитивы украшений: накопитель сетки, трубка по пути, шар, обруч, звезда и
 * лист. Из них строятся украшения столбов фонарей (`decor.js`) и гирлянды
 * деревьев (`tree-fx/garlands.js`). Всё — в осях модели (Z вверх), метры;
 * у каждой вершины — клетка листа цветов.
 */

const TAU = Math.PI * 2;

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a) => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

export function builder() {
  const positions = [];
  const normals = [];
  const cells = [];
  const indices = [];
  return {
    positions,
    normals,
    cells,
    indices,
    vertex(p, n, cell) {
      positions.push(p[0], p[1], p[2]);
      const u = unit(n);
      normals.push(u[0], u[1], u[2]);
      cells.push(cell);
      return cells.length - 1;
    },
    /* Треугольник лицом туда, куда смотрят нормали его вершин (как у
       украшений оружия, проверенных в игре): обход против часовой стрелки
       со стороны лица. */
    face(a, b, c) {
      const at = (index) => [
        positions[index * 3],
        positions[index * 3 + 1],
        positions[index * 3 + 2],
      ];
      const n = cross(sub(at(b), at(a)), sub(at(c), at(a)));
      let facing = 0;
      for (const index of [a, b, c])
        facing +=
          n[0] * normals[index * 3] +
          n[1] * normals[index * 3 + 1] +
          n[2] * normals[index * 3 + 2];
      if (facing < 0) indices.push(a, c, b);
      else indices.push(a, b, c);
    },
  };
}

/* Трубка по ломаной: кольца граней с переносом рамки вдоль пути. */
export function tube(mesh, path, radius, sides, cell) {
  if (path.length < 2) return;
  const rings = [];
  let normal = null;
  for (let index = 0; index < path.length; index += 1) {
    const prev = path[Math.max(0, index - 1)];
    const next = path[Math.min(path.length - 1, index + 1)];
    const tangent = unit(sub(next, prev));
    if (!normal) {
      const helper = Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      normal = unit(cross(tangent, helper));
    } else normal = unit(sub(normal, scale(tangent, dot(normal, tangent))));
    const binormal = cross(tangent, normal);
    const ring = [];
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * TAU;
      const n = add(
        scale(normal, Math.cos(angle)),
        scale(binormal, Math.sin(angle)),
      );
      ring.push(mesh.vertex(add(path[index], scale(n, radius)), n, cell));
    }
    rings.push(ring);
  }
  for (let index = 0; index < rings.length - 1; index += 1)
    for (let side = 0; side < sides; side += 1) {
      const a = rings[index][side];
      const b = rings[index + 1][side];
      const c = rings[index + 1][(side + 1) % sides];
      const d = rings[index][(side + 1) % sides];
      mesh.face(a, b, c);
      mesh.face(a, c, d);
    }
}

/* Шар (лампочка, ягода): кольца по широте, полюса — вершинами. */
export function sphere(
  mesh,
  centre,
  radius,
  [rings, segments],
  cell,
  stretch = 1,
) {
  const top = mesh.vertex(
    add(centre, [0, 0, radius * stretch]),
    [0, 0, 1],
    cell,
  );
  const bottom = mesh.vertex(
    add(centre, [0, 0, -radius * stretch]),
    [0, 0, -1],
    cell,
  );
  const grid = [];
  for (let ring = 1; ring <= rings; ring += 1) {
    const phi = (ring / (rings + 1)) * Math.PI;
    const row = [];
    for (let segment = 0; segment < segments; segment += 1) {
      const theta = (segment / segments) * TAU;
      const n = [
        Math.sin(phi) * Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi),
      ];
      row.push(
        mesh.vertex(
          add(centre, [n[0] * radius, n[1] * radius, n[2] * radius * stretch]),
          n,
          cell,
        ),
      );
    }
    grid.push(row);
  }
  for (let segment = 0; segment < segments; segment += 1) {
    const next = (segment + 1) % segments;
    mesh.face(top, grid[0][segment], grid[0][next]);
    mesh.face(bottom, grid[rings - 1][next], grid[rings - 1][segment]);
  }
  for (let ring = 0; ring < rings - 1; ring += 1)
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      mesh.face(
        grid[ring][segment],
        grid[ring + 1][segment],
        grid[ring + 1][next],
      );
      mesh.face(grid[ring][segment], grid[ring + 1][next], grid[ring][next]);
    }
}

/*
 * Выдавленная звезда: лицо к `outward`, вверх — `up`. Пять лучей, лицо и
 * изнанка плоские, бока — по контуру.
 */
export function star(
  mesh,
  centre,
  outward,
  up,
  outer,
  inner,
  thickness,
  cell,
  walls = true,
) {
  const side = unit(cross(up, outward));
  const points = [];
  for (let index = 0; index < 10; index += 1) {
    const angle = Math.PI / 2 + (index / 10) * TAU;
    const radius = index % 2 === 0 ? outer : inner;
    points.push(
      add(
        scale(side, Math.cos(angle) * radius),
        scale(up, Math.sin(angle) * radius),
      ),
    );
  }
  const half = thickness / 2;
  const front = add(centre, scale(outward, half));
  const back = add(centre, scale(outward, -half));
  const frontCentre = mesh.vertex(front, outward, cell);
  const backCentre = mesh.vertex(back, scale(outward, -1), cell);
  const frontRing = points.map((point) =>
    mesh.vertex(add(front, point), outward, cell),
  );
  const backRing = points.map((point) =>
    mesh.vertex(add(back, point), scale(outward, -1), cell),
  );
  for (let index = 0; index < 10; index += 1) {
    const next = (index + 1) % 10;
    mesh.face(frontCentre, frontRing[index], frontRing[next]);
    mesh.face(backCentre, backRing[next], backRing[index]);
    if (!walls) continue;
    /* Бок смотрит от центра звезды наружу. */
    let edge = unit(cross(sub(points[next], points[index]), outward));
    if (dot(edge, add(points[index], points[next])) < 0) edge = scale(edge, -1);
    const a = mesh.vertex(add(front, points[index]), edge, cell);
    const b = mesh.vertex(add(front, points[next]), edge, cell);
    const c = mesh.vertex(add(back, points[next]), edge, cell);
    const d = mesh.vertex(add(back, points[index]), edge, cell);
    mesh.face(a, d, c);
    mesh.face(a, c, b);
  }
}

export const pathLength = (points) => {
  let length = 0;
  for (let index = 1; index < points.length; index += 1)
    length += Math.hypot(...sub(points[index], points[index - 1]));
  return length;
};

/* Точка на ломаной по доле длины и направление пути там. */
export function along(points, share) {
  const total = pathLength(points);
  let target = total * share;
  for (let index = 1; index < points.length; index += 1) {
    const step = Math.hypot(...sub(points[index], points[index - 1]));
    if (target <= step || index === points.length - 1) {
      const t = step > 0 ? Math.min(1, target / step) : 0;
      return {
        point: add(
          points[index - 1],
          scale(sub(points[index], points[index - 1]), t),
        ),
        tangent: unit(sub(points[index], points[index - 1])),
      };
    }
    target -= step;
  }
  return { point: points[0], tangent: [0, 0, 1] };
}
