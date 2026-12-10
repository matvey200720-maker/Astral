/*
 * Листопад с деревьев: работа → правки файлов игры.
 *
 * В игре листва с дерева — «окружающий эффект» пропа: в описании модели
 * (`.ytyp`) у архетипа лежит расширение `CExtensionDefParticleEffect` с
 * именем строки `entityfx.dat`, а строка говорит, какое правило ядра
 * играть и когда. У самой игры такие строки уже есть
 * (`AMB_FALLING_LEAVES_OAK`, `…_FICUS`, `…_M`, `AMB_FALLING_CHERRY_BLOSSOM`).
 * Редактор делает то же своим именем и из файлов самого игрока:
 *
 *  • клон правила в трёх ядрах: полёт листа приходит от игры, а цвет,
 *    размер, густота, скорость и ширина кроны — из работы;
 *  • строки `ASTRAL_TREE_FX_*` в `entityfx.dat` — когда сыплется;
 *  • расширение у архетипов выбранных деревьев — из каких точек кроны
 *    (`crown-points.js`, по самой модели).
 *
 * Крона у деревьев разной ширины, а область рождения живёт в правиле,
 * поэтому клонов три — по классу кроны. Своих форм (клён, берёза,
 * сердечко, звёздочка) в игре нет: их лист рисует приложение
 * (`leaf-glyphs.js`), а летят они как лепестки сакуры.
 *
 * Где листопад вешает сама игра (метки `AMB_FALLING_LEAVES_*` на деревьях,
 * части кустов, у домов и у реки), второй не ставится. Переключатель
 * «Заменить листопад игры» меняет в строках этих меток в `entityfx.dat` одно
 * имя правила на наш клон, а выключенный возвращает штатное
 * (`TREE_STOCK_TAGS`). Расширения в `.ytyp` остаются игры, поэтому замена
 * идёт по метке — везде, где она стоит.
 *
 * Дальность: у листьев самой игры — донорская (`keepRange`): дуб и фикус
 * гаснут к 15 м, «разные» редеют и пропадают за 30 м. Лепесткам, снежинкам и
 * своим формам клон ставит свою (`TREE_LEAVES_LOD`, отсечение 40 м).
 *
 * Чистые функции: кадр и установщик собирают клон одним заказом.
 */

import { treeSpeciesOf } from "./tree-species.js";
import { treeYtypPlace, treeYtypReachable } from "./ytyp-places.js";
import {
  cleanTreeOverrides,
  resolveTreeSettings,
  treeBaseFields,
  treeOverrideLevel,
} from "./tree-overrides.js";

/* 2: к общим полям добавились `groups` и `models` — свой набор настроек на группу и на дерево. Схема 1 читается как есть. */
export const TREE_LEAVES_SCHEMA = 2;
/**
 * Поля, что переопределяются на любой ступени («все → группа → дерево»).
 * «Заменить листопад игры» — общее: метки игры стоят на многих моделях разом.
 */
export const TREE_LEAF_FIELDS = Object.freeze([
  "on",
  "form",
  "colourMode",
  "colour",
  "colour2",
  "speed",
  "density",
  "size",
  "share",
  "when",
]);
/**
 * Сколько клонов правил листопада встаёт в ядро: проверено замером на копиях
 * трёх ядер игрока (`scripts/probe-tree-leaves-clones.mjs`, 27.11.2026) —
 * 40, 80 и 120 клонов цепочкой вызовов помощника по ≤16 (`TREE_LEAVES_HELPER_BATCH`):
 * все прочитаны обратно, эволюции в порядке (инвариант событий), каждое ядро
 * растёт на ≈90 КБ на 120 клонов (≈0,75 КБ на клон), цепочка ≈17 с на 40
 * клонов и ≈52 с на 120 (на каждое ядро), сброс префикса убирает цепочку без
 * остатка.
 * Предел не больше проверенного: 120. В игре клонов больше шестнадцати не
 * ставили — проверка по сценарию захода (проект из 20 и более разных наборов,
 * густая растительность). Клоны делят наборы настроек (по одному на класс кроны
 * набора) и замена штатных меток (по одному на группу меток). Наборы, что не
 * вместились, остаются без своего листопада — окно называет их число.
 */
export const TREE_LEAVES_MAX_CLONES = 120;
/** Клонов в одном вызове помощника (`YptEffectClones.MaxClones`): ядро с большим числом наборов правится цепочкой таких вызовов (`tree-leaves.js`). */
export const TREE_LEAVES_HELPER_BATCH = 16;
/** Предел, выше которого `maxClones` не поднимается ни у работы, ни у замера. */
export const TREE_LEAVES_CLONE_CEILING = 256;
/** Форма «по виду дерева»: у каждого дерева — лист его вида (`treeNaturalLeaves`). */
export const TREE_LEAF_AUTO = Object.freeze({
  id: "auto",
  label: "По виду дерева",
});
/** Приставка клонов и своих листов в ядре и в ptxclipregions.dat. */
export const TREE_LEAVES_PREFIX = "astral_tree_";
export const TREE_FX_TAG = "ASTRAL_TREE_FX";

/* Лист лепестков в ядре: свой лист формы встаёт вместо него. */
const PETAL_TEXTURE = "ptfx_flower_petals";
const PETAL_DONOR = "ent_amb_falling_cherry_bloss";

/* Рождения в секунду («от» и «до») и предел живых у точки — как у доноров игры. */
const DONOR_SPAWN = Object.freeze([20, 30, 4]);
const ALIVE_LIMIT = 24;
/**
 * Дальность клона (`lod` заказа, его понимают помощник и кадр): эволюция LOD
 * идёт с 20 до 40 м, дальше эффект отсечён (у доноров игры — 30 м). Лепесткам
 * эволюция рождений не меняет, их дальность — отсечение. Деревьев вокруг
 * тысячи — дальше не тянем.
 */
export const TREE_LEAVES_LOD = Object.freeze({
  distanceMin: 20,
  distanceMax: 40,
  reach: 40,
});
/* Точек у одного архетипа помощник берёт не больше этого. */
const MAX_POINTS = 4;

