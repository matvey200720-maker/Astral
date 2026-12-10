/*
 * Выхлоп «Настройки автомобиля»: огонь из трубы (задний огонь и хлопки) и
 * обычный дым из трубы. Договор редактора целиком — `wheel-smoke.js` (он
 * пересылает всё отсюда), а здесь поля, пределы, слои клонов и шаблоны
 * этой части (26.11.2026, владелец: «чтобы выхлопы можно было делать
 * реалистичнее, добавь всяких настроек и шаблоны»).
 *
 * КАЖДАЯ РУЧКА МЕНЯЕТ ДАННЫЕ ИГРЫ — правило `core.ypt` (клон
 * `astral_wheel_*`) или хеш имени в `vfxvehicleinfo.ymt`. Правило заднего
 * огня (`veh_backfire`, узкий и малый — того же устройства) — четыре
 * эмиттера:
 *   • пламя (`core`): цвет по жизни частицы (`ptxu_Colour:m_rgba*KFP`: в
 *     начале жизни частица у трубы, в конце — на конце языка), свечение
 *     (`m_emissiveIntensityKFP`), скорость (`m_speedScalarKFP` — длина
 *     языка), срок жизни, размер, частота;
 *   • ореол (`glow`) со СВЕТОМ на мир — `ptxu_Light`: яркость
 *     (`m_intensityKFP`) и дальность (`m_rangeKFP`); это и есть оранжевое
 *     пятно на бампере и дороге;
 *   • дым после вспышки (`smoke`): у здоровой машины на месте не рождается
 *     (`spawnRateOverTime` 0, только по пути), свой дым даёт ему частоту;
 *   • марево (`haze`) остаётся игры: кадр мастерской преломление не рисует,
 *     поэтому ручки на него нет.
 * Искры — эмиттер `veh_exhaust_sparks_cars` правила хлопков
 * `veh_exhaust_misfire`, пламя для хлопков — слой `veh_backfire`.
 * Эволюции `damage` и `banger` игра задаёт сама — не трогаются. ЧАСТОТЫ
 * хлопков и вспышек в данных игры нет (в `vfxvehicleinfo.ymt` только
 * «включено», имя и дальность): когда играть огню, решает код игры, ручки
 * частоты нет.
 *
 * СВЕТ И ПЕРЕХОД ЦВЕТА — КАДРАМИ ДОНОРА. Помощник клонов умеет заменять
 * кадры свойства (`tune.keyframes`), поэтому свой свет и «цвет у трубы → на
 * конце» не требуют ничего нового от него: кадры берутся из выписки правил
 * КОНКРЕТНОГО ядра игрока (`exportRules` установщика, база кадра окна) и
 * умножаются или перекрашиваются. Без выписки клон их не несёт —
 * `compileExhaust` говорит это полем `needsDonors`.
 */

import {
  WHEEL_SMOKE_COLOUR_MODES,
  alphaTune,
  bounded,
  colourTune,
  flag,
  hexColour,
  lifted,
  pick,
  rgbFloat,
  round,
  shapeTune,
} from "./wheel-smoke-tune.js";

/* ------------------------------ что играет у трубы ----------------------------- */

/** «Задний огонь» и «Хлопки» включают порознь. */
export const WHEEL_SMOKE_EXHAUST_GROUPS = Object.freeze([
  Object.freeze({
    id: "backfire",
    field: "exhaustBackfire",
    label: "Задний огонь",
    note: "вспышка из трубы при сбросе газа и переключении передач",
  }),
  Object.freeze({
    id: "misfire",
    field: "exhaustMisfire",
    label: "Хлопки",
    note: "искры и дымок из глушителя",
  }),
]);

/*
 * Правила огня у выхлопной трубы: `stock` — штатное, `clone` — своё,
 * `flame` — пламя с ореолом, `veil` — дым и марево; `core`, `glow`, `smoke`,
 * `haze` — те же эмиттеры по одному.
 */
