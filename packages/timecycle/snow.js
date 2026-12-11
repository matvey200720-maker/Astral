/*
 * Падающий снег и метель (3.12): цвет, непрозрачность, скорость и густота хлопьев, видимость в снегопад и метель.
 *
 * Где у игры эти числа:
 *  - weather.xml, раздел WeatherGpuFx: у каждой снежной системы частиц `gravity` — скорость падения;
 *  - common/data/levels/gta5/weather/<имя>_emitter_*.xml: откуда и как летят хлопья (`boxSize`, `boxCentreOffset`, `velocityMin/Max`);
 *  - <имя>_render_*.xml: как они выглядят (`colour`: x y z — цвет, w — непрозрачность);
 *  - w_snow.xml, w_blizzard.xml: туман этих погод (видимость), и там же у типа в weather.xml `Fog` и `SnowMist`.
 * Всё это XML в update.rpf: шейдеры не трогаются, поэтому от версии DirectX настройки не зависят. Снег, лежащий на земле, рисует шейдер
 * игры (`PS_snow`), эти файлы его не меняют. Что игра берёт файлы частиц из update.rpf на серверах и как ложатся числа, в игре не проверено.
 *
 * Правки точечные, по тексту игрока: меняется только число атрибута, всё остальное (CRLF, комментарии, незнакомые поля) остаётся.
 * Все настройки — множители к тому, что стоит у игрока; «как в игре» (единица, без цвета) не пишет ничего.
 */

export const SNOWFALL_LIMITS = Object.freeze({
  /* Доля непрозрачности хлопьев игрока. */
  opacity: Object.freeze({ min: 0, max: 1 }),
  speed: Object.freeze({ min: 0.25, max: 3 }),
  density: Object.freeze({ min: 0.25, max: 3 }),
  /* Во сколько раз дальше видно в снегопад и метель. */
  visibility: Object.freeze({ min: 0.25, max: 4 }),
});

/* Системы частиц, которые называют типы погоды игры. Туман `*_mist` не называет ни один тип — его не трогаем. */
export const SNOW_PARTICLE_SYSTEMS = Object.freeze([
  Object.freeze({
    system: "VFX_SNOW_LIGHT_DROP",
    name: "snowlight",
    layer: "drop",
  }),
  Object.freeze({
    system: "VFX_SNOW_HEAVY_DROP",
    name: "snowheavy",
    layer: "drop",
  }),
  Object.freeze({
    system: "VFX_SNOW_HEAVY_GROUND",
    name: "snowheavy",
    layer: "ground",
  }),
  Object.freeze({ system: "BLIZZARD_DROP", name: "blizzard", layer: "drop" }),
  Object.freeze({
    system: "BLIZZARD_GROUND",
    name: "blizzard",
    layer: "ground",
  }),
]);

/** Откуда и как летят хлопья: скорость и густота. */
export const SNOW_EMITTER_FILES = Object.freeze(
  SNOW_PARTICLE_SYSTEMS.map((item) => `${item.name}_emitter_${item.layer}.xml`),
);
/** Как хлопья выглядят: цвет и непрозрачность. */
export const SNOW_RENDER_FILES = Object.freeze(
  SNOW_PARTICLE_SYSTEMS.map((item) => `${item.name}_render_${item.layer}.xml`),
);
export const SNOW_PARTICLE_FILES = Object.freeze([
  ...SNOW_EMITTER_FILES,
  ...SNOW_RENDER_FILES,
]);

/** Погоды, в которых «Видимость» меняет туман. */
export const SNOW_VIEW_WEATHERS = Object.freeze(["SNOW", "BLIZZARD"]);

/* Дальше этого игра в обычные погоды не рисует: «видно дальше» не отодвигает дальнюю плоскость выше. */
const FAR_CLIP_CEILING = 10000;

const HEX = /^#[0-9a-f]{6}$/i;

const clamp = (value, { min, max }) => {
  const numeric = Number(value);
  return value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(numeric)
    ? 1
    : Math.min(Math.max(numeric, min), max);
};