const form = (id, fields) => Object.freeze({ id, ...fields });
const own = (id, label, colour, sizeBase) =>
  form(id, {
    group: "own",
    label,
    donor: PETAL_DONOR,
    sheet: Object.freeze({ texture: `${TREE_LEAVES_PREFIX}${id}`, glyph: id }),
    colour,
    sizeBase,
    range: TREE_LEAVES_LOD.distanceMax,
  });
const game = (id, label, donor, extra = {}) =>
  form(id, {
    group: "game",
    label,
    donor,
    colour: null,
    sizeBase: 100,
    range: TREE_LEAVES_LOD.distanceMax,
    ...extra,
  });
/*
 * Листья самой игры: дальность остаётся донорской. У дуба и фикуса рождения
 * гаснут к 15 м; «разные» после 15 м редеют до одного листа и пропадают за
 * отсечением донора — 30 м.
 */
const GAME_RANGE = Object.freeze({ keepRange: true, range: 15 });
const MIXED_RANGE = Object.freeze({ keepRange: true, range: 30 });

/**
 * Формы. `colour` — цвет формы, когда свой не выбран (`null` — цвет кадров
 * самой игры), `sizeBase` — размер эмиттера в процентах при «Размере» 100 %.
 */
export const TREE_LEAF_FORMS = Object.freeze([
  game("oak", "Дубовый лист", "ent_amb_leaves_oak_g", GAME_RANGE),
  game("ficus", "Лист фикуса", "ent_amb_leaves_ficus_g", GAME_RANGE),
  game("mixed", "Разные листья", "ent_amb_falling_leaves_m", MIXED_RANGE),
  game("petals", "Лепестки сакуры", PETAL_DONOR, {
    /* Лепесток игры мелкий, а у одной точки дуба их 4 в воздухе: со 100 % «Густоты» и «Размера» глазом их с 9 м не найти (кадр окна 07.12.2026). */
    preset: Object.freeze({ density: 300, size: 250 }),
  }),
  game("snow", "Снежинки", PETAL_DONOR, {
    /* Лист снежинки — копия из ядра самого игрока. */
    sheet: Object.freeze({
      texture: `${TREE_LEAVES_PREFIX}snow`,
      copy: Object.freeze({ source: "ptfx_snow_flake" }),
    }),
    colour: "#ffffff",
    sizeBase: 60,
  }),
  own("maple", "Клён", "#e8742a", 170),
  own("birch", "Берёза", "#e9c12f", 150),
  own("heart", "Сердечки", "#ff4f7b", 130),
  own("star", "Звёздочки", "#ffd34d", 130),
]);

export const TREE_LEAF_GROUPS = Object.freeze([
  Object.freeze({ id: "game", label: "Из игры" }),
  Object.freeze({ id: "own", label: "Свои" }),
]);

export const treeLeafForm = (id) =>
  TREE_LEAF_FORMS.find((item) => item.id === id) || TREE_LEAF_FORMS[0];

/**
 * С чего начинают «Густота» и «Размер» у формы: у большинства — со 100 %, у
 * форм с `preset` — со своих значений. «По виду дерева» и неизвестная форма — со 100 %.
 */
export function treeLeafPreset(id) {
  const found = TREE_LEAF_FORMS.find((item) => item.id === id);
  return {
    density: found?.preset?.density ?? 100,
    size: found?.preset?.size ?? 100,
  };
}

/**
 * Правка «выбрали форму»: форма и «Густота»/«Размер» новой формы — но только
 * те из них, что стоят на значениях прежней формы (человек их не двигал).
 * Сдвинутое самим человеком не перетирается; обратный переход работает так же.
 * `current` — действующие настройки ступени (`treeLeavesAt`).
 */
export function treeLeafFormPatch(current, form) {
  const patch = { on: true, form };
  const was = treeLeafPreset(current?.form);
  const next = treeLeafPreset(form);
  for (const field of ["density", "size"])
    if (current?.[field] === was[field] && next[field] !== was[field])
      patch[field] = next[field];
  return patch;
}

/** Правила ядра, которые нужны формам: их выписывает помощник для кадра. */
export const TREE_LEAF_DONORS = Object.freeze([
  ...new Set(TREE_LEAF_FORMS.map((item) => item.donor)),
]);

export const TREE_LEAF_COLOUR_MODES = Object.freeze([
  Object.freeze({ id: "game", label: "Как у формы" }),
  Object.freeze({ id: "one", label: "Свой цвет" }),
  Object.freeze({ id: "two", label: "Два цвета" }),
]);

/* Часы — как у штатных строк окружающих эффектов: ночь с 19 до 6. */
export const TREE_LEAF_TIMES = Object.freeze([
  Object.freeze({
    id: "always",
    label: "Всегда",
    always: "1",
    hours: Object.freeze(["0", "0"]),
  }),
  Object.freeze({
    id: "night",
    label: "Только ночью",
    always: "0",
    hours: Object.freeze(["19", "06"]),
  }),
  Object.freeze({
    id: "day",
    label: "Только днём",
    always: "0",
    hours: Object.freeze(["06", "19"]),
  }),
]);

export const TREE_LEAVES_LIMITS = Object.freeze({
  speed: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Скорость падения",
  }),
  density: Object.freeze({
    min: 25,
    max: 400,
    step: 5,
    unit: "%",
    label: "Густота",
  }),
  size: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Размер",
  }),
  share: Object.freeze({
    min: 5,
    max: 100,
    step: 5,
    unit: "%",
    label: "Сколько деревьев сыплют",
  }),
});

export const TREE_LEAVES_DEFAULTS = Object.freeze({
  on: false,
  form: TREE_LEAF_AUTO.id,
  colourMode: "game",
  colour: "#ff9f1c",
  colour2: "#c8461e",
  speed: 100,
  density: 100,
  size: 100,
  share: 100,
  when: "always",
  /* «Заменить листопад игры»: свой лист и там, где листопад вешает сама игра. */
  replaceStock: true,
});

const stockTag = (id, rule, spawn, domain, group) => {
  const tag = `AMB_FALLING_LEAVES_${id.toUpperCase()}`;
  return Object.freeze({
    id,
    tag,
    fx: tag.toLowerCase(),
    rule,
    spawn: Object.freeze(spawn),
    domain: Object.freeze(domain),
    group,
  });
};

