/*
 * Штатное здание под полотном автора (владелец и ведущая, 13.11.2026: у ENEMY V2 в части мегамолла только полотно, самого здания в файлах нет — «здание штатное, возьми из игры»).
 *
 * Полотно автора (`kitsune_mall.ydr`) — оболочка из стен-картин вокруг штатного здания: карта части ставит её в мир, а здание остаётся игровым. Обложка без здания — одна полоса
 * с рисунком. Здание ищется в файлах игры не по имени («мегамолл»), а по тому, на чём висит полотно:
 *
 *   1. Полотно — оболочка: стен у него много, горизонтальных граней (крыши, пола) нет (`isShell`). Здание, поставленное автором целиком, оболочкой не считается — штатное под него не ищется.
 *   2. Модели игры вокруг места полотна читаются так же, как их читает сборка места (`world-place-scene.js`: карты, типы, высший уровень детализации). Кандидат — сущность, рамка
 *      типа которой в мире накрывает основание полотна.
 *   3. Из кандидатов берётся та модель, на стенах которой полотно висит: у каждой точки полотна ищется стена модели на 0–3 м позади (`wallSupport`). Земля, наклейки и соседи опоры не дают.
 *   4. Вокруг здания собирается мир из игры (`buildWorldPlaceMeshes`: здание, земля, парковка, соседи — как в игре), полотно автора кладётся на своё место (`mergeShopScenes`),
 *      главный фасад — по правилу `building-facade.js` на штатной модели.
 *   5. Полка «Мегамолл» (`alone`, 05.12.2026, слово владельца: все обложки мегамолла в одном стиле, как у ALLIANCE V3): из мира в сцену идёт только здание — модели игры
 *      внутри его рамки (`aloneKeep`), без земли, парковки, соседей, интерьеров и воды; камера та же — главный фасад, фон кадра тёмный.
 *
 * Чтение игры — только чтение файлов; игра не запускается.
 */

import { keysFromDirectory } from "@modovik/rpf7/node";
import { readDrawable } from "@modovik/rage-drawable";
import { openResourceWith } from "@modovik/ypt/resource-core";
import { inflateResource } from "@modovik/native-rs";
import { placementRotation, placementTransform } from "@modovik/climb-contract/recolor/placement";
import { facadeOf, samplesOf, trianglesOf } from "./building-facade.js";
import { openGameIndex } from "./game-file-index.js";
import { modelParts, modelsScene } from "./mod-model-scene.js";
import { firstDrawable } from "./mod-place-scene.js";
import { facadeViews } from "./model-cover-plan.js";
import { encodeShopScene } from "./recolor-shops-scene.js";
import { buildWorldPlaceMeshes, worldReader } from "./world-place-scene.js";
import { mapsForPlace, modelInFrame, nearLevel } from "./world-place-rules.js";
import { readMapData, readMapTypes } from "./project-interiors/meta.js";

/** Оболочка: горизонтальных граней меньше этой доли площади стен, а стен не меньше этого числа м². */
const SHELL_FLAT_SHARE = 0.25;
const SHELL_MIN_WALL = 200;
/** Кандидат накрывает основание полотна с таким запасом, м. */
const COVER_SLACK = 2;
/** Сколько кандидатов читается целиком: самые тесные по основанию — первыми. */
const CANDIDATE_LIMIT = 10;
/** Полотно висит на стене модели: стена позади него на таких расстояниях, м (минус — стена чуть впереди, плюс — позади), и стена модели смотрит туда же (косинус). */
const SUPPORT_GAP = Object.freeze([-0.5, 3]);
const SUPPORT_FACING = 0.9;
/** Опора: доля площади полотна, лежащая на стене модели, не меньше этой. */
const SUPPORT_MIN = 0.4;
/** Мир вокруг здания — план-прямоугольник: рамка полотна и этот запас вокруг, м (парковка перед фасадом, соседи по краям); выше полотна берётся не больше этого запаса, м. */
const WORLD_MARGIN = 32;
const WORLD_ABOVE = 30;
/** Коробка кадров «со стороны» и «сверху»: здание с этим запасом вокруг, м. */
const SCOPE_MARGIN = 14;
/** Лист игры для здания и земли — до этой стороны, px (прежние 512 «мылили» стены на крупном кадре). */
export const STOCK_SHEET_SIZE = 1024;

const sizeOf = (box) => box.max.map((value, axis) => value - box.min[axis]);
const centreOf = (box) => box.min.map((value, axis) => (value + box.max[axis]) / 2);

/** Части в мире: вершины каждой сетки через `place` (точка модели → мир) минус `origin`. */
export function placedParts(parts, place, origin = [0, 0, 0]) {
  return parts.map((part) => {
    const positions = new Float32Array(part.positions.length);
    for (let at = 0; at < positions.length; at += 3) {
      const world = place([part.positions[at], part.positions[at + 1], part.positions[at + 2]]);
      positions[at] = world[0] - origin[0];
      positions[at + 1] = world[1] - origin[1];
      positions[at + 2] = world[2] - origin[2];
    }
    return { ...part, positions };
  });
}

