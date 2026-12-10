/*
 * Ангар — «Дом» внутри ангара (мастерская ангара, владелец 23.11.2026: «у домика именно сам красился: стены, окна; внутри не нужно… просто назови дом, и чтобы он красился, у него цвет просто»).
 *
 * «Дом» — комната у восточного торца зала (часть `keep` модели нутра: 20×20 м, повёрнута на 45° к осям ангара). Красится только то, что видно из ангара снаружи дома: блочная стенка
 * (`im_wall_brick_38`) и окна (стекло `mh_v_cor_glass01_d`); нутро дома (потолок, стены, пол, ковёр) не настраивается — прежняя «Комната» убрана.
 *
 * Блочный лист лежит в общем словаре района (`hei_ap1_01_c_buildings.ytd`) и носит то же ИМЯ, что цоколь «Снаружи». Его красит приём копии листа (как плитку пола в прежней комнате,
 * `embedSheetCopies` в `recolor-hangar.js`): копия едет в модель нутра под тем же именем и красится на месте, модель корпуса и цоколь «Снаружи» не меняются, соседние здания тоже.
 * Копия идёт только когда у «Стен» дома задан свой цвет.
 *
 * Правила: красятся только листы из описи (`inventory/hangar-house.js`: числа блочного листа те же, что у цоколя в описи ангара; числа стекла снимает с файлов игры
 * `scripts/prepare-hangar-house-sheets.mjs` — пока их нет, строка «Окна» в окне не показывается и ничего не красится: «мастерская = игра», заглушек цветом нет). Работа со старым полем
 * `room` читается без ошибки: поле игнорируется (нутро комнаты больше не красится), у прежних работ отпечаток «Применить» не меняется.
 *
 * Форма поля: `{ mode: "standard" | "colour", paint?: { walls?, windows?, roof? } }` («Крыша» — с 25.11.2026, ниже `HANGAR_HOUSE_ROOF`), где у каждой тронутой поверхности `{ mode: "standard" | "colour", colour }`. «Как в игре» помнит цвет, но в
 * игру не пишет. Режим дома — «colour», если хоть у одной поверхности «Свой цвет».
 */

import { normalizeHangarPaint } from "./hangar-paint.js";
import HOUSE_INVENTORY from "./inventory/hangar-house.js";

export const HANGAR_HOUSE_SURFACES = Object.freeze(["walls", "windows", "roof"]);
/* Цвет по умолчанию у поверхности (пока человек не выбрал): светлые блоки, голубоватое стекло, крыша — средний цвет листа гофры (`inventory/hangar-house.js`, тот же, что у стен «Снаружи»). */
export const HANGAR_HOUSE_COLOURS = Object.freeze({ walls: "#bebcb6", windows: "#7f9bb3", roof: "#b6bfb8" });

/*
 * Крыша домика (владелец через лида 1, 25.11.2026: «главное чтобы её домик красился: стекла, стенки и крыша домика»). Отдельного листа у неё нет: это шесть треугольников сетки гофры стен «Снаружи»
 * (`ap1_01_corrugone`, сетка 5 моделей корпуса `hei_` и `ap1_01_c_sthbld3.ydr`, номера 262–267, замер 25.11.2026) — плоскость лицом вверх на высоте −7,707 над домиком, 180 м². Тот же лист у остальной гофры
 * корпуса, поэтому крыша красится своей копией листа `ap1_01_corrugone_aroof` (`recolor-sheet-split.js`: треугольники уходят в свою геометрию, красится копия, стены остаются со своим листом).
 * Деления нет, пока у «Крыши» не задан свой цвет: файлы корпуса те же байты, крыша красится со стенами «Снаружи», как раньше.
 *
 * Треугольники ищутся по геометрии, а не по номерам: лицом вверх (нормаль по высоте ≥ 0,99), центр в коробке над домиком (оси игры, Z вверх: X, Y — по горизонтали, высота — отдельно).
 * Те же числа читают установщик (оси модели, Y вверх, `up: "y"`) и сцена кадра (`up: "z"`, высота сцены выше высоты игры на `lift`).
 */
export const HANGAR_HOUSE_ROOF = Object.freeze({
  from: "ap1_01_corrugone",
  to: "ap1_01_corrugone_aroof",
  box: Object.freeze({ x: Object.freeze([17.5, 44.5]), y: Object.freeze([-29.5, 0.5]), height: Object.freeze([-7.85, -7.55]) }),
  up: 0.99,
  /* Высота сцены кадра выше высоты игры на столько (замер по сцене: −7,707 → 3,197). */
  sceneLift: 10.904,
});