/**
 * Метки штатного листопада, что несут модели игры. `rule` — имя правила в
 * строке метки в `entityfx.dat` самой игры, `spawn` и `domain` ([внешний,
 * внутренний] радиус сферы) — как у этого правила: при «Густоте» 100 % замена
 * сыплет столько же и там же. Метки с одинаковыми числами берут один клон
 * (`group`). Строки дуба, сосны и сакуры в таблице есть, но ни одна модель их
 * не несёт — менять там нечего.
 */
export const TREE_STOCK_TAGS = Object.freeze([
  stockTag("s", "ent_amb_falling_leaves_s", [50, 70, 3], [3, 1.6], "s"),
  stockTag("m", "ent_amb_falling_leaves_m", [20, 30, 4], [2, 0], "m"),
  stockTag("l", "ent_amb_falling_leaves_l", [50, 70, 4], [4.2, 1.6], "l"),
  stockTag("palm", "ent_amb_falling_palm_leaves", [50, 70, 3], [3, 1.6], "s"),
  stockTag("ficus", "ent_amb_leaves_ficus_g", [20, 30, 4], [2, 0], "m"),
]);

/** Переключатель раздела и его подсказка. */
export const TREE_STOCK_TOGGLE = "Заменить листопад игры";
export const TREE_STOCK_HINT =
  "Меняет и штатные листья игры — у пальм, фикусов, части кустов, у домов и у реки.";

/** Правила, что выписывает помощник для кадра: доноры форм и правила штатных меток. */
export const TREE_PREVIEW_DONORS = Object.freeze([
  ...new Set([
    ...TREE_LEAF_DONORS,
    ...TREE_STOCK_TAGS.map((entry) => entry.rule),
  ]),
]);

/**
 * Класс кроны по ширине области у точки (`crownOf().spread`): свой клон и своя
 * строка таблицы. `radius` — радиус сферы, в которой рождаются листья, метры.
 */
export const TREE_CROWN_CLASSES = Object.freeze([
  Object.freeze({ id: "s", upTo: 1.5, radius: 1 }),
  Object.freeze({ id: "m", upTo: 3, radius: 1.8 }),
  Object.freeze({ id: "l", upTo: Infinity, radius: 2.8 }),
]);

export const treeCrownClass = (spread) =>
  TREE_CROWN_CLASSES.find((item) => Number(spread) <= item.upTo) ||
  TREE_CROWN_CLASSES.at(-1);

const round = (value, digits = 4) => Number(Number(value).toFixed(digits));
const pick = (value, allowed, fallback) =>
  allowed.some((item) => item.id === value) ? value : fallback;
const hex = (value, fallback) =>
  /^#[0-9a-f]{6}$/i.test(String(value))
    ? String(value).toLowerCase()
    : fallback;
const rgbFloat = (colour) =>
  [1, 3, 5].map((at) => round(parseInt(colour.slice(at, at + 2), 16) / 255));

function bounded(source, field) {
  const { min, max, step } = TREE_LEAVES_LIMITS[field];
  const raw = source[field];
  if (
    raw === undefined ||
    raw === null ||
    raw === "" ||
    !Number.isFinite(Number(raw))
  )
    return TREE_LEAVES_DEFAULTS[field];
  return Math.min(max, Math.max(min, Math.round(Number(raw) / step) * step));
}

const FORM_IDS = Object.freeze([
  ...TREE_LEAF_FORMS.map((item) => item.id),
  TREE_LEAF_AUTO.id,
]);
const pickForm = (value, fallback) =>
  FORM_IDS.includes(value) ? value : fallback;

/** Поля одного набора настроек (общие поля раздела и каждое переопределение), без пропусков. */
function normalizeLeafFields(source) {
  const base = TREE_LEAVES_DEFAULTS;
  return {
    on: source.on === true,
    form: pickForm(source.form, base.form),
    colourMode: pick(
      source.colourMode,
      TREE_LEAF_COLOUR_MODES,
      base.colourMode,
    ),
    colour: hex(source.colour, base.colour),
    colour2: hex(source.colour2, base.colour2),
    speed: bounded(source, "speed"),
    density: bounded(source, "density"),
    size: bounded(source, "size"),
    share: bounded(source, "share"),
    when: pick(source.when, TREE_LEAF_TIMES, base.when),
  };
}

