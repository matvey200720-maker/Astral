/*
 * Трава перед меткой в кадре меток (дефект 80, продолжение, 03.12.2026). Зоны ВЗХ у автора — широкая линия на асфальте, а печь снимала луг в высокой траве: ракурс и видимая
 * доля метки считались по сцене БЕЗ травы, трава докладывалась после выбора глаза и в кадре закрывала метку, которую расчёт считал открытой.
 *
 * Траву места собирает сборка мастерской (`grass: { eye, only: true }`, `world-place-grass.js`): 12 тысяч травинок и до 2,3 миллиона треугольников (лист с обеих сторон — каждый
 * треугольник дважды). Лучом по каждому треугольнику её не проверить: сетка в миллионы записей и сотни лучей на кадр. Здесь трава сводится к тонкому слою по клеткам плана: у
 * клетки — нижняя и верхняя высота травы, площадь листа (без дубля обратной стороны). Луч идёт сквозь слой, как свет в траве: ослабление — густота листа (площадь на объём клетки)
 * на длину пути внутри слоя на коэффициент `GRASS_OPACITY` (доля площади, которую лист реально закрывает: у травинки листы с прорезями и прозрачными краями, лист ложится не плашмя).
 * Выше слой не считается там, где трава ниже `GRASS_CLEARANCE` над основанием: метка на земле, трава в ладонь высотой её не прячет (подстриженная подложка).
 *
 * Расчёт грубый (клетка 1 м, центр треугольника), зато детерминированный и дешёвый: сборка слоя — один проход по вершинам, луч — несколько десятков шагов.
 */

/** Клетка плана слоя травы, м. */
export const GRASS_CELL = 1;
/** Шаг по лучу, м. */
export const GRASS_STEP = 0.2;
/** Трава ниже этого над своим основанием метку не закрывает, м: подложка, а не луг. */
export const GRASS_CLEARANCE = 0.12;
/**
 * Доля площади листа, закрывающая луч: 0,5 (средняя проекция листа при случайном повороте) на 0,7 (непрозрачная часть листа травы). Замер на настоящем мире 03.12.2026
 * (ВЗХ и зелёная зона competitive v2): исходы выбора те же при 0,1…0,35; луг у `kifin_bizvar` гасит метку до нуля уже при 0,1.
 */
export const GRASS_OPACITY = 0.35;
/** Лист травы в сцене двусторонний: каждый треугольник стоит в индексах дважды (`bothSides`). */
const SIDES = 2;

const keyOf = (ix, iy) => `${ix},${iy}`;

/**
 * Слой травы по сеткам сцены места (`meshes` — `{ positions, indices }` в осях сцены). Ответ — `{ cell, cells, blades }`: `cells` — клетки с `{ base, top, area }`,
 * `blades` — сколько треугольников учтено (без дубля сторон).
 */
export function grassVolume(meshes, { cell = GRASS_CELL } = {}) {
  const cells = new Map();
  let triangles = 0;
  for (const mesh of meshes || []) {
    const { positions, indices } = mesh;
    if (!positions || !indices) continue;
    for (let at = 0; at + 2 < indices.length; at += 3) {
      const a = indices[at] * 3;
      const b = indices[at + 1] * 3;
      const c = indices[at + 2] * 3;
      const cx = (positions[a] + positions[b] + positions[c]) / 3;
      const cy = (positions[a + 1] + positions[b + 1] + positions[c + 1]) / 3;
      const key = keyOf(Math.floor(cx / cell), Math.floor(cy / cell));
      let one = cells.get(key);
      if (!one) {
        one = { base: Infinity, top: -Infinity, area: 0 };
        cells.set(key, one);
      }
      const ux = positions[b] - positions[a];
      const uy = positions[b + 1] - positions[a + 1];
      const uz = positions[b + 2] - positions[a + 2];
      const vx = positions[c] - positions[a];
      const vy = positions[c + 1] - positions[a + 1];
      const vz = positions[c + 2] - positions[a + 2];
      one.area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 / SIDES;
      for (const corner of [a, b, c]) {
        const z = positions[corner + 2];
        if (z < one.base) one.base = z;
        if (z > one.top) one.top = z;
      }
      triangles += 1;
    }
  }
  return { cell, cells, blades: triangles / SIDES };
}

/**
 * Какая доля света проходит от `to` к `from` сквозь траву слоя `volume`: 1 — чисто, 0 — глухо. `opacity` и `clearance` — `GRASS_OPACITY` и `GRASS_CLEARANCE`, если не заданы.
 */
export function grassTransmit(volume, from, to, { opacity = GRASS_OPACITY, clearance = GRASS_CLEARANCE, step = GRASS_STEP } = {}) {
  if (!volume?.cells?.size) return 1;
  const dir = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(...dir);
  if (!(length > 0)) return 1;
  const count = Math.max(1, Math.ceil(length / step));
  const along = length / count;
  let optical = 0;
  for (let at = 0; at < count; at += 1) {
    const t = (at + 0.5) / count;
    const x = from[0] + dir[0] * t;
    const y = from[1] + dir[1] * t;
    const z = from[2] + dir[2] * t;
    const one = volume.cells.get(keyOf(Math.floor(x / volume.cell), Math.floor(y / volume.cell)));
    if (!one || z <= one.base + clearance || z >= one.top) continue;
    const height = Math.max(one.top - one.base, 0.05);
    optical += (opacity * one.area * along) / (volume.cell * volume.cell * height);
  }
  return Math.exp(-optical);
}
