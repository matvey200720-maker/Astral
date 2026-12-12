/*
 * Несколько отмеченных видов облаков — одна шапка со слоями всех.
 *
 * Игра держит в небе одну облачную шапку за раз, а шапка — это стопка слоёв:
 * у `Cloudy 01` ванили их восемь. Раньше отмеченные виды («Кучевые» и
 * «Перистые») уходили в игру как маска набора, из которой игра выбирала одну
 * шапку со сменой погоды, — по очереди, а не вместе (жалоба владельца
 * 12.12.2026: «отмечено два, а наложено одно»). Теперь слои всех отмеченных
 * собираются в одну шапку на месте шапки-слота (`horizonband3`), тем же путём,
 * что готовое и собранное небо (`cloud-templates.js`): шапка записывается в
 * clouds.xml игрока, ясный набор разрешает только её, и все погоды ссылаются
 * на неё.
 *
 * Слои шапки — видимые с земли слои шапок отмеченных видов из clouds.xml самого
 * игрока (у чужого мода облаков они свои). Пределы те же, что у собранных
 * облаков: не больше семи видимых слоёв, общий вес не выше единицы (игра
 * сожмёт лишнее, и облака станут реже). Свет — набор самого тяжёлого из
 * отмеченных видов, как у выбора видов (`cloudLightingFor`), без стиля.
 */

import {
  VANILLA_CLOUD_HAT_LAYERS,
  cloudLightingFor,
  findCloudHatType,
} from "./cloud-hats.js";
import {
  OWN_CLOUD_LIMITS,
  cloudTemplateReport,
  isGroundCloudLayer,
} from "./cloud-templates.js";

/** Номер общей шапки: по нему её узнаёт запись в clouds.xml и отчёт. */
export const CLOUD_MIX_ID = "mix";

/** Сколько видимых слоёв держит общая шапка (как собранное облако). */
export const CLOUD_MIX_LAYER_LIMIT = OWN_CLOUD_LIMITS.layers;

/* Стиль без правок: свет общей шапки — родной свет набора. */
const NEUTRAL_STYLE = Object.freeze({
  diffuse: 1,
  fill: 1,
  ambient: 1,
  edges: 1,
  lining: 1,
  relief: 1,
});

const lower = (value) => String(value ?? "").toLowerCase();

/* Без файла игрока видимые слои берутся из ванили: всё, кроме кольца у
   горизонта и высотных слоёв. */
const vanillaGround = (frag) =>
  (VANILLA_CLOUD_HAT_LAYERS[frag] || []).filter(
    (file) => file !== "horizonring" && !file.startsWith("cloudhat_altitude_"),
  );

/** Видимые слои вида: пары `[шапка, модель]`. Без файла игрока — ванильные. */
function kindGroundLayers(kind, cloudHats) {
  const hats = cloudHats?.hats || null;
  const pairs = [];
  for (const frag of kind.frags) {
    if (!hats) {
      for (const file of vanillaGround(frag)) pairs.push([frag, file]);
      continue;
    }
    const hat = hats.find((item) => lower(item.name) === lower(frag));
    if (!hat) continue;
    for (const layer of hat.layers)
      if (isGroundCloudLayer(layer)) pairs.push([hat.name, layer.file]);
  }
  return pairs;
}

/**
 * Общая шапка отмеченных видов — в той же форме, что шаблон облаков
 * (`{ id, lighting, motion, layers, style }`), чтобы её писал и рисовал тот же
 * код, что и готовые. `null` — нечего собирать: видов нет или ни у одного нет
 * слоёв.
 *
 * Шапка движения (масштаб, высота, скорость листов) — шапка первого из
 * отмеченных видов, который есть у игрока; повторяющаяся модель идёт один раз.
 * Предел слоёв здесь не режется: сколько их вышло, говорит `cloudMixReport`,
 * а плитки не дают отметить лишнее.
 *
 * @param {string[]|null} types номера видов (`CLOUD_HAT_TYPES`)
 * @param {object|null} cloudHats разобранный clouds.xml игрока (`parseCloudHats`)
 */
export function cloudMixTemplate(types, cloudHats = null) {
  const kinds = [...new Set(types || [])]
    .map((id) => findCloudHatType(id))
    .filter(Boolean);
  if (!kinds.length) return null;
  const layers = [];
  const seen = new Set();
  for (const kind of kinds) {
    for (const pair of kindGroundLayers(kind, cloudHats)) {
      const key = lower(pair[1]);
      if (seen.has(key)) continue;
      seen.add(key);
      layers.push(pair);
    }
  }
  if (!layers.length) return null;
  const hats = cloudHats?.hats || null;
  const motionKind = hats
    ? kinds.find((kind) =>
        hats.some((hat) => lower(hat.name) === lower(kind.frag)),
      )
    : kinds[0];
  if (!motionKind) return null;
  return Object.freeze({
    id: CLOUD_MIX_ID,
    mix: true,
    label: Object.freeze({ ru: "Отмеченные облака", en: "Marked clouds" }),
    hint: Object.freeze({ ru: "", en: "" }),
    lighting: cloudLightingFor(types),
    motion: motionKind.frag,
    layers: Object.freeze(layers.map((pair) => Object.freeze(pair))),
    style: NEUTRAL_STYLE,
  });
}

/**
 * Что выйдет из отмеченных видов: сколько видимых слоёв (`layers`) при
 * пределе (`limit`), помещается ли (`fits`), сколько весят (`cost`) и сожмёт
 * ли их игра (`scaled`, вес выше единицы). Без файла игрока слои считаются по
 * ванили, а вес неизвестен (0).
 *
 * @param {string[]|null} types
 * @param {object|null} cloudHats
 */
export function cloudMixReport(types, cloudHats = null) {
  const limit = CLOUD_MIX_LAYER_LIMIT;
  const template = cloudMixTemplate(types, cloudHats);
  if (!template)
    return {
      template: null,
      layers: 0,
      limit,
      fits: true,
      cost: 0,
      scaled: false,
    };
  if (!cloudHats?.hats)
    return {
      template,
      layers: template.layers.length,
      limit,
      fits: template.layers.length <= limit,
      cost: 0,
      scaled: false,
    };
  const report = cloudTemplateReport(cloudHats, template);
  return {
    template,
    layers: report.present.length,
    limit,
    fits: report.present.length <= limit,
    cost: report.cost,
    scaled: report.scaled,
  };
}