/** Часть полей переопределения: годные поля как есть, негодные пропадают (а не становятся умолчанием). */
function normalizeLeafPart(part) {
  const out = {};
  const has = (field) => part[field] !== undefined && part[field] !== null;
  if (typeof part.on === "boolean") out.on = part.on;
  if (FORM_IDS.includes(part.form)) out.form = part.form;
  if (TREE_LEAF_COLOUR_MODES.some((item) => item.id === part.colourMode))
    out.colourMode = part.colourMode;
  for (const field of ["colour", "colour2"])
    if (/^#[0-9a-f]{6}$/i.test(String(part[field])))
      out[field] = String(part[field]).toLowerCase();
  for (const field of ["speed", "density", "size", "share"])
    if (
      has(field) &&
      part[field] !== "" &&
      Number.isFinite(Number(part[field]))
    )
      out[field] = bounded(part, field);
  if (TREE_LEAF_TIMES.some((item) => item.id === part.when))
    out.when = part.when;
  return out;
}

/**
 * Работа листопада в чистом виде: лишнее отброшено, числа — в пределах.
 * `groups` и `models` — переопределения по лесенке «все → группа → дерево»
 * (`tree-overrides.js`): часть полей на группу деревьев и на модель.
 */
export function normalizeTreeLeaves(input) {
  const source = input && typeof input === "object" ? input : {};
  const cleaned = cleanTreeOverrides(source, {
    fields: TREE_LEAF_FIELDS,
    normalize: normalizeLeafPart,
  });
  return {
    schema: TREE_LEAVES_SCHEMA,
    ...normalizeLeafFields(source),
    replaceStock: source.replaceStock !== false,
    ...(cleaned.groups ? { groups: cleaned.groups } : {}),
    ...(cleaned.models ? { models: cleaned.models } : {}),
  };
}

/* Деревья, которым осенний листопад не вешают ни по умолчанию, ни по виду: кактусы, горшки, ёлки, живые изгороди, снежные модели. */
const NO_LEAF_FALL =
  /cactus|joshua|corn|log_|planter|streetlight|xmas|xmaxtree|snow|hedge|plant_int|pot_plant|art_plant|plant_palm|palmplant|_dead|_wint/;

/**
 * Что игра сыплет у дерева «по виду»: `on` — сыплет ли вообще, `form` — лист.
 * Листва — у лиственных; кусты, хвойные и пальмы осенний листопад не получают:
 * игра его им не вешает (штатный листопад у пальм и части хвойных — у них
 * меняет переключатель «Заменить листопад игры»). Лист — ближайший донор по
 * виду: клён, берёза, дуб, фикус; прочим лиственным — «Разные листья» игры.
 */
export function treeNaturalLeaves(tree) {
  const model = String(tree?.model || "").toLowerCase();
  if (tree?.group !== "broadleaf" || NO_LEAF_FALL.test(model))
    return { on: false, form: "mixed" };
  const species = treeSpeciesOf(tree);
  return {
    on: true,
    form: species?.form || "mixed",
    ...(species ? { species: species.id } : {}),
    ...(species?.colour ? { colour: species.colour } : {}),
  };
}

/**
 * Что показывает раздел на ступени лесенки: `level` — `"all"`, `"group"` или
 * `"model"`, `tree` — запись описи (у `"all"` не нужна). Поля в пределах,
 * «По виду дерева» не раскрыто — это выбор человека, а не вывод для дерева.
 */
export function treeLeavesAt(input, level, tree = null) {
  const work = normalizeTreeLeaves(input);
  const at =
    level === "model"
      ? tree
      : level === "group"
        ? { group: tree?.group }
        : null;
  return normalizeLeafFields(resolveTreeSettings(work, at));
}

/**
 * Действующие настройки дерева: общие ← группа ← модель, поля в пределах;
 * «По виду дерева» раскрыто в лист вида (`auto: true`, а вид без листопада —
 * `on: false`). `tree` — `{ model, group }` (запись описи).
 */
export function resolveTreeLeaves(input, tree) {
  return resolveNormalized(normalizeTreeLeaves(input), tree);
}

/**
 * То же для работы, уже приведённой `normalizeTreeLeaves`: сборка и счёт
 * (`compileTreeLeaves`) зовут это на каждое дерево описи, а чистить работу
 * заново на каждом из 219 деревьев (119 своих наборов) — ≈60 мс на каждое
 * движение ползунка.
 */
function resolveNormalized(work, tree) {
  const settings = normalizeLeafFields(resolveTreeSettings(work, tree));
  if (settings.form !== TREE_LEAF_AUTO.id) return { ...settings, auto: false };
  const natural = treeNaturalLeaves(tree);
  /* Свой цвет вида (сиреневые лепестки жакаранды) — пока человек не выбрал свой. */
  const tinted = natural.colour && settings.colourMode === "game";
  return {
    ...settings,
    form: natural.form,
    ...(tinted ? { colourMode: "one", colour: natural.colour } : {}),
    on: settings.on && natural.on,
    auto: true,
  };
}

/* Правило клона: донор формы, а густота, область, скорость, цвет и размер — из работы. */
function layerFor(project, shape, area) {
  const density = (project.density / 100) * (area.densityScale ?? 1);
  const [low, high, alive] = area.spawn;
  const [outer, inner] = area.domain;
  const living = Math.min(
    ALIVE_LIMIT,
    Math.max(1, Math.round(alive * density)),
  );
  const keyframes = [
    {
      scope: "emitter",
      prop: "ptxEmitterRule:m_spawnRateOverTimeKFP",
      values: [[0, round(low * density), round(high * density), living, 0]],
    },
    {
      scope: "emitter",
      prop: "ptxCreationDomain:m_sizeOuterKFP",
      values: [[0, outer, 0, 0, 0]],
    },
  ];
  if (inner !== null)
    keyframes.push({
      scope: "emitter",
      prop: "ptxCreationDomain:m_sizeInnerKFP",
      values: [[0, inner, 0, 0, 0]],
    });
  if (project.speed !== 100) {
    /* Темп эмиттера: лист падает и кружится быстрее или медленнее. */
    const rate = round(project.speed / 100);
    keyframes.push({
      scope: "emitter",
      prop: "ptxEmitterRule:m_playbackRateScalarKFP",
      values: [[0, rate, rate, rate, rate]],
    });
  }
  const tune = {
    /* Множитель доходит и до кадров эволюций (дальность, ветер); кадры выше
       ставят базу вместе с пределом живых. */
    spawnScale: round(density),
    keyframes,
  };
  if (project.colourMode === "one") tune.colour = rgbFloat(project.colour);
  else if (project.colourMode === "two") {
    /* Каждому листу свой цвет между первым и вторым. */
    tune.colourMode = "duo";
    tune.colour = rgbFloat(project.colour);
    tune.colour2 = rgbFloat(project.colour2);
  } else if (shape.colour) tune.colour = rgbFloat(shape.colour);
  const size = round((shape.sizeBase * project.size) / 10000);
  if (size !== 1)
    tune.scales = [{ prop: "ptxEmitterRule:m_sizeScalarKFP", factor: size }];
  const layer = { donorEffect: shape.donor, tune };
  if (shape.sheet)
    layer.textures = [
      {
        texture: shape.sheet.texture,
        donorTexture: PETAL_TEXTURE,
        frameMin: 0,
        frameMax: 0,
        lastFrame: 0,
      },
    ];
  return layer;
}

/**
 * Строка таблицы окружающих эффектов — колонки те же, что у штатных строк
 * листопада игры (`AMB_FALLING_LEAVES_OAK`).
 */
export function treeFxRow(tag, rule, when = "always") {
  const time =
    TREE_LEAF_TIMES.find((item) => item.id === when) || TREE_LEAF_TIMES[0];
  return [
    tag,
    "core",
    rule,
    "0",
    time.always,
    "-1.0",
    "-1.0",
    "-1.0",
    "-100",
    "100",
    ...time.hours,
    "0",
    "0",
    "10.0",
    "0.0",
    "0.0",
    "1.0",
    "0",
    "0.0",
    "0.0",
  ].join("\t");
}

const AMBIENT_START = "ENTITYFX_AMBIENT_PTFX_START";
const AMBIENT_END = "ENTITYFX_AMBIENT_PTFX_END";

/* Строка таблицы: метка, словарь, правило, остальное — как есть. */
const ROW = /^(\s*)(\S+)(\s+\S+\s+)(\S+)([\s\S]*)$/;

/**
 * Ставит строки листопада в таблицу игрока взамен прежних своих (`[]` —
 * только снять) и меняет имя правила в строках штатных меток:
 * `stockRules` — `{ метка: клон }`; метке без записи возвращается штатное
 * правило, если в ней стоит наш клон. Чужое правило в строке (другой мод) не
 * трогается. `gameTags` — `[{ id, tag }]`: деревья, что остаются на листопаде
 * игры, пока общая метка заменена, — строка штатной метки копируется под своим
 * именем с штатным правилом. Остальное остаётся байт в байт. Возвращает
 * `{ text, changed, replaced, foreign, missing }`: id меток, что теперь на
 * клоне, заняты чужим правилом или без строки.
 */
export function patchTreeEntityFx(
  text,
  rows = [],
  stockRules = {},
  gameTags = [],
) {
  const source = String(text ?? "");
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === AMBIENT_START);
  const end = lines.findIndex(
    (line, index) => index > start && line.trim() === AMBIENT_END,
  );
  if (start < 0 || end < 0)
    throw new Error("В entityfx.dat нет раздела окружающих эффектов.");
  const replaced = new Set();
  const foreign = new Set();
  const present = new Set();
  const copies = [];
  const retargeted = lines.map((line, index) => {
    if (!(index > start && index < end)) return line;
    const cells = ROW.exec(line);
    const entry =
      cells &&
      TREE_STOCK_TAGS.find((item) => item.tag === cells[2].toUpperCase());
    if (!entry) return line;
    present.add(entry.id);
    const keep = gameTags.find((item) => item.id === entry.id);
    if (keep && cells[4].toLowerCase() === entry.rule)
      copies.push(`${cells[1]}${keep.tag}${cells[3]}${entry.rule}${cells[5]}`);
    else if (keep && cells[4].toLowerCase().startsWith(TREE_LEAVES_PREFIX))
      copies.push(`${cells[1]}${keep.tag}${cells[3]}${entry.rule}${cells[5]}`);
    const current = cells[4].toLowerCase();
    const wanted = stockRules[entry.tag];
    if (current !== entry.rule && !current.startsWith(TREE_LEAVES_PREFIX)) {
      if (wanted) foreign.add(entry.id);
      return line;
    }
    if (wanted) replaced.add(entry.id);
    const next = wanted || entry.rule;
    return current === next
      ? line
      : `${cells[1]}${cells[2]}${cells[3]}${next}${cells[5]}`;
  });
  const ours = (line) => line.trimStart().startsWith(TREE_FX_TAG);
  const kept = retargeted.filter(
    (line, index) => !(index > start && index < end && ours(line)),
  );
  const added = [...rows, ...copies];
  if (added.length) {
    let insert = kept.findIndex(
      (line, index) => index > start && line.trim() === AMBIENT_END,
    );
    /* Своё встаёт сразу после последней строки раздела, над пустой. */
    while (insert - 1 > start && !kept[insert - 1].trim()) insert -= 1;
    kept.splice(insert, 0, ...added);
  }
  const next = kept.join(eol);
  const ids = (set) =>
    TREE_STOCK_TAGS.map((item) => item.id).filter((id) => set.has(id));
  return {
    text: next,
    changed: next !== source,
    replaced: ids(replaced),
    foreign: ids(foreign),
    missing: TREE_STOCK_TAGS.filter(
      (item) => stockRules[item.tag] && !present.has(item.id),
    ).map((item) => item.id),
  };
}

