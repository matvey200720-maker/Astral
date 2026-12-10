/*
 * Вылет при выстреле (владелец, 27.11.2026): «когда ты зажимаешь, чтобы что-то
 * в небо вылетало — пузырики, всякие такие эффектики».
 *
 * Это второй, независимый слой рядом со вспышкой ствола. В игре он — не новое
 * поле файла оружия, а дополнительные слои того же клона вспышки
 * (`astral_muzzle_…`, `muzzle.js`): слой вылета строится из частиц штатных
 * правил ядра, как слои попаданий (`impact.js`), и ложится в одно правило с
 * вспышкой. Игра запускает `<FlashFx>` на каждый выстрел, поэтому вылет есть на
 * каждый выстрел, а зажатый спуск даёт поток.
 *
 * Каждая настройка — поле правила частиц клона (файл — core.ypt, правило — клон
 * вспышки ствола):
 *   • сколько за выстрел   — `ptxEmitterRule:m_spawnRateOverTimeKFP`;
 *   • живёт, секунд        — `ptxEmitterRule:m_particleLifeKFP`;
 *   • размер               — `ptxu_Size:m_whdMinKFP`/`MaxKFP` (значки) и
 *                            `zoomScale` слоя (готовые правила);
 *   • скорость             — `ptxEmitterRule:m_speedScalarKFP`;
 *   • разлёт               — `ptxTargetDomain:m_sizeOuterKFP`/`InnerKFP`;
 *   • куда                 — `ptxTargetDomain:m_positionKFP` (вектор цели);
 *   • цвет                 — `ptxu_Colour:m_rgbaMinKFP`/`MaxKFP`.
 *
 * Настройки вспышки (цвет, форма, размер, свет) остаются как есть: вылет — свой
 * слой, а не поле вспышки.
 */

import { STUDIO_TRACER_WEAPON_IDS } from "@modovik/tracer-contract";
import { normalizeColour, parseColour } from "./shapes.js";
import {
  CUSTOM_TEXTURE_LAYOUT,
  DEFAULT_IMPACT_MOTION,
  DEFAULT_SECOND_COLOUR,
  defaultImpactLayer,
  findImpactTemplate,
  impactLayerRecipe,
  rainbowKeyframes,
} from "./impact.js";
import { findImpactPictureShape } from "./pictures.js";
import {
  impactRuleDigest,
  missingTuneTargets,
  ruleEventParticles,
  sampleFrames,
} from "./rules.js";

const weaponIds = new Set(STUDIO_TRACER_WEAPON_IDS);

/*
 * Пределы ползунков. Число за выстрел — штуки (не множитель): у донорских
 * правил число частиц за выброс — десятки (искры `bang_carmetal_sparks` 60–90,
 * бумага 12–17), и множителем до одной-двух штук на выстрел не добраться.
 */
export const MUZZLE_BURST_LIMITS = Object.freeze({
  count: Object.freeze({ min: 1, max: 6 }),
  size: Object.freeze({ min: 0.25, max: 3 }),
  speed: Object.freeze({ min: 0.25, max: 3 }),
  life: Object.freeze({ min: 0.4, max: 3 }),
  spread: Object.freeze({ min: 0.25, max: 3 }),
});

/*
 * Потолок живых частиц вылета на один ствол: темп стрельбы × число за выстрел ×
 * эмиттеров × время жизни. Самый частый ствол таблицы студии — Mini SMG,
 * 652 выстрела в минуту (10,9 в секунду): три штуки на выстрел при жизни
 * 1,5 с — 49 живых частиц, шесть при трёх секундах — 196. Предел 240 оставляет
 * запас над последним и держит поток скорострельного ствола в пределах того,
 * что игра уже рисует у штатной вспышки с дымом. Число — предварительное до
 * замера в Electron и в игре (отчёт этапа 4).
 */
export const MUZZLE_BURST_ALIVE_CAP = 240;

/** Темп стрельбы, если ствол в файле оружия не прочитан, выстрелов в секунду. */
export const MUZZLE_BURST_DEFAULT_RATE = 10;

export const MUZZLE_BURST_MODES = Object.freeze([
  Object.freeze({
    id: "with",
    label: "Вместе со вспышкой",
    description: "Вспышка как есть, а рядом вылетают частицы.",
  }),
  Object.freeze({
    id: "instead",
    label: "Вместо вспышки",
    description: "Вместо огня у дула вылетают только частицы.",
  }),
]);
const modeIds = new Set(MUZZLE_BURST_MODES.map((item) => item.id));

/*
 * Куда вылетают. Вектор цели — в пространстве эффекта: вспышки ядра летят вдоль
 * оси X (`muz_*`: цель `[2,0,0]`, `[5,0,0]`), поэтому «вперёд» — вдоль неё, а
 * «вверх» — ось Z. Оси сверены по правилам вспышек, но «вверх» привязана к
 * кости ствола: при прицеливании вверх или вниз веер наклоняется вместе со
 * стволом. Сверка с игрой — отдельный заход (отчёт этапа 4).
 */