export const WHEEL_SMOKE_EXHAUST = Object.freeze([
  Object.freeze({
    id: "backfire",
    group: "backfire",
    stock: "veh_backfire",
    clone: "astral_wheel_backfire",
    core: "veh_exhaust_backfire",
    glow: "veh_backfire_glow",
    smoke: "veh_exhaust_backfire_smoke2",
    haze: "veh_exhaust_haze",
    flame: Object.freeze(["veh_exhaust_backfire", "veh_backfire_glow"]),
    veil: Object.freeze(["veh_exhaust_backfire_smoke2", "veh_exhaust_haze"]),
  }),
  Object.freeze({
    id: "backfire-narrow",
    group: "backfire",
    stock: "veh_backfire_narrow",
    clone: "astral_wheel_backfire_narrow",
    core: "veh_backfire_narrow",
    glow: "veh_backfire_glow",
    smoke: "veh_backfire_narrow_smoke2",
    haze: "veh_exhaust_haze",
    flame: Object.freeze(["veh_backfire_narrow", "veh_backfire_glow"]),
    veil: Object.freeze(["veh_backfire_narrow_smoke2", "veh_exhaust_haze"]),
  }),
  Object.freeze({
    id: "backfire-small",
    group: "backfire",
    stock: "veh_sm_car_small_backfire",
    clone: "astral_wheel_backfire_small",
    core: "veh_sm_car_small_backfire",
    glow: "veh_sm_car_small_backfire_glow",
    smoke: "veh_sm_car_small_backfire_smoke2",
    haze: "veh_sm_car_small_backfire_haze",
    flame: Object.freeze([
      "veh_sm_car_small_backfire",
      "veh_sm_car_small_backfire_glow",
    ]),
    veil: Object.freeze([
      "veh_sm_car_small_backfire_smoke2",
      "veh_sm_car_small_backfire_haze",
    ]),
  }),
  Object.freeze({
    id: "misfire",
    group: "misfire",
    stock: "veh_exhaust_misfire",
    clone: "astral_wheel_misfire",
    flame: Object.freeze(["veh_exhaust_sparks_cars"]),
    veil: Object.freeze(["veh_exhaust_misfire"]),
  }),
]);

/** Искры выхлопа — эмиттер правила хлопков. */
export const WHEEL_SMOKE_EXHAUST_SPARKS = Object.freeze({
  donor: "veh_exhaust_misfire",
  particle: "veh_exhaust_sparks_cars",
});
/* Пламя «хлопков с пламенем» — от заднего огня. */
const POP_FLAME = WHEEL_SMOKE_EXHAUST[0];

/*
 * Обычный дым из трубы: правило класса машины (`exhaustPtFxName`). У легковой
 * — дым и марево (`haze`), у грузовиков — только дым. Лодки, самолёты и
 * вертолёты не трогаются: это не «настройка автомобиля».
 */
export const WHEEL_SMOKE_TAIL = Object.freeze([
  Object.freeze({
    id: "car",
    stock: "veh_exhaust_car",
    clone: "astral_wheel_tail_car",
    smoke: "veh_exhaust_car",
    haze: "veh_exhaust_heathaze_car",
  }),
  Object.freeze({
    id: "truck",
    stock: "veh_exhaust_truck",
    clone: "astral_wheel_tail_truck",
    smoke: "veh_exhaust_truck",
    haze: "",
  }),
  Object.freeze({
    id: "rig",
    stock: "veh_exhaust_truck_rig",
    clone: "astral_wheel_tail_rig",
    smoke: "veh_exhaust_truck_rig",
    haze: "",
  }),
]);

/** Доноры выхлопа, которые читает окно для кадра и установщик для клонов. */
export const WHEEL_SMOKE_EXHAUST_DONORS = Object.freeze([
  ...WHEEL_SMOKE_EXHAUST.map((effect) => effect.stock),
  ...WHEEL_SMOKE_TAIL.map((entry) => entry.stock),
]);
/** Правила, чьи кадры нужны для света и перехода цвета (`needsDonors`). */
export const WHEEL_SMOKE_LIGHT_DONORS = Object.freeze(
  WHEEL_SMOKE_EXHAUST.filter((effect) => effect.core).map(
    (effect) => effect.stock,
  ),
);

/* --------------------------------- поля работы -------------------------------- */

/*
 * Цвет огня: к общим режимам — «у трубы и на конце»: частица у трубы одного
 * цвета, на конце языка — другого (кадры цвета пламени по жизни частицы).
 */
export const WHEEL_SMOKE_FLAME_MODES = Object.freeze([
  ...WHEEL_SMOKE_COLOUR_MODES,
  Object.freeze({
    id: "gradient",
    label: "У трубы и на конце",
    note: "у трубы один цвет, на конце языка — другой",
  }),
]);

/** Дым после вспышки и дым хлопков. */
export const WHEEL_SMOKE_FLAME_SMOKE_MODES = Object.freeze([
  Object.freeze({ id: "game", label: "Как в игре" }),
  Object.freeze({ id: "own", label: "Свой дым" }),
  Object.freeze({ id: "off", label: "Без дыма" }),
]);

/** Цвет обычного дыма из трубы. */
export const WHEEL_SMOKE_TAIL_COLOUR_MODES = Object.freeze([
  Object.freeze({ id: "game", label: "Как в игре" }),
  Object.freeze({ id: "one", label: "Свой цвет" }),
]);

