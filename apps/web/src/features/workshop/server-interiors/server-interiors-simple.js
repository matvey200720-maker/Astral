/*
 * «Интерьеры серверов», простой режим (01.12.2026, п. 8): один цвет на всю группу — «Стены», «Пол», «Крыша», «Объекты и мебель». Группы — из `surface`
 * листов кадра (у оболочки по наклону граней, у вещей пака «мебель»); снаружи — по группам деталей здания. Пишется то же, что пишут «Листы» и «Предметы»:
 * `sheets[лист].colour` (у наложения `tone`) и свой облик штатной вещи `entities[вещь].own`. Нового формата нет. Чистые функции, React здесь нет.
 */

import { isScriptScreenSheet } from "@modovik/climb-contract/recolor/server-interiors/work";
import { ownSignature } from "./server-interiors-own-look.js";

/* Подписи — русские ключи словаря: переводятся в месте отрисовки. */
export const SIMPLE_GROUPS = Object.freeze([
  Object.freeze({ id: "walls", label: "Стены" }),
  Object.freeze({ id: "floor", label: "Пол" }),
  Object.freeze({ id: "roof", label: "Крыша" }),
  Object.freeze({ id: "objects", label: "Объекты и мебель" }),
]);

/** Вкладки: четыре группы листов и «Свет» (только внутри; он не группа листов, а цвет и сила ламп моделей). */
export const SIMPLE_TABS = Object.freeze([...SIMPLE_GROUPS, Object.freeze({ id: "light", label: "Свет" })]);

const BY_SURFACE = Object.freeze({ walls: "walls", floor: "floor", ceiling: "roof" });
export const groupOfSurface = (surface) => BY_SURFACE[surface] || "objects";
const ROLES = Object.freeze(["walls", "floor", "ceiling", "furniture"]);

/* Группа листа помещения: где у него больше площади по крупным плоскостям (`place`), а нет их — по группе части (`surface`). */
export function groupOfSheet(sheet) {
  const place = sheet?.place;
  if (!place) return groupOfSurface(sheet?.surface);
  let best = "";
  let most = 0;
  for (const role of ROLES) if ((place[role] || 0) > most) [best, most] = [role, place[role]];
  return best ? groupOfSurface(best) : groupOfSurface(sheet?.surface);
}

/* Чем ещё покрыта группа, называется с этой доли площади её листов. */
const SPILL_SHARE = 0.05;

const emptyGroups = () => ({ walls: [], floor: [], roof: [], objects: [] });

/** Листы помещения по группам (`sheets` — листы кадра). Наклейки (`decal`: плашки, вывески), надписи и свет (`overlay`) правятся только в «Листах»: цвет стен на них не ложится. */
export function roomSheetGroups(sheets) {
  const groups = emptyGroups();
  for (const sheet of sheets || []) if (!sheet.decal && !sheet.overlay && !isScriptScreenSheet(sheet.name)) groups[groupOfSheet(sheet)].push(sheet);
  return groups;
}

/* Группы деталей здания снаружи: крыша и земля — свои, вывески, двери и ограждения — вещи, остальное — стены. */
const BY_CATEGORY = Object.freeze({ roof: "roof", ground: "floor", signs: "objects", doors: "objects", fences: "objects", serverprops: "objects" });

/* Грань здания, смотрящая вверх не круче этого, — крыша; иначе стена. */
const ROOF_UP = 0.5;
/*
 * Деталь без группы по имени, у которой почти вся площадь смотрит вверх (дорога, взлётная полоса, плитка земли, разметка), — пол, а не крыша. У Форта
 * Занкудо полоса, трава и дороги (`cs3_07_mil_runway*`, `cs3_07_mil_decals*`) шли в «Крышу» (06.12.2026). У здания доля верха ниже: у него есть стены.
 */
const GROUND_UP = 0.9;

