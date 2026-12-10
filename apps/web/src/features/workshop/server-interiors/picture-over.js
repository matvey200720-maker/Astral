/*
 * «Интерьеры серверов»: своя картинка поверх вещи (ТЗ владельца 03.12.2026, п. Б). Лист вещи часто общий: табло-план больницы сделано из листа
 * «Стена», и картинка на лист уходила на все панели стены; экран — наложение, и картинка на нём ложилась под штатный рисунок. Поэтому картинка
 * вещи, чей лист общий с другими местами или наложение, встаёт плашкой поверх грани вещи — своей моделью-картинкой интерьера (инструмент
 * «Модели», `server-interiors/models`; в игру — дописанной сущностью помещения), по размеру грани и в сантиметре перед ней. Общий лист не меняется.
 *
 * Здесь чистая часть: грань вещи (`surfacePlate`), модель плашки с подгонкой (`overModel`), связь «вещь, лист → плашка» по имени модели
 * (`over:<ключ вещи>:<лист>`), перевод из осей общей сцены в оси помещения и облики панели (`withOverLooks`). React здесь нет.
 */

import {
  PLACE_MODEL_LIMITS,
  nextPlaceModelId,
  normalizePlaceModel,
  placeModelEuler,
} from "@modovik/climb-contract/recolor/place-models";

export const OVER_PREFIX = "over:";
/* Плашка встаёт перед гранью на столько, м: как плашка щита карты (`BILLBOARD_PLATE_OFFSET`) — ближе мерцает, дальше видно щель. */
export const OVER_GAP = 0.01;
/* Грань — треугольники вещи с той же стороной (до 15°) и в слое 3 см от переднего: рамка табло и его план — одна грань, задняя стенка — нет. */
const SAME_SIDE = Math.cos((15 * Math.PI) / 180);
const LAYER = 0.03;
/* Договор держит положение модели с точностью до сантиметра: после округления плашка всё равно не ближе 8 мм к грани. */
const NEAREST = 0.008;
const CM = (value) => Math.round(value * 100) / 100 + 0;
/* Меньше сантиметра — не грань, а ребро. */
const SMALLEST = 0.01;
/* Пропорции плашки в «пикселях» модели (у плашки ширина и высота задают только пропорции). */
const SIDE_PIXELS = 4096;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const length = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const size = length(a);
  return size < 1e-9 ? null : scale(a, 1 / size);
};
const round = (value, digits = 4) =>
  Math.round(value * 10 ** digits) / 10 ** digits + 0;

/* Предмет модели-набора в имени плашки: `<ключ вещи>@<номер предмета>`. */
const PIECE = /@(\d+)$/;
const pieceOf = (piece) =>
  Number.isInteger(piece) && piece >= 0 ? piece : null;

/**
 * Имя плашки вещи `key` на листе `texture`: по нему панель находит её картинку. У предмета модели-набора (`piece` — номер предмета: две таблички
 * одного блока стены с общим листом) — своя плашка у каждого: `over:<ключ>@<предмет>:<лист>`.
 */
export const overName = (key, texture, piece = null) =>
  `${OVER_PREFIX}${key}${pieceOf(piece) === null ? "" : `@${piece}`}:${texture}`;

/**
 * Вещь, предмет (`null` — вещь целиком) и лист плашки или `null` (модель не плашка поверх вещи). Ключ вещи бывает с двоеточием
 * (`<помещение>:<номер>`), лист — без.
 */
export function overTarget(model) {
  const name = String(model?.name || "");
  if (!name.startsWith(OVER_PREFIX)) return null;
  const rest = name.slice(OVER_PREFIX.length);
  const at = rest.lastIndexOf(":");
  if (at <= 0 || at === rest.length - 1) return null;
  const owner = rest.slice(0, at);
  const found = owner.match(PIECE);
  return {
    key: found ? owner.slice(0, found.index) : owner,
    piece: found ? Number(found[1]) : null,
    texture: rest.slice(at + 1),
  };
}

const ownerOf = (asset, mesh) =>
  Number.isInteger(mesh.entity)
    ? mesh.entity
    : asset.parts?.[mesh.part]?.entity;