const finitePoint = (point) =>
  Array.isArray(point) && point.length === 3 && point.every(Number.isFinite);

/** Вешает ли на дерево листву сама игра: `stockLeaf` описи — имена её строк. */
export const treeHasStockLeaf = (tree) =>
  Array.isArray(tree?.stockLeaf)
    ? tree.stockLeaf.length > 0
    : tree?.stockLeaf === true;

/* Один набор настроек листопада: что различает клоны правила (поля, что идут в `layerFor`, и `when` — он в строке таблицы). */
const setKeyOf = (settings) =>
  JSON.stringify([
    settings.form,
    settings.colourMode,
    settings.colourMode === "game" ? null : settings.colour,
    settings.colourMode === "two" ? settings.colour2 : null,
    settings.speed,
    settings.density,
    settings.size,
    settings.when,
  ]);

/* Густота от размера кроны: у узкой кроны точки реже, у широкой — гуще. */
const CROWN_DENSITY = Object.freeze({ s: 0.75, m: 1, l: 1.3 });

/* Суффикс набора в именах: первый — без него (имена прежних установок), дальше `b_`…`p_`, потом `q1_`, `q2_`… (наборов может быть больше пятнадцати). */
const setSuffix = (index) =>
  index === 0
    ? ""
    : index < 16
      ? `${"abcdefghijklmnop"[index]}_`
      : `q${index - 15}_`;
const setRule = (index, crown) =>
  `${TREE_LEAVES_PREFIX}leaf_${setSuffix(index)}${crown.id}`;
const setTag = (index, crown) =>
  `${TREE_FX_TAG}_${setSuffix(index).toUpperCase()}${crown.id.toUpperCase()}`;

/* Замена штатных меток при «По виду дерева»: у каждой своё правило игры донором — листья пальм остаются пальмовыми. */
const stockShape = (entry) =>
  Object.freeze({
    id: TREE_LEAF_AUTO.id,
    group: "game",
    donor: entry.rule,
    colour: null,
    sizeBase: 100,
    keepRange: true,
    range: 30,
  });