/*
 * «Пол» снаружи — по частям, каждая красится сама (слово владельца 06.12.2026: «дорогу можно было красить отдельно от газона», а цвет «Пола» заливал
 * всю дорогу и землю участка). Часть листа — по его имени; правила от частного к общему. Подписи — русские ключи словаря.
 */
export const FLOOR_PARTS = Object.freeze([
  Object.freeze({ id: "road", label: "Дорога" }),
  Object.freeze({ id: "pavement", label: "Тротуары" }),
  Object.freeze({ id: "lawn", label: "Газон" }),
  Object.freeze({ id: "earth", label: "Земля" }),
  Object.freeze({ id: "lot", label: "Площадка" }),
  Object.freeze({ id: "other", label: "Прочее" }),
]);
const FLOOR_RULES = Object.freeze([
  ["pavement", /sidewalk|pavement|paving|footpath|walkway|kerb|curb/],
  ["lawn", /grass|lawn|turf|weed|moss|hedge|clover|meadow/],
  ["road", /road|asphalt|tarmac|freeway|highway|motorway|runway|street|alley|junction|crossing/],
  ["earth", /dirt|mud|soil|sand|earth|ground|terrain|hill|rock|stone|gravel|desert|track|beach|cliff|clay|dust/],
  ["lot", /concrete|slab|tile|plaza|park|stripe|floor|deck/],
]);

/** Часть «Пола» снаружи по имени листа: `road`, `pavement`, `lawn`, `earth`, `lot` или `other`. */
export function floorPartOf(name) {
  const text = String(name || "").toLowerCase();
  for (const [id, pattern] of FLOOR_RULES) if (pattern.test(text)) return id;
  return "other";
}

/**
 * Листы «Пола» снаружи по частям, в порядке `FLOOR_PARTS`: `[{ id, label, sheets, locked }]` — правимые листы части и запертые (общие с городом,
 * окружение, `exteriorGroups(...).locked.floor`). Части без правимых листов нет: выбрать в ней нечего, пустой плитки в ряду не бывает (у штаба армянской
 * мафии весь пол — окружение, и ряд из пяти частей «Здесь красить нечего» не показывается). Наклейки (разметка, следы шин, пятна) и наложения сюда не
 * входят, как и в группы помещения: цвет дороги на разметку не ложится, она остаётся как в игре и правится в «Листах».
 */
export function floorParts(sheets, locked = null) {
  const by = new Map();
  const put = (list, key) => {
    for (const sheet of list || []) {
      if (sheet.decal || sheet.overlay) continue;
      const id = floorPartOf(sheet.name);
      const part = by.get(id) || by.set(id, { sheets: [], locked: [] }).get(id);
      part[key].push(sheet);
    }
  };
  put(sheets, "sheets");
  put(locked, "locked");
  return FLOOR_PARTS.filter((part) => by.get(part.id)?.sheets.length).map((part) => ({ ...part, ...by.get(part.id) }));
}

/* Вес сетки зависит только от её геометрии, а группы «Снаружи» пересобираются на каждую смену листов кадра: у улицы сотни тысяч треугольников, и проход
   по ним шёл заново каждый раз (замер Б 04.12: ~400 мс за раз при процессоре ×4, дважды за вход в «Снаружи»). Считается один раз на сетку. */
const weights = new WeakMap();

/** Площадь треугольников сетки: `{ all, up }` — всех и тех, что смотрят вверх (по нормалям вершин); без геометрии — число треугольников. */
function meshWeight(mesh) {
  const { positions, normals, indices } = mesh;
  if (!positions || !indices) return { all: (indices?.length || 0) / 3, up: 0 };
  const known = weights.get(indices);
  if (known && known.positions === positions && known.normals === normals) return known.weight;
  const weight = triangleWeight(positions, normals, indices);
  weights.set(indices, { positions, normals, weight });
  return weight;
}

function triangleWeight(positions, normals, indices) {
  let all = 0;
  let up = 0;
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
    const length = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    all += length / 2;
    const lift = normals ? (normals[a + 2] + normals[b + 2] + normals[c + 2]) / 3 : 0;
    if (lift > ROOF_UP) up += length / 2;
  }
  return { all, up };
}