export const MUZZLE_BURST_DIRECTIONS = Object.freeze([
  Object.freeze({ id: "forward", label: "Вперёд", vector: [1, 0, 0], fan: 1 }),
  Object.freeze({ id: "up", label: "Вверх", vector: [0, 0, 1], fan: 1 }),
  Object.freeze({ id: "fan", label: "Веером", vector: [1, 0, 0], fan: 2.5 }),
]);
const directionIds = new Set(MUZZLE_BURST_DIRECTIONS.map((item) => item.id));
export const findBurstDirection = (id) =>
  MUZZLE_BURST_DIRECTIONS.find((item) => item.id === id) ||
  MUZZLE_BURST_DIRECTIONS[1];

/*
 * Несущие частицы для значков: спрайтовая частица правила ядра с движением,
 * ускорением и вращением. Лист у неё подменяется значком (`textures`), число,
 * жизнь, размер и цвет задаются явно. Правило и частица — из выписки ядра
 * игрока (`impact-rules.js`).
 */
export const BURST_CARRIERS = Object.freeze({
  /* Поднимается (пузырь подлодки: ускорение вверх), гаснет над водой — снимаем. */
  rise: Object.freeze({
    effect: "veh_sub_crush",
    particle: "veh_sub_crush_bubbles_l",
    openAir: true,
  }),
  /* Брызги точек: короткий полёт, вращение, падение. */
  dots: Object.freeze({
    effect: "ent_brk_tree_leaves",
    particle: "ent_brk_tree_leaves_dots",
    openAir: false,
  }),
});

/* Значок целиком — полметра на единицу ползунка размера, метры: ~ладонь. */
const GLYPH_BASE_METRES = 0.14;

const burstSet = (id, label, description, source, defaults) =>
  Object.freeze({
    id,
    label,
    description,
    source: Object.freeze(source),
    defaults: Object.freeze({
      direction: "up",
      count: 3,
      size: 1,
      speed: 1,
      life: 1.5,
      spread: 1,
      colour: "",
      colourMode: "one",
      colour2: DEFAULT_SECOND_COLOUR,
      ...defaults,
    }),
  });

/*
 * Готовые наборы. `template` — шаблон попаданий (`IMPACT_TEMPLATES`: правило
 * ядра, оставленные части, размер); `glyph` — значок на несущей частице;
 * `upload` — своя картинка человека на несущей.
 */
export const MUZZLE_BURST_SETS = Object.freeze([
  burstSet(
    "bubbles",
    "Пузыри",
    "Прозрачные пузыри всплывают и лопаются в конце.",
    {
      kind: "template",
      template: "bubbles",
      pop: true,
      metres: [0.8, 1.4],
      lift: [4, 6],
    },
    { count: 3, life: 1.6 },
  ),
  burstSet(
    "fireworks",
    "Искры-фейерверк",
    "Разноцветные искры веером улетают вверх.",
    {
      kind: "template",
      template: "sparks-bokeh",
      metres: [2.5, 4.5],
      lift: [1.8, 3],
    },
    {
      count: 3,
      life: 1.1,
      colour: "#ff5d73",
      colourMode: "rainbow",
      direction: "up",
      spread: 1.6,
    },
  ),
  burstSet(
    "confetti",
    "Конфетти",
    "Цветные клочки кружатся в воздухе.",
    { kind: "template", template: "paper", metres: [7, 12.6], lift: [1, 1.5] },
    {
      count: 4,
      life: 1.8,
      colour: "#ff5d73",
      colourMode: "rainbow",
      spread: 1.4,
    },
  ),
  burstSet(
    "hearts",
    "Сердечки",
    "Сердечки взлетают над стволом.",
    {
      kind: "glyph",
      glyph: "heart",
      carrier: "rise",
      metres: [0.9, 1.5],
      lift: [5.2, 7.8],
    },
    { count: 2, life: 1.6, colour: "#fb7185" },
  ),
  burstSet(
    "stars",
    "Звёзды",
    "Звёзды вылетают и гаснут.",
    {
      kind: "glyph",
      glyph: "star",
      carrier: "dots",
      metres: [3.3, 5.1],
      lift: [3.2, 4.7],
    },
    { count: 3, life: 1.2, colour: "#fde047", spread: 1.3 },
  ),
  burstSet(
    "snow",
    "Снежинки",
    "Снежинки кружатся в воздухе.",
    {
      kind: "glyph",
      glyph: "snowflake",
      carrier: "dots",
      metres: [1.5, 2.4],
      lift: [1.7, 2.5],
    },
    { count: 4, life: 2, colour: "#e0f2fe", spread: 1.5 },
  ),
  burstSet(
    "orbs",
    "Огоньки",
    "Светящиеся шарики разлетаются и гаснут.",
    {
      kind: "template",
      template: "orbs",
      metres: [1, 1.9],
      lift: [1.2, 1.8],
    },
    { count: 3, life: 1.2, colour: "#fdba74", spread: 1.3 },
  ),
  burstSet(
    "custom",
    "Своя картинка",
    "Ваш рисунок вылетает вместо частиц.",
    { kind: "upload", carrier: "rise", metres: [0.9, 1.5], lift: [5.2, 7.8] },
    { count: 2, life: 1.6, colour: "" },
  ),
]);
const setById = new Map(MUZZLE_BURST_SETS.map((item) => [item.id, item]));
export const findBurstSet = (id) => setById.get(String(id || "")) || null;