export function createSnowfall() {
  return { colour: null, opacity: 1, speed: 1, density: 1, visibility: 1 };
}

/** Настройки в границах: не объект — `null` (как в игре); белый цвет — тоже «как в игре» (это множитель). */
export function normalizeSnowfall(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const colour =
    typeof raw.colour === "string" && HEX.test(raw.colour)
      ? raw.colour.toLowerCase()
      : null;
  return {
    colour: colour === "#ffffff" ? null : colour,
    opacity: clamp(raw.opacity, SNOWFALL_LIMITS.opacity),
    speed: clamp(raw.speed, SNOWFALL_LIMITS.speed),
    density: clamp(raw.density, SNOWFALL_LIMITS.density),
    visibility: clamp(raw.visibility, SNOWFALL_LIMITS.visibility),
  };
}

/*
 * Снег на земле (3.12): сколько белого покрова оставить, доля 0..1 (`snow-ground.js`, шейдер игры). `null` — как в игре;
 * 100 % — то же самое. Покров включает сервер или игра: это не «сделать снег», а ослабить или убрать тот, что включён.
 */
export function normalizeSnowGround(raw) {
  if (
    raw === null ||
    raw === undefined ||
    raw === "" ||
    typeof raw === "boolean"
  )
    return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const share = Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
  return share < 1 ? share : null;
}

/* Цвет снега на земле (10.12): `#rrggbb` в нижнем регистре; белый и всё непонятное — `null`, белый игры. */
export function normalizeSnowGroundColour(raw) {
  if (typeof raw !== "string" || !HEX.test(raw)) return null;
  const colour = raw.toLowerCase();
  return colour === "#ffffff" ? null : colour;
}

export function snowfallIsNeutral(raw) {
  const snow = normalizeSnowfall(raw);
  return !snow || JSON.stringify(snow) === JSON.stringify(createSnowfall());
}

/* --- Точечные правки XML --- */

/* Комментарии на время поиска закрываются пробелами той же длины: позиции совпадают, а правится только живой текст. */
const masked = (text) =>
  text.replace(/<!--[\s\S]*?-->/g, (comment) => " ".repeat(comment.length));

