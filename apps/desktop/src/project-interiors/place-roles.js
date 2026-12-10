/*
 * Роли листов по крупным плоскостям (простой режим «Интерьеров серверов», 01.12.2026). У паков серверов стены, пол и потолок бывают склеены в вещи («props»,
 * «det»): по группе части такой лист — «мебель», хотя это кирпич стены. Здесь у частей-вещей большие ровные плоскости считаются местом: пол — у уровня пола
 * комнаты, потолок — высоко над ним, стена — высокая и широкая; остальное остаётся вещью. Плоскость — треугольники с одной нормалью и одним смещением
 * (шаг `STEP`) внутри одной части. Оболочка считается по наклону граней, как раньше. Чистая функция без файлов: тест кормит её выдуманной геометрией.
 */

/* Грань почти ровная вдоль оси: доля нормали по оси не меньше. */
const FLAT = 0.85;
/* Смещения плоскостей округляются до этого шага, м. */
const STEP = 0.2;
/* Плоскость пола и потолка — не меньше этой площади, м²; стены — не меньше этой и не ниже этой высоты, м. */
const FLAT_AREA = 3;
const WALL_AREA = 4;
const WALL_HEIGHT = 1.8;
/* Пол — не выше этого над уровнем пола комнаты, потолок — не ниже этого над ним, м: столешница на метр над полом не пол. */
const FLOOR_WITHIN = 0.35;
const CEILING_ABOVE = 2;

const EMPTY = () => ({ walls: 0, floor: 0, ceiling: 0, furniture: 0 });

const lowestPoint = (positions) => {
  let low = Infinity;
  for (let at = 2; at < positions.length; at += 3) if (positions[at] < low) low = positions[at];
  return low;
};

/**
 * Уровень пола каждой комнаты, `Map(комната → z)`: самая низкая точка оболочки (любых её листов, не только пака); у комнаты без оболочки — всех её сеток.
 * `built` — сцена сборки (`meshes`, `parts` с `group` и `room`).
 */
export function roomFloors(built) {
  const shell = new Map();
  const all = new Map();
  for (const mesh of built.meshes || []) {
    const part = built.parts?.[mesh.part];
    const room = part?.room ?? 0;
    const low = lowestPoint(mesh.positions);
    const into = part?.group === "furniture" ? all : shell;
    if (low < (into.get(room) ?? Infinity)) into.set(room, low);
  }
  const floors = new Map(all);
  for (const [room, low] of shell) floors.set(room, low);
  return floors;
}

/**
 * `entries` — `[{ mesh, texture, shell, part, room }]`: сетки с листами, что считаются; `shell` — часть оболочки; `floors` — `roomFloors`. Ответ:
 * `Map(лист → { walls, floor, ceiling, furniture })`, м².
 */
export function placeAreas(entries, floors) {
  const floorOf = (room) => floors.get(room) ?? 0;

  const result = new Map();
  const sumOf = (texture) => {
    if (!result.has(texture)) result.set(texture, EMPTY());
    return result.get(texture);
  };
  /* Плоскости частей-вещей: `part` → ключ плоскости → { area, low, high, room, dir, offset, byTexture }. */
  const planes = new Map();

  for (const { mesh, texture, shell, part, room } of entries) {
    const { positions, normals, indices } = mesh;
    const sum = sumOf(texture);
    for (let at = 0; at + 2 < indices.length; at += 3) {
      const a = indices[at] * 3;
      const b = indices[at + 1] * 3;
      const c = indices[at + 2] * 3;
      const ux = positions[b] - positions[a];
      const uy = positions[b + 1] - positions[a + 1];
      const uz = positions[b + 2] - positions[a + 2];
      const vx = positions[c] - positions[a];
      const vy = positions[c + 1] - positions[a + 1];
      const vz = positions[c + 2] - positions[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz);
      if (!(length > 0)) continue;
      const size = length / 2;
      if (shell) {
        const lift = normals ? (normals[a + 2] + normals[b + 2] + normals[c + 2]) / 3 : nz / length;
        sum[lift > 0.6 ? "floor" : lift < -0.6 ? "ceiling" : "walls"] += size;
        continue;
      }
      /* В какую сторону смотрит грань, говорят нормали вершин (обход у моделей бывает любым). */
      let sx = nx;
      let sy = ny;
      let sz = nz;
      if (normals) {
        const mx = normals[a] + normals[b] + normals[c];
        const my = normals[a + 1] + normals[b + 1] + normals[c + 1];
        const mz = normals[a + 2] + normals[b + 2] + normals[c + 2];
        if (mx * nx + my * ny + mz * nz < 0) {
          sx = -nx;
          sy = -ny;
          sz = -nz;
        }
      }
      const axis = Math.abs(sx) >= Math.abs(sy) && Math.abs(sx) >= Math.abs(sz) ? 0 : Math.abs(sy) >= Math.abs(sz) ? 1 : 2;
      const along = [sx, sy, sz][axis] / length;
      if (Math.abs(along) < FLAT) {
        sum.furniture += size;
        continue;
      }
      const dir = axis * 2 + (along < 0 ? 1 : 0);
      const centre = (positions[a + axis] + positions[b + axis] + positions[c + axis]) / 3;
      const offset = Math.round(centre / STEP);
      const key = `${part}|${dir}|${offset}`;
      let plane = planes.get(key);
      if (!plane) planes.set(key, (plane = { area: 0, low: Infinity, high: -Infinity, room, dir, offset, byTexture: new Map() }));
      plane.area += size;
      plane.low = Math.min(plane.low, positions[a + 2], positions[b + 2], positions[c + 2]);
      plane.high = Math.max(plane.high, positions[a + 2], positions[b + 2], positions[c + 2]);
      plane.byTexture.set(texture, (plane.byTexture.get(texture) || 0) + size);
    }
  }

  for (const plane of planes.values()) {
    const floorZ = floorOf(plane.room);
    const level = plane.offset * STEP;
    const axis = plane.dir >> 1;
    const down = plane.dir & 1;
    let role = "furniture";
    if (axis === 2) {
      if (!down && plane.area >= FLAT_AREA && Math.abs(level - floorZ) <= FLOOR_WITHIN) role = "floor";
      else if (down && plane.area >= FLAT_AREA && level >= floorZ + CEILING_ABOVE) role = "ceiling";
    } else if (plane.area >= WALL_AREA && plane.high - plane.low >= WALL_HEIGHT) role = "walls";
    for (const [texture, size] of plane.byTexture) sumOf(texture)[role] += size;
  }
  return result;
}