/** Пределы ползунков выхлопа (дополняют `WHEEL_SMOKE_LIMITS`). */
export const WHEEL_SMOKE_EXHAUST_LIMITS = Object.freeze({
  exhaustOpacity: Object.freeze({
    min: 10,
    max: 300,
    step: 5,
    unit: "%",
    label: "Яркость",
  }),
  exhaustEmissive: Object.freeze({
    min: 25,
    max: 400,
    step: 5,
    unit: "%",
    label: "Свечение пламени",
  }),
  exhaustSize: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Размер",
  }),
  exhaustReach: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Длина языка",
  }),
  exhaustLength: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Сколько горит",
  }),
  exhaustDensity: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Густота пламени",
  }),
  exhaustLight: Object.freeze({
    min: 0,
    max: 400,
    step: 5,
    unit: "%",
    label: "Сила света",
  }),
  exhaustLightRange: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Дальность света",
  }),
  exhaustSparks: Object.freeze({
    min: 0,
    max: 400,
    step: 5,
    unit: "%",
    label: "Искры",
  }),
  exhaustSmokeAmount: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Густота дыма",
  }),
  tailOpacity: Object.freeze({
    min: 10,
    max: 200,
    step: 5,
    unit: "%",
    label: "Заметность",
  }),
  tailDensity: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Густота",
  }),
  tailSize: Object.freeze({
    min: 25,
    max: 300,
    step: 5,
    unit: "%",
    label: "Размер",
  }),
});

/* По умолчанию огонь и дым — как в игре. Цвет «Свой» по умолчанию синий —
   самая частая просьба, второй — фиолетовый. */
export const WHEEL_SMOKE_EXHAUST_FIELDS = Object.freeze({
  exhaustColourMode: "game",
  exhaustColour: "#2f7bff",
  exhaustColour2: "#9b5cff",
  exhaustOpacity: 100,
  exhaustEmissive: 100,
  exhaustSize: 100,
  exhaustReach: 100,
  exhaustLength: 100,
  exhaustDensity: 100,
  exhaustLight: 100,
  exhaustLightRange: 100,
  exhaustSparks: 0,
  exhaustSmoke: "game",
  exhaustSmokeColour: "#8a8a8a",
  exhaustSmokeAmount: 100,
  /* Пламя вообще: выключенное — «без огня» (а не огонь игры). */
  exhaustFlame: true,
  exhaustPopFlame: false,
  exhaustBackfire: true,
  exhaustMisfire: true,
});

/* Обычный дым из трубы: свои поля `tail*`, чтобы «как в игре» и шаблоны огня его не трогали. */
export const WHEEL_SMOKE_TAIL_FIELDS = Object.freeze({
  tailOff: false,
  tailColourMode: "game",
  tailColour: "#c9ccd1",
  tailOpacity: 100,
  tailDensity: 100,
  tailSize: 100,
});

const FLAME_MODE_IDS = new Set(WHEEL_SMOKE_FLAME_MODES.map((item) => item.id));
const SMOKE_MODE_IDS = new Set(
  WHEEL_SMOKE_FLAME_SMOKE_MODES.map((item) => item.id),
);
const TAIL_MODE_IDS = new Set(
  WHEEL_SMOKE_TAIL_COLOUR_MODES.map((item) => item.id),
);

/** Поля выхлопа работы в границах договора. */
export function normalizeWheelSmokeExhaust(source) {
  const base = WHEEL_SMOKE_EXHAUST_FIELDS;
  const tail = WHEEL_SMOKE_TAIL_FIELDS;
  const number = (field, from = base) =>
    bounded(source[field], WHEEL_SMOKE_EXHAUST_LIMITS[field], from[field]);
  return {
    exhaustColourMode: pick(
      source.exhaustColourMode,
      FLAME_MODE_IDS,
      base.exhaustColourMode,
    ),
    exhaustColour: hexColour(source.exhaustColour, base.exhaustColour),
    exhaustColour2: hexColour(source.exhaustColour2, base.exhaustColour2),
    exhaustOpacity: number("exhaustOpacity"),
    exhaustEmissive: number("exhaustEmissive"),
    exhaustSize: number("exhaustSize"),
    exhaustReach: number("exhaustReach"),
    exhaustLength: number("exhaustLength"),
    exhaustDensity: number("exhaustDensity"),
    exhaustLight: number("exhaustLight"),
    exhaustLightRange: number("exhaustLightRange"),
    exhaustSparks: number("exhaustSparks"),
    exhaustSmoke: pick(source.exhaustSmoke, SMOKE_MODE_IDS, base.exhaustSmoke),
    exhaustSmokeColour: hexColour(
      source.exhaustSmokeColour,
      base.exhaustSmokeColour,
    ),
    exhaustSmokeAmount: number("exhaustSmokeAmount"),
    exhaustFlame: flag(source.exhaustFlame, base.exhaustFlame),
    exhaustPopFlame: flag(source.exhaustPopFlame, base.exhaustPopFlame),
    exhaustBackfire: flag(source.exhaustBackfire, base.exhaustBackfire),
    exhaustMisfire: flag(source.exhaustMisfire, base.exhaustMisfire),
    tailOff: flag(source.tailOff, tail.tailOff),
    tailColourMode: pick(
      source.tailColourMode,
      TAIL_MODE_IDS,
      tail.tailColourMode,
    ),
    tailColour: hexColour(source.tailColour, tail.tailColour),
    tailOpacity: number("tailOpacity", tail),
    tailDensity: number("tailDensity", tail),
    tailSize: number("tailSize", tail),
  };
}

