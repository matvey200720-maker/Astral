/*
 * Свет вспышки выхлопа в кадре. В игре отсвет на бампере и дороге даёт не
 * картинка пламени, а свет в его ореоле — поведение частицы `ptxu_Light`
 * (яркость, дальность, цвет). Кадр берёт те же ключи того же правила (у
 * своей настройки — клона, который уйдёт в игру) и зажигает точечные огни на
 * кузове (`wheel-smoke-car.js`) и на полу (`exhaust-glow.js`).
 *
 * Что оценено, а не сверено с игрой: перевод яркости игры в яркость кадра
 * (`LIGHT_REFERENCE` — яркость ореола `veh_backfire` — равна `LIGHT_GAIN`),
 * спад по расстоянию и сдвиг огня назад от среза трубы.
 */

import * as THREE from "three";

export const MAX_FIRE_LIGHTS = 4;
/* Яркость ореола игры (`veh_backfire_glow`, `ptxu_Light:m_intensityKFP`). */
const LIGHT_REFERENCE = 37.9;
const LIGHT_GAIN = 2.4;
const LIGHT_MAX = 14;
/* Огонь сдвинут по оси трубы назад: у самого среза он светил бы бампер изнутри. */
const LIGHT_BACK = 0.12;

const toLinear = (value) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/* Рабочие массивы: свет считается каждый кадр по каждой частице каждой трубы, а новые массивы на частицу — это сбор мусора в кадре. */
const INTENSITY = new Float32Array(4);
const REACH = new Float32Array(4);
const TRACK = new Float32Array(4);
const RGB = [0, 0, 0];

/* Цвет света в `RGB`: у `ColourFromParticle` — цвет частицы, иначе дорожки Min/Max поведения (одна из них у игры пуста). */
function colourInto(effect, particle, tracks, t) {
  if (!tracks.length) {
    RGB[0] = particle.colour[0];
    RGB[1] = particle.colour[1];
    RGB[2] = particle.colour[2];
    return RGB;
  }
  RGB[0] = 0;
  RGB[1] = 0;
  RGB[2] = 0;
  for (const property of tracks) {
    const value = effect.particleValue(particle, property, t, TRACK);
    for (let channel = 0; channel < 3; channel += 1)
      RGB[channel] += value[channel] / tracks.length;
  }
  return RGB;
}

/* Свет одного экземпляра эффекта (одна труба): все живые частицы с `ptxu_Light`, взвешенно по яркости. */
function lightOf(effect) {
  let power = 0;
  let range = 0;
  const colour = [0, 0, 0];
  const position = [0, 0, 0];
  for (const slot of effect.events) {
    const light = slot.rule.behaviours.find((item) => item.type === "Light");
    if (!light) continue;
    /* Дорожки цвета — раз на событие, а не на частицу. */
    const tracks =
      Number(light.ColourFromParticle) === 1
        ? []
        : [light.RGBMinKFP, light.RGBMaxKFP].filter(
            (property) => property?.track,
          );
    for (const particle of slot.particles) {
      const t = Math.min(particle.age / particle.life, 1);
      const intensity = effect.particleValue(
        particle,
        light.IntensityKFP,
        t,
        INTENSITY,
      );
      const strength = ((intensity[0] + intensity[1]) / 2) * (1 - t * t);
      if (!(strength > 0)) continue;
      const reach = effect.particleValue(particle, light.RangeKFP, t, REACH);
      const rgb = colourInto(effect, particle, tracks, t);
      power += strength;
      range += ((reach[0] + reach[1]) / 2) * strength;
      for (let channel = 0; channel < 3; channel += 1) {
        colour[channel] += rgb[channel] * strength;
        position[channel] += particle.position[channel] * strength;
      }
    }
  }
  if (!(power > 0)) return null;
  const back = effect.frame?.y || [0, -1, 0];
  return {
    position: position.map(
      (value, axis) => value / power + back[axis] * LIGHT_BACK,
    ),
    colour: colour.map((value) =>
      toLinear(Math.min(1, Math.max(0, value / power))),
    ),
    power: Math.min(LIGHT_MAX, (power / LIGHT_REFERENCE) * LIGHT_GAIN),
    range: range / power,
  };
}

/** Огни кадра от экземпляров эффекта у труб — не больше `MAX_FIRE_LIGHTS`, сильные первыми. */
export function fireLights(instances) {
  return instances
    .map((item) => lightOf(item.effect))
    .filter((item) => item && item.range > 0)
    .sort((left, right) => right.power - left.power)
    .slice(0, MAX_FIRE_LIGHTS);
}

/** Униформы огней для шейдера: положение с дальностью и цвет, умноженный на силу. */
export const createFireUniforms = () => ({
  uFirePos: {
    value: Array.from(
      { length: MAX_FIRE_LIGHTS },
      () => new THREE.Vector4(0, 0, 0, 0),
    ),
  },
  uFireColour: {
    value: Array.from({ length: MAX_FIRE_LIGHTS }, () => new THREE.Vector3()),
  },
});

export function writeFireUniforms(uniforms, lights = []) {
  for (let index = 0; index < MAX_FIRE_LIGHTS; index += 1) {
    const light = lights[index];
    if (!light) {
      uniforms.uFirePos.value[index].set(0, 0, 0, 0);
      uniforms.uFireColour.value[index].set(0, 0, 0);
      continue;
    }
    uniforms.uFirePos.value[index].set(
      light.position[0],
      light.position[1],
      light.position[2],
      light.range,
    );
    uniforms.uFireColour.value[index].set(
      light.colour[0] * light.power,
      light.colour[1] * light.power,
      light.colour[2] * light.power,
    );
  }
}

/* Свет огней в точке: спад до нуля на дальности, рассеянный свет и блик лака. */
export const FIRE_LIGHT_GLSL = /* glsl */ `
uniform vec4 uFirePos[${MAX_FIRE_LIGHTS}];
uniform vec3 uFireColour[${MAX_FIRE_LIGHTS}];
vec3 fireLight(vec3 point, vec3 n, vec3 v, float gloss, float shine) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${MAX_FIRE_LIGHTS}; i++) {
    float reach = uFirePos[i].w;
    if (reach <= 0.0) continue;
    vec3 toLight = uFirePos[i].xyz - point;
    float d = length(toLight);
    float fall = clamp(1.0 - (d * d) / (reach * reach), 0.0, 1.0);
    float att = fall * fall / (1.0 + 5.0 * d * d);
    if (att <= 0.0) continue;
    vec3 l = toLight / max(d, 1e-3);
    float diffuse = 0.15 + 0.85 * max(dot(n, l), 0.0);
    float spec = gloss * pow(max(dot(n, normalize(l + v)), 0.0), shine);
    sum += uFireColour[i] * att * (diffuse + spec);
  }
  return sum;
}
`;