/* Треугольники вещи (и листа, части): вершины, нормаль по стороне вершинных нормалей (обход у моделей любой), площадь. */
function trianglesOf(asset, { entity, sheet, runs }) {
  const out = [];
  const allowed = runs?.length ? runs : null;
  (asset?.meshes || []).forEach((mesh, meshIndex) => {
    if (ownerOf(asset, mesh) !== entity || !mesh.positions || !mesh.indices)
      return;
    if (
      sheet &&
      String(asset.materials?.[mesh.material]?.name || "").toLowerCase() !==
        sheet
    )
      return;
    const { positions: p, indices, normals } = mesh;
    for (let face = 0; face * 3 + 2 < indices.length; face += 1) {
      if (allowed && !covered(allowed, meshIndex, face)) continue;
      const corners = [0, 1, 2].map((k) => {
        const at = indices[face * 3 + k] * 3;
        return [p[at], p[at + 1], p[at + 2]];
      });
      const raw = cross(
        sub(corners[1], corners[0]),
        sub(corners[2], corners[0]),
      );
      const area = length(raw) / 2;
      let normal = unit(raw);
      if (!normal) continue;
      if (normals) {
        const stored = [0, 1, 2].map((axis) =>
          [0, 1, 2].reduce(
            (sum, k) => sum + normals[indices[face * 3 + k] * 3 + axis],
            0,
          ),
        );
        if (dot(stored, normal) < 0) normal = scale(normal, -1);
      }
      out.push({ meshIndex, face, corners, normal, area });
    }
  });
  return out;
}

/* Тройки «сетка, от, до» части (`piece.own || piece.runs`). */
function covered(spans, mesh, face) {
  for (let at = 0; at + 2 < spans.length; at += 3)
    if (spans[at] === mesh && face >= spans[at + 1] && face < spans[at + 2])
      return true;
  return false;
}

/* Сторона грани без щелчка: самая большая по площади (стороны с точностью до 15°), при равенстве — та, что к глазу. */
function widestSide(triangles, eye) {
  const sides = [];
  for (const one of triangles) {
    const found = sides.find(
      (side) => dot(side.normal, one.normal) > SAME_SIDE,
    );
    if (found) {
      found.area += one.area;
      found.sum = found.sum.map(
        (value, axis) => value + one.normal[axis] * one.area,
      );
    } else
      sides.push({
        normal: one.normal,
        area: one.area,
        sum: scale(one.normal, one.area),
        at: one.corners[0],
      });
  }
  const facing = (side) => (eye ? dot(side.normal, sub(eye, side.at)) : 0);
  sides.sort((a, b) => b.area - a.area || facing(b) - facing(a));
  return sides.length ? unit(sides[0].sum) : null;
}

/* Оси плашки: «верх» — к небу (на полу и потолке — по оси Y сцены), «право» — так, чтобы лицо смотрело по нормали (`surfaceFrame` договора). */
function axesOf(normal) {
  const face = scale(normal, -1);
  const sky = Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
  const up = unit(sub(sky, scale(normal, dot(sky, normal))));
  return { right: cross(face, up), face, up };
}

/**
 * Грань вещи под плашку: `{ centre, normal, right, up, width, height }` в осях сцены кадра или `null` (у вещи нет треугольников). `entity` — номер
 * вещи, `sheet` — только этот лист (страница листа), `runs` — только эта часть модели-набора, `meshIndex`/`face` — треугольник под щелчком (его
 * сторона и слой), `eye` — откуда смотрят (без щелчка — сторона к глазу). `centre` — середина грани на её переднем слое.
 */
export function surfacePlate(
  asset,
  {
    entity,
    sheet = null,
    runs = null,
    meshIndex = null,
    face = null,
    eye = null,
  } = {},
) {
  const triangles = trianglesOf(asset, { entity, sheet, runs });
  if (!triangles.length) return null;
  const clicked =
    triangles.find((one) => one.meshIndex === meshIndex && one.face === face) ||
    null;
  const normal = clicked ? clicked.normal : widestSide(triangles, eye);
  if (!normal) return null;
  const side = triangles.filter((one) => dot(one.normal, normal) > SAME_SIDE);
  const depthOf = (one) =>
    Math.max(...one.corners.map((corner) => dot(corner, normal)));
  const front = clicked ? depthOf(clicked) : Math.max(...side.map(depthOf));
  const layer = side.filter((one) => Math.abs(depthOf(one) - front) <= LAYER);
  const top = Math.max(...layer.map(depthOf));
  const { right, up } = axesOf(normal);
  let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const one of layer)
    for (const corner of one.corners) {
      const u = dot(corner, right);
      const v = dot(corner, up);
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
  const width = u1 - u0;
  const height = v1 - v0;
  if (width < SMALLEST || height < SMALLEST) return null;
  const centre = [0, 1, 2].map(
    (axis) =>
      normal[axis] * top +
      right[axis] * ((u0 + u1) / 2) +
      up[axis] * ((v0 + v1) / 2),
  );
  return { centre, normal, right, up, width, height };
}