/** «Задний огонь» и «Хлопки» выключены оба: игре нечего заменять, у труб горит её собственный огонь. */
export const wheelSmokeFlameIsIdle = (project) =>
  !project.exhaustBackfire && !project.exhaustMisfire;

/**
 * Какие ручки огня что-то меняют при нынешних выключателях «Где горит».
 * Цвет, яркость, свечение, размер, «Сколько горит», густота и дым — у обоих
 * видов огня (`backfireLayers`, `misfireLayers`). «Длина языка» и свет на
 * кузов и дорогу — слой пламени заднего огня: хлопки берут его только с
 * «Хлопками с пламенем» (`flameTune`). Искры — эмиттер слоя заднего огня.
 */
export function wheelSmokeFlameLive(project) {
  const pop =
    project.exhaustMisfire && project.exhaustFlame && project.exhaustPopFlame;
  return {
    fire: !wheelSmokeFlameIsIdle(project),
    flame: Boolean(project.exhaustBackfire || pop),
    sparks: Boolean(project.exhaustBackfire),
  };
}

/** Поля огня выхлопа на умолчаниях (выключатели «Где горит» тут ни при чём). */
export const wheelSmokeFlameFieldsAreDefault = (project) =>
  project.exhaustColourMode === "game" &&
  project.exhaustFlame &&
  !project.exhaustPopFlame &&
  project.exhaustSmoke === "game" &&
  project.exhaustSparks === 0 &&
  [
    "exhaustOpacity",
    "exhaustEmissive",
    "exhaustSize",
    "exhaustReach",
    "exhaustLength",
    "exhaustDensity",
    "exhaustLight",
    "exhaustLightRange",
  ].every((field) => project[field] === 100);

/** Огонь выхлопа как в игре: поля на умолчаниях или заменять нечего (оба вида огня выключены). */
export const wheelSmokeFlameFieldsAreStock = (project) =>
  wheelSmokeFlameIsIdle(project) || wheelSmokeFlameFieldsAreDefault(project);

/** Обычный дым из трубы как в игре. */
export const wheelSmokeTailFieldsAreStock = (project) =>
  !project.tailOff &&
  project.tailColourMode === "game" &&
  project.tailOpacity === 100 &&
  project.tailDensity === 100 &&
  project.tailSize === 100;

/* --------------------------------- слои клонов -------------------------------- */

/* Свет пламени тусклее листа донора: цвет поднимается множителем. */
const FLAME_LIFT = 1.15;
/* Дым после вспышки у игры серый (0,28) — свой цвет поднимается к полному. */
const SMOKE_LIFT = 3.5;
const MISFIRE_SMOKE_LIFT = 3.2;
/* Дым игры из трубы — сизый (0,43). */
const TAIL_LIFT = 2.3;
/* Клубов дыма после вспышки в секунду времени эмиттера при 100 % (у «рыдвана» игры — 317). */
const SMOKE_PUFFS = 14;
/* Искр в секунду при 100 % (у хлопков игры — 8,8: за вспышку вылетели бы две). */
const SPARK_RATE = 40;
/* Искры по пути (у хлопков игры — 12 на метр): столько же — на верхнем краю ползунка, 400 %. */
const SPARK_PATH_SHARE = 0.25;
/* Рождение по времени и по пройденному пути — два свойства эмиттера. */
const SPAWN_OVER_TIME = "ptxEmitterRule:m_spawnRateOverTimeKFP";
const SPAWN_OVER_DISTANCE = "ptxEmitterRule:m_spawnRateOverDistKFP";
/* Где на жизни пламени кончается цвет «у трубы» и начинается цвет конца. */
const GRADIENT_FROM = 0.16;
const GRADIENT_TO = 0.62;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smoothstep = (from, to, value) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/* Поля огня в виде, который читают `colourTune` и `shapeTune`. Переход
   «у трубы → на конце» ложится своими кадрами пламени, а всё остальное
   (ореол, свет, дальние кадры «рыдвана») красится цветом конца. */