/** Рамка частей: `{ min, max }`. */
export function boxOfParts(parts) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of parts)
    for (let at = 0; at < positions.length; at += 3)
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], positions[at + axis]);
        max[axis] = Math.max(max[axis], positions[at + axis]);
      }
  return { min, max };
}

/** Оболочка из стен-картин: стен достаточно, а горизонтальных граней (крыша, пол) почти нет. */
export function isShell(parts) {
  let [walls, flats] = [0, 0];
  for (const tri of trianglesOf(parts)) {
    if (Math.abs(tri.n[2]) < 0.3) walls += tri.area;
    else if (Math.abs(tri.n[2]) > 0.9) flats += tri.area;
  }
  return walls >= SHELL_MIN_WALL && flats < SHELL_FLAT_SHARE * walls;
}

/**
 * Какая доля площади полотна висит на стене модели здания (0…1). `canvas` и `building` — части в одних осях. Точка стены полотна опирается, если позади неё (на `SUPPORT_GAP` м)
 * есть стена здания, смотрящая туда же, и точка лежит в её треугольнике.
 */
export function wallSupport(canvas, building) {
  const walls = (parts) => trianglesOf(parts).filter((tri) => Math.abs(tri.n[2]) < 0.3);
  const behind = walls(building);
  const cell = 8;
  const buckets = new Map();
  for (const tri of behind) {
    const xs = [tri.a[0], tri.b[0], tri.c[0]];
    const ys = [tri.a[1], tri.b[1], tri.c[1]];
    for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i += 1)
      for (let j = Math.floor(Math.min(...ys) / cell); j <= Math.floor(Math.max(...ys) / cell); j += 1) {
        const key = `${i}|${j}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(tri);
      }
  }
  const inside = (tri, point) => {
    const sub = (left, right) => [left[0] - right[0], left[1] - right[1], left[2] - right[2]];
    const dot = (left, right) => left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
    const [first, second, from] = [sub(tri.b, tri.a), sub(tri.c, tri.a), sub(point, tri.a)];
    const [d00, d01, d11, d20, d21] = [dot(first, first), dot(first, second), dot(second, second), dot(from, first), dot(from, second)];
    const denominator = d00 * d11 - d01 * d01;
    if (Math.abs(denominator) < 1e-12) return false;
    const [u, v] = [(d11 * d20 - d01 * d21) / denominator, (d00 * d21 - d01 * d20) / denominator];
    const slack = 0.02;
    return u >= -slack && v >= -slack && u + v <= 1 + slack;
  };
  let [held, total] = [0, 0];
  for (const tri of walls(canvas)) {
    const { points, weight } = samplesOf(tri, 3);
    for (const point of points) {
      total += weight;
      const [ci, cj] = [Math.floor(point[0] / cell), Math.floor(point[1] / cell)];
      /* Соседние клетки тоже: стена на границе клетки и точка перед ней могут лежать в разных. */
      const near = [-1, 0, 1].flatMap((di) => [-1, 0, 1].flatMap((dj) => buckets.get(`${ci + di}|${cj + dj}`) || []));
      const rest = near.some((wall) => {
        if (wall.n[0] * tri.n[0] + wall.n[1] * tri.n[1] + wall.n[2] * tri.n[2] < SUPPORT_FACING) return false;
        const gap = (point[0] - wall.a[0]) * wall.n[0] + (point[1] - wall.a[1]) * wall.n[1] + (point[2] - wall.a[2]) * wall.n[2];
        if (gap < SUPPORT_GAP[0] || gap > SUPPORT_GAP[1]) return false;
        return inside(wall, [point[0] - wall.n[0] * gap, point[1] - wall.n[1] * gap, point[2] - wall.n[2] * gap]);
      });
      if (rest) held += weight;
    }
  }
  return total > 0 ? held / total : 0;
}

/** Рамка типа в мире: восемь углов `bbMin`/`bbMax` через место сущности. */
export function worldBox(archetype, place) {
  const [low, high] = [archetype.bbMin, archetype.bbMax];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((bits) => place([bits & 1 ? high[0] : low[0], bits & 2 ? high[1] : low[1], bits & 4 ? high[2] : low[2]]));
  return { min: [0, 1, 2].map((axis) => Math.min(...corners.map((corner) => corner[axis]))), max: [0, 1, 2].map((axis) => Math.max(...corners.map((corner) => corner[axis]))) };
}

/** Накрывает ли рамка `outer` основание `inner` (по земле с запасом, по высоте — пересекается). */
export const coversBase = (outer, inner, slack = COVER_SLACK) =>
  [0, 1].every((axis) => outer.min[axis] <= inner.min[axis] + slack && outer.max[axis] >= inner.max[axis] - slack) && outer.min[2] < inner.max[2] && outer.max[2] > inner.min[2];

/** Здание без окружения: сущность мира рядом со зданием, если середина её основания не дальше этого от основания корпуса, м (козырёк над входом, вывески, лестницы на стене). */
export const ALONE_SLACK = 6;
/** Основание сущности не больше этой доли основания корпуса (с запасом): земля и площадка вокруг здания шире его самого. */
const ALONE_AREA_SHARE = 1.5;
/**
 * Мелочь на земле у здания, что в кадр «только здание» не идёт, даже если стоит у самой стены: трава, кусты, деревья, мусор и тележки, ящики, столики и стулья, скамейки,
 * фонари, столбы, столбики, гидранты, будки, щитки, заборы, а ещё земля квартала (`sc1_22_groundb`, `…_ground…_dcl`: асфальт под зданием и вокруг) — по именам моделей игры.
 * Вещи на стенах и крыше (светильники, лестницы, трубы, вентиляция, вывески) — часть здания и остаются.
 */
const GROUND_CLUTTER =
  /^prop_(weed|plant|bush|veg_|tree|palm|grass|flower|rub_|bin_|dumpster|skip_|crate|chair|table|bench|streetlight|telegraph|tram_pole|bollard|fire_hydrant|phonebox|elecbox|fnc)|_ground/i;

/** Стена корпуса для основания «только здание»: грань почти вертикальна (|nz| меньше этого) и поднимается над низом модели не меньше чем на столько, м. */
const WALL_NZ = 0.3;
const WALL_RISE = 4;
/** Высокая часть корпуса (кадр «только здание»): стены доходят выше этой доли высоты модели от её низа. */
const CROWN_SHARE = 0.5;

/** Точка модели по земле → оси корпуса, повёрнутые на `turn` (рад) вокруг вертикали. */
const turnedBy = (turn) => {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return ([x, y]) => [x * cos + y * sin, -x * sin + y * cos];
};

/** Направление стен корпуса в осях модели (рад, 0…π/2): пик площади стен по углу нормали с точностью до прямого угла, уточнённый средним вокруг пика. */
function wallTurnOf(walls) {
  const bins = new Float64Array(90);
  const angleOf = (tri) => {
    const angle = (Math.atan2(tri.n[1], tri.n[0]) * 180) / Math.PI;
    return ((angle % 90) + 90) % 90;
  };
  for (const tri of walls) bins[Math.floor(angleOf(tri)) % 90] += tri.area;
  let peak = 0;
  const around = (at) => bins[(at + 89) % 90] + bins[at] + bins[(at + 1) % 90];
  for (let at = 1; at < 90; at += 1) if (around(at) > around(peak)) peak = at;
  /* Среднее по 4θ: углы 89° и 1° — соседи, а не края. */
  let [cos, sin] = [0, 0];
  for (const tri of walls) {
    const angle = angleOf(tri);
    const gap = Math.abs(((angle - peak - 0.5 + 135) % 90) - 45);
    if (gap > 5) continue;
    const theta = (angle * Math.PI) / 45;
    cos += tri.area * Math.cos(theta);
    sin += tri.area * Math.sin(theta);
  }
  const turn = cos || sin ? Math.atan2(sin, cos) / 4 : ((peak + 0.5) * Math.PI) / 180;
  return ((turn % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
}

/**
 * Основание здания по стенам корпуса: `{ min, max, turn }` — рамка вершин вертикальных граней выше `WALL_RISE` над низом модели, в осях модели, повёрнутых на `turn`
 * (направление стен корпуса). Модель мегамолла (`sc1_22_mall_04bb`) несёт и площадку перед входом, а сам корпус в её осях стоит наискось (50°): рамка по осям модели
 * (126 × 110 м) накрывала парковку с фонарями и столиками (06.12.2026), а в осях корпуса — только высокий корпус и низкое крыло за ним (с вентиляцией на крыше).
 * Площадка и бордюры в рамку не входят. Таких стен нет — рамка всей модели без поворота.
 * `crown` — рамка (в тех же осях) высокой части: стены, что доходят выше середины высоты модели. Её видно в кадре фасада, низкое крыло за ней закрыто (`aloneFrame`).
 */
export function wallBoxOf(parts) {
  const triangles = trianglesOf(parts);
  if (!triangles.length) return { ...boxOfParts(parts), turn: 0 };
  const floor = triangles.reduce((low, tri) => Math.min(low, tri.a[2], tri.b[2], tri.c[2]), Infinity);
  const roof = triangles.reduce((high, tri) => Math.max(high, tri.a[2], tri.b[2], tri.c[2]), -Infinity);
  const walls = triangles.filter((tri) => Math.abs(tri.n[2]) < WALL_NZ && Math.max(tri.a[2], tri.b[2], tri.c[2]) - floor >= WALL_RISE);
  if (!walls.length) return { ...boxOfParts(parts), turn: 0 };
  const turn = wallTurnOf(walls);
  const toCorpus = turnedBy(turn);
  const boxOf = (list) => {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const tri of list) {
      for (const point of [tri.a, tri.b, tri.c]) {
        const [x, y] = toCorpus(point);
        for (const [axis, value] of [x, y, point[2]].entries()) {
          min[axis] = Math.min(min[axis], value);
          max[axis] = Math.max(max[axis], value);
        }
      }
    }
    return { min, max };
  };
  const rise = floor + CROWN_SHARE * (roof - floor);
  const high = walls.filter((tri) => Math.max(tri.a[2], tri.b[2], tri.c[2]) >= rise);
  return { ...boxOf(walls), turn, crown: boxOf(high.length ? high : walls) };
}

/** Точка мира → оси корпуса по земле (`place` — место здания: точка модели → точка мира; поворот вокруг вертикали и размер; `turn` — поворот корпуса в осях модели). */
function groundAxesOf(place, turn = 0) {
  const origin = place([0, 0, 0]);
  const axes = [place([1, 0, 0]), place([0, 1, 0])].map((point) => [point[0] - origin[0], point[1] - origin[1]]);
  const lengths = axes.map(([x, y]) => x * x + y * y);
  const toCorpus = turnedBy(turn);
  return (point) => toCorpus(axes.map(([x, y], at) => ((point[0] - origin[0]) * x + (point[1] - origin[1]) * y) / lengths[at]));
}

/**
 * Отбор «только здание» для сборки мира (`buildWorldPlaceMeshes({ keep })`, 05.12.2026, слово владельца: обложки полки «Мегамолл» в одном стиле, как у ALLIANCE V3 —
 * модель мегамолла спереди, фасад во весь кадр, тёмный фон, без асфальта и окружения). `local` — основание корпуса (`wallBoxOf`: рамка в осях модели, повёрнутых на `turn`),
 * `place` — место здания в мире. Само здание (сущность на его месте) идёт всегда. Прочая модель игры идёт, если середина её основания (рамка типа через её место) лежит в
 * основании корпуса с запасом `ALONE_SLACK` — в осях корпуса, а не мира, — само основание не шире корпуса (`ALONE_AREA_SHARE`) и это не мелочь на земле (`GROUND_CLUTTER`).
 * Середина, а не все углы: рамки типа длинных деталей вдоль стены (козырёк над входом, перила крыши) стоят по осям модели, а корпус мегамолла — наискось к ним, и углы
 * таких рамок выходят за корпус. Рамка по осям мира накрывала парковку, фонари, кусты и столики у входа (06.12.2026, первый заход ALLIANCE V3).
 * Само здание, детали и вещи на крыше и стенах — да; земля, парковка, фонари, кусты, соседи — нет.
 */
export function aloneKeep(local, place, slack = ALONE_SLACK) {
  const toBuilding = groundAxesOf(place, local.turn || 0);
  const home = place([0, 0, 0]);
  const inside = ([x, y]) => x >= local.min[0] - slack && x <= local.max[0] + slack && y >= local.min[1] - slack && y <= local.max[1] + slack;
  const widest = ALONE_AREA_SHARE * (local.max[0] - local.min[0] + 2 * slack) * (local.max[1] - local.min[1] + 2 * slack);
  return ({ name = "", archetype, place: own }) => {
    if (!archetype?.bbMin || !archetype?.bbMax) return false;
    const at = own([0, 0, 0]);
    if (Math.hypot(at[0] - home[0], at[1] - home[1], at[2] - home[2]) < 0.5) return true;
    if (GROUND_CLUTTER.test(String(name))) return false;
    const [low, high] = [archetype.bbMin, archetype.bbMax];
    const [c0, c1, c2, c3] = [0, 1, 2, 3].map((bits) => own([bits & 1 ? high[0] : low[0], bits & 2 ? high[1] : low[1], low[2]]));
    const area = Math.abs((c1[0] - c0[0]) * (c2[1] - c0[1]) - (c1[1] - c0[1]) * (c2[0] - c0[0]));
    if (area > widest) return false;
    return inside(toBuilding([(c0[0] + c3[0]) / 2, (c0[1] + c3[1]) / 2]));
  };
}

/**
 * Кадр «только здание» берёт весь корпус (06.12.2026, лид 1 по ENEMY V2: правый край корпуса и угол крыши срезаны кадром, слева пусто). Камера главного фасада (`coverView`)
 * вписывает полосу фасада, а корпус мегамолла уходит от неё вглубь и наискось к камере — дальний угол выходил за кадр. Рамка кадра — рамка фасада вместе с восемью углами
 * высокой части корпуса (`local.crown`, иначе всего основания `local`; в осях корпуса через место здания `place`, в осях сцены от `origin`), середина — середина этой рамки;
 * курс и наклон — прежние. Низкое крыло за высокой частью в рамку не идёт: из-за фасада его не видно, а его дальние углы поднимали рамку и оставляли над зданием пустую полосу.
 * Высота рамки — от низа стен всего корпуса (`local`), а не высокой части (13.12.2026, разбор мегамолла BUBLIK REDUX): пол студии встаёт по низу рамки
 * (`orbit-stage.js: setFrame`), а стены высокой части начинаются на 6 м над землёй — под ними цоколь отдельными гранями. Пол на 6 м над землёй клал тень и
 * сетку посередине цоколя, а не у его основания.
 */
export function aloneFrame(view, local, place, origin) {
  if (!view?.bounds) return view;
  const turn = local.turn || 0;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const body = local.crown || local;
  const corners = [];
  for (const x of [body.min[0], body.max[0]])
    for (const y of [body.min[1], body.max[1]])
      for (const z of [Math.min(body.min[2], local.min[2]), Math.max(body.max[2], local.max[2])]) {
        const world = place([x * cos - y * sin, x * sin + y * cos, z]);
        corners.push([world[0] - origin[0], world[1] - origin[1], world[2] - origin[2]]);
      }
  const min = [0, 1, 2].map((axis) => Math.min(view.bounds.min[axis], ...corners.map((corner) => corner[axis])));
  const max = [0, 1, 2].map((axis) => Math.max(view.bounds.max[axis], ...corners.map((corner) => corner[axis])));
  return { ...view, centre: min.map((value, axis) => (value + max[axis]) / 2), bounds: { min, max } };
}

/** Ракурсы с кадром «только здание»: первый (обложка) — весь корпус (`aloneFrame`), прочие — как были. */
function aloneViews(views, local, place, origin) {
  if (!views?.view) return views;
  const view = aloneFrame(views.view, local, place, origin);
  return { ...views, view, views: views.views.map((one, at) => (at === 0 ? view : one)) };
}

const stemOf = (fact) =>String(fact.name).toLowerCase().replace(/\.[a-z0-9]+$/, "");

/**
 * Здание автора уже в части: среди моделей есть другая крупная, что накрывает основание `fact` (с запасом 1 м) И которую карты части сами ставят в мир (`placed` — карта или множество имён
 * без расширения). Модель, что лежит в части, но картами части не ставится (автор заменил штатный файл игры: здание ставят карты игры), здание «целиком в части» не делает — такого полотно
 * не пропускает, и здание берётся из игры (мегамолл, 26.11.2026: `sc1_22_mall_04bb` и `sc1_22_grounda` накрывали полотно в собственных осях, а в кадр не попадали).
 */
export function ownBuildingCovers(fact, facts, placed, big) {
  return facts.some((other) => other !== fact && placed.has(stemOf(other)) && big(other) && coversBase(other, fact, 1));
}

const OVERRIDE_MODEL = /\.(ydr|yft|ydd)$/i;
const OVERRIDE_PREFIX = "astral-part:";

/**
 * Оглавление игры с моделями части поверх: файл `.ydr`/`.yft`/`.ydd`, чьё имя (без учёта регистра) есть среди `files` части, читается байтами части, всё остальное (карты, типы, словари,
 * прочие модели) — из игры. Ответ — `{ index, used, names }`: `used` пополняется именами, что реально прочитаны у автора; без моделей части `index` — само оглавление игры.
 */
export function overlayIndex(index, files) {
  const own = new Map();
  for (const file of files || []) {
    const name = String(file?.name || "").toLowerCase();
    if (OVERRIDE_MODEL.test(name) && file.bytes?.length && !own.has(name)) own.set(name, file.bytes);
  }
  const used = new Set();
  const names = [...own.keys()];
  if (!own.size) return { index, used, names };
  const wrapped = {
    ...index,
    lookup: (name) => (own.has(String(name).toLowerCase()) ? `${OVERRIDE_PREFIX}${String(name).toLowerCase()}` : index.lookup(name)),
    names: () => [...new Set([...index.names(), ...names])],
    async read(at) {
      if (String(at).startsWith(OVERRIDE_PREFIX)) {
        const name = String(at).slice(OVERRIDE_PREFIX.length);
        used.add(name);
        return own.get(name) || null;
      }
      return index.read(at);
    },
  };
  return { index: wrapped, used, names };
}

/** Читает drawable высшего уровня модели игры (`name.ydr`/`name.yft`) или `null`. */
async function readModel(index, name) {
  for (const ext of ["ydr", "yft"]) {
    const at = index.lookup(`${name}.${ext}`);
    if (!at) continue;
    try {
      const bytes = await index.read(at);
      if (!bytes) continue;
      const drawable = readDrawable(openResourceWith(new Uint8Array(bytes), inflateResource), { inflateRaw: inflateResource, kind: ext }).drawables[0];
      if (drawable) return drawable;
    } catch {
      /* модель не читается — не кандидат */
    }
  }
  return null;
}

/**
 * Модель игры, на стенах которой висит полотно: `{ name, entity, place, support, parts }` (части — в мире) или `null`. `canvas` — `{ parts, box }` в мире.
 */
export async function findStockBuilding(world, canvas, { log = () => {} } = {}) {
  const { index, typeNames, maps, nameOf } = world;
  const centre = centreOf(canvas.box);
  const reach = Math.hypot(...sizeOf(canvas.box).slice(0, 2)) / 2 + 20;
  const wanted = mapsForPlace(maps, [centre[0], centre[1]], reach);
  const types = new Map();
  for (const name of new Set(wanted.flatMap((map) => map.types.map((id) => typeNames[id])))) {
    const at = index.lookup(`${name}.ytyp`);
    if (!at) continue;
    try {
      for (const archetype of readMapTypes(await index.read(at)).archetypes) if (!types.has(archetype.name >>> 0)) types.set(archetype.name >>> 0, archetype);
    } catch {
      /* чужой файл типов — без него */
    }
  }
  const found = [];
  for (const map of wanted) {
    const at = index.lookup(`${map.name}.ymap`);
    if (!at) continue;
    let data = null;
    try {
      data = readMapData(await index.read(at));
    } catch {
      continue;
    }
    for (const entity of data.entities) {
      if (!nearLevel(entity.lodLevel)) continue;
      const archetype = types.get(entity.archetype >>> 0);
      if (!archetype || archetype.mlo || !archetype.bbMin || !archetype.bbMax) continue;
      const place = placementTransform(entity);
      const box = worldBox(archetype, place);
      if (!coversBase(box, canvas.box)) continue;
      const name = nameOf(archetype.assetName || entity.archetype, "ydr") || nameOf(archetype.assetName || entity.archetype, "yft") || nameOf(entity.archetype, "ydr") || nameOf(entity.archetype, "yft");
      if (!name || !modelInFrame(name)) continue;
      found.push({ name, entity, place, box, base: (box.max[0] - box.min[0]) * (box.max[1] - box.min[1]) });
    }
  }
  found.sort((left, right) => left.base - right.base);
  log(`кандидатов под полотном: ${found.length}${found.length ? ` (${found.slice(0, CANDIDATE_LIMIT).map((item) => item.name).join(", ")})` : ""}`);
  let best = null;
  const seen = new Set();
  for (const candidate of found.slice(0, CANDIDATE_LIMIT)) {
    if (seen.has(candidate.name)) continue;
    seen.add(candidate.name);
    const drawable = await readModel(index, candidate.name);
    if (!drawable) continue;
    const own = modelParts(drawable);
    const parts = placedParts(own, candidate.place);
    const support = wallSupport(canvas.parts, parts);
    log(`  ${candidate.name}: опора ${(support * 100).toFixed(0)} %`);
    if (support >= SUPPORT_MIN && (!best || support > best.support)) best = { name: candidate.name, entity: candidate.entity, place: candidate.place, support, parts, local: wallBoxOf(own) };
  }
  return best;
}

/** Две сцены `{ bounds, parts, materials, textures, meshes }` — одной: листы и материалы второй идут следом, её сетки — отдельной частью. */
export function mergeShopScenes(base, extra) {
  const part = base.parts.length;
  const [materialShift, textureShift] = [base.materials.length, base.textures.length];
  const bounds = {
    min: base.bounds.min.map((value, axis) => Math.min(value, extra.bounds.min[axis])),
    max: base.bounds.max.map((value, axis) => Math.max(value, extra.bounds.max[axis])),
  };
  return {
    ...base,
    bounds,
    parts: [...base.parts, ...extra.parts.map((one) => ({ ...one }))],
    materials: [...base.materials, ...extra.materials.map((material) => ({ ...material, id: `mod:${material.id}`, ...(Number.isInteger(material.texture) ? { texture: material.texture + textureShift } : {}) }))],
    textures: [...base.textures, ...extra.textures],
    meshes: [...base.meshes, ...extra.meshes.map((mesh) => ({ ...mesh, material: mesh.material + materialShift, part }))],
  };
}

/** Причина отказа полотнищного пути: главная модель части — не оболочка-полотно, а здание или деталь здания (её место в мире — `placedBuildingCover`). */
export const NOT_SHELL_REASON = "модель части не оболочка-полотно: здание из игры под неё не ищется";

const TILT_REASON = "полотно поставлено с наклоном (поворот не вокруг вертикали) — кадр со зданием из игры для такого не собирается";

/** Наклон: кватернион места поворачивает не только вокруг вертикали (стены оболочки перестают быть стенами). */
const isTilted = (entity) => Math.abs(entity.rotation[0]) > 1e-4 || Math.abs(entity.rotation[1]) > 1e-4;

/**
 * Место полотна в сцене здания: `{ move, turn }` для `modelsScene` (точка модели → точка сцены; нормаль → нормаль) или `{ reason }` при наклоне.
 * Поворот вокруг вертикали и размер из карты части кладутся тем же правилом, что у остальных сборок печи (`placementTransform`): у vista
 * `megamall.ymap` ставит полотно с рысканием 40° — само здание мегамолла в мире повёрнуто (26.11.2026; до этого любой поворот был отказом,
 * и обложкой оставалась стена в пустоте). `entity` — `{ position, rotation, scaleXY, scaleZ }`, `origin` — начало сцены в мире.
 */
export function canvasPlacement(entity, origin) {
  if (isTilted(entity)) return { reason: TILT_REASON };
  const shifted = { ...entity, position: entity.position.map((value, axis) => value - origin[axis]) };
  return { move: placementTransform(shifted), turn: placementRotation(entity) };
}

/**
 * Обложка из файлов игры и полотна автора. `overlay` — `{ name, bytes, entity }`: модель части и место, где её ставит карта (`entity` — `{ position, rotation, scale }`); `files` — файлы
 * моделей части для листов полотна; `source` — `{ root, keys }` игры. Ответ — `null` (нечего показать честно: полотно не оболочка, здание не нашлось) или
 * `{ bytes, textures, sheets, plan, building, report }`: сцена ARS1, записи листов игры (`textures`), готовые листы полотна (`sheets`), план кадров (`view`, `views`, `facade`) и сведения.
 */
/* `onTexture` — крюк сборки квартала (`buildWorldPlaceMeshes`): записи листов игры по мере появления, в порядке будущего `textures`. */
export async function stockBuildingCover({ overlay, files, source, indexFile = null, overrides = [], log = () => {}, onTexture = null, alone = false }) {
  const entity = { position: overlay.entity.position, rotation: overlay.entity.rotation, scaleXY: overlay.entity.scale?.[0] ?? 1, scaleZ: overlay.entity.scale?.[1] ?? 1 };
  if (isTilted(entity)) return { reason: TILT_REASON };
  const drawable = firstDrawable(overlay.bytes);
  if (!drawable) return { reason: "полотно не читается" };
  const place = placementTransform(entity);
  const canvasParts = placedParts(modelParts(drawable), place);
  if (!isShell(canvasParts)) return { reason: NOT_SHELL_REASON };
  const box = boxOfParts(canvasParts);
  const keys = await keysFromDirectory(source.keys || "");
  const index = await openGameIndex(source.root, { keys, cacheFile: indexFile, log });
  try {
    const own = overlayIndex(index, overrides);
    const world = worldReader(own.index);
    const found = await findStockBuilding(world, { parts: canvasParts, box }, { log });
    if (!found) return { reason: "здание, на стене которого висит полотно, в файлах игры не нашлось" };
    const centre = centreOf(box);
    const origin = [Math.round(centre[0] * 10) / 10, Math.round(centre[1] * 10) / 10, Math.round(box.min[2] * 10) / 10];
    const reach = Math.round(Math.hypot(...sizeOf(box).slice(0, 2)) / 2 + WORLD_MARGIN * 1.5);
    const [x0, y0, x1, y1] = [box.min[0] - WORLD_MARGIN - origin[0], box.min[1] - WORLD_MARGIN - origin[1], box.max[0] + WORLD_MARGIN - origin[0], box.max[1] + WORLD_MARGIN - origin[1]];
    const plan = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const keep = alone ? { keep: aloneKeep(found.local, found.place) } : {};
    const built = await buildWorldPlaceMeshes({ origin, reach, plan, top: box.max[2] - origin[2] + WORLD_ABOVE, ...keep }, world, { log, onTexture });
    if (!built.meshes.length) return { reason: "вокруг полотна файлов игры не нашлось" };
    const { move, turn } = canvasPlacement(entity, origin);
    const lifted = await modelsScene({ files, plan: { items: [{ name: overlay.name, move, turn, exact: true }] }, asScene: true });
    if (!lifted?.scene) return { reason: "полотно не собралось в сцену" };
    const merged = mergeShopScenes(built, lifted.scene);
    const bytes = encodeShopScene(merged, { level: 4 });
    const ownModels = [...own.used].sort();
    log(`модели автора вместо штатных: ${ownModels.length}${ownModels.length ? ` (${ownModels.slice(0, CANDIDATE_LIMIT).join(", ")})` : ""}`);
    const building = placedParts(found.parts, (point) => point, origin);
    const facade = facadeOf(building);
    const around = boxOfParts(building);
    const scope = { min: around.min.map((value) => value - SCOPE_MARGIN), max: around.max.map((value) => value + SCOPE_MARGIN) };
    const facadeView = facade ? facadeViews(facade, 0, { scope }) : null;
    const views = alone ? aloneViews(facadeView, found.local, found.place, origin) : facadeView;
    return {
      bytes,
      textures: merged.textures.filter((texture) => texture.game),
      sheets: lifted.sheets,
      plan: { layout: "assembly", items: [], view: { yaw: -0.9, pitch: 0.5, crop: true, zoom: 0.9, bounds: scope }, ...views },
      building: { name: found.name, support: found.support },
      ownModels,
      report: built.report,
    };
  } finally {
    await index.close?.().catch(() => {});
  }
}

/**
 * Главное здание части, стоящее в мире (03.12.2026, «вид 3» владельца: кадр с земли у главного здания, всё вокруг — как в игре). Модель части — не полотно на чужой стене, а само здание
 * или деталь здания игры (kifinmall: `sc1_22_mall_04bb` — крыша и корпус торгового центра, карта части ставит её на штатное место): вокруг неё собирается мир из игры тем же сборщиком
 * места (`buildWorldPlaceMeshes`), модели части идут в нём вместо штатных с тем же именем (`overlayIndex`), а модель, которую мир не прочитал, кладётся на место, что ей даёт карта части.
 * Заменённая деталь игры стоит один раз — штатной рядом нет. Камера — главный фасад здания, как у мегамолла (`facadeViews`).
 *
 * `main` — `{ name, bytes, entity }` (место — как у `overlay` в `stockBuildingCover`), `others` — `[{ name, entity }]` прочие модели, что ставит карта части; `files` — файлы моделей части.
 * Ответ — как у `stockBuildingCover`, плюс `replaced` (имена моделей части, что мир взял вместо штатных) и `placed` (что положено по месту карты части), либо `{ reason }`.
 */
export async function placedBuildingCover({ main, others = [], files, source, indexFile = null, overrides = [], log = () => {}, onTexture = null, alone = false }, deps = {}) {
  /* `deps` — шов для теста: чем читать модель, открывать игру, собирать мир и модели части. */
  const {
    partsOf = (bytes) => {
      const drawable = firstDrawable(bytes);
      return drawable ? modelParts(drawable) : null;
    },
    open = async (root, keyDirectory) => openGameIndex(root, { keys: await keysFromDirectory(keyDirectory || ""), cacheFile: indexFile, log }),
    build = buildWorldPlaceMeshes,
    lift = modelsScene,
    encode = encodeShopScene,
  } = deps;
  const entityOf = (place) => ({ position: place.position, rotation: place.rotation, scaleXY: place.scale?.[0] ?? 1, scaleZ: place.scale?.[1] ?? 1 });
  const entity = entityOf(main.entity);
  if (isTilted(entity)) return { reason: TILT_REASON };
  const read = partsOf(main.bytes);
  if (!read?.length) return { reason: "главная модель не читается" };
  const mainParts = placedParts(read, placementTransform(entity));
  const box = boxOfParts(mainParts);
  const index = await open(source.root, source.keys);
  try {
    const own = overlayIndex(index, overrides);
    const world = worldReader(own.index);
    const centre = centreOf(box);
    const origin = [Math.round(centre[0] * 10) / 10, Math.round(centre[1] * 10) / 10, Math.round(box.min[2] * 10) / 10];
    const reach = Math.round(Math.hypot(...sizeOf(box).slice(0, 2)) / 2 + WORLD_MARGIN * 1.5);
    const [x0, y0, x1, y1] = [box.min[0] - WORLD_MARGIN - origin[0], box.min[1] - WORLD_MARGIN - origin[1], box.max[0] + WORLD_MARGIN - origin[0], box.max[1] + WORLD_MARGIN - origin[1]];
    const plan = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const mainPlace = placementTransform(entity);
    const local = wallBoxOf(read);
    const keep = alone ? { keep: aloneKeep(local, mainPlace) } : {};
    const built = await build({ origin, reach, plan, top: box.max[2] - origin[2] + WORLD_ABOVE, ...keep }, world, { log, onTexture });
    if (!built.meshes.length) return { reason: "вокруг главного здания файлов игры не нашлось" };
    /* Модели части, что мир уже поставил вместо штатных (читаются по имени из части): второй раз по месту карты не кладутся — иначе деталь стояла бы дважды. */
    const replaced = [...own.used].sort();
    const taken = new Set(replaced);
    /* Здание без окружения: прочие модели части кладутся, только если стоят на здании (основание рамки здания с запасом), — фонари и вещи на парковке в кадр не идут. */
    const toBuilding = groundAxesOf(mainPlace, local.turn || 0);
    const onBuilding = (item) => {
      if (!alone || item.name === main.name) return true;
      const [x, y] = toBuilding(item.entity.position);
      return x >= local.min[0] - ALONE_SLACK && x <= local.max[0] + ALONE_SLACK && y >= local.min[1] - ALONE_SLACK && y <= local.max[1] + ALONE_SLACK;
    };
    const wanted = [{ name: main.name, entity: main.entity }, ...others].filter((item) => !taken.has(String(item.name).toLowerCase()) && onBuilding(item));
    const items = [];
    for (const item of wanted) {
      const placement = canvasPlacement(entityOf(item.entity), origin);
      if (!placement.reason) items.push({ name: item.name, move: placement.move, turn: placement.turn, exact: true });
    }
    let merged = built;
    let sheets = [];
    if (items.length) {
      const lifted = await lift({ files, plan: { items }, asScene: true });
      if (!lifted?.scene) return { reason: "модели части не собрались в сцену" };
      merged = mergeShopScenes(built, lifted.scene);
      sheets = lifted.sheets;
    }
    const bytes = encode(merged, { level: 4 });
    log(`модели автора вместо штатных: ${replaced.length}${replaced.length ? ` (${replaced.slice(0, CANDIDATE_LIMIT).join(", ")})` : ""}; по месту карты части: ${items.length}`);
    const building = placedParts(mainParts, (point) => point, origin);
    const facade = facadeOf(building);
    const around = boxOfParts(building);
    const scope = { min: around.min.map((value) => value - SCOPE_MARGIN), max: around.max.map((value) => value + SCOPE_MARGIN) };
    const facadeView = facade ? facadeViews(facade, 0, { scope }) : null;
    const views = alone ? aloneViews(facadeView, local, mainPlace, origin) : facadeView;
    return {
      bytes,
      textures: merged.textures.filter((texture) => texture.game),
      sheets,
      plan: { layout: "assembly", items: [], view: { yaw: -0.9, pitch: 0.5, crop: true, zoom: 0.9, bounds: scope }, ...views },
      building: { name: main.name, support: 1 },
      ownModels: replaced,
      replaced,
      placed: items.map((item) => item.name),
      report: built.report,
    };
  } finally {
    await index.close?.().catch(() => {});
  }
}