/**
 * Листы «Снаружи» по группам: у листа роли нет — берётся группа деталей, где у него больше площади; у фасада здания верх граней — «Крыша», остальное
 * «Стены». `categoryOf(модель)` — группа детали, `lockOf(лист)` — замок общего листа или листа окружения (`sharedSheetLock`): такой лист в группу не входит,
 * а считается отдельно. Ответ: `{ groups, locked }` — оба по группам.
 */
export function exteriorGroups(asset, sheets, categoryOf, lockOf = null) {
  /* Доля верха у каждой детали с моделью: почти вся вверх — земля («Пол»). Часть мира без модели (`world-place`) решается по каждой сетке. */
  const shapes = new Map();
  for (const mesh of asset?.meshes || []) {
    const part = asset.parts?.[mesh.part];
    if (!part || !(part.model || part.name)) continue;
    const { all, up } = meshWeight(mesh);
    const shape = shapes.get(mesh.part) || shapes.set(mesh.part, { all: 0, up: 0 }).get(mesh.part);
    shape.all += all;
    shape.up += up;
  }
  const groundOf = (shape) => shape.all > 0 && shape.up >= shape.all * GROUND_UP;
  const weight = new Map();
  for (const mesh of asset?.meshes || []) {
    const name = String(asset.materials?.[mesh.material]?.name || "").toLowerCase();
    const part = asset.parts?.[mesh.part];
    if (!name || !part) continue;
    const { all, up } = meshWeight(mesh);
    const shape = shapes.get(mesh.part) || { all, up };
    const group = BY_CATEGORY[categoryOf(part.model || part.name || "")] || (groundOf(shape) ? "floor" : null);
    const sums = weight.get(name) || weight.set(name, {}).get(name);
    if (group) sums[group] = (sums[group] || 0) + all;
    else {
      sums.roof = (sums.roof || 0) + up;
      sums.walls = (sums.walls || 0) + (all - up);
    }
  }
  const groups = emptyGroups();
  const locked = emptyGroups();
  for (const sheet of sheets || []) {
    if (isScriptScreenSheet(sheet.name)) continue;
    const sums = Object.entries(weight.get(sheet.name) || {}).filter(([, size]) => size > 0).sort(([, a], [, b]) => b - a);
    (lockOf?.(sheet.name) ? locked : groups)[sums[0]?.[0] || "walls"].push(sheet);
  }
  return { groups, locked };
}

/** Листы «Снаружи» по группам без замков — как `exteriorGroups(...).groups`. */
export const exteriorSheetGroups = (asset, sheets, categoryOf) => exteriorGroups(asset, sheets, categoryOf).groups;

/** Другие группы, на чьих поверхностях лежат листы этой (`sheet.area` — площадь листа по ролям). */
export function spillOf(sheets, groupId) {
  const sums = {};
  let total = 0;
  for (const sheet of sheets)
    for (const [role, area] of Object.entries(sheet.place || sheet.area || {})) {
      const group = groupOfSurface(role);
      sums[group] = (sums[group] || 0) + area;
      total += area;
    }
  return SIMPLE_GROUPS.map((group) => group.id).filter((id) => id !== groupId && total > 0 && (sums[id] || 0) >= total * SPILL_SHARE);
}

/* Лист со своим обликом (картинка, отделка, эффект, «убран») цвет группы не берёт — так же, как цвет вещи. */
export const keepsOwnLook = (edit) => Boolean(edit?.picture || edit?.finish || edit?.effect || edit?.hidden);

/**
 * Что стоит на группе сейчас: `{ colour, mixed, painted, kept }` — один общий цвет (или `null`), разные ли значения, есть ли покрашенное и сколько листов
 * держат свой облик. `names` — листы группы, `items` — штатные вещи с копиями (`{ key, names }`).
 */