export const defaultMuzzleBurst = (weapon, set = "bubbles") => {
  const item = findBurstSet(set) || MUZZLE_BURST_SETS[0];
  return {
    weapon,
    set: item.id,
    mode: "with",
    ...item.defaults,
  };
};

const BURST_KEYS = Object.freeze(Object.keys(defaultMuzzleBurst("")));
const COLOUR_MODES = Object.freeze(["one", "duo", "rainbow"]);

function bounded(value, fallback, { min, max }, label) {
  if (value === undefined || value === null) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max)
    throw new Error(`${label}: допустимо от ${min} до ${max}.`);
  return Math.round(number * 100) / 100;
}

/** Разбор одной записи вылета: ствол уникален в списке (`seen`). */
export function parseMuzzleBurst(item, index, seen) {
  if (!item || typeof item !== "object" || Array.isArray(item))
    throw new Error(`Вылет ${index + 1}: ожидались настройки.`);
  const weapon = String(item.weapon || "");
  if (!weaponIds.has(weapon))
    throw new Error(`Вылет ${index + 1}: неизвестный ствол «${weapon}».`);
  if (seen.has(weapon)) throw new Error(`${weapon}: у ствола один вылет.`);
  seen.add(weapon);
  const extra = Object.keys(item).find((key) => !BURST_KEYS.includes(key));
  if (extra) throw new Error(`Вылет ${index + 1}: лишнее поле ${extra}.`);
  const setId = String(item.set ?? "bubbles");
  const set = findBurstSet(setId);
  if (!set)
    throw new Error(`Вылет ${index + 1}: неизвестный набор «${setId}».`);
  const base = defaultMuzzleBurst(weapon, set.id);
  const mode = String(item.mode ?? base.mode);
  if (!modeIds.has(mode))
    throw new Error(`Вылет ${index + 1}: неизвестный режим «${mode}».`);
  const direction = String(item.direction ?? base.direction);
  if (!directionIds.has(direction))
    throw new Error(
      `Вылет ${index + 1}: неизвестное направление «${direction}».`,
    );
  const colourMode = String(item.colourMode ?? base.colourMode);
  if (!COLOUR_MODES.includes(colourMode))
    throw new Error(
      `Вылет ${index + 1}: неизвестный режим цвета «${colourMode}».`,
    );
  const hex = (value, fallback) =>
    value === undefined || value === null
      ? fallback
      : value === ""
        ? ""
        : normalizeColour(value);
  const count = bounded(
    item.count,
    base.count,
    MUZZLE_BURST_LIMITS.count,
    "Сколько за выстрел",
  );
  if (!Number.isInteger(count))
    throw new Error("Сколько за выстрел: только целое число.");
  return {
    weapon,
    set: set.id,
    mode,
    direction,
    count,
    size: bounded(
      item.size,
      base.size,
      MUZZLE_BURST_LIMITS.size,
      "Размер вылета",
    ),
    speed: bounded(
      item.speed,
      base.speed,
      MUZZLE_BURST_LIMITS.speed,
      "Скорость вылета",
    ),
    life: bounded(
      item.life,
      base.life,
      MUZZLE_BURST_LIMITS.life,
      "Сколько живёт вылет",
    ),
    spread: bounded(
      item.spread,
      base.spread,
      MUZZLE_BURST_LIMITS.spread,
      "Разлёт вылета",
    ),
    colour: hex(item.colour, base.colour),
    colourMode,
    colour2: hex(item.colour2, base.colour2) || DEFAULT_SECOND_COLOUR,
  };
}

/** Канонический вид записи: все поля в одном порядке. */
export const burstCanonical = (item) =>
  Object.fromEntries(BURST_KEYS.map((key) => [key, item[key]]));

/** Пока вылет не выбран ни у одного ствола, раздела в проекте нет. */
export const burstHasPicture = (burst) =>
  findBurstSet(burst?.set)?.source.kind === "upload";

/** Ключ картинки вылета в хранилище окна и в заказе установщика. */
export const burstPictureKey = (weapon) => `burst:${weapon}`;

/** Ключ рисунка готового значка в заказе установщика (его собирают из SVG). */
export const burstGlyphKey = (glyph) => `burst:glyph:${glyph}`;