/**
 * Номера треугольников крыши домика у сетки `{ positions, indices }`: лицом вверх, центр в коробке `HANGAR_HOUSE_ROOF.box`. `up` — какая ось сетки смотрит вверх: «y» (rage-drawable, оси модели:
 * игра = (x, −z, y)) или «z» (сцена кадра: игра = (x, y, z − lift)). Сетка без крыши — пустой список.
 */
export function hangarHouseRoofTriangles(mesh, { up = "y", lift = 0 } = {}) {
  const positions = mesh?.positions || [];
  const indices = mesh?.indices || [];
  const game = (vertex) => {
    const at = vertex * 3;
    const [x, y, z] = [positions[at], positions[at + 1], positions[at + 2]];
    return up === "y" ? [x, -z, y] : [x, y, z - lift];
  };
  const { box } = HANGAR_HOUSE_ROOF;
  const out = [];
  for (let at = 0; at + 2 < indices.length; at += 3) {
    const [a, b, c] = [game(indices[at]), game(indices[at + 1]), game(indices[at + 2])];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(normal[0], normal[1], normal[2]);
    if (!length || normal[2] / length < HANGAR_HOUSE_ROOF.up) continue;
    const centre = [0, 1, 2].map((axis) => (a[axis] + b[axis] + c[axis]) / 3);
    if (centre[0] < box.x[0] || centre[0] > box.x[1] || centre[1] < box.y[0] || centre[1] > box.y[1] || centre[2] < box.height[0] || centre[2] > box.height[1]) continue;
    out.push(at / 3);
  }
  return out;
}

const plain = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});

/** Дом работы: тронутые поверхности и общий режим. */
export function normalizeHangarHouse(input) {
  const paint = plain(plain(input).paint);
  const out = {};
  for (const surface of HANGAR_HOUSE_SURFACES) {
    const source = paint[surface];
    if (source && typeof source === "object" && !Array.isArray(source)) {
      out.paint ||= {};
      out.paint[surface] = normalizeHangarPaint(source, HANGAR_HOUSE_COLOURS[surface]);
    }
  }
  const coloured = HANGAR_HOUSE_SURFACES.some((surface) => out.paint?.[surface]?.mode === "colour");
  return { mode: coloured ? "colour" : "standard", ...out };
}

/* ------------------------------------------------------------------ *
 * Листы дома
 * ------------------------------------------------------------------ */

const finite = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Опись красящихся листов дома: лист строчными → `{ surface, ref, colour, files, copy? }`. Лист без опорной яркости или чужой поверхности в опись не входит. */
export function buildHangarHouseSheets(sheets = HOUSE_INVENTORY.sheets || {}) {
  const out = {};
  for (const [raw, record] of Object.entries(sheets)) {
    const name = String(raw || "").toLowerCase();
    if (!name || !HANGAR_HOUSE_SURFACES.includes(record?.surface) || !finite(record.ref)) continue;
    /* `copy` — лист лежит в общем словаре района: файл и адрес (числа и пути, без пикселей); без него лист встроен в файлы ангара. */
    const copy = record.copy?.file && record.copy?.at ? Object.freeze({ file: String(record.copy.file), at: String(record.copy.at) }) : null;
    /* `split` — лист-копия части сетки (крыша: свои треугольники общего листа корпуса, `from` — лист-источник). */
    const split = record.split?.from ? Object.freeze({ from: String(record.split.from).toLowerCase() }) : null;
    out[name] = Object.freeze({ surface: record.surface, ref: record.ref, colour: record.colour || "#808080", files: Object.freeze([...(record.files || [])]), ...(copy ? { copy } : {}), ...(split ? { split } : {}) });
  }
  return Object.freeze(out);
}

export const HANGAR_HOUSE_SHEETS = buildHangarHouseSheets();

/* Опись по умолчанию — настоящая; в проверках подставляется заготовка (`overrideHangarHouseSheets`). */
let active = HANGAR_HOUSE_SHEETS;
const sheetsNow = () => active;
/** Только для проверок: подставить опись листов дома (`null` — вернуть настоящую). */
export function overrideHangarHouseSheets(table) {
  active = table || HANGAR_HOUSE_SHEETS;
}

/** Есть ли лист в описи дома. */
export const hangarHouseHasSheet = (sheet, table = sheetsNow()) => Boolean(table[String(sheet || "").toLowerCase()]);

/** Поверхность красится хоть одним листом из описи: органа окна без листа нет. */
export const hangarHouseAvailable = (surface, table = sheetsNow()) => Object.values(table).some((record) => record.surface === surface);

