/*
 * «Интерьеры серверов»: стартовый ракурс помещения (28.11.2026). Сцена присылает глаз, но он иногда стоит вплотную к стене или решётке
 * («Скачки», «Оружейная», жалюзи map_army): человек видит стену и думает, что сломано. Здесь глаз проверяется лучами по граням сцены
 * и, если перед ним тесно, переставляется внутрь помещения: на высоту ~1,7 м над полом, взглядом туда, где свободно дальше всего. Низ кадра
 * проверяется отдельно: спинки кресел и экраны ниже глаза горизонтальные лучи не видят. Разворот и новое место выбираются взглядом к середине
 * помещения: там вещи, а самая дальняя свободная даль часто пустая стена за спиной у стола.
 * Чистый модуль без React и three; работает на сцене кадра (`asset.meshes`: `positions`, `indices`, материалы с `alpha`), оси — игры (Z вверх),
 * `yaw` — как у кадра: взгляд `(sin yaw, cos yaw)`. Ничего не знает об Арене: окно интерьеров серверов вызывает его само (`eyeFix` у кадра).
 */

const EYE_HEIGHT = 1.7;
const FORWARD_MIN = 3.5;
const NEAR_MIN = 0.6;
const FAR = 30;
const CHUNK = 256;
const GRID = 7;
const RING = 32;
const FAN = 3;
const HIT_SHARE = 0.8;
/* Низ кадра: лучи под 28° и 36° вниз; препятствие ближе LOW_NEAR метров по горизонтали закрывает кадр. Пол с 1,7 м они задевают дальше 2,3 м. */
const LOW_PITCHES = [28, 36].map((degrees) => (degrees * Math.PI) / 180);
const LOW_NEAR = 1.3;
/*
 * Взгляд сквозь стены снаружи: доля лучей поля зрения, что первой встречают изнанку грани (кадр её не рисует). На 60 сценах стенда годные виды — до 10 %,
 * вид на здание насквозь — от 20 %. Поле зрения кадра: 72° по высоте, холст около 1,13 : 1.
 */
const BACK_MAX = 0.15;
const SEEN_FAR = 120;
const VIEW_HALF = Math.tan((36 * Math.PI) / 180);
const VIEW_WIDE = VIEW_HALF * 1.13;
/** Сетка лучей поля зрения: по ней считаются изнанка, пустой взгляд и разворот (`half`, `wide` — тангенсы половин кадра). */
export const VIEW_RAYS = Object.freeze({
  columns: 8,
  rows: 6,
  half: VIEW_HALF,
  wide: VIEW_WIDE,
});
/* Направления, из которых выбирается разворот пустого взгляда. */
const TURNS = 16;
/* Комнаты для глаза: вещи крупнее этого комнату не обозначают; меньше трёх вещей — рамка ненадёжна; перебираются самые близкие к этажу сцены. */
const ROOM_PART_MAX = 10;
const ROOM_PARTS_MIN = 3;
const ROOMS_TRIED = 8;
/* Пол под глазом не ниже верха вещей всех комнат (с этим допуском) — он стоит на крыше помещения. */
const ON_TOP = 0.1;
/* Свободно вперёд в тесной комнате: берётся, когда комнаты с видом от FORWARD_MIN не нашлось. */
const ROOM_AHEAD_MIN = 2;
/* Вещь видна, если луч к одной из её точек не встречает нарисованной грани раньше, чем за столько метров до точки. */
const SEEN_MARGIN = 0.5;

/** Грань, что держит взгляд: непрозрачная и не наклейка — остальные лучам не нужны (их и потоку не отдают, `server-interiors-eye-client.js`). */
export const solid = (material) =>
  Boolean(material) &&
  (material.alpha === "opaque" ||
    material.alpha === "cutout" ||
    material.alpha === undefined) &&
  !material.decal &&
  !material.dirt;

const cache = new WeakMap();