/*
 * Имя текстуры вылета в ядре: значок — по рисунку, своя картинка — по её
 * отпечатку (`picture.key`, как у попаданий). Префикс `astral_impact_pic_`
 * тот же, что у картинок попаданий: семейство пересобирается целиком при
 * каждой установке, и «Снять» убирает эти текстуры вместе с остальными.
 */
export function burstTextureName(burst, pictureKey = "") {
  const source = findBurstSet(burst.set)?.source;
  if (source?.kind === "glyph")
    return `astral_impact_pic_burst_${source.glyph}`;
  if (source?.kind === "upload")
    return `astral_impact_pic_burst_${
      String(pictureKey || "own")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 16) || "own"
    }`;
  return null;
}

/** Нужна ли вылету текстура (значок или своя картинка). */
export const burstNeedsTexture = (burst) =>
  ["glyph", "upload"].includes(findBurstSet(burst?.set)?.source.kind);

/* ── Выписка правил: темп, масштаб, события ─────────────────────────────── */

const mean = (pair, fallback = 1) =>
  Array.isArray(pair) && pair.length
    ? (Number(pair[0]) + Number(pair[pair.length > 1 ? 1 : 0])) / 2
    : fallback;

/*
 * Скорость часов частицы донора: темп правила × темп события × множитель
 * `playbackRateScalar` эмиттера (у листьев 0,6, у бумаги 1,4, у боке гидравлики
 * 1,2; без него — 1). Срок жизни в кадрах правила — это секунды игры,
 * умноженные на неё: движок окна двигает возраст частицы на
 * `dt × правило × событие × playbackRateScalar`. Без третьего множителя
 * звёзды и снежинки жили в 1,7 раза дольше заданного, а бумага — вдвое
 * короче, и число живых частиц расходилось с расчётом (замер в Electron
 * 27.11.2026).
 */
export function burstPlayback(effect, particle, rules = null) {
  const digest = impactRuleDigest(effect, rules);
  if (!digest) return 1;
  const event = (digest.events || []).find(
    (item) => item.particle === particle,
  );
  const scalar = Number(
    event?.emitterRule?.props?.playbackRateScalar?.[0]?.[1],
  );
  return Math.max(
    0.05,
    mean(digest.playback, 1) *
      mean(event?.playback, 1) *
      (Number.isFinite(scalar) && scalar > 0 ? scalar : 1),
  );
}

/* Масштаб правила и события в долях единицы: размер частицы в метрах — кадры × он. */
function burstZoom(effect, particle, rules = null) {
  const digest = impactRuleDigest(effect, rules);
  if (!digest) return 1;
  const event = (digest.events || []).find(
    (item) => item.particle === particle,
  );
  const rule = digest.zoom?.length
    ? mean(digest.zoom[0].slice(1, 3), 100) / 100
    : 1;
  return Math.max(0.01, rule * mean(event?.zoom, 1));
}

/* Длина вектора цели частицы донора: `ptxTargetDomain:m_positionKFP`. */
function targetLength(effect, particle, rules = null) {
  const event = (impactRuleDigest(effect, rules)?.events || []).find(
    (item) => item.particle === particle,
  );
  const frame = event?.emitterRule?.target?.position?.[0];
  if (!frame) return 1;
  const length = Math.hypot(
    Number(frame[1]) || 0,
    Number(frame[2]) || 0,
    Number(frame[3]) || 0,
  );
  return length > 1e-3 ? length : 1;
}

const round3 = (value) => Math.round(value * 1000) / 1000;
const unit = (hex) => parseColour(hex).map((channel) => round3(channel / 255));

/*
 * Конус вылета: размер области цели в долях длины её вектора. Игра гонит
 * частицу на случайную точку области, поэтому угол конуса — арктангенс этой
 * доли: 0,3 — около 17°, «веером» 0,9 — около 42°; ползунок «Разлёт» множит.
 * У доноров область цели несоразмерна вектору (у пузырей 5 м при векторе 0,1 м —
 * они летят куда угодно), и без явного размера направление ничего бы не значило.
 */
const BURST_CONE = 0.3;

/*
 * Кадры «куда летит» для названных частиц: вектор цели направления — длиной в
 * штатную длину вектора донора — и область цели в долях этой длины.
 */
function directionKeyframes(burst, particles, effect, rules) {
  const direction = findBurstDirection(burst.direction);
  return particles.flatMap((particle) => {
    const length = round3(targetLength(effect, particle, rules));
    const [x, y, z] = direction.vector;
    const cone = round3(length * BURST_CONE * direction.fan * burst.spread);
    return [
      {
        scope: "emitter",
        prop: "ptxTargetDomain:m_positionKFP",
        particle,
        values: [
          [0, round3(x * length), round3(y * length), round3(z * length), 0],
        ],
      },
      {
        scope: "emitter",
        prop: "ptxTargetDomain:m_sizeOuterKFP",
        particle,
        values: [[0, cone, cone, cone, 0]],
      },
      {
        scope: "emitter",
        prop: "ptxTargetDomain:m_sizeInnerKFP",
        particle,
        values: [[0, 0, 0, 0, 0]],
      },
    ];
  });
}

