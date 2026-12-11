/*
 * Какую погоду показывает кадр редактора неба.
 *
 * Выключатели погоды — это «бывает ли она в игре» (`look.weather`), а кадр
 * один и показывает один момент: игра тоже не рисует дождь со снегом сразу.
 * Поэтому здесь выбирается ОДНА погода, и выбирается так, как её соберёт
 * установка (`resolveWeatherPlan`): выключенная гроза — это дождь, если он
 * включён, а выключенная метель — снегопад; иначе — ясный день игрока. Кадр и
 * установка не могут разойтись, потому что решает одна функция.
 *
 * Что показывается:
 *  • вечная погода, если она выбрана, — игра держит её по расписанию, и она
 *    видна сразу;
 *  • иначе погода последнего нажатого выключателя (`focus`): включил снег —
 *    снег, выключил метель — то, чем её заменит сборка;
 *  • иначе (открыли сохранённую работу, выключателей не касались): когда
 *    включено всё — ясный день, как в игре без правок, а когда часть
 *    выключена — сильнейшее из оставшегося.
 *
 * Осадки, ветер и туман кадра — подсказка, какую погоду смотрят
 * (`weather-conditions.js`), а не правка: в файлы игры они не уезжают.
 */

import {
  PREVIEW_WEATHER,
  SNOW_VIEW_WEATHERS,
  WEATHER_TOGGLE_IDS,
  hexToLinear,
  resolveWeatherPlan,
  weatherConditions,
} from "@modovik/timecycle";

/** Выключатели от сильного к слабому и погода, которую каждый показывает. */
const TOGGLE_WEATHERS = Object.freeze([
  { toggle: "blizzard", weather: "BLIZZARD" },
  { toggle: "thunder", weather: "THUNDER" },
  { toggle: "snow", weather: "SNOW" },
  { toggle: "rain", weather: "RAIN" },
  { toggle: "fog", weather: "FOGGY" },
  { toggle: "overcast", weather: "OVERCAST" },
]);

const WEATHER_OF = Object.freeze(
  Object.fromEntries(TOGGLE_WEATHERS.map((item) => [item.toggle, item.weather])),
);

function wantedWeather(toggles, focus) {
  if (toggles.eternal) return toggles.eternal;
  if (focus && WEATHER_OF[focus]) return WEATHER_OF[focus];
  if (WEATHER_TOGGLE_IDS.every((id) => toggles[id] !== false)) return PREVIEW_WEATHER;
  return (
    TOGGLE_WEATHERS.find((item) => toggles[item.toggle] !== false)?.weather ||
    PREVIEW_WEATHER
  );
}

/**
 * Погода кадра: `weather` — какая выбрана, `base` — чей файл таймцикла рисует
 * небо (выключенная гроза рисуется файлом дождя), `mode` — что на него ложится
 * (`look` — вид целиком, `style` — только общее).
 */
export function previewWeatherPlan(look, focus = null) {
  const toggles = look?.weather || {};
  const weather = wantedWeather(toggles, focus);
  const plan = resolveWeatherPlan(weather, toggles) || { base: PREVIEW_WEATHER, mode: "look" };
  return { weather, base: plan.base, mode: plan.mode };
}

/*
 * Двух хеллоуинских типов нет в таблице условий (их знает только свежий
 * `update.rpf`): дождь и снег у них обычные, туман — хеллоуинский.
 */
const HALLOWEEN_FALL = Object.freeze({ RAIN_HALLOWEEN: "RAIN", SNOW_HALLOWEEN: "SNOW" });

/** Осадки, ветер, снег, мокрота, молния и туман кадра — для рендерера (`weather`). */
export function previewConditions(weather) {
  const fall = HALLOWEEN_FALL[weather];
  if (!fall) return weatherConditions(weather);
  const base = weatherConditions(fall);
  return Object.freeze({
    ...base,
    weather,
    mist: Math.max(base.mist, weatherConditions("HALLOWEEN").mist),
  });
}