/* Грани сцены кусками по CHUNK граней с рамкой: луч отсеивает целый кусок одной проверкой. */
function chunksOf(asset) {
  if (cache.has(asset)) return cache.get(asset);
  const chunks = [];
  for (const mesh of asset?.meshes || []) {
    if (!solid(asset.materials?.[mesh.material])) continue;
    const { positions, indices } = mesh;
    if (!positions || !indices || indices.length < 3) continue;
    for (let from = 0; from + 2 < indices.length; from += CHUNK * 3) {
      const to = Math.min(indices.length, from + CHUNK * 3);
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let at = from; at < to; at += 1) {
        const base = indices[at] * 3;
        for (let axis = 0; axis < 3; axis += 1) {
          const value = positions[base + axis];
          if (value < min[axis]) min[axis] = value;
          if (value > max[axis]) max[axis] = value;
        }
      }
      const two = Boolean(asset.materials[mesh.material].doubleSided);
      /* Номер вещи помещения (не оболочки) — по нему кадр знает, есть ли в нём что-то, кроме стен. */
      const part = asset.parts?.[mesh.part];
      const thing =
        part && part.group !== "shell" ? (mesh.entity ?? mesh.part) : null;
      chunks.push({ positions, indices, from, to, min, max, two, thing });
    }
  }
  cache.set(asset, chunks);
  return chunks;
}

function boxHit(origin, direction, box, limit) {
  let near = 0;
  let far = limit;
  for (let axis = 0; axis < 3; axis += 1) {
    if (Math.abs(direction[axis]) < 1e-9) {
      if (origin[axis] < box.min[axis] || origin[axis] > box.max[axis])
        return false;
      continue;
    }
    let a = (box.min[axis] - origin[axis]) / direction[axis];
    let b = (box.max[axis] - origin[axis]) / direction[axis];
    if (a > b) [a, b] = [b, a];
    near = Math.max(near, a);
    far = Math.min(far, b);
    if (near > far) return false;
  }
  return true;
}