/*
 * Скорость — явными метрами в секунду (`source.metres`, умноженными на
 * ползунок). У доноров она задана в долях масштаба правила, а он — от 9 %
 * (искры автомобиля) до 135 % (бумага): одним множителем «вверх, в небо» не
 * сделать. В игре скорость частицы — кадры `speedScalar` × масштаб (правило ×
 * событие × `zoomScale` слоя) × темп часов частицы (правило × событие).
 */
function speedKeyframes(
  burst,
  particles,
  effect,
  rules,
  metres,
  zoomScale = 1,
) {
  return particles.map((particle) => {
    const factor =
      burstZoom(effect, particle, rules) *
      zoomScale *
      burstPlayback(effect, particle, rules);
    const [low, high] = metres.map((value) =>
      round3((value * burst.speed) / factor),
    );
    return {
      scope: "emitter",
      prop: "ptxEmitterRule:m_speedScalarKFP",
      particle,
      values: [[0, low, high, 0, 0]],
    };
  });
}

/*
 * «Вверх» — к небу при любом наклоне ствола: старт идёт вдоль оси Z эффекта (она
 * наклоняется со стволом), а дальше частицу несёт ускорение в мировых осях. У
 * всех доноров вылета есть `ptxu_Acceleration` с `ReferenceSpace=0` (мир) и
 * гравитация выключена; здесь его кадры `m_xyzMinKFP`/`m_xyzMaxKFP` заменяются на
 * +Z в м/с² набора (`source.lift`), умноженный на ползунок «скорость»: у звёзд,
 * снежинок и конфетти донор тянул вниз, и без замены они падали бы. Боковой
 * разброс — доля «разлёта». Остальные режимы («вперёд», «веером») ускорение
 * донора не трогают.
 */
function liftKeyframes(burst, particles, lift) {
  if (burst.direction !== "up" || !Array.isArray(lift)) return [];
  const [low, high] = lift.map((value) => round3(value * burst.speed));
  const side = round3(BURST_LIFT_SIDE * burst.spread);
  return particles.flatMap((particle) => [
    {
      scope: "particle",
      prop: "ptxu_Acceleration:m_xyzMinKFP",
      particle,
      values: [[0, -side, -side, low, 0]],
    },
    {
      scope: "particle",
      prop: "ptxu_Acceleration:m_xyzMaxKFP",
      particle,
      values: [[0, side, side, high, 0]],
    },
  ]);
}

/* Боковое ускорение подъёма, м/с², на единицу «разлёта». */
const BURST_LIFT_SIDE = 0.3;

/* Явные число за выстрел и жизнь: поверх одноразового выброса. */
function amountKeyframes(burst, particles, effect, rules, count) {
  return particles.flatMap((particle) => {
    const playback = burstPlayback(effect, particle, rules);
    const life = [
      round3(burst.life * playback * 0.9),
      round3(burst.life * playback * 1.1),
    ];
    return [
      {
        scope: "emitter",
        prop: "ptxEmitterRule:m_spawnRateOverTimeKFP",
        particle,
        values: [[0, count, count, 0, 0]],
      },
      {
        scope: "emitter",
        prop: "ptxEmitterRule:m_particleLifeKFP",
        particle,
        values: [[0, life[0], life[1], 0.01, 0.01]],
      },
    ];
  });
}

/* Когда пузырь начинает лопаться: доля жизни частицы. */
const POP_FROM = 0.88;

/* Предел кадров свойства у клона: и в окне, и у помощника (`MaxKeyframes`). */
const MAX_KEYFRAMES = 16;

/* Не больше `limit` кадров: равномерно, первый и последний остаются. */
function thin(frames, limit) {
  if (frames.length <= limit) return frames;
  return Array.from(
    { length: limit },
    (_, index) =>
      frames[Math.round((index * (frames.length - 1)) / (limit - 1))],
  );
}

/*
 * «Лопаются в конце»: с `POP_FROM` жизни кадры размера растут до `factor` от
 * прежнего — пузырь вспухает за последнюю восьмую и пропадает (альфа донора
 * к концу жизни падает сама). Кадры берутся из выписки донора; нет их —
 * лопанья нет. Кадры до `POP_FROM` остаются как у донора.
 */