/* Поворот кватернионом `[x, y, z, w]`; `back` — обратным. */
function turn([x, y, z, w], [a, b, c], back = false) {
  const s = back ? -1 : 1;
  const [qx, qy, qz] = [x * s, y * s, z * s];
  const t = [
    2 * (qy * c - qz * b),
    2 * (qz * a - qx * c),
    2 * (qx * b - qy * a),
  ];
  return [
    a + w * t[0] + (qy * t[2] - qz * t[1]),
    b + w * t[1] + (qz * t[0] - qx * t[2]),
    c + w * t[2] + (qx * t[1] - qy * t[0]),
  ];
}

/** Грань из осей общей сцены в оси помещения (обратное `placeInFrame`): `entry` — строка помещения общей сцены (`position`, `rotation`), без неё — как есть. */
export function plateInRoom(plate, entry) {
  if (!plate || !entry?.position) return plate;
  const q = entry.rotation || [0, 0, 0, 1];
  const back = (vector) => turn(q, vector, true);
  return {
    ...plate,
    centre: back(sub(plate.centre, entry.position)),
    normal: back(plate.normal),
    right: back(plate.right),
    up: back(plate.up),
  };
}

/* Подгонка картинки `picture` (`{ width, height }`) на грани `w × h`: размер плашки и окно картинки. */
function fitted(plate, picture, fit) {
  const pw = Math.max(1, Number(picture?.width) || 1);
  const ph = Math.max(1, Number(picture?.height) || 1);
  if (fit === "contain") {
    const k = Math.min(plate.width / pw, plate.height / ph);
    return { width: pw * k, height: ph * k, crop: null };
  }
  if (fit === "cover") {
    const want = plate.width / plate.height;
    const have = pw / ph;
    /* Середина картинки по пропорциям грани: лишнее по ширине или высоте срезается. */
    const crop =
      have > want
        ? [(1 - want / have) / 2, 0, (1 + want / have) / 2, 1]
        : [0, (1 - have / want) / 2, 1, (1 + have / want) / 2];
    return { width: plate.width, height: plate.height, crop };
  }
  return { width: plate.width, height: plate.height, crop: null };
}

/* Середина плашки в сантиметре перед гранью, округлённая, как её сохранит договор, — и не ближе `NEAREST` к грани после округления. */
function frontOf(plate) {
  let position = plate.centre;
  for (let extra = 0; extra <= 0.02; extra += 0.002) {
    position = plate.centre.map((value, axis) =>
      CM(value + plate.normal[axis] * (OVER_GAP + extra)),
    );
    if (dot(sub(position, plate.centre), plate.normal) >= NEAREST) break;
  }
  return position;
}

/**
 * Модель плашки: картинка `picture` (`{ asset, width, height }`) на грани `plate` (в осях помещения) с подгонкой `fit` (`cover`, `contain`, иначе —
 * растянуть), сцена `scene` (`mlo-<хеш>`), имя связи `name`, подпись `label`, `id`. Длинная сторона — не больше предела модели (40 м).
 */
export function overModel({
  plate,
  picture,
  fit = "stretch",
  scene,
  name,
  label = "",
  id = "",
}) {
  const size = fitted(plate, picture, fit);
  const long = Math.max(size.width, size.height);
  const [, maxSide] = PLACE_MODEL_LIMITS.size;
  const m = [0, 1, 2].map((row) => [
    plate.right[row],
    -plate.normal[row],
    plate.up[row],
  ]);
  return normalizePlaceModel({
    id,
    label,
    name,
    asset: picture.asset,
    shape: "plate",
    scene,
    position: frontOf(plate),
    rotation: placeModelEuler(m, 2),
    normal: plate.normal,
    size: Math.min(maxSide, round(long, 3)),
    width: Math.max(1, Math.round((size.width / long) * SIDE_PIXELS)),
    height: Math.max(1, Math.round((size.height / long) * SIDE_PIXELS)),
    ...(size.crop ? { crop: size.crop.map((value) => round(value)) } : {}),
  });
}