/* Цвета снега под рукой — у хлопьев («Снег») и у снега на земле («Снег на земле»); свой — палитрой. */
export const SNOW_COLOURS = Object.freeze([
  "#cfe3ff",
  "#9ec5ff",
  "#ffd6e8",
  "#e0d4ff",
  "#d4ffe6",
  "#ffe8b0",
]);

/*
 * Цвет снега на земле в кадре — как его кладёт игра. Шейдер `PS_snow` смешивает в квадратах и штатный белый 0,88 меняет на 0,88·c²
 * (`@modovik/timecycle/snow-ground.js`): против белого земля темнеет на c² по каналу, а не по кривой sRGB. Сверх альбедо снег в игре
 * светят блики и дымка, и этот свет от цвета не зависит — его доля `GROUND_SNOW_NEUTRAL` подобрана по кадрам 11.12.2026: GTA (XMAS
 * 12:00, #ff40c0, DX11/10.1/10) против квартала мастерской с той же камерой, зелёный к белому — 0,17 и там, и там. Белый остаётся белым.
 */
export const GROUND_SNOW_NEUTRAL = 0.08;

export function groundSnowTint(colour) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(colour || ""));
  if (!match) return null;
  return [0, 2, 4].map((at) => {
    const channel = Number.parseInt(match[1].slice(at, at + 2), 16) / 255;
    return channel * channel * (1 - GROUND_SNOW_NEUTRAL) + GROUND_SNOW_NEUTRAL;
  });
}

/*
 * Настройки вкладки «Снег» в кадре (`snow.js`): цвет, прозрачность, скорость и густота хлопьев; «видимость» — дымка кадра в снегопад
 * и метель (туман самих файлов погоды кадр и так берёт из сборки). Не снег в кадре или настроек нет — условия как были.
 * `ground` — «Снег на земле» (`look.snowGround`): белая земля кадра следует за ползунком, `null` — как в игре; `groundColour` — его
 * цвет (`look.snowGroundColour`), в кадре — `groundTint` (`groundSnowTint`, линейный, как в игре), `null` — белый.
 */
export function snowConditions(found, snowfall, ground = null, groundColour = null) {
  const covered = ground === null || ground === undefined ? found : { ...found, snow: found.snow * ground };
  const groundTint = groundColour ? groundSnowTint(groundColour) : null;
  const conditions = covered === found && !groundTint ? found : Object.freeze(groundTint ? { ...covered, groundTint } : covered);
  if (!snowfall || conditions.precipitation.kind !== "snow") return conditions;
  const hazy = SNOW_VIEW_WEATHERS.includes(conditions.weather);
  return Object.freeze({
    ...conditions,
    mist: hazy ? Math.min(conditions.mist / snowfall.visibility, 100) : conditions.mist,
    flakes: Object.freeze({
      tint: hexToLinear(snowfall.colour) || [1, 1, 1],
      opacity: snowfall.opacity,
      speed: snowfall.speed,
      density: snowfall.density,
    }),
  });
}

/* Какую погоду показать, пока открыта вкладка «Снег», а выключатель снега или метели не нажимали: снегопад, а если оставлена одна метель — её. */
export const snowToolFocus = (look, focus) => {
  if (focus === "snow" || focus === "blizzard") return focus;
  return look?.weather?.snow === false && look?.weather?.blizzard !== false ? "blizzard" : "snow";
};

/*
 * Нечего рисовать сверх таймцикла: ни осадков, ни снега, ни мокрой земли, ни
 * молнии, ни тумана. Один ветер не в счёт — он ведёт только облака, а кадр
 * ясного дня всегда рисовался без него.
 */
export const isCalm = (conditions) =>
  conditions.precipitation.kind === "none" &&
  conditions.snow === 0 &&
  conditions.wetness === 0 &&
  conditions.lightning === 0 &&
  conditions.mist === 0;