function popKeyframes(effect, particles, rules, factor = 1.5) {
  const digest = impactRuleDigest(effect, rules);
  const result = [];
  for (const particle of particles) {
    const event = (digest?.events || []).find(
      (item) => item.particle === particle,
    );
    const size = event?.particleRule?.behaviours?.Size?.props;
    for (const [prop, frames] of [
      ["ptxu_Size:m_whdMinKFP", size?.whdMin],
      ["ptxu_Size:m_whdMaxKFP", size?.whdMax],
    ]) {
      if (!Array.isArray(frames) || !frames.length) continue;
      const ordered = [...frames].sort((left, right) => left[0] - right[0]);
      /* Кадров у правила не больше `MAX_KEYFRAMES` (16): два места — под лопанье. */
      const before = thin(
        ordered.filter((frame) => frame[0] < POP_FROM),
        MAX_KEYFRAMES - 2,
      );
      const at = sampleFrames(ordered, POP_FROM);
      const end = sampleFrames(ordered, 1);
      const values = [
        ...before.map((frame) => frame.map(Number)),
        [POP_FROM, ...at.map(Number)],
        [
          1,
          ...end.map((value, axis) =>
            axis < 3 ? round3(Number(value) * factor) : Number(value),
          ),
        ],
      ];
      result.push({ scope: "particle", prop, particle, values });
    }
  }
  return result;
}

/* Цвет значка: белый (рисунок как есть), оттенок, два оттенка или радуга. */
function glyphColourKeyframes(burst) {
  const alpha = 1;
  const tinted = Boolean(burst.colour);
  const mode = tinted ? burst.colourMode : "one";
  const tint = tinted ? unit(burst.colour) : [1, 1, 1];
  const tint2 = tinted && mode === "duo" ? unit(burst.colour2) : tint;
  const frames = (colour) => [
    [0, ...colour, alpha],
    [0.72, ...colour, alpha],
    [1, ...colour, 0],
  ];
  if (mode === "rainbow")
    return [
      {
        scope: "particle",
        prop: "ptxu_Colour:m_rgbaMinKFP",
        values: rainbowKeyframes(alpha, 0),
      },
      {
        scope: "particle",
        prop: "ptxu_Colour:m_rgbaMaxKFP",
        values: rainbowKeyframes(alpha, 0.5),
      },
    ];
  return [
    {
      scope: "particle",
      prop: "ptxu_Colour:m_rgbaMinKFP",
      values: frames(tint),
    },
    {
      scope: "particle",
      prop: "ptxu_Colour:m_rgbaMaxKFP",
      values: frames(tint2),
    },
  ];
}

/* Верхний предел длительности правила вылета: поток, а не фонтан. */
const BURST_MAX_DURATION = 0.3;

/*
 * Рецепт слоя вылета для помощника RPF — тот же вид, что у слоя попаданий
 * (`impactLayerRecipe`): донор, оставленные части, текстуры и настройка. Окно и
 * установщик получают его из одной функции. `count` — сколько штук за выстрел
 * (установщик ужимает его под темп ствола, `burstCountFor`).
 */