/* Метка дерева, что остаётся на листопаде игры, пока общая метка заменена нашим клоном. */
const gameTagOf = (entry) => `${TREE_FX_TAG}_GAME_${entry.id.toUpperCase()}`;
/* Ключ клона штатной метки: при «По виду дерева» у пальмовой метки свой (донор — листья пальм). */
const stockKeyOf = (entry, auto) =>
  auto && entry.id === "palm" ? "palm" : entry.group;
/* Метки штатного листопада дерева, которые знает таблица. */
const stockEntriesOf = (tree) =>
  (Array.isArray(tree?.stockLeaf) ? tree.stockLeaf : [])
    .map((fx) =>
      TREE_STOCK_TAGS.find((item) => item.fx === String(fx).toLowerCase()),
    )
    .filter(Boolean);
/*
 * Что делать с деревом, у которого листопад вешает сама игра (метка общая на
 * много моделей): своей ступени нет — остаётся на общей метке; своя ступень
 * выключает дерево при заменённой общей — дерево остаётся на листопаде игры
 * (`game`), а метка в его описании меняется на свою; своя ступень включает и
 * её настройки отличны от общей замены — свой набор (`own`).
 */
function stockPlan(work, tree, baseActive, baseSettings) {
  if (treeOverrideLevel(work, tree) === "all") return null;
  const settings = normalizeLeafFields(resolveTreeSettings(work, tree));
  if (!settings.on) return baseActive ? { mode: "game" } : null;
  if (
    baseActive &&
    setKeyOf(settings) === setKeyOf(baseSettings) &&
    settings.share === baseSettings.share
  )
    return null;
  return { mode: "own", settings };
}

/**
 * Листопад работы для установщика и кадра или `null` (выключен или не на что
 * вешать). `crowns` — кроны выбранных деревьев: `{ model, group, ytyp,
 * points, spread, stockLeaf }`, где `ytyp` — адрес файла описаний с архетипом,
 * `group` — группа описи (`tree-set.js`), а `points` (`[[x, y, z]]`) и
 * `spread` — из `crownOf()` модели. Дерево со штатным листопадом игры
 * (`stockLeaf` — имена его меток из описи) своего второго не получает: его
 * листву меняет переключатель замены (`replaceStock`), и она берёт общие
 * настройки раздела — метка игры общая для многих моделей.
 *
 * Настройки у каждого дерева свои (общие ← группа ← модель,
 * `resolveTreeLeaves`). Деревья с одинаковым набором делят клоны, различные
 * наборы — отдельные клоны правила (по классу кроны каждому). Клонов в ядре
 * не больше `TREE_LEAVES_MAX_CLONES` вместе с заменой штатных меток: наборы,
 * что не вместились (малолюдные последними), остаются без своего листопада
 * (`skippedLimit`).
 *
 * `skipCoreYtyp` (запасной выключатель для GTA 5 RP, `apps/desktop/src/tree-rp-safe.js`,
 * 09.12.2026): описания из основных архивов (`x64*.rpf`, ядро мира: `v_trees`,
 * `v_palm`…) в пакет не идут — ни расширение у дерева без метки игры, ни смена метки у
 * дерева с меткой. Таким деревьям остаётся замена меток игры в `entityfx.dat` (она
 * описаний не трогает) и листопад игры; их имена — в `skippedRpCore`. Описания из паков
 * (свой пакет и копии `dlc_patch`) идут как раньше.
 *
 * Возвращает:
 *  • `clones` — заказы клонов (по набору и классу кроны, с дальностью `lod`)
 *    в форме помощника и `buildEffectClone`; `cloneReset` — что снимать из ядра;
 *  • `textures` — листы, которые соберёт установщик: `glyph` — своя форма,
 *    `copy` — копия листа из ядра игрока; `clipSheets` — их сетки;
 *  • `entityFx` — строки таблицы;
 *  • `ytyps` — `[{ ytyp, extensions }]` для пакета деревьев;
 *  • `skippedOverride` — деревья, чьё описание не перекрыть из пакета
 *    (`ytyp-places.js`);
 *  • `skippedRpCore` — деревья, чьё описание лежит в основных архивах игры и
 *    при `skipCoreYtyp` не правится (см. ниже);
 *  • `sets` — `[{ index, form, trees, clones }]`: какие наборы встали;
 *  • `trees` — сколько моделей получило своё расширение; `stockTags` — метки
 *    штатного листопада под замену, `stockRules` — `{ метка: клон }` для
 *    таблицы; `skippedStock` — выбранные деревья, где остаётся листопад игры.
 */