const flamePaint = (project) => ({
  colourMode:
    project.exhaustColourMode === "gradient"
      ? "one"
      : project.exhaustColourMode,
  colour:
    project.exhaustColourMode === "gradient"
      ? project.exhaustColour2
      : project.exhaustColour,
  colour2: project.exhaustColour2,
  size: project.exhaustSize,
  length: project.exhaustLength,
  density: project.exhaustDensity,
});

const behaviourOf = (donors, particle, type) =>
  donors?.particles?.[particle]?.AllBehaviours?.find(
    (item) => item?.Type === type,
  ) || null;

/* Свойство поведения донора с кадрами; нет — отказ словами: ядро другой сборки. */
function donorProperty(donors, particle, type, key) {
  const property = behaviourOf(donors, particle, type)?.[key];
  if (!property?.Keyframes?.length || !property.Name)
    throw new Error(
      `В ядре игры у частицы ${particle} нет кадров ${key} — настройку огня выхлопа на этой сборке игры не поставить.`,
    );
  return property;
}

/* Кадры цвета пламени: «у трубы» → «на конце» по жизни частицы, яркость и прозрачность — донора. */
function gradientKeyframes(project, effect, donors, alphaScale) {
  const from = rgbFloat(project.exhaustColour);
  const to = rgbFloat(project.exhaustColour2);
  return ["RGBAMinKFP", "RGBAMaxKFP"].map((key) => {
    const property = donorProperty(donors, effect.core, "Colour", key);
    return {
      scope: "particle",
      particle: effect.core,
      prop: property.Name,
      values: property.Keyframes.map(([time, red, green, blue, alpha]) => {
        const mix = smoothstep(GRADIENT_FROM, GRADIENT_TO, time);
        const brightness = Math.max(red, green, blue) * FLAME_LIFT;
        return [
          time,
          ...from.map((value, channel) =>
            round(
              clamp((value + (to[channel] - value) * mix) * brightness, 0, 1),
              4,
            ),
          ),
          round(clamp(alpha * alphaScale, 0, 1), 4),
        ];
      }),
    };
  });
}

/* Кадры света ореола (`ptxu_Light`): яркость и дальность, «от» и «до» (X и Y) — множителем. */
function lightKeyframes(project, effect, donors) {
  const patches = [];
  for (const [field, key] of [
    ["exhaustLight", "IntensityKFP"],
    ["exhaustLightRange", "RangeKFP"],
  ]) {
    if (project[field] === 100) continue;
    const factor = project[field] / 100;
    const property = donorProperty(donors, effect.glow, "Light", key);
    patches.push({
      scope: "particle",
      particle: effect.glow,
      prop: property.Name,
      values: property.Keyframes.map(([time, from, to, third, fourth]) => [
        time,
        round(from * factor, 4),
        round(to * factor, 4),
        third,
        fourth,
      ]),
    });
  }
  return patches;
}

/*
 * Свет ореола множителем и в эволюциях события: у «рыдвана» малой машины
 * (`banger`) свой кадр яркости (штатный базовый свет 37,87 → 15), и без
 * множителя «Сила света 0» гасила бы только базовые кадры, а отсвет у старой
 * машины остался бы. Свойство берётся по имени из выписки донора.
 */
function lightScales(project, effect, donors) {
  const scales = [];
  for (const [field, key] of [
    ["exhaustLight", "IntensityKFP"],
    ["exhaustLightRange", "RangeKFP"],
  ]) {
    if (project[field] === 100) continue;
    const property = donorProperty(donors, effect.glow, "Light", key);
    scales.push({ prop: property.Name, factor: round(project[field] / 100) });
  }
  return scales;
}

/* Свой свет или переход цвета: кадры донора нужны только им. */
const needsDonorFrames = (project) =>
  project.exhaustColourMode === "gradient" ||
  project.exhaustLight !== 100 ||
  project.exhaustLightRange !== 100;

/* Настройка пламени и ореола. Без выписки донора свои кадры не заказываются (`needsDonors`). */
function flameTune(project, effect, donors) {
  const alphaScale = clamp(project.exhaustOpacity / 100, 0.05, 4);
  const paint = flamePaint(project);
  const tune = { ...colourTune(paint, FLAME_LIFT), ...alphaTune(alphaScale) };
  const shape = shapeTune(paint);
  const scales = [...(shape.scales || [])];
  if (project.exhaustReach !== 100)
    scales.push({
      prop: "ptxEmitterRule:m_speedScalarKFP",
      factor: round(project.exhaustReach / 100),
    });
  if (shape.spawnScale !== undefined) tune.spawnScale = shape.spawnScale;
  if (scales.length) tune.scales = scales;
  if (project.exhaustEmissive !== 100)
    tune.emissiveScale = round(clamp(project.exhaustEmissive / 100, 0.05, 8));
  if (donors && needsDonorFrames(project)) {
    const keyframes = [
      ...(project.exhaustColourMode === "gradient"
        ? gradientKeyframes(project, effect, donors, alphaScale)
        : []),
      ...lightKeyframes(project, effect, donors),
    ];
    if (keyframes.length) tune.keyframes = keyframes;
    const light = lightScales(project, effect, donors);
    if (light.length) tune.scales = [...(tune.scales || []), ...light];
  }
  return tune;
}

