/*
 * Трава игры в сцене места (ТЗ лида 02.12.2026: у vzh в игре густая трава, в кадре меток её не было совсем).
 *
 * Траву в игре сажают не сущности, а пачки карт `*_grass_*.ymap` (`CMapData.instancedData.GrassInstanceList`, `readGrassBatches`): в каждой пачке модель
 * травинки (`proc_*`, `prop_grass_*`, типы — `v_proc1.ytyp`) и экземпляры по 16 байт — место, нормаль, цвет, размер. Таблица карт места (`world-place-table.js`)
 * их не знает: она собрана по сущностям, а у карт травы сущностей нет. Поэтому карты травы находятся по именам оглавления игры, а их рамки читаются один раз
 * на оглавление (456 карт, около трёх секунд) и запоминаются.
 *
 * Дальность — как в игре: пачка рисуется, пока травинка не дальше её `lodDist` от глаза кадра (у кадра меток глаз один). Затухание на подходе к краю дальности
 * (`fadeStart`, `fadeLength`) не воспроизводится: оно прореживает дальнюю траву по случайному порогу, и точного закона в файлах нет.
 *
 * Размер травинки: `ScaleRange` пачки — разброс «от и до» (всегда x < y: 0,4…0,8, 0,3…0,7, 0,7…1,0), байт размера экземпляра ведёт между краями. Это
 * принятое чтение, а не доказанное: в файлах игры и наших разборах закона размера нет. Третья компонента (0,2–0,3) не используется. Сверка — по кадру игры.
 */

import { readGrassBatches, grassInstanceAt } from "./vegetation-build.js";

/* Файл ключей типов, где лежат модели травинок всех пачек (проверено по оглавлению игры: 64 модели, все в нём). */
export const GRASS_TYPES = "v_proc1";
/* Предел травинок одной сборки: ближние первыми. Сверх него — в отчёт. */
export const GRASS_LIMIT = 250_000;

export const grassMapNames = (names) => names.filter((name) => name.endsWith(".ymap") && /grass/.test(name));

const frames = new WeakMap();

/** Рамки карт травы оглавления игры: `[{ name, min: [x, y], max: [x, y] }]`. Читается один раз на оглавление. */
export async function grassFrames(index) {
  if (frames.has(index)) return frames.get(index);
  const found = [];
  for (const name of grassMapNames(index.names())) {
    try {
      const at = index.lookup(name);
      const bytes = at ? await index.read(at) : null;
      const parsed = bytes ? readGrassBatches(bytes) : null;
      if (!parsed) continue;
      const min = [Infinity, Infinity];
      const max = [-Infinity, -Infinity];
      for (const batch of parsed.batches) {
        for (const axis of [0, 1]) {
          min[axis] = Math.min(min[axis], batch.min[axis]);
          max[axis] = Math.max(max[axis], batch.max[axis]);
        }
      }
      found.push({ name, min, max });
    } catch {
      /* карта не прочиталась — травы из неё не будет */
    }
  }
  frames.set(index, found);
  return found;
}

/** Расстояние по плоскости от точки до рамки (внутри — ноль). */
export function boxGap(min, max, x, y) {
  return Math.hypot(Math.max(min[0] - x, 0, x - max[0]), Math.max(min[1] - y, 0, y - max[1]));
}

/** Размер травинки: `ScaleRange` пачки от `x` до `y`, байт размера экземпляра (0…1) ведёт между ними. */
export const bladeScale = (batch, size) => batch.scale[0] + (batch.scale[1] - batch.scale[0]) * size;

/* Поворот вокруг вертикали: из места травинки, чтобы сцена собиралась одинаково от раза к разу. */
export function bladeYaw(x, y) {
  const hash = (Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(y * 100), 19349663)) >>> 0;
  return (hash / 4294967296) * Math.PI * 2;
}

/**
 * Место травинки в осях игры, как у сущности (`matrixOf`, `turnOf` из `world-place-scene.js`): матрица 3×4 — точка модели → мир с размером, `turn` — 3×3 поворота
 * нормали. Верх модели смотрит по нормали экземпляра, когда пачка просит наклон к земле (`orient` 1); иначе — вверх.
 */
export function bladePose(blade) {
  const lean = blade.orient > 0 ? Math.min(1, blade.orient) : 0;
  let ux = blade.normal[0] * lean;
  let uy = blade.normal[1] * lean;
  let uz = 1 - lean + blade.normal[2] * lean;
  const size = Math.hypot(ux, uy, uz) || 1;
  ux /= size;
  uy /= size;
  uz /= size;
  const yaw = bladeYaw(blade.x, blade.y);
  const rx = Math.cos(yaw);
  const ry = Math.sin(yaw);
  const along = rx * ux + ry * uy;
  let sx = rx - ux * along;
  let sy = ry - uy * along;
  let sz = -uz * along;
  const flat = Math.hypot(sx, sy, sz) || 1;
  sx /= flat;
  sy /= flat;
  sz /= flat;
  /* вперёд = верх × вбок */
  const fx = uy * sz - uz * sy;
  const fy = uz * sx - ux * sz;
  const fz = ux * sy - uy * sx;
  const k = blade.scale;
  return {
    matrix: [sx * k, fx * k, ux * k, blade.x, sy * k, fy * k, uy * k, blade.y, sz * k, fz * k, uz * k, blade.z],
    turn: [sx, fx, ux, sy, fy, uy, sz, fz, uz],
  };
}