export function muzzleBurstLayer(
  input,
  { texture = null, rules = null, count = input.count, life = input.life } = {},
) {
  /* Число и жизнь, ужатые под темп ствола, ложатся поверх записи проекта. */
  const burst = life === input.life ? input : { ...input, life };
  const set = findBurstSet(burst.set);
  if (!set) throw new Error(`Неизвестный набор вылета: ${burst.set}`);
  const source = set.source;

  if (source.kind === "template") {
    const item = findImpactTemplate(source.template);
    if (!item)
      throw new Error(`Набор «${set.label}»: нет шаблона ${source.template}.`);
    const layer = {
      ...defaultImpactLayer("head", "template"),
      template: item.id,
      colour: burst.colour || item.colour,
      colourMode: burst.colourMode,
      colour2: burst.colour2,
      tinted: Boolean(burst.colour),
      motion: { ...DEFAULT_IMPACT_MOTION },
    };
    const base = impactLayerRecipe("head", layer, { rules });
    const particles = base.keepParticles?.length
      ? base.keepParticles
      : [...new Set(ruleEventParticles(item.rule, rules))];
    const tune = { ...base.tune };
    /* Остаётся размер шаблона; скорость и разлёт заданы явно ниже. */
    tune.scales = (tune.scales || []).filter(
      (entry) => entry.prop === "ptxEmitterRule:m_sizeScalarKFP",
    );
    tune.zoomScale = Math.min(
      8,
      Math.max(0.05, round3((tune.zoomScale ?? 1) * burst.size)),
    );
    delete tune.spawnScale;
    delete tune.aim;
    tune.oneShot = true;
    tune.maxDuration = BURST_MAX_DURATION;
    delete tune.cullFade;
    delete tune.cullDist;
    tune.keyframes = [
      ...(tune.keyframes || []),
      ...amountKeyframes(burst, particles, item.rule, rules, count),
      ...directionKeyframes(burst, particles, item.rule, rules),
      ...liftKeyframes(burst, particles, source.lift),
      ...speedKeyframes(
        burst,
        particles,
        item.rule,
        rules,
        source.metres,
        tune.zoomScale,
      ),
      ...(source.pop ? popKeyframes(item.rule, particles, rules) : []),
    ];
    return { ...base, tune };
  }

  const carrier = BURST_CARRIERS[source.carrier];
  const particles = [carrier.particle];
  const zoom = burstZoom(carrier.effect, carrier.particle, rules);
  const half = round3((GLYPH_BASE_METRES * burst.size) / 2 / zoom);
  return {
    donorEffect: carrier.effect,
    keepParticles: particles,
    textures: [
      {
        texture,
        particles,
        frameMin: 0,
        frameMax: 0,
      },
    ],
    tune: {
      oneShot: true,
      maxDuration: BURST_MAX_DURATION,
      ...(carrier.openAir ? { openAir: true } : {}),
      keyframes: [
        ...amountKeyframes(burst, particles, carrier.effect, rules, count),
        ...directionKeyframes(burst, particles, carrier.effect, rules),
        ...liftKeyframes(burst, particles, source.lift),
        ...speedKeyframes(
          burst,
          particles,
          carrier.effect,
          rules,
          source.metres,
        ),
        /* Размер задан кадрами самой частицы в метрах, без множителя эмиттера. */
        {
          scope: "emitter",
          prop: "ptxEmitterRule:m_sizeScalarKFP",
          particle: carrier.particle,
          values: [[0, 100, 100, 100, 100]],
        },
        {
          scope: "particle",
          prop: "ptxu_Size:m_whdMinKFP",
          particle: carrier.particle,
          values: [
            [0, round3(half * 0.62), round3(half * 0.62), 0, 0],
            [0.16, round3(half * 0.96), round3(half * 0.96), 0, 0],
            [1, half, half, 0, 0],
          ],
        },
        {
          scope: "particle",
          prop: "ptxu_Size:m_whdMaxKFP",
          particle: carrier.particle,
          values: [
            [0, round3(half * 0.7), round3(half * 0.7), 0, 0],
            [0.16, round3(half * 1.08), round3(half * 1.08), 0, 0],
            [1, round3(half * 1.12), round3(half * 1.12), 0, 0],
          ],
        },
        /* Лист — один кадр: значок не листается (у частицы, у которой листание есть). */
        ...(animated(carrier.effect, carrier.particle, rules)
          ? [
              {
                scope: "particle",
                prop: "ptxu_AnimateTexture:m_animRateKFP",
                particle: carrier.particle,
                values: [[0, 0, 0, 0, 0]],
              },
            ]
          : []),
        ...glyphColourKeyframes(burst).map((entry) => ({
          ...entry,
          particle: carrier.particle,
        })),
      ],
    },
  };
}

/* Листает ли частица донора свой лист (поведение `AnimateTexture`). */
function animated(effect, particle, rules = null) {
  const event = (impactRuleDigest(effect, rules)?.events || []).find(
    (item) => item.particle === particle,
  );
  return Boolean(event?.particleRule?.behaviours?.AnimateTexture);
}

/* ── Сколько мест у правила ─────────────────────────────────────────────── */

/* Событий (эмиттеров) в правиле игры не больше семи: восьмое пишется за конец массива и роняет GTA. */
export const MUZZLE_RULE_EVENT_CAP = 7;

/*
 * Сколько событий у штатных вспышек ядра игрока — по сверке клонов на живом
 * ядре (`scripts/probe-muzzle-burst.mjs`, 27.11.2026: клон «вспышка + два
 * события вылета» собирался из пяти, шести, трёх и девяти). Вспышка снайперских
 * стволов `muz_alternate_star` занимает все семь мест: вылет «вместе со
 * вспышкой» ей не втиснуть — только «вместо».
 *
 * Таблица — подсказка окну, у которого нет игры. Установка её не берёт на веру:
 * число событий она читает из ядра игрока (`flashEventCount` с живой выпиской),
 * потому что у вспышек, которых тут нет (чужие, из пакетов, `muz_laser`,
 * `muz_railgun`), и у вспышек редукса оно другое.
 */
export const MUZZLE_FLASH_EVENTS = Object.freeze({
  muz_pistol: 3,
  muz_smg: 3,
  muz_assault_rifle: 3,
  muz_shotgun: 4,
  muz_minigun: 4,
  muz_pistol_silencer: 1,
  muz_alternate_star: 7,
});

/**
 * Сколько событий (эмиттеров) занимает вспышка `donor` в правиле: из живой
 * выписки ядра игрока (`live`, имя → выписка), иначе из таблицы окна, иначе
 * `null` — число неизвестно.
 */
export function flashEventCount(donor, live = null) {
  const name = String(donor || "");
  const events = live?.[name]?.events;
  if (Array.isArray(events) && events.length) return events.length;
  const known = MUZZLE_FLASH_EVENTS[name.toLowerCase()];
  return known === undefined ? null : known;
}