export function groupState(layer, { names, items }) {
  const values = [];
  let kept = 0;
  for (const name of names) {
    const edit = layer.sheets?.[name];
    if (keepsOwnLook(edit)) kept += 1;
    else values.push(edit?.tone || edit?.colour || null);
  }
  for (const item of items) for (const name of item.names) values.push(layer.entities?.[item.key]?.own?.[name]?.colour || null);
  const first = values[0] ?? null;
  const same = values.every((value) => value === first);
  return { colour: same ? first : null, mixed: !same, painted: values.some(Boolean), kept };
}

/* Запись вещи с цветом `value` на листах `names` своего облика (`null` снимает); пустая запись — `null`. */
function ownPainted(entry, names, value) {
  const own = { ...entry?.own };
  for (const name of names) {
    const { colour: _colour, ...rest } = own[name] || {};
    const next = value ? { ...rest, colour: value } : rest;
    if (Object.keys(next).length) own[name] = next;
    else delete own[name];
  }
  const { own: _own, ...kept } = entry || {};
  const result = Object.keys(own).length ? { ...kept, own } : kept;
  return Object.keys(result).length ? result : null;
}

/**
 * Хватит ли копий: штатные вещи одной модели с одним цветом делят копию. `entities` — вещи работы, `items` — штатные вещи группы
 * (`{ key, model, names }`), `limit` — сколько копий ставит установка на интерьер. Сначала модели, где вещей больше. Ответ: `{ fit, dropped, copies }` —
 * кто получит копию, кто нет и сколько копий это займёт.
 */
export function planCopies({ entities, items, modelOfKey, limit }) {
  const targets = new Set(items.map((item) => item.key));
  const taken = new Set();
  for (const [key, edit] of Object.entries(entities || {}))
    if (!targets.has(key) && edit.own && !edit.hidden) taken.add(ownSignature(key, edit, modelOfKey));
  const byModel = new Map();
  for (const item of items) (byModel.get(item.model) || byModel.set(item.model, []).get(item.model)).push(item);
  const mine = new Set();
  const fit = [];
  const dropped = [];
  for (const list of [...byModel.values()].sort((a, b) => b.length - a.length)) {
    /* Цвет в подписи копии одинаков для всех — для счёта годится любой. */
    const fresh = new Set(
      list
        .map((item) => ownSignature(item.key, ownPainted(entities?.[item.key], item.names, "#000001"), modelOfKey))
        .filter((signature) => !taken.has(signature) && !mine.has(signature)),
    );
    if (taken.size + mine.size + fresh.size <= limit) {
      fit.push(...list);
      for (const signature of fresh) mine.add(signature);
    } else dropped.push(...list);
  }
  return { fit, dropped, copies: mine.size };
}

/** Слой с цветом группы (`colour: null` — «как в игре»): листы `names` (у наложений из `overlays` — тоном) и свой облик штатных вещей `items`. */
export function applyGroupColour(layer, { names, overlays, colour, items }) {
  const value = colour ? String(colour).toLowerCase() : null;
  const sheets = { ...layer.sheets };
  for (const name of names) {
    if (keepsOwnLook(sheets[name])) continue;
    const { colour: _colour, tone: _tone, fill: _fill, islands: _islands, light: _light, ...rest } = sheets[name] || {};
    /* Новая покраска цветом — с меткой `light: "sheet"` (п. 2 ведущей 05.12): светлый лист принимает выбранный цвет, как у «Перекрасить» в «Листах». */
    const next = value ? { ...rest, ...(overlays.has(name) ? { tone: value } : { colour: value, light: "sheet" }) } : rest;
    if (Object.keys(next).length) sheets[name] = next;
    else delete sheets[name];
  }
  if (!items.length) return { ...layer, sheets };
  const entities = { ...layer.entities };
  for (const item of items) {
    const next = ownPainted(entities[item.key], item.names, value);
    if (next) entities[item.key] = next;
    else delete entities[item.key];
  }
  return { ...layer, sheets, entities };
}