/**
 * Нормали травинки: нормаль земли под ней (байты нормали экземпляра) на все вершины. Это приближение, а не закон игры: шейдер травы игры (`grass_batch`)
 * светит лист по нормали самой МОДЕЛИ, повёрнутой матрицей экземпляра. Параметр `_fakedGrassNormal` у материала есть, но шейдер его не читает: в
 * откомпилированных вершинных шейдерах он помечен неиспользуемым (разбор 03.12.2026). Приближение близко к игре потому, что нормали моделей травы сами
 * смотрят почти вверх: средняя вертикальная составляющая по вершинам у 32 моделей травы игры — 0,85–0,98. Трава освещена как земля, и пучок не темнеет
 * стороной от солнца.
 */
export function bladeNormals(blade, count) {
  const [nx, ny, nz] = blade.normal;
  const size = Math.hypot(nx, ny, nz) || 1;
  const out = new Float32Array(count * 3);
  for (let at = 0; at < count; at += 1) {
    out[at * 3] = nx / size;
    out[at * 3 + 1] = ny / size;
    out[at * 3 + 2] = nz / size;
  }
  return out;
}

/**
 * Лист с обеих сторон при одной нормали: к треугольникам добавлены они же в обратном обходе. Двусторонний материал переворачивает нормаль задней
 * стороны, и половина травы смотрела бы вниз; так у обеих сторон нормаль земли. Вершины те же, удваиваются только индексы.
 */
export function bothSides(indices) {
  const out = new Uint32Array(indices.length * 2);
  out.set(indices);
  for (let at = 0; at + 2 < indices.length; at += 3) {
    out[indices.length + at] = indices[at];
    out[indices.length + at + 1] = indices[at + 2];
    out[indices.length + at + 2] = indices[at + 1];
  }
  return out;
}

/**
 * Цвета вершин травинки: цвет экземпляра с весом вершины. Шейдер травы игры (`grass_batch`) красит лист так: цвет = лист + вес × (лист × цвет экземпляра − лист),
 * где вес — красный канал второго цвета вершины модели (разбор шейдера 03.12.2026). В сцене лист умножается на цвет вершины, значит цвет вершины —
 * 1 + вес × (цвет экземпляра − 1). У травы-подложки вес 1 (окраска полная), у цветов и листьев 0,6–0,95: они светлее цвета экземпляра, а не целиком в нём.
 * `weights` — второй цвет вершин сетки (по четыре числа на вершину); нет его у модели — вес 1.
 */
export function bladeColours(colour, count, weights = null) {
  const out = new Float32Array(count * 4);
  for (let at = 0; at < count; at += 1) {
    const weight = weights ? Math.max(0, Math.min(1, weights[at * 4])) : 1;
    for (let part = 0; part < 3; part += 1) out[at * 4 + part] = (colour[part] / 255) * weight + (1 - weight);
    out[at * 4 + 3] = 1;
  }
  return out;
}

/**
 * Травинки карты в круге и в дальности: `visit(blade)` на каждую. `eye` — глаз кадра в осях игры, `inside(x, y)` — лежит ли точка в месте (круг или план),
 * `touches(min, max)` — задевает ли рамка пачки место. Травинка берётся, если она не дальше `lodDist` своей пачки от глаза (по трём осям).
 * Ответ — `{ seen, far }`: сколько травинок в месте и сколько из них дальше дальности.
 */
export function grassInReach(parsed, { eye, inside, touches }, visit) {
  let seen = 0;
  let far = 0;
  for (const batch of parsed.batches) {
    if (!touches(batch.min, batch.max)) continue;
    const range = batch.lodDist || Infinity;
    if (boxGap(batch.min, batch.max, eye[0], eye[1]) > range) continue;
    for (let item = 0; item < batch.count; item += 1) {
      const instance = grassInstanceAt(parsed.view, batch, item);
      if (!inside(instance.x, instance.y)) continue;
      seen += 1;
      const distance = Math.hypot(instance.x - eye[0], instance.y - eye[1], instance.z - eye[2]);
      if (distance > range) {
        far += 1;
        continue;
      }
      visit({ ...instance, archetype: batch.archetype, orient: batch.orient, scale: bladeScale(batch, instance.size), lodDist: batch.lodDist, distance });
    }
  }
  return { seen, far };
}

/**
 * Вся трава места: карты из оглавления игры, чьи рамки задевают место, потом травинки в дальности. Ближние первыми, не больше `limit`.
 * Ответ — `{ blades, maps, seen, far, cut }`; `cut` — сколько травинок отброшено потолком.
 */
export async function gatherGrass(index, { eye, inside, touches, limit = GRASS_LIMIT }) {
  const blades = [];
  let maps = 0;
  let seen = 0;
  let far = 0;
  let trimmed = 0;
  /* Круг в сотни метров — миллионы травинок: список ужимается до ближних, как только вдвое перерос потолок. */
  const squeeze = () => {
    blades.sort((a, b) => a.distance - b.distance);
    trimmed += blades.length - limit;
    blades.length = limit;
  };
  for (const frame of await grassFrames(index)) {
    if (!touches(frame.min, frame.max)) continue;
    let parsed = null;
    try {
      parsed = readGrassBatches(await index.read(index.lookup(frame.name)));
    } catch {
      parsed = null;
    }
    if (!parsed) continue;
    maps += 1;
    const counted = grassInReach(parsed, { eye, inside, touches }, (blade) => {
      blades.push(blade);
      if (blades.length > limit * 2) squeeze();
    });
    seen += counted.seen;
    far += counted.far;
  }
  if (blades.length > limit) squeeze();
  return { blades, maps, seen, far, cut: trimmed };
}