/**
 * Помещается ли вылет `burst` рядом со вспышкой `donor`: события вспышки и
 * вылета вместе — не больше семи. Для окна считает по таблице; вспышку, которой
 * в ней нет, окно считает помещающейся — настоящее число установка читает из
 * ядра игрока и пропускает вылет словами, если оно не сходится (`rules` — живая
 * выписка ядра, имя → выписка). «Вместо вспышки» — всегда помещается.
 */
export function burstFitsFlash(burst, donor, rules = null) {
  if (burst?.mode === "instead") return true;
  const events = flashEventCount(donor, rules);
  if (events === null) return true;
  return events + burstEmitterCount(burst, rules) <= MUZZLE_RULE_EVENT_CAP;
}

/**
 * Чего слою вылета не хватает у его донора в ядре игрока: частицы или свойства,
 * на которые ложатся кадры заказа (куда летят, ускорение, размер, цвет).
 * `live` — живая выписка ядра (имя → выписка). Донора в `live` нет — проверить
 * нечем, ответ пуст (отсутствие самого донора установка ловит раньше).
 */
export function burstLayerProblems(layer, live = null) {
  const digest = live?.[layer?.donorEffect];
  return digest ? missingTuneTargets(digest, layer) : [];
}

/* ── Сколько частиц в воздухе ───────────────────────────────────────────── */

/** Сколько эмиттеров понесёт слой вылета (событий правила, чьи частицы оставлены). */
export function burstEmitterCount(burst, rules = null) {
  const set = findBurstSet(burst?.set);
  if (!set) return 0;
  if (set.source.kind !== "template") return 1;
  const item = findImpactTemplate(set.source.template);
  if (!item) return 0;
  const keep = item.keep ? new Set(item.keep) : null;
  return (
    ruleEventParticles(item.rule, rules).filter(
      (name) => !keep || keep.has(name),
    ).length || 1
  );
}

/** Живых частиц у ствола с темпом `rate` (выстрелов в секунду). */
export const burstAlive = (
  burst,
  rate = MUZZLE_BURST_DEFAULT_RATE,
  rules = null,
) =>
  Math.round(
    Math.max(0, rate) *
      burstEmitterCount(burst, rules) *
      (burst.count ?? 0) *
      (burst.life ?? 0),
  );

/**
 * Число за выстрел и жизнь, ужатые под темп ствола: не больше
 * `MUZZLE_BURST_ALIVE_CAP` живых частиц. Сначала убавляется число (до одной
 * штуки), потом — время жизни (не короче `MUZZLE_BURST_LIMITS.life.min`).
 * `clamped` — что-то ужато, `floor` — ужато до предела ползунков и всё равно
 * больше потолка (ствол слишком скорострельный для набора). `cap` — потолок:
 * по умолчанию весь, а рядом со вспышкой — то, что от него осталось
 * (`muzzle-load.js`).
 */
export function burstCountFor(
  burst,
  rate = MUZZLE_BURST_DEFAULT_RATE,
  rules = null,
  cap = MUZZLE_BURST_ALIVE_CAP,
) {
  const emitters = burstEmitterCount(burst, rules);
  const perUnit = Math.max(0, rate) * emitters;
  if (perUnit <= 0)
    return {
      count: burst.count,
      life: burst.life,
      clamped: false,
      alive: 0,
      floor: false,
    };
  const allowedCount = Math.max(1, Math.floor(cap / (perUnit * burst.life)));
  const count = Math.min(burst.count, allowedCount);
  let life = burst.life;
  if (perUnit * count * life > cap)
    life = Math.max(
      MUZZLE_BURST_LIMITS.life.min,
      Math.floor((cap / (perUnit * count)) * 100) / 100,
    );
  const alive = Math.round(perUnit * count * life);
  return {
    count,
    life,
    clamped: count < burst.count || life < burst.life,
    alive,
    floor: alive > cap,
  };
}

/** Описание текстуры вылета для плана установки (значок или своя картинка). */
export function burstTexturePlan(burst, picture = null) {
  const source = findBurstSet(burst.set)?.source;
  if (!source || !["glyph", "upload"].includes(source.kind)) return null;
  if (source.kind === "glyph" && !findImpactPictureShape(source.glyph))
    throw new Error(`Нет рисунка значка ${source.glyph}.`);
  return {
    texture: burstTextureName(burst, picture?.key),
    layout: CUSTOM_TEXTURE_LAYOUT,
    picture:
      source.kind === "glyph"
        ? { glyph: source.glyph, ...(picture || {}) }
        : picture,
  };
}

/* Ключ облика вылета: ствола с одинаковым ключом собираются одним слоем. */
export function burstAppearanceKey(burst, pictureKey = "") {
  if (!burst) return "";
  return [
    burst.mode,
    burst.set,
    burst.direction,
    burst.count,
    burst.size,
    burst.speed,
    burst.life,
    burst.spread,
    burst.colour,
    burst.colourMode,
    burst.colourMode === "duo" ? burst.colour2 : "",
    findBurstSet(burst.set)?.source.kind === "upload" ? pictureKey : "",
  ].join("|");
}