/** Плашки вещи `key` (у предмета модели-набора — только его, `piece`): `Map(лист → модель)`. */
export function oversOf(models, key, piece = null) {
  const out = new Map();
  const wanted = pieceOf(piece);
  for (const model of models || []) {
    const target = overTarget(model);
    if (target && target.key === String(key) && target.piece === wanted)
      out.set(target.texture, model);
  }
  return out;
}

/** Список моделей без плашек вещей `keys` (всех их предметов): вещь спрятана — плашка без неё висела бы в воздухе. */
export function withoutOversOf(models, keys) {
  const list = models || [];
  const gone = new Set([...keys].map(String));
  const left = list.filter((model) => !gone.has(overTarget(model)?.key));
  return left.length === list.length ? list : left;
}

/** Плашки вещей `keys` (всех их предметов) из списка моделей — то, что `withoutOversOf` уберёт. */
export function oversOfKeys(models, keys) {
  const wanted = new Set([...keys].map(String));
  return (models || []).filter((model) => wanted.has(overTarget(model)?.key));
}

/**
 * Список моделей с плашками `back` обратно (находка Ж, альфа 135: «Вернуть» после «Удалить» возвращает вещь вместе с её плашками). Плашка с тем же
 * именем уже есть — не дублируется; `id` прежний, если свободен, иначе новый; сверх `limit` моделей ничего не встаёт. Ничего не вернулось — тот же список.
 */
export function withOversBack(models, back, limit = Infinity) {
  const list = models || [];
  const names = new Set(list.map((model) => model?.name));
  let out = list;
  for (const model of back || []) {
    if (!overTarget(model) || names.has(model.name) || out.length >= limit)
      continue;
    const taken = out.some((item) => item?.id === model.id);
    out = [
      ...out,
      { ...model, id: taken || !model.id ? nextPlaceModelId(out) : model.id },
    ];
    names.add(model.name);
  }
  return out;
}

/**
 * Список моделей с плашкой вещи на листе: прежняя плашка этой пары сменяется (её `id` сохраняется), `model` — `null` снимает её. Новая плашка
 * берёт свободный `id`; предел моделей интерьера — у вызывающего.
 */
export function withOver(models, { key, texture, piece = null, model }) {
  const list = models || [];
  const name = overName(key, texture, piece);
  const at = list.findIndex((item) => item?.name === name);
  if (!model) return at < 0 ? list : list.filter((_, index) => index !== at);
  if (at >= 0)
    return list.map((item, index) =>
      index === at ? { ...model, id: item.id } : item,
    );
  return [...list, { ...model, id: nextPlaceModelId(list) }];
}

/* Подгонка плашки для органа картинки: окно — «Заполнить», пропорции картинки — «Вписать», иначе — «Растянуть». */
function fitOf(model, picture) {
  if (model.crop) return "cover";
  const pw = Number(picture?.width) || 0;
  const ph = Number(picture?.height) || 0;
  return pw && ph && Math.abs(model.width / model.height - pw / ph) < 0.01
    ? "contain"
    : "stretch";
}

/**
 * Облики панели с плашками вещи `number`: на её листах-плашках — картинка плашки (орган показывает её как свою картинку листа), остальное — как
 * было. `overs` — `Map(лист → модель)` (`oversOf`), `pictures` — `Map(картинка → { width, height })`, если известны размеры исходной картинки.
 */
export function withOverLooks(looks, number, overs, pictures = null) {
  if (!overs?.size) return looks;
  const list = looks || [];
  const at = list.findIndex(
    (group) => group.keys?.length === 1 && group.keys[0] === number,
  );
  const base = at >= 0 ? list[at] : { keys: [number], kind: "elements" };
  const elements = (base.elements || []).filter(
    (one) => !overs.has(one.texture),
  );
  for (const [texture, model] of overs) {
    const known = pictures?.get(model.asset) || null;
    elements.push({
      texture,
      picture: {
        asset: model.asset,
        width: known?.width || model.width,
        height: known?.height || model.height,
      },
      fit: fitOf(model, known),
    });
  }
  const group = { ...base, kind: "elements", elements };
  return at >= 0
    ? list.map((one, index) => (index === at ? group : one))
    : [...list, group];
}