export function compileTreeLeaves(
  input,
  {
    crowns = [],
    maxClones = TREE_LEAVES_MAX_CLONES,
    countOnly = false,
    skipCoreYtyp = false,
  } = {},
) {
  /* Предел клонов: по умолчанию предел помощника; другой нужен только замеру, не работе. */
  const limit = Number.isInteger(maxClones)
    ? Math.min(Math.max(1, maxClones), TREE_LEAVES_CLONE_CEILING)
    : TREE_LEAVES_MAX_CLONES;
  const work = normalizeTreeLeaves(input);
  const found = new Map();
  const seen = new Set();
  const stock = new Map();
  const unreachable = new Set();
  /* Деревья, чьё описание из основных архивов не правится (`skipCoreYtyp`). */
  const skippedCore = new Set();
  const isCore = (ytyp) => skipCoreYtyp && treeYtypPlace(ytyp) === "base";
  const stockSettings = normalizeLeafFields(treeBaseFields(work));
  const auto = stockSettings.form === TREE_LEAF_AUTO.id;
  const baseActive = work.on && work.replaceStock;
  const replaced = baseActive ? TREE_STOCK_TAGS : [];
  /* Деревья с листопадом игры, у которых своя ступень: свой набор (`own`) или листопад игры (`game`). */
  const handledStock = new Set();
  const gameTrees = [];
  for (const tree of crowns) {
    const model = String(tree?.model || "").toLowerCase();
    const ytyp = String(tree?.ytyp || "");
    const points = (tree?.points || [])
      .filter(finitePoint)
      .slice(0, MAX_POINTS);
    if (!model || !ytyp || !points.length || seen.has(model)) continue;
    if (treeHasStockLeaf(tree)) {
      stock.set(model, Array.isArray(tree.stockLeaf) ? tree.stockLeaf : []);
      const entries = stockEntriesOf(tree);
      const plan = entries.length
        ? stockPlan(
            work,
            { model, group: tree?.group },
            baseActive,
            stockSettings,
          )
        : null;
      if (!plan) continue;
      seen.add(model);
      if (isCore(ytyp)) {
        /* Своя ступень у дерева с меткой игры меняет метку в его описании; описание ядра не правим. */
        skippedCore.add(model);
        continue;
      }
      handledStock.add(model);
      /* Описание из update.rpf не перекрыть; из пака и основных архивов — можно. */
      if (!treeYtypReachable(ytyp)) {
        unreachable.add(model);
        continue;
      }
      if (plan.mode === "game") {
        gameTrees.push({ model, ytyp, entries });
        continue;
      }
      const isAuto = plan.settings.form === TREE_LEAF_AUTO.id;
      for (const entry of entries) {
        const key = JSON.stringify([
          setKeyOf(plan.settings),
          "stock",
          stockKeyOf(entry, isAuto),
        ]);
        if (!found.has(key))
          found.set(key, {
            key,
            settings: plan.settings,
            shape: isAuto
              ? stockShape(entry)
              : treeLeafForm(plan.settings.form),
            stock: entry,
            trees: [],
          });
        found.get(key).trees.push({
          model,
          ytyp,
          stockEntry: entry,
          /* «Сколько деревьев сыплют» — вероятность расширения, как у деревьев со своими точками.
             Вероятность игры (20–40 %) не берём: свой набор на виде дерева сыпал бы лишь с части
             экземпляров, а одинокое дерево — чаще всего ни с одного (стенд 06.12). */
          probability: plan.settings.share,
        });
      }
      continue;
    }
    seen.add(model);
    const settings = resolveNormalized(work, {
      model,
      group: tree?.group,
      leaves: tree?.leaves,
      stockLeaf: tree?.stockLeaf,
    });
    if (!settings.on) continue;
    if (isCore(ytyp)) {
      skippedCore.add(model);
      continue;
    }
    /* Описание из пака или update.rpf: правка из контейнера до игры не дойдёт. */
    if (!treeYtypReachable(ytyp)) {
      unreachable.add(model);
      continue;
    }
    const key = setKeyOf(settings);
    if (!found.has(key))
      found.set(key, {
        key,
        settings,
        shape: treeLeafForm(settings.form),
        trees: [],
      });
    found.get(key).trees.push({
      model,
      ytyp,
      points,
      crown: treeCrownClass(tree.spread),
      share: settings.share,
    });
  }
  /* Сверх предела — самые малолюдные наборы: их деревья остаются без своего листопада. */
  const ranked = [...found.values()]
    .map((set, order) => ({ set, order }))
    .sort(
      (left, right) =>
        right.set.trees.length - left.set.trees.length ||
        left.order - right.order,
    );
  /* Бюджет клонов: замена штатных меток занимает по клону на группу меток, набор — по клону на класс кроны (набор штатной метки — один). */
  const setCost = (set) =>
    set.stock ? 1 : new Set(set.trees.map((tree) => tree.crown.id)).size;
  let budget =
    limit - new Set(replaced.map((entry) => stockKeyOf(entry, auto))).size;
  const chosen = [];
  const dropped = [];
  for (const item of ranked) {
    const cost = setCost(item.set);
    if (cost <= budget) {
      chosen.push(item);
      budget -= cost;
    } else dropped.push(item);
  }
  const kept = chosen
    .sort((left, right) => left.order - right.order)
    .map((item, index) => ({ ...item.set, index }));
  const skippedLimit = dropped.flatMap((item) =>
    item.set.trees.map((tree) => tree.model),
  );

  if (!kept.length && !replaced.length) return null;
  /* Только счёт (окно на каждое движение ползунка): сколько клонов занято, сколько наборов встало, чьи деревья сверх предела — без сборки правил. */
  if (countOnly)
    return { used: limit - budget, sets: kept.length, skippedLimit };

  const files = new Map();
  const clones = [];
  const entityFx = [];
  const textures = new Map();
  const sheetOf = (shape) => {
    if (shape.sheet) textures.set(shape.sheet.texture, { ...shape.sheet });
  };
  const clone = (effect, settings, shape, area) => ({
    effect,
    layers: [layerFor(settings, shape, area)],
    ...(shape.keepRange ? {} : { lod: { ...TREE_LEAVES_LOD } }),
  });
  const extend = (ytyp, extension) => {
    if (!files.has(ytyp)) files.set(ytyp, []);
    files.get(ytyp).push(extension);
  };
  for (const set of kept) {
    sheetOf(set.shape);
    if (set.stock) {
      /* Набор штатной метки: числа рождения и области — как у правила игры, расширение дерева меняет метку на свою. */
      const crown = { id: set.stock.group };
      clones.push(
        clone(setRule(set.index, crown), set.settings, set.shape, set.stock),
      );
      entityFx.push(
        treeFxRow(
          setTag(set.index, crown),
          setRule(set.index, crown),
          set.settings.when,
        ),
      );
      for (const tree of set.trees)
        extend(tree.ytyp, {
          archetype: tree.model,
          replaceFx: tree.stockEntry.fx,
          fxName: setTag(set.index, crown).toLowerCase(),
          ...(tree.probability ? { probability: tree.probability } : {}),
        });
      continue;
    }
    const classes = TREE_CROWN_CLASSES.filter((item) =>
      set.trees.some((tree) => tree.crown.id === item.id),
    );
    for (const crown of classes) {
      clones.push(
        clone(setRule(set.index, crown), set.settings, set.shape, {
          spawn: DONOR_SPAWN,
          domain: [crown.radius, null],
          densityScale: CROWN_DENSITY[crown.id] ?? 1,
        }),
      );
      entityFx.push(
        treeFxRow(
          setTag(set.index, crown),
          setRule(set.index, crown),
          set.settings.when,
        ),
      );
    }
    for (const tree of set.trees) {
      if (!files.has(tree.ytyp)) files.set(tree.ytyp, []);
      files.get(tree.ytyp).push({
        archetype: tree.model,
        points: tree.points.map(([x, y, z]) => ({
          x: round(x, 3),
          y: round(y, 3),
          z: round(z, 3),
          bone: 0,
        })),
        fxName: setTag(set.index, tree.crown).toLowerCase(),
        probability: tree.share,
      });
    }
  }
  /* Штатные метки: клон на группу чисел метки; «По виду дерева» — у пальмовой метки свой (донор — листья пальм). */
  const stockKey = (entry) => stockKeyOf(entry, auto);
  const stockRuleOf = (entry) => `${TREE_LEAVES_PREFIX}game_${stockKey(entry)}`;
  const groups = new Map(replaced.map((entry) => [stockKey(entry), entry]));
  for (const entry of groups.values()) {
    const shape = auto ? stockShape(entry) : treeLeafForm(stockSettings.form);
    sheetOf(shape);
    clones.push(clone(stockRuleOf(entry), stockSettings, shape, entry));
  }
  const replacedFx = new Set(replaced.map((entry) => entry.fx));
  const gameKeep = new Map();
  for (const item of gameTrees)
    for (const entry of item.entries) {
      gameKeep.set(entry.id, entry);
      extend(item.ytyp, {
        archetype: item.model,
        replaceFx: entry.fx,
        fxName: gameTagOf(entry).toLowerCase(),
      });
    }
  return {
    form: kept[0]?.shape.id || (auto ? TREE_LEAF_AUTO.id : stockSettings.form),
    trees:
      kept.reduce((sum, set) => sum + set.trees.length, 0) + gameTrees.length,
    sets: kept.map((set) => ({
      index: set.index,
      form: set.shape.id,
      trees: set.trees.length,
      clones: clones.filter((item) =>
        TREE_CROWN_CLASSES.some(
          (crown) => item.effect === setRule(set.index, crown),
        ),
      ).length,
    })),
    stockTags: replaced.map((entry) => entry.id),
    stockRules: Object.fromEntries(
      replaced.map((entry) => [entry.tag, stockRuleOf(entry)]),
    ),
    skippedOverride: [...unreachable],
    skippedRpCore: [...skippedCore],
    skippedLimit,
    /* Деревья со своей ступенью и метки, оставленные игре на них: в таблицу идут копии штатных строк. */
    gameTags: [...gameKeep.values()].map((entry) => ({
      id: entry.id,
      tag: gameTagOf(entry),
    })),
    stockOwn: kept
      .filter((set) => set.stock)
      .flatMap((set) => set.trees.map((tree) => tree.model)),
    stockGame: gameTrees.map((item) => item.model),
    skippedStock: [...stock]
      .filter(
        ([model, tags]) =>
          !handledStock.has(model) && !tags.some((fx) => replacedFx.has(fx)),
      )
      .map(([model]) => model),
    clones,
    cloneReset: [TREE_LEAVES_PREFIX],
    textures: [...textures.values()],
    clipSheets: [...textures.values()].map((sheet) => ({
      texture: sheet.texture,
      columns: 1,
      rows: 1,
    })),
    entityFx,
    ytyps: [...files].map(([ytyp, extensions]) => ({ ytyp, extensions })),
  };
}