/* Частота эмиттера кадрами: у дыма после вспышки она на месте ноль, у искр — две за вспышку. */
const spawnKeyframes = (particle, rate, spread = 1) => ({
  scope: "emitter",
  particle,
  prop: SPAWN_OVER_TIME,
  values: [[0, round(rate, 2), round(rate * spread, 2), 0, 0]],
});

/*
 * Ползунок частоты множителем — по всем источникам рождения: по времени (в
 * том числе эволюции донора: «рыдван» `banger` рождает дым своими кадрами,
 * а кадры выше он бы перекрыл) и по пути (`path` — своя доля пути).
 */
const spawnScales = (time, path = time) =>
  [
    [SPAWN_OVER_TIME, time],
    [SPAWN_OVER_DISTANCE, path],
  ]
    .filter(([, factor]) => factor !== 1)
    .map(([prop, factor]) => ({ prop, factor: round(factor) }));

/* Искры вместе с задним огнём: эмиттер искр правила хлопков своим слоем. */
function sparksLayer(project) {
  const amount = project.exhaustSparks / 100;
  const scales = spawnScales(amount, amount * SPARK_PATH_SHARE);
  return {
    donorEffect: WHEEL_SMOKE_EXHAUST_SPARKS.donor,
    keepParticles: [WHEEL_SMOKE_EXHAUST_SPARKS.particle],
    tune: {
      ...colourTune(flamePaint(project), FLAME_LIFT),
      ...alphaTune(project.exhaustOpacity / 100),
      keyframes: [
        spawnKeyframes(WHEEL_SMOKE_EXHAUST_SPARKS.particle, SPARK_RATE, 1.4),
      ],
      ...(scales.length ? { scales } : {}),
    },
  };
}

/* Свой дым после вспышки: цвет, своя частота на месте и «Густота дыма» по всем источникам. */
function ownSmokeLayer(project, effect) {
  const scales = spawnScales(project.exhaustSmokeAmount / 100);
  return {
    donorEffect: effect.stock,
    keepParticles: [effect.smoke],
    tune: {
      colour: lifted(project.exhaustSmokeColour, SMOKE_LIFT),
      keyframes: [spawnKeyframes(effect.smoke, SMOKE_PUFFS)],
      ...(scales.length ? { scales } : {}),
    },
  };
}

function backfireLayers(project, effect, donors) {
  /*
   * Дымка и марево — как в игре и ПЕРВЫМ слоем: у правила не больше пяти
   * эволюций, а у слоёв донора они одни и те же (`damage`, `banger`), и
   * первый слой задаёт клону длительность и отсечение.
   */
  const veil =
    project.exhaustSmoke === "game"
      ? [effect.smoke, effect.haze]
      : [effect.haze];
  const layers = [{ donorEffect: effect.stock, keepParticles: veil }];
  if (project.exhaustSmoke === "own")
    layers.push(ownSmokeLayer(project, effect));
  if (project.exhaustFlame)
    layers.push({
      donorEffect: effect.stock,
      keepParticles: [...effect.flame],
      tune: flameTune(project, effect, donors),
    });
  if (project.exhaustSparks > 0) layers.push(sparksLayer(project));
  return layers;
}

function misfireLayers(project, effect, donors) {
  const layers = [];
  if (project.exhaustSmoke === "game")
    layers.push({ donorEffect: effect.stock, keepParticles: [...effect.veil] });
  else if (project.exhaustSmoke === "own") {
    const scales = spawnScales(project.exhaustSmokeAmount / 100);
    layers.push({
      donorEffect: effect.stock,
      keepParticles: [...effect.veil],
      tune: {
        colour: lifted(project.exhaustSmokeColour, MISFIRE_SMOKE_LIFT),
        ...(scales.length ? { scales } : {}),
      },
    });
  }
  /* Искры хлопков — цвет и форма пламени; «без огня» их снимает. */
  if (project.exhaustFlame) {
    const paint = flamePaint(project);
    layers.push({
      donorEffect: effect.stock,
      keepParticles: [...effect.flame],
      tune: {
        ...colourTune(paint, FLAME_LIFT),
        ...alphaTune(project.exhaustOpacity / 100),
        ...shapeTune(paint),
        ...(project.exhaustEmissive !== 100
          ? {
              emissiveScale: round(
                clamp(project.exhaustEmissive / 100, 0.05, 8),
              ),
            }
          : {}),
      },
    });
  }
  /* «Без дыма» и «без огня» разом: пустого правила не бывает — дым хлопков почти невидимым. */
  if (!layers.length)
    layers.push({
      donorEffect: effect.stock,
      keepParticles: [...effect.veil],
      tune: { alphaScale: 0.05 },
    });
  /* Хлопки с пламенем — слой заднего огня следом: клон хлопков остаётся зацикленным, и пламя бьёт на каждом круге. */
  if (project.exhaustPopFlame && project.exhaustFlame)
    layers.push({
      donorEffect: POP_FLAME.stock,
      keepParticles: [...POP_FLAME.flame],
      tune: flameTune(project, POP_FLAME, donors),
    });
  return layers;
}