/** Поверхности дома, у которых есть лист в описи, в порядке окна. */
export const hangarHouseSurfaces = (table = sheetsNow()) => HANGAR_HOUSE_SURFACES.filter((surface) => hangarHouseAvailable(surface, table));

/** Листы поверхности из описи. */
export const hangarHouseSurfaceSheets = (surface, table = sheetsNow()) => Object.keys(table).filter((name) => table[name].surface === surface);

const paintOf = (house, surface) => house?.paint?.[surface];

/**
 * Облик листа дома (кадр и установщик одной арифметикой): `null` — не лист дома или «Как в игре»; иначе `{ kind: "tint", colour, ref, brightness: 1, clean: false }` — тон по светотени листа без чистки
 * (чистка задумана для ржавчины и грязи стен ангара, у блоков и стекла дома их нет — рисунок штатного листа остаётся целиком).
 */
export function hangarHouseSheetLook(project, sheet, table = sheetsNow()) {
  const record = table[String(sheet || "").toLowerCase()];
  if (!record || !project) return null;
  const paint = paintOf(project.house, record.surface);
  if (!paint || paint.mode !== "colour") return null;
  /* Крыша — гофра, как стены «Снаружи»: лист чистится так же, и опорная яркость у неё та же, что у них (`split`); у блоков и стекла чистки нет. */
  return { kind: "tint", colour: paint.colour, ref: record.ref, brightness: 1, clean: Boolean(record.split) };
}

/** Лист-копия крыши из описи: `{ name, from }` или `null`, пока крыши в описи нет (числа снимает скрипт описи). */
export function hangarHouseRoofSheet(table = sheetsNow()) {
  const found = Object.entries(table).find(([, record]) => record.surface === "roof" && record.split);
  return found ? { name: found[0], from: found[1].split.from } : null;
}

/** Лист описи делит сетку с соседями (крыша), а не лежит в файле своим: `true` для листа-копии. */
export const hangarHouseSheetIsSplit = (sheet, table = sheetsNow()) => Boolean(table[String(sheet || "").toLowerCase()]?.split);

/**
 * Что делить в файлах корпуса: `{ from, to }` только когда у «Крыши» задан свой цвет и лист в описи; иначе `null` — файлы корпуса остаются как есть, а крыша красится со стенами «Снаружи».
 */
export function hangarHouseRoofSplit(project, table = sheetsNow()) {
  const roof = hangarHouseRoofSheet(table);
  if (!roof || !hangarHouseSheetLook({ house: normalizeHangarHouse(project?.house) }, roof.name, table)) return null;
  return { from: roof.from, to: roof.name };
}

/**
 * Листы дома, что едут копией из словаря района в файл ангара `fileName`: `[{ name, record }]` (как `sheetCopies` корпуса) — только лист с `copy`, лежащий в этом файле, и только когда у его
 * поверхности задан свой цвет. Без цвета — пусто: файлы набора те же, что без этой части.
 */
export function hangarHouseSheetCopies(project, fileName, table = sheetsNow()) {
  const normalized = { house: normalizeHangarHouse(project?.house) };
  return Object.entries(table)
    .filter(([name, record]) => record.copy && record.files.includes(fileName) && hangarHouseSheetLook(normalized, name, table))
    .map(([name, record]) => ({ name, record }));
}

/** Красит ли поверхность что-то в этой работе: «Свой цвет» и лист в описи. */
export const hangarHouseActive = (house, surface, table = sheetsNow()) => hangarHouseAvailable(surface, table) && paintOf(house, surface)?.mode === "colour";

/** Дом «как в игре» или красить нечего: ставить нечего. */
export const hangarHouseIsStock = (house, table = sheetsNow()) => !HANGAR_HOUSE_SURFACES.some((surface) => hangarHouseActive(house, surface, table));

/** Что дом меняет в отпечатке «Применить»: пусто, пока ничего не красит (отпечаток прежних работ не меняется); иначе цвета красящих поверхностей. */
export function hangarHouseSignatureField(house, table = sheetsNow()) {
  const colours = Object.fromEntries(HANGAR_HOUSE_SURFACES.filter((surface) => hangarHouseActive(house, surface, table)).map((surface) => [surface, paintOf(house, surface).colour]));
  return Object.keys(colours).length ? { house: colours } : {};
}

/** Дом «как в игре» одним шагом: у каждой тронутой поверхности режим «Как в игре», цвета помнятся. */
export function hangarHouseStandard(house) {
  const paint = Object.fromEntries(Object.entries(plain(house?.paint)).map(([surface, item]) => [surface, { ...item, mode: "standard" }]));
  return { mode: "standard", ...(Object.keys(paint).length ? { paint } : {}) };
}