/**
 * Сколько клонов листопада занято и сколько вмещает ядро (`limit`), и сколько
 * деревьев осталось без своего листопада из-за предела (`skipped`). Окно
 * показывает «занято N из M» и не даёт добавить набор сверх предела.
 * Считает без сборки правил (`countOnly`): окно зовёт это на каждое движение
 * ползунка, а полная сборка на 120 наборах — десятки миллисекунд.
 * @returns {{ used: number, limit: number, skipped: number, sets: number }}
 */
export function treeLeavesLoad(input, crowns = []) {
  const counted = compileTreeLeaves(input, { crowns, countOnly: true });
  return {
    used: counted?.used || 0,
    limit: TREE_LEAVES_MAX_CLONES,
    skipped: counted?.skippedLimit.length || 0,
    sets: counted?.sets || 0,
  };
}

/**
 * Сколько минут при «Применить» уходит на листопад: замер приёмки 27.11.2026
 * на копиях трёх ядер и настоящем помощнике — 20 наборов 32 с, 40 — 46 с,
 * 120 — 122 с, то есть ≈0,9 с на клон по трём ядрам плюс ≈14 с на остальное.
 * Ядра собирает только «Применить»: план их не трогает. Окно называет время,
 * когда клонов больше двух вызовов помощника на ядро
 * (`TREE_LEAVES_HELPER_BATCH` × 2).
 */
export const treeLeavesBuildMinutes = (clones) =>
  Math.max(1, Math.round((14 + clones * 0.9) / 60));

/** Работа словами — для строки состояния и записи установки; выключено — «». */
export function describeTreeLeaves(input) {
  const project = normalizeTreeLeaves(input);
  const own = Object.keys(project.models || {}).length;
  const groups = Object.keys(project.groups || {}).length;
  if (!project.on && !own && !groups) return "";
  const parts = [
    "листопад",
    project.form === TREE_LEAF_AUTO.id
      ? TREE_LEAF_AUTO.label.toLowerCase()
      : treeLeafForm(project.form).label.toLowerCase(),
  ];
  if (project.colourMode === "one") parts.push(project.colour);
  else if (project.colourMode === "two") parts.push("два цвета");
  if (project.speed !== 100) parts.push(`скорость ${project.speed} %`);
  if (project.density !== 100) parts.push(`густота ${project.density} %`);
  if (project.size !== 100) parts.push(`размер ${project.size} %`);
  if (project.when !== "always")
    parts.push(
      TREE_LEAF_TIMES.find(
        (item) => item.id === project.when,
      ).label.toLowerCase(),
    );
  if (groups) parts.push(`групп со своими настройками: ${groups}`);
  if (own) parts.push(`деревьев со своими настройками: ${own}`);
  return parts.join(" · ");
}