/** Слои клона одного правила огня выхлопа. */
export function wheelSmokeExhaustLayerList(project, effect, donors = null) {
  return effect.group === "misfire"
    ? misfireLayers(project, effect, donors)
    : backfireLayers(project, effect, donors);
}

/* Дым из трубы одного вида машины. «Без дыма»: у легковой остаётся марево, у грузовика — дым в точку. */
function tailLayers(project, entry) {
  const layers = [];
  if (entry.haze)
    layers.push({ donorEffect: entry.stock, keepParticles: [entry.haze] });
  if (project.tailOff) {
    if (!entry.haze)
      layers.push({
        donorEffect: entry.stock,
        keepParticles: [entry.smoke],
        tune: { alphaScale: 0.05, zoomScale: 0.05 },
      });
    return layers;
  }
  const paint = {
    colourMode: project.tailColourMode,
    colour: project.tailColour,
  };
  layers.push({
    donorEffect: entry.stock,
    keepParticles: [entry.smoke],
    tune: {
      ...colourTune(paint, TAIL_LIFT),
      ...alphaTune(project.tailOpacity / 100),
      ...shapeTune({
        size: project.tailSize,
        density: project.tailDensity,
        length: 100,
      }),
    },
  });
  return layers;
}

export const wheelSmokeTailLayerList = tailLayers;

/**
 * Выхлоп работы: клоны огня и дыма из трубы и что должно стоять в полях
 * классов машин. `donors` — выписка правил ядра игрока (`{ particles }`);
 * `needsDonors` — работе нужны кадры донора (свой свет, переход цвета).
 * `project` — уже в границах договора.
 */
export function compileWheelSmokeExhaust(project, { donors = null } = {}) {
  const flameStock = wheelSmokeFlameFieldsAreStock(project);
  const tailStock = wheelSmokeTailFieldsAreStock(project);
  const clones = [];
  const effects = [];
  let flameUsed = false;
  let emissive = false;
  let lightScaled = false;
  for (const effect of WHEEL_SMOKE_EXHAUST) {
    const group = WHEEL_SMOKE_EXHAUST_GROUPS.find(
      (item) => item.id === effect.group,
    );
    const on = !flameStock && project[group.field];
    effects.push({
      stock: effect.stock,
      clone: effect.clone,
      value: on ? effect.clone : effect.stock,
      part: "fire",
    });
    if (!on) continue;
    clones.push({
      effect: effect.clone,
      layers: wheelSmokeExhaustLayerList(project, effect, donors),
    });
    /* Слой пламени с ореолом — с задним огнём, а у хлопков только при «Хлопках с пламенем» (`misfireLayers`). */
    const haloInOrder =
      project.exhaustFlame &&
      (effect.group === "backfire" || project.exhaustPopFlame);
    if (haloInOrder) flameUsed = true;
    if (project.exhaustFlame && project.exhaustEmissive !== 100)
      emissive = true;
    /* Свет ореола множится только в заказе, где ореол есть: иначе возможность помощника требовать нечего (хлопки без пламени, «Сила света» не нужна старому помощнику). */
    if (
      haloInOrder &&
      (project.exhaustLight !== 100 || project.exhaustLightRange !== 100)
    )
      lightScaled = true;
  }
  for (const entry of WHEEL_SMOKE_TAIL) {
    const on = !tailStock;
    effects.push({
      stock: entry.stock,
      clone: entry.clone,
      value: on ? entry.clone : entry.stock,
      part: "tail",
    });
    if (on)
      clones.push({ effect: entry.clone, layers: tailLayers(project, entry) });
  }
  return {
    clones,
    effects,
    flameStock,
    tailStock,
    needsDonors: flameUsed && needsDonorFrames(project),
    helperFeatures: [
      ...(emissive ? ["effect-clone-emissive"] : []),
      ...(lightScaled ? ["effect-clone-light-scale"] : []),
    ],
  };
}

/* ------------------------------- слова и шаблоны ------------------------------ */