const NUMBER = /^\s*[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?\s*$/;

/* Числа атрибутов первого элемента `tag` внутри [from, to) умножаются на свой множитель (не выше `max`). */
function scaleElement(
  text,
  tag,
  factors,
  { from = 0, to = text.length, max = Infinity } = {},
) {
  const pattern = new RegExp(`<${tag}(?=[\\s/>])[^>]*>`, "g");
  pattern.lastIndex = from;
  const match = pattern.exec(masked(text));
  if (!match || match.index >= to) return { text, found: false };
  let element = text.slice(match.index, match.index + match[0].length);
  for (const [attribute, factor] of Object.entries(factors)) {
    if (factor === 1) continue;
    element = element.replace(
      new RegExp(`(\\s${attribute}\\s*=\\s*")([^"]*)(")`),
      (whole, before, value, after) => {
        if (!NUMBER.test(value)) return whole;
        const next = Math.min(
          Number(value) * factor,
          Math.max(max, Number(value)),
        ).toFixed(6);
        return Number(next) === Number(value)
          ? whole
          : `${before}${next}${after}`;
      },
    );
  }
  return {
    text:
      text.slice(0, match.index) +
      element +
      text.slice(match.index + match[0].length),
    found: true,
  };
}

function scaleElements(xml, edits) {
  let text = String(xml || "");
  const missing = [];
  for (const [tag, factors] of edits) {
    const result = scaleElement(text, tag, factors);
    if (!result.found) missing.push(tag);
    text = result.text;
  }
  return { xml: text, changed: text !== String(xml || ""), missing };
}

/**
 * Файл отрисовки хлопьев: `colour` — цвет умножается на `tint` (линейный, белый — [1, 1, 1]), непрозрачность — на `opacity`.
 */
export function patchSnowRender(xml, { tint = [1, 1, 1], opacity = 1 } = {}) {
  if (opacity === 1 && tint.every((value) => value === 1))
    return { xml: String(xml || ""), changed: false, missing: [] };
  return scaleElements(xml, [
    ["colour", { x: tint[0], y: tint[1], z: tint[2], w: opacity }],
  ]);
}

/**
 * Файл испускателя: скорость полёта — множителем к начальной скорости; густота — тем, что хлопья рождаются в меньшей (гуще) или большей
 * (реже) коробке вокруг камеры по горизонтали, вместе с её сдвигом вперёд, чтобы у самой камеры не оставалась дыра.
 */
export function patchSnowEmitter(xml, { speed = 1, density = 1 } = {}) {
  const edits = [];
  if (speed !== 1)
    edits.push(
      ["velocityMin", { x: speed, y: speed, z: speed }],
      ["velocityMax", { x: speed, y: speed, z: speed }],
    );
  if (density !== 1) {
    const side = 1 / Math.sqrt(density);
    edits.push(
      ["boxSize", { x: side, y: side }],
      ["boxCentreOffset", { x: side, y: side }],
    );
  }
  return scaleElements(xml, edits);
}

/* Каждый `<Item>` раздела, чьё имя в списке, правится на месте; с конца, чтобы позиции предыдущих не сдвигались. */
function scaleInItems(xml, section, names, edits) {
  let text = String(xml || "");
  const search = masked(text);
  const start = search.indexOf(`<${section}`);
  const end = search.indexOf(`</${section}>`);
  if (start < 0 || end < 0) return { xml: text, changed: false, applied: [] };
  const items = [
    ...search.slice(start, end).matchAll(/<Item\b[^>]*>[\s\S]*?<\/Item>/g),
  ]
    .map((match) => ({
      from: start + match.index,
      to: start + match.index + match[0].length,
      name: /<Name>\s*([^<]*?)\s*<\/Name>/.exec(match[0])?.[1],
    }))
    .filter((item) => names.includes(item.name));
  const applied = [];
  for (const item of items.reverse()) {
    let to = item.to;
    let touched = false;
    for (const [tag, factors, max] of edits) {
      const result = scaleElement(text, tag, factors, {
        from: item.from,
        to,
        max,
      });
      if (result.text === text) continue;
      to += result.text.length - text.length;
      text = result.text;
      touched = true;
    }
    if (touched) applied.unshift(item.name);
  }
  return { xml: text, changed: applied.length > 0, applied };
}

/** Скорость падения в weather.xml: `gravity` снежных систем частиц. */
export function patchSnowGravity(weatherXml, speed = 1) {
  if (speed === 1)
    return { xml: String(weatherXml || ""), changed: false, applied: [] };
  return scaleInItems(
    weatherXml,
    "WeatherGpuFx",
    SNOW_PARTICLE_SYSTEMS.map((item) => item.system),
    [["gravity", { value: speed }]],
  );
}

/** Видимость в weather.xml: `Fog` и `SnowMist` названных типов делятся на неё (не выше единицы). */
export function patchSnowViewTypes(weatherXml, types, visibility = 1) {
  if (visibility === 1 || !types.length)
    return { xml: String(weatherXml || ""), changed: false, applied: [] };
  return scaleInItems(weatherXml, "WeatherTypes", types, [
    ["Fog", { value: 1 / visibility }, 1],
    ["SnowMist", { value: 1 / visibility }, 1],
  ]);
}

/** Видимость в файле погоды (`w_snow.xml`, `w_blizzard.xml`): туман реже и начинается дальше; `work` — «параметр → числа по часам». */
export function applySnowVisibility(work, visibility = 1) {
  if (visibility === 1) return;
  const change = (name, next) => {
    if (Array.isArray(work[name])) work[name] = work[name].map(next);
  };
  change("fog_density", (value) => value / visibility);
  change("fog_haze_density", (value) => value / visibility);
  change("fog_start", (value) => value * visibility);
  /* Видно дальше — дальняя плоскость тоже дальше, иначе за прежней границей был бы обрыв мира. */
  if (visibility > 1)
    change("far_clip", (value) =>
      Math.min(value * visibility, Math.max(value, FAR_CLIP_CEILING)),
    );
}