/** Расстояние до ближайшей грани по лучу (Мёллер — Трамбор, грань двусторонняя, если не просят `side.drawn`) или `limit`; в `side.front` — лицом ли эта грань к началу луча. */
export function castRay(origin, direction, chunks, limit = FAR, side = null) {
  let best = limit;
  for (const chunk of chunks) {
    if (!boxHit(origin, direction, chunk, best)) continue;
    const { positions, indices } = chunk;
    for (let at = chunk.from; at + 2 < chunk.to; at += 3) {
      const a = indices[at] * 3;
      const b = indices[at + 1] * 3;
      const c = indices[at + 2] * 3;
      const e1x = positions[b] - positions[a];
      const e1y = positions[b + 1] - positions[a + 1];
      const e1z = positions[b + 2] - positions[a + 2];
      const e2x = positions[c] - positions[a];
      const e2y = positions[c + 1] - positions[a + 1];
      const e2z = positions[c + 2] - positions[a + 2];
      const px = direction[1] * e2z - direction[2] * e2y;
      const py = direction[2] * e2x - direction[0] * e2z;
      const pz = direction[0] * e2y - direction[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      /* `side.drawn` — только то, что рисует кадр: изнанку одностороннего материала луч проходит. */
      if (Math.abs(det) < 1e-9 || (side?.drawn && !chunk.two && det < 0))
        continue;
      const inv = 1 / det;
      const tx = origin[0] - positions[a];
      const ty = origin[1] - positions[a + 1];
      const tz = origin[2] - positions[a + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y;
      const qy = tz * e1x - tx * e1z;
      const qz = tx * e1y - ty * e1x;
      const v =
        (direction[0] * qx + direction[1] * qy + direction[2] * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t > 1e-4 && t < best) {
        best = t;
        if (side) {
          side.front = chunk.two || det > 0;
          side.thing = chunk.thing ?? null;
        }
      }
    }
  }
  return best;
}

const horizontal = (yaw) => [Math.sin(yaw), Math.cos(yaw), 0];

/**
 * Веер лучей вокруг взгляда: доля попавших в геометрию и наименьшая из дальностей попаданий. Луч, что не встретил ничего (ушёл в пустоту, чёрный проём
 * наружу), — не свободное место: взгляд, где в стену попало меньше HIT_SHARE веера, «впереди» не даёт ничего (`ahead` = 0).
 */
function fanOf(rays, step) {
  let hit = 0;
  let near = Infinity;
  for (let k = -FAN; k <= FAN; k += 1) {
    const distance = rays[(step + k + RING * 4) % RING].distance;
    if (distance < FAR - 1e-6) {
      hit += 1;
      if (distance < near) near = distance;
    }
  }
  const share = hit / (FAN * 2 + 1);
  return { share, ahead: share >= HIT_SHARE ? near : 0 };
}

/** Перед глазом по вееру взгляда `yaw` вплотную стоит что-то ниже глаза (спинка кресла, экран на столе). */
function crowded(eye, yaw, chunks) {
  for (let k = -FAN; k <= FAN; k += 1) {
    const turn = yaw + (k / RING) * Math.PI * 2;
    for (const pitch of LOW_PITCHES) {
      const direction = [
        Math.sin(turn) * Math.cos(pitch),
        Math.cos(turn) * Math.cos(pitch),
        -Math.sin(pitch),
      ];
      const limit = LOW_NEAR / Math.cos(pitch);
      if (castRay(eye, direction, chunks, limit) < limit) return true;
    }
  }
  return false;
}

/**
 * Насколько взгляд `yaw` из `eye` смотрит на середину помещения: косинус угла; в метре от середины и без рамки направления нет — 0,5.
 */
function facing(eye, yaw, middle) {
  if (!middle) return 0.5;
  const dx = middle[0] - eye[0];
  const dy = middle[1] - eye[1];
  if (Math.hypot(dx, dy) < 1) return 0.5;
  return Math.cos(yaw - Math.atan2(dx, dy));
}

/**
 * Круг лучей вокруг глаза (`RING` штук): лучший взгляд (веер упирается в помещение далеко и по возможности к середине), ближайшая стена. Взгляды,
 * где низ кадра закрыт (`crowded`), берутся только когда открытых нет (`clear: false`).
 */
function look(eye, chunks, middle) {
  let best = { yaw: 0, ahead: -1, share: 0 };
  let blocked = { yaw: 0, ahead: -1, share: 0 };
  let nearest = FAR;
  const rays = [];
  for (let step = 0; step < RING; step += 1) {
    const yaw = (step / RING) * Math.PI * 2;
    const distance = castRay(eye, horizontal(yaw), chunks);
    rays.push({ yaw, distance });
    if (distance < nearest) nearest = distance;
  }
  /* Даль больше 9 м не добавляет; к середине — надбавка, но только взгляду, что видит достаточно далеко. */
  const value = (found) =>
    found.ahead >= FORWARD_MIN
      ? Math.min(found.ahead, 9) + 4 * facing(eye, found.yaw, middle)
      : found.ahead - FAR;
  const better = (found, than) =>
    than.ahead < 0 ||
    value(found) > value(than) ||
    (value(found) === value(than) && found.share > than.share);
  for (let step = 0; step < RING; step += 1) {
    const found = { yaw: rays[step].yaw, ...fanOf(rays, step) };
    if (!better(found, best)) continue;
    if (!crowded(eye, found.yaw, chunks)) best = found;
    else if (better(found, blocked)) blocked = found;
  }
  const clear = best.ahead >= 0;
  const chosen = clear ? best : blocked;
  return {
    yaw: chosen.yaw,
    ahead: chosen.ahead,
    share: chosen.share,
    nearest,
    rays,
    clear,
  };
}

/** Веер по заданному взгляду (глаз сцены): те же лучи круга, ближайшие к `yaw`. */
function aheadAt(around, yaw) {
  const step =
    Math.round(
      ((((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) /
        (Math.PI * 2)) *
        RING,
    ) % RING;
  return fanOf(around.rays, step);
}

const round = (value, digits = 100) => Math.round(value * digits) / digits;
const fixed = (eye, yaw, how) => ({
  eye: eye.map((value) => round(value)),
  yaw: round(yaw, 1000),
  pitch: 0,
  settled: how,
});

/**
 * Глаз, с которого видно помещение. `start` — глаз сцены (`{ eye, yaw, pitch }`), `bounds` — рамка помещения (`{ min, max }`).
 * Если перед глазом свободно не меньше 3,5 м и стена не ближе 0,6 м — глаз остаётся. Иначе — разворот на месте; иначе — лучший из сетки точек по помещению
 * (на 1,7 м над полом, потолок над головой, не внутри вещи); нет подходящего — глаз сцены. Выбранный так вид на крыше или сквозь стены снаружи заменяется точкой в комнате; вид, откуда не видно ни одной вещи помещения, — точкой, откуда их видно. Пустой взгляд в стену тесной комнаты разворачивается на вещи.
 */
const results = new WeakMap();
export function settleEye(asset, start, bounds) {
  if (!asset || typeof asset !== "object" || !start) return start || null;
  const known = results.get(asset);
  if (known && known.start === start) return known.eye;
  const eye = computeEye(asset, start, bounds);
  results.set(asset, { start, eye });
  return eye;
}

function chooseEye(asset, start, bounds) {
  const chunks = chunksOf(asset);
  if (!chunks.length || !start?.eye) return start || null;
  const origin = start.eye;
  const heading = start.yaw ?? 0;
  const middle =
    bounds?.min && bounds?.max
      ? [
          (bounds.min[0] + bounds.max[0]) / 2,
          (bounds.min[1] + bounds.max[1]) / 2,
        ]
      : null;
  const first = look(origin, chunks, middle);
  if (
    aheadAt(first, heading).ahead >= FORWARD_MIN &&
    first.nearest >= NEAR_MIN &&
    !crowded(origin, heading, chunks)
  )
    return start;
  if (
    first.clear &&
    first.ahead >= FORWARD_MIN + 0.5 &&
    first.nearest >= NEAR_MIN &&
    facing(origin, first.yaw, middle) >= 0.5
  )
    return fixed(origin, first.yaw, "turn");

  let best = { score: -Infinity };
  const consider = (eye) => {
    const around = look(eye, chunks, middle);
    if (around.nearest < NEAR_MIN) return;
    const up = castRay(eye, [0, 0, 1], chunks, 8);
    if (up < 0.4) return;
    const centre = middle
      ? Math.hypot(eye[0] - middle[0], eye[1] - middle[1])
      : 0;
    const score =
      Math.min(around.ahead, 9) * 2 +
      around.share * 3 +
      Math.min(around.nearest, 4) -
      centre * 0.05 -
      (around.clear ? 0 : 20) +
      (around.ahead >= FORWARD_MIN ? 6 * facing(eye, around.yaw, middle) : 0);
    if (score > best.score)
      best = { score, eye, yaw: around.yaw, ahead: around.ahead };
  };
  if (bounds?.min && bounds?.max) {
    for (let ix = 0; ix < GRID; ix += 1)
      for (let iy = 0; iy < GRID; iy += 1) {
        const x =
          bounds.min[0] + ((ix + 0.5) / GRID) * (bounds.max[0] - bounds.min[0]);
        const y =
          bounds.min[1] + ((iy + 0.5) / GRID) * (bounds.max[1] - bounds.min[1]);
        /* Пол под точкой: луч вниз от глаза сцены; нет пола в трёх метрах — не помещение, ближе 1,2 м — стол или стойка, на них не встают. */
        const down = castRay([x, y, origin[2]], [0, 0, -1], chunks, 3);
        if (down >= 3 || down < 1.2) continue;
        consider([x, y, origin[2] - down + EYE_HEIGHT]);
      }
  }
  if (best.ahead >= FORWARD_MIN) return fixed(best.eye, best.yaw, "moved");
  if (first.ahead > (best.ahead || 0)) return fixed(origin, first.yaw, "turn");
  return best.eye ? fixed(best.eye, best.yaw, "moved") : start;
}

/* Лучи кадра взгляда `yaw`: `each(направление)` по сетке `VIEW_RAYS`. */
function viewRays(yaw, each) {
  const { columns, rows } = VIEW_RAYS;
  for (let column = 0; column < columns; column += 1)
    for (let row = 0; row < rows; row += 1) {
      const across = (((column + 0.5) / columns) * 2 - 1) * VIEW_WIDE;
      const x = Math.sin(yaw) + Math.cos(yaw) * across;
      const y = Math.cos(yaw) - Math.sin(yaw) * across;
      const z = (((row + 0.5) / rows) * 2 - 1) * VIEW_HALF;
      const length = Math.hypot(x, y, z);
      each([x / length, y / length, z / length]);
    }
}

function backShare(eye, yaw, chunks) {
  const side = { front: true };
  let back = 0;
  viewRays(yaw, (direction) => {
    side.front = true;
    castRay(eye, direction, chunks, SEEN_FAR, side);
    if (!side.front) back += 1;
  });
  return back / (VIEW_RAYS.columns * VIEW_RAYS.rows);
}

/* Что в кадре взгляда `yaw`: сколько разных вещей помещения и как далеко уходит самый дальний луч (проём). Только нарисованные грани. */
function frameLook(eye, yaw, chunks) {
  const side = { drawn: true };
  const things = new Set();
  let far = 0;
  viewRays(yaw, (direction) => {
    side.thing = null;
    const length = castRay(eye, direction, chunks, SEEN_FAR, side);
    if (side.thing !== null) things.add(side.thing);
    far = Math.max(far, length);
  });
  return { things: things.size, far };
}

/*
 * Тесная комната, а взгляд пустой: стена ближе `FORWARD_MIN`, ни один луч кадра не попал в вещь и не ушёл дальше двух `FORWARD_MIN` (проём). Глаз не
 * двигается — взгляд разворачивается туда, где в кадре больше всего вещей, при равенстве — где дальше свободный вид. Нет такого — `null`.
 */
function turnedEye(chunks, chosen) {
  const yaw = chosen.yaw ?? 0;
  const ahead = (turn) => castRay(chosen.eye, horizontal(turn), chunks);
  if (ahead(yaw) >= FORWARD_MIN) return null;
  const now = frameLook(chosen.eye, yaw, chunks);
  if (now.things || now.far > FORWARD_MIN * 2) return null;
  let best = null;
  for (let step = 0; step < TURNS; step += 1) {
    const turn = (step / TURNS) * Math.PI * 2;
    const { things } = frameLook(chosen.eye, turn, chunks);
    if (!things || backShare(chosen.eye, turn, chunks) > BACK_MAX) continue;
    const found = { yaw: turn, things, ahead: ahead(turn) };
    if (
      !best ||
      found.things > best.things ||
      (found.things === best.things && found.ahead > best.ahead)
    )
      best = found;
  }
  return best ? fixed(chosen.eye, best.yaw, "turn") : null;
}

/* Комнаты помещения по вещам, привязанным к ним (`parts[].room`, 0 — «улица»): рамки самих комнат игры лежат в их осях и здесь не годятся. Вещи крупнее `largest` комнату не обозначают. */
function roomsOf(asset, largest = ROOM_PART_MAX) {
  const rooms = new Map();
  for (const part of asset?.parts || []) {
    const box = part?.bounds;
    if (!(part?.room > 0) || part.group === "shell" || !box?.min || !box.max)
      continue;
    if (box.max[0] - box.min[0] > largest || box.max[1] - box.min[1] > largest)
      continue;
    const room = rooms.get(part.room) || {
      count: 0,
      min: [...box.min],
      max: [...box.max],
    };
    room.count += 1;
    for (let axis = 0; axis < 3; axis += 1) {
      room.min[axis] = Math.min(room.min[axis], box.min[axis]);
      room.max[axis] = Math.max(room.max[axis], box.max[axis]);
    }
    rooms.set(part.room, room);
  }
  return [...rooms.values()].filter((room) => room.count >= ROOM_PARTS_MIN);
}

/**
 * Точка внутри комнат: сначала комнаты у этажа глаза сцены (шаг 2 м), из них те, где вещей больше. В комнате сперва середина и две точки по длинной
 * стороне, затем сетка 3×3 (под серединой бывает проём). Берётся лучшая точка первой же комнаты, откуда вперёд свободно не меньше `ahead` и не видно
 * сквозь стены; нет такой — `null`. Комнаты по очереди: выбор идёт в потоке окна.
 */
function roomEye(rooms, chunks, floor, ahead) {
  const level = (room) => Math.round(Math.abs(room.min[2] - floor) / 2);
  const tried = [...rooms]
    .sort((a, b) => level(a) - level(b) || b.count - a.count)
    .slice(0, ROOMS_TRIED);
  for (const room of tried) {
    const middle = [
      (room.min[0] + room.max[0]) / 2,
      (room.min[1] + room.max[1]) / 2,
    ];
    const long = room.max[0] - room.min[0] >= room.max[1] - room.min[1] ? 0 : 1;
    const quarter = (room.max[long] - room.min[long]) / 4;
    const along = [0, -quarter, quarter].map((shift) => {
      const at = [...middle];
      at[long] += shift;
      return at;
    });
    const grid = [0.25, 0.75, 0.5].flatMap((fx) =>
      [0.25, 0.75, 0.5].map((fy) => [
        room.min[0] + fx * (room.max[0] - room.min[0]),
        room.min[1] + fy * (room.max[1] - room.min[1]),
      ]),
    );
    for (const spots of [along, grid]) {
      const found = [];
      for (const at of spots) {
        const from = [at[0], at[1], room.min[2] + 2];
        const down = castRay(from, [0, 0, -1], chunks, 3);
        if (down >= 3 || down < 1.2) continue;
        const eye = [at[0], at[1], from[2] - down + EYE_HEIGHT];
        const around = look(eye, chunks, middle);
        if (around.nearest < NEAR_MIN || around.ahead < ahead) continue;
        const score =
          Math.min(around.ahead, 9) * 2 +
          around.share * 3 +
          Math.min(around.nearest, 4) -
          (around.clear ? 0 : 20) +
          6 * facing(eye, around.yaw, middle);
        found.push({ score, eye, yaw: around.yaw });
      }
      found.sort((a, b) => b.score - a.score);
      const best = found.find(
        (item) => backShare(item.eye, item.yaw, chunks) <= BACK_MAX,
      );
      if (best) return fixed(best.eye, best.yaw, "moved");
    }
  }
  return null;
}

/* Прежний выбор остаётся, пока он не на крыше и не смотрит сквозь стены снаружи; иначе глаз ищется в комнатах помещения. */
function placedEye(asset, start, bounds) {
  const chosen = chooseEye(asset, start, bounds);
  const rooms = roomsOf(asset);
  const chunks = chunksOf(asset);
  if (!rooms.length || !chunks.length || !chosen?.eye) return chosen;
  const top = Math.max(...rooms.map((room) => room.max[2]));
  const floor = chosen.eye[2] - castRay(chosen.eye, [0, 0, -1], chunks);
  if (
    floor < top - ON_TOP &&
    backShare(chosen.eye, chosen.yaw ?? 0, chunks) <= BACK_MAX
  )
    return chosen;
  const level = start.eye[2] - 1.65;
  const inside = (list) =>
    roomEye(list, chunks, level, FORWARD_MIN) ||
    roomEye(list, chunks, level, ROOM_AHEAD_MIN);
  /* По мелким вещам точки нет (они лежат в тесном углу) — последняя попытка по всем вещам помещения, крупные тоже: у квартиры крупная модель и есть всё помещение. */
  return inside(rooms) || inside(roomsOf(asset, Infinity)) || chosen;
}

/*
 * Этажи помещения — телепорту сверху (ТЗ владельца 03.12.2026, п. Д): комнаты по вещам (`roomsOf`) по высоте пола, снизу вверх. Следующий этаж —
 * пол выше первого пола этажа не меньше чем на `FLOOR_GAP`; ярус, где вещей меньше `FLOOR_THINGS_MIN` (антресоль, приямок), этажом не считается.
 */
const FLOOR_GAP = 2.5;
const FLOOR_THINGS_MIN = 8;
const floorLists = new WeakMap();
export function floorsOf(asset) {
  if (!asset || typeof asset !== "object") return [];
  const known = floorLists.get(asset);
  if (known) return known;
  const floors = [];
  for (const room of roomsOf(asset).sort((a, b) => a.min[2] - b.min[2])) {
    const last = floors.at(-1);
    if (last && room.min[2] - last.level < FLOOR_GAP) {
      last.rooms.push(room);
      last.things += room.count;
    } else
      floors.push({ level: room.min[2], rooms: [room], things: room.count });
  }
  const kept = floors.filter((floor) => floor.things >= FLOOR_THINGS_MIN);
  floorLists.set(asset, kept);
  return kept;
}

/** Глаз на этаже номер `index` (`floorsOf`): точка в его комнатах, как у глаза помещения; не нашлась — середина самой полной комнаты на высоте глаза. */
export function floorEye(asset, index) {
  const floor = floorsOf(asset)[index];
  if (!floor) return null;
  const chunks = chunksOf(asset);
  const found = chunks.length
    ? roomEye(floor.rooms, chunks, floor.level, FORWARD_MIN) ||
      roomEye(floor.rooms, chunks, floor.level, ROOM_AHEAD_MIN)
    : null;
  if (found) return turnedEye(chunks, found) || found;
  const room = floor.rooms.reduce((best, one) =>
    one.count > best.count ? one : best,
  );
  return fixed(
    [
      (room.min[0] + room.max[0]) / 2,
      (room.min[1] + room.max[1]) / 2,
      floor.level + EYE_HEIGHT,
    ],
    0,
    "moved",
  );
}

/**
 * Этаж, на котором стоит глаз (`[x, y, z]`): последний, чей пол не выше ног; ниже всех — первый. Нет этажей — `-1`. Пол этажа — самая низкая вещь
 * его комнат (`floorsOf`), а не плита: вещи могут стоять выше плиты, поэтому допуск — половина шага этажей (`FLOOR_GAP`), а не полметра.
 */
export function floorAt(floors, eye) {
  if (!floors?.length || !Array.isArray(eye)) return -1;
  const feet = eye[2] - EYE_HEIGHT + FLOOR_GAP / 2;
  let found = 0;
  floors.forEach((floor, index) => {
    if (floor.level <= feet) found = index;
  });
  return found;
}

/* Вещи помещения (не оболочка) и точки, по которым судят, видно ли вещь: середина рамки и две вдоль длинной стороны. */
function thingsOf(asset) {
  return (asset?.parts || [])
    .filter(
      (part) => part?.group !== "shell" && part?.bounds?.min && part.bounds.max,
    )
    .map(({ bounds: { min, max } }) => {
      const middle = [0, 1, 2].map((axis) => (min[axis] + max[axis]) / 2);
      const long = max[0] - min[0] >= max[1] - min[1] ? 0 : 1;
      const third = (max[long] - min[long]) / 3;
      return [0, -third, third].map((shift) =>
        middle.map((value, axis) => (axis === long ? value + shift : value)),
      );
    });
}

/* Какие вещи видно из точки (по направлениям на них): лучи только по нарисованным граням. `enough` — стоп на первой увиденной. */
function seenThings(eye, chunks, things, enough = false) {
  const side = { drawn: true };
  const seen = [];
  /* Сперва ближние: в обычном помещении первая же видна, и обход кончается на ней. */
  const near = (points) =>
    Math.hypot(
      points[0][0] - eye[0],
      points[0][1] - eye[1],
      points[0][2] - eye[2],
    );
  for (const points of enough
    ? [...things].sort((a, b) => near(a) - near(b))
    : things) {
    for (const point of points) {
      const to = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
      const length = Math.hypot(...to);
      if (length < SEEN_MARGIN + 0.1) continue;
      const limit = length - SEEN_MARGIN;
      if (
        castRay(
          eye,
          to.map((value) => value / length),
          chunks,
          limit,
          side,
        ) < limit
      )
        continue;
      seen.push(to);
      break;
    }
    if (enough && seen.length) break;
  }
  return seen;
}

/*
 * Из выбранной точки не видно ни одной вещи помещения (тупиковый отсек за переборкой), а вещи есть: берётся точка сетки по рамке на том же полу, откуда
 * вещей видно больше всего, взглядом на них. Точка проходит те же проверки (место, потолок, изнанка); нет такой — `null`.
 */
function thingEye(asset, chunks, chosen, bounds) {
  const things = thingsOf(asset);
  if (!things.length || !bounds?.min) return null;
  if (seenThings(chosen.eye, chunks, things, true).length) return null;
  const floor = chosen.eye[2] - EYE_HEIGHT;
  const found = [];
  for (let ix = 0; ix < GRID; ix += 1)
    for (let iy = 0; iy < GRID; iy += 1) {
      const x =
        bounds.min[0] + ((ix + 0.5) / GRID) * (bounds.max[0] - bounds.min[0]);
      const y =
        bounds.min[1] + ((iy + 0.5) / GRID) * (bounds.max[1] - bounds.min[1]);
      const down = castRay([x, y, floor + 2], [0, 0, -1], chunks, 3);
      if (down >= 3 || down < 1.2) continue;
      const eye = [x, y, floor + 2 - down + EYE_HEIGHT];
      const seen = seenThings(eye, chunks, things);
      if (seen.length) found.push({ eye, seen });
    }
  found.sort((a, b) => b.seen.length - a.seen.length);
  for (const { eye, seen } of found) {
    /* Взгляд — в среднюю сторону увиденных вещей. */
    const sum = seen.reduce(
      (total, to) => {
        const flat = Math.hypot(to[0], to[1]) || 1;
        return [total[0] + to[0] / flat, total[1] + to[1] / flat];
      },
      [0, 0],
    );
    const yaw = Math.atan2(sum[0], sum[1]);
    if (
      look(eye, chunks, null).nearest < NEAR_MIN ||
      castRay(eye, [0, 0, 1], chunks, 8) < 0.4
    )
      continue;
    if (backShare(eye, yaw, chunks) <= BACK_MAX)
      return fixed(eye, yaw, "moved");
  }
  return null;
}

function computeEye(asset, start, bounds) {
  const chosen = placedEye(asset, start, bounds);
  const chunks = chunksOf(asset);
  if (!chunks.length || !chosen?.eye) return chosen;
  const shown = thingEye(asset, chunks, chosen, bounds) || chosen;
  return turnedEye(chunks, shown) || shown;
}
