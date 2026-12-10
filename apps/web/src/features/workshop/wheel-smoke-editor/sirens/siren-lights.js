/*
 * Свет огней маячка в кадре: один расчёт для кузова, пола и ореолов.
 *
 * Свет на мир дают только огни с `light` в записи (как в игре); их цвет,
 * сила (`intensity`), дальность (`lightFalloffMax`), спад
 * (`lightFalloffExponent`) и конус (`lightInner/OuterConeAngle`) — из записи.
 * Яркости в HDR и метры ореола подобраны на глаз под экспозицию кадра: кривая
 * кадра — не игровая, поэтому здесь верны цвета, рисунок и отношения
 * ползунков, а не точная яркость.
 */

import * as THREE from "three";
import { vehicleSirenLights } from "@modovik/ptfx-studio/vehicle-sirens.js";
import {
  beamDirection,
  coronaFacing,
  sirenLightState,
} from "./siren-timeline.js";

export const SIREN_LIGHT_SLOTS = 8;
/* Яркость света огня силой 1 в HDR кадра. */
const LIGHT_POWER = 3.4;
/* Ореол яркости 50 (обычная у игры) в HDR и метры на единицу `corona.size`. */
const CORONA_POWER = 5.2;
const CORONA_METRES = 0.34;
const CORONA_REFERENCE = 50;

/* Свет огней на поверхность: общий для кузова (`siren-car.js`) и пола. */
export const SIREN_LIGHT_GLSL = /* glsl */ `
#define SIREN_SLOTS ${SIREN_LIGHT_SLOTS}
uniform int uSirenCount;
uniform vec3 uSirenPosition[SIREN_SLOTS];
uniform vec3 uSirenColour[SIREN_SLOTS];
uniform vec3 uSirenAxis[SIREN_SLOTS];
uniform vec4 uSirenShape[SIREN_SLOTS]; // дальность, спад, cos внешнего и внутреннего конуса

vec3 sirenLighting(vec3 world, vec3 normal, vec3 toEye, vec3 albedo, float gloss, float shine) {
  vec3 total = vec3(0.0);
  for (int i = 0; i < SIREN_SLOTS; i++) {
    if (i >= uSirenCount) break;
    vec3 away = uSirenPosition[i] - world;
    float distance_ = length(away);
    vec3 l = away / max(distance_, 1e-4);
    float range = max(uSirenShape[i].x, 0.1);
    float falloff = pow(clamp(1.0 - (distance_ * distance_) / (range * range), 0.0, 1.0), uSirenShape[i].y);
    float cone = smoothstep(uSirenShape[i].z, uSirenShape[i].w, dot(-l, uSirenAxis[i]));
    float diffuse = max(dot(normal, l), 0.0) * 0.85 + 0.15;
    float specular = pow(max(dot(reflect(-toEye, normal), l), 0.0), shine) * gloss;
    total += uSirenColour[i] * falloff * cone * (albedo * diffuse + vec3(specular * 0.45)) / (1.0 + distance_ * distance_ * 0.12);
  }
  return total;
}
`;

const toLinear = (channel) => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
/** Цвет огня 0xAARRGGBB — линейными долями. */
export const linearOfArgb = (argb) => [
  toLinear((argb >>> 16) & 255),
  toLinear((argb >>> 8) & 255),
  toLinear(argb & 255),
];

/** Униформы света огней (пустые) — общие кузову и полу. */
export const sirenLightUniforms = () => ({
  uSirenCount: { value: 0 },
  uSirenPosition: {
    value: Array.from({ length: SIREN_LIGHT_SLOTS }, () => new THREE.Vector3()),
  },
  uSirenColour: {
    value: Array.from({ length: SIREN_LIGHT_SLOTS }, () => new THREE.Vector3()),
  },
  uSirenAxis: {
    value: Array.from(
      { length: SIREN_LIGHT_SLOTS },
      () => new THREE.Vector3(0, 0, -1),
    ),
  },
  uSirenShape: {
    value: Array.from(
      { length: SIREN_LIGHT_SLOTS },
      () => new THREE.Vector4(10, 1, -1.01, -1),
    ),
  },
});

const cosDegrees = (angle) =>
  Math.cos((Math.min(179, Math.max(0, angle)) * Math.PI) / 180);

/**
 * Кадр огней записи в миг `time`: что светит, какие стёкла горят, насколько
 * повёрнуты отражатели. `positions` — точки костей `siren1…20`, `camera` —
 * глаз камеры. `on: false` — маячки выключены (видна сама машина).
 *
 * Ответ: `{ levels: Map<сирена, 0…1>, spins: Map<сирена, рад>, lights:
 * [{position, colour, axis, shape}], coronas: [{siren, position, colour,
 * radius, pull}] }`; цвета — линейные HDR.
 */
export function sirenFrame({ entry, positions, time, camera, on = true }) {
  const levels = new Map();
  const spins = new Map();
  const lights = [];
  const coronas = [];
  for (let index = 0; index < (entry?.lights?.length || 0); index += 1) {
    const light = entry.lights[index];
    const siren = index + 1;
    const position = positions.get(siren);
    if (!position || !vehicleSirenLights(light)) continue;
    const state = sirenLightState(entry, light, time);
    const level = on ? state.level : 0;
    levels.set(siren, level);
    if (light.rotate) spins.set(siren, state.spin);
    if (level <= 0) continue;
    const colour = linearOfArgb(light.color);
    if (
      light.light &&
      light.intensity > 0 &&
      lights.length < SIREN_LIGHT_SLOTS
    ) {
      const [x, y] = beamDirection(state.angle);
      const power = LIGHT_POWER * light.intensity * level;
      const cone = light.spotLight
        ? [cosDegrees(entry.outerCone), cosDegrees(entry.innerCone)]
        : [-1.01, -1];
      lights.push({
        position: [
          position[0] + x * 0.06,
          position[1] + y * 0.06,
          position[2] + 0.07,
        ],
        colour: colour.map((channel) => channel * power),
        axis: [x, y, light.spotLight ? -0.22 : 0],
        shape: [
          entry.falloffMax,
          1 + entry.falloffExponent / 20,
          cone[0],
          cone[1] <= cone[0] ? cone[0] + 0.001 : cone[1],
        ],
      });
    }
    if (light.coronaIntensity > 0 && light.coronaSize > 0) {
      const toCamera = [
        camera.x - position[0],
        camera.y - position[1],
        camera.z - position[2],
      ];
      const power =
        (CORONA_POWER *
          light.coronaIntensity *
          level *
          coronaFacing(light, state.angle, toCamera)) /
        CORONA_REFERENCE;
      coronas.push({
        siren,
        position,
        colour: colour.map((channel) => channel * power),
        radius: light.coronaSize * CORONA_METRES,
        pull: light.coronaPull,
      });
    }
  }
  return { levels, spins, lights, coronas };
}

/** Огни кадра — в униформы. */
export function writeSirenLights(uniforms, lights) {
  uniforms.uSirenCount.value = lights.length;
  lights.forEach((light, slot) => {
    uniforms.uSirenPosition.value[slot].set(...light.position);
    uniforms.uSirenColour.value[slot].set(...light.colour);
    uniforms.uSirenAxis.value[slot].set(...light.axis).normalize();
    uniforms.uSirenShape.value[slot].set(...light.shape);
  });
}