/** Огонь и дым выхлопа словами — для строки состояния и записи установки. */
export function describeWheelSmokeExhaust(project) {
  const parts = [];
  if (!wheelSmokeFlameFieldsAreStock(project)) {
    if (!project.exhaustFlame) parts.push("выхлоп без огня");
    else {
      parts.push("огонь выхлопа");
      if (project.exhaustColourMode === "two") parts.push("два цвета");
      else if (project.exhaustColourMode === "rainbow") parts.push("радуга");
      else if (project.exhaustColourMode === "one")
        parts.push(project.exhaustColour);
      else if (project.exhaustColourMode === "gradient")
        parts.push(`${project.exhaustColour} → ${project.exhaustColour2}`);
      if (project.exhaustSize !== 100)
        parts.push(`размер ${project.exhaustSize} %`);
      const live = wheelSmokeFlameLive(project);
      if (project.exhaustLight !== 100 && live.flame)
        parts.push(`свет ${project.exhaustLight} %`);
      if (project.exhaustSparks > 0 && live.sparks) parts.push("искры");
      if (project.exhaustPopFlame) parts.push("хлопки с пламенем");
    }
    if (project.exhaustSmoke === "own") parts.push("свой дым после вспышки");
    else if (project.exhaustSmoke === "off")
      parts.push("без дыма после вспышки");
  }
  if (!wheelSmokeTailFieldsAreStock(project)) {
    parts.push(project.tailOff ? "без дыма из трубы" : "дым из трубы");
    if (!project.tailOff && project.tailColourMode === "one")
      parts.push(project.tailColour);
  }
  return parts;
}

const preset = (id, name, project) =>
  Object.freeze({ id, name, project: Object.freeze(project) });
const gradient = (exhaustColour, exhaustColour2) => ({
  exhaustColourMode: "gradient",
  exhaustColour,
  exhaustColour2,
});
const solid = (exhaustColour) => ({ exhaustColourMode: "one", exhaustColour });

/*
 * Готовые огни выхлопа на полке инструмента «Огонь выхлопа»: правят только
 * поля огня (`exhaust*`), дым колёс и дым из трубы не трогают.
 * «Реалистичный» — по образцу владельца: жёлто-белое у трубы, оранжевое на
 * конце, яркое свечение и оранжевый отсвет на бампере и дороге.
 */
export const WHEEL_SMOKE_EXHAUST_PRESETS = Object.freeze([
  preset("game", "Как в игре", {}),
  preset("realistic", "Реалистичный", {
    ...gradient("#fff0b0", "#ff5a0a"),
    exhaustOpacity: 140,
    exhaustEmissive: 150,
    exhaustSize: 130,
    exhaustReach: 140,
    exhaustDensity: 150,
    exhaustLight: 220,
    exhaustLightRange: 170,
  }),
  preset("antilag", "Анти-лаг", {
    ...gradient("#fff6d0", "#ff4a00"),
    exhaustOpacity: 160,
    exhaustEmissive: 200,
    exhaustSize: 145,
    exhaustReach: 160,
    exhaustDensity: 180,
    exhaustLength: 80,
    exhaustLight: 280,
    exhaustLightRange: 180,
    exhaustSparks: 250,
    exhaustPopFlame: true,
  }),
  preset("short", "Короткие хлопки", {
    exhaustSize: 90,
    exhaustReach: 65,
    exhaustLength: 55,
    exhaustLight: 150,
    exhaustSparks: 150,
  }),
  preset("blue", "Синее пламя", {
    ...gradient("#d8ecff", "#1e5bff"),
    exhaustOpacity: 130,
    exhaustEmissive: 160,
    exhaustReach: 125,
    exhaustDensity: 130,
    exhaustLight: 180,
    exhaustLightRange: 150,
  }),
  preset("violet", "Фиолетовый газ", {
    ...gradient("#f0dcff", "#7a1fff"),
    exhaustOpacity: 135,
    exhaustEmissive: 150,
    exhaustSize: 125,
    exhaustSmoke: "own",
    exhaustSmokeColour: "#8f66d9",
    exhaustSmokeAmount: 120,
    exhaustLight: 170,
  }),
  preset("toxic", "Ядовитый зелёный", {
    ...solid("#3dff5a"),
    exhaustOpacity: 130,
    exhaustEmissive: 140,
    exhaustLight: 160,
  }),
  preset("rainbow", "Радужный огонь", {
    exhaustColourMode: "rainbow",
    exhaustColour: "#ff3b3b",
    exhaustSize: 120,
    exhaustLight: 140,
  }),
  preset("big", "Большое пламя", {
    exhaustSize: 175,
    exhaustReach: 160,
    exhaustLength: 150,
    exhaustOpacity: 135,
    exhaustDensity: 140,
    exhaustLight: 220,
    exhaustLightRange: 180,
  }),
  preset("none", "Без огня", { exhaustFlame: false }),
]);
