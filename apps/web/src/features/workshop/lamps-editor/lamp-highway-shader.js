/*
 * Живой кадр «Фонарей вдоль трасс» на видеокарте — сцена `lamp-highway-view.js` теми же формулами (устройство — как у
 * `lamp-bridge-shader.js` и `lamp-scene-shader.js`).
 *
 * Шейдер рисует в HDR-цель рисовальщика частиц линейный свет сцены до экспозиции: ночную дорогу (асфальт с разметкой
 * или грунтовку), обочину, землю, небо со звёздами, ряд столбов вдаль с пятнами света под лампами. Столб в ряду — тот
 * же силуэт, что у вида в `lamp-highway-view.js` (мачта, основание, консоль, плафон со стеклом), зеркальный на левой
 * стороне. Второй проход (ореолы) — после частиц, сложением, как у кадра фонаря: у дальних ламп проступает ореол, а
 * огни вдали видны точками стекла.
 *
 * Дальность («Видимость издалека») считается от глаза каждого кадра: столб дальше неё не рисуется, его свет гаснет
 * на последних метрах (`HIGHWAY_FADE`). Расстановку (шаг, стороны) шейдер не решает — приходит списком мест.
 */

import { LAMP_LIGHT_MODEL } from "@modovik/street-light-contract/lamps";
import { CALIBRATION_LUMINANCE, LAMP_NIGHT } from "./lamp-view.js";
import {
  HIGHWAY_FADE,
  HIGHWAY_MAX_POLES,
  HIGHWAY_SHOULDER,
  HIGHWAY_TERRAIN,
  MARK_WHITE,
  MARK_YELLOW,
} from "./lamp-highway-view.js";

const HIGHWAY_SHADER_BODY = /* glsl */ `
precision highp float;
uniform mat4 uInvProjection;
uniform mat4 uCameraWorld;
uniform float uNear;
uniform float uFar;
uniform vec4 uModel;          // C, степень конуса, K·Yбетона, запас
uniform vec3 uLightColour;    // линейный цвет / яркость калибровки
uniform vec4 uLight;          // сила, радиус, показатель, cos(внешний угол + поправка)
uniform vec3 uLightAxis;      // ось лампы столба справа от дороги
uniform vec3 uLampAt;         // лампа в системе столба: консоль уходит к дороге (−x)
uniform vec3 uGlass;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uHills;
uniform vec3 uConcrete;
uniform vec3 uSurface;        // асфальт, металл, запас
uniform vec4 uPole;           // радиус, высота, радиус основания, высота основания
uniform vec4 uArmFrom;        // xyz, радиус
uniform vec3 uArmTo;
uniform vec3 uHeadCentre;
uniform vec3 uHeadRadii;
uniform vec3 uBoundMin;       // коробка одного столба в его системе
uniform vec3 uBoundMax;
uniform vec4 uCorona;         // вкл, сила, размер, начало видимости
uniform float uCoronaEnd;
uniform float uCalibration;
uniform vec3 uPolePaint;      // краска корпуса — множитель к серому металлу
uniform vec2 uPoleLook;       // сила блика (0,12·блеск²), непрозрачность
uniform vec2 uReach;          // дальность столбов, метры; ширина затухания у её края
uniform int uPoleCount;
uniform vec3 uPoles[${HIGHWAY_MAX_POLES}];   // x, y основания и сторона (+1 справа, −1 слева)
uniform vec4 uRoadA;          // полуширина полотна, край обочины, белая кромка, дорожка
uniform vec4 uRoadB;          // осевая, ширина линии, штрих, период штриха
uniform vec4 uRoadC;          // альбедо, колея, 0, 0
uniform vec3 uRoadTint;
uniform vec4 uShoulder;       // альбедо, оттенок
uniform vec4 uTerrain;
uniform vec3 uMarkWhite;
uniform vec3 uMarkYellow;
in vec2 vUv;
out vec4 outColour;

float attenuation(float d, float radius, float exponent) {
  if (radius <= 0.0) return 0.0;
  float x = d / radius;
  if (x >= 1.0) return 0.0;
  return (1.0 - x * x) / (uModel.x + max(exponent, 0.0) * x * x);
}

float cone(float cosTheta) {
  float t = clamp((cosTheta - uLight.w) / (1.0 - uLight.w), 0.0, 1.0);
  return pow(t, uModel.y);
}

/* highwayPoleVisibility: столб гаснет у края дальности. */
float poleVisibility(vec3 pole, vec3 origin) {
  float distance = length(origin.xy - pole.xy);
  return 1.0 - smoothstep(uReach.x - uReach.y, uReach.x, distance);
}

vec3 lampPositionOf(vec3 pole) {
  return vec3(pole.x + pole.z * uLampAt.x, pole.y + uLampAt.y, uLampAt.z);
}

vec3 lampAxisOf(vec3 pole) {
  return vec3(uLightAxis.x * pole.z, uLightAxis.y, uLightAxis.z);
}

/* highwayOnGround / lampOnSurface: свет всех столбов в кадре на поверхности. */
vec3 lightOnSurface(vec3 point, vec3 normal, vec3 origin) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${HIGHWAY_MAX_POLES}; i++) {
    if (i >= uPoleCount) break;
    vec3 pole = uPoles[i];
    if (abs(pole.y - point.y) > uLight.y) continue;
    float vis = poleVisibility(pole, origin);
    if (vis <= 0.0) continue;
    vec3 v = lampPositionOf(pole) - point;
    float d = length(v);
    if (d <= 1e-3) continue;
    vec3 l = v / d;
    float facing = dot(normal, l);
    if (facing <= 0.0) continue;
    float c = cone(-dot(l, lampAxisOf(pole)));
    if (c <= 0.0) continue;
    sum += uLightColour * (uModel.z * uLight.x * attenuation(d, uLight.y, uLight.z) * c * facing * vis);
  }
  return sum;
}

float hitCylinder(vec3 origin, vec3 dir, vec2 axis, float radius, float z0, float z1) {
  vec2 o = origin.xy - axis;
  float a = dot(dir.xy, dir.xy);
  if (a < 1e-9) return 1e9;
  float b = dot(o, dir.xy);
  float c = dot(o, o) - radius * radius;
  float disc = b * b - a * c;
  if (disc < 0.0) return 1e9;
  float t = (-b - sqrt(disc)) / a;
  if (t <= 0.0) return 1e9;
  float z = origin.z + dir.z * t;
  return (z >= z0 && z <= z1) ? t : 1e9;
}

float hitCapsule(vec3 origin, vec3 dir, vec3 a, vec3 b, float radius) {
  vec3 ba = b - a;
  vec3 oa = origin - a;
  float baba = dot(ba, ba);
  float bard = dot(ba, dir);
  float baoa = dot(ba, oa);
  float rdoa = dot(dir, oa);
  float oaoa = dot(oa, oa);
  float qa = baba - bard * bard;
  float qb = baba * rdoa - baoa * bard;
  float qc = baba * oaoa - baoa * baoa - radius * radius * baba;
  float h = qb * qb - qa * qc;
  if (h >= 0.0 && qa > 1e-9) {
    float t = (-qb - sqrt(h)) / qa;
    float y = baoa + t * bard;
    if (t > 0.0 && y > 0.0 && y < baba) return t;
  }
  return 1e9;
}

float hitEllipsoid(vec3 origin, vec3 dir, vec3 centre, vec3 radii, out vec3 normal) {
  vec3 o = (origin - centre) / radii;
  vec3 d = dir / radii;
  float a = dot(d, d);
  float b = dot(o, d);
  float c = dot(o, o) - 1.0;
  float disc = b * b - a * c;
  if (disc < 0.0) return 1e9;
  float t = (-b - sqrt(disc)) / a;
  if (t <= 0.0) return 1e9;
  normal = normalize((o + d * t) / radii);
  return t;
}

float safeDir(float value) {
  return abs(value) < 1e-8 ? 1e-8 : value;
}

/* Луч входит в коробку столба — иначе тяжёлые пересечения не нужны. */
bool hitsBound(vec3 origin, vec3 dir) {
  vec3 inv = 1.0 / vec3(safeDir(dir.x), safeDir(dir.y), safeDir(dir.z));
  vec3 a = (uBoundMin - origin) * inv;
  vec3 b = (uBoundMax - origin) * inv;
  vec3 low = min(a, b);
  vec3 high = max(a, b);
  float tNear = max(max(low.x, low.y), low.z);
  float tFar = min(min(high.x, high.y), high.z);
  return tNear <= tFar && tFar > 0.0;
}

/* Столб ряда: 0 мимо, 1 корпус, 2 стекло. Левый столб — зеркало правого по x. */
int hitPole(vec3 pole, vec3 origin, vec3 dir, inout float t, out vec3 normal) {
  vec3 o = vec3((origin.x - pole.x) * pole.z, origin.y - pole.y, origin.z);
  vec3 d = vec3(dir.x * pole.z, dir.y, dir.z);
  normal = vec3(0.0, 0.0, 1.0);
  if (!hitsBound(o, d)) return 0;
  int part = 0;
  vec3 n = normal;
  float tPole = hitCylinder(o, d, vec2(0.0), uPole.x, 0.0, uPole.y);
  if (tPole < t) {
    t = tPole; part = 1;
    vec3 p = o + d * t;
    n = normalize(vec3(p.xy, 0.0));
  }
  float tBase = hitCylinder(o, d, vec2(0.0), uPole.z, 0.0, uPole.w);
  if (tBase < t) {
    t = tBase; part = 1;
    vec3 p = o + d * t;
    n = normalize(vec3(p.xy, 0.0));
  }
  float tArm = hitCapsule(o, d, uArmFrom.xyz, uArmTo, uArmFrom.w);
  if (tArm < t) { t = tArm; part = 1; n = normalize(vec3(0.0, -1.0, 0.3)); }
  vec3 headNormal;
  float tHead = hitEllipsoid(o, d, uHeadCentre, uHeadRadii, headNormal);
  if (tHead < t) {
    t = tHead; n = headNormal;
    vec3 p = o + d * t;
    part = (n.z < -0.55 && abs(p.x - uHeadCentre.x) < 0.34) ? 2 : 1;
  }
  normal = vec3(n.x * pole.z, n.y, n.z);
  return part;
}

float horizonHeight(vec3 dir) {
  float azimuth = atan(dir.x, dir.y);
  return 0.018 + 0.012 * sin(azimuth * 3.1 + 0.4) + 0.008 * sin(azimuth * 7.3 + 1.7);
}

float asphaltGrain(vec2 p) {
  float n = sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453;
  float m = sin(p.x * 3.1 + p.y * 5.7) * 0.5 + 0.5;
  return 0.86 + 0.14 * fract(n) + 0.08 * (m - 0.5);
}

float stars(vec3 dir) {
  if (dir.z < 0.05) return 0.0;
  vec2 cell = floor(vec2(atan(dir.x, dir.y) * 260.0, dir.z * 260.0));
  float n = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  return n > 0.992 ? (n - 0.992) * 18.0 * smoothstep(0.05, 0.3, dir.z) : 0.0;
}

/* highwayAlbedo: полотно с разметкой, обочина, земля за ней. Разметка и зерно вдали гаснут. */
vec3 groundAlbedo(vec2 p, float distance) {
  float ax = abs(p.x);
  float fade = exp(-distance / 18.0);
  float grain = 0.93 + (asphaltGrain(p) - 0.93) * fade;
  vec3 albedo;
  if (ax <= uRoadA.x) {
    vec3 mark = vec3(1.0);
    if (uRoadB.y > 0.0) {
      float half_ = uRoadB.y * 0.5;
      if (abs(ax - uRoadA.z) <= half_) mark = uMarkWhite;
      else if (abs(ax - uRoadB.x) <= half_) mark = uMarkYellow;
      else {
        float phase = mod(p.y, uRoadB.w);
        if (phase < uRoadB.z && abs(ax - uRoadA.w) <= half_) mark = uMarkWhite;
      }
    }
    float markFade = exp(-distance / 70.0);
    float rut = uRoadC.y > 0.5 ? 1.0 - 0.24 * (1.0 - smoothstep(0.3, 0.5, abs(ax - 1.0))) : 1.0;
    albedo = grain * uRoadC.x * uRoadTint * rut * (vec3(1.0) + (mark - vec3(1.0)) * markFade);
  } else {
    vec4 surface = ax <= uRoadA.y ? uShoulder : uTerrain;
    albedo = grain * surface.x * surface.yzw;
  }
  return albedo;
}

vec3 shadeSky(vec3 dir) {
  float up = clamp(dir.z, 0.0, 1.0);
  if (dir.z < horizonHeight(dir)) return uHills;
  return mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.45, up)) + vec3(stars(dir)) * 0.004;
}

vec3 shadeGround(vec3 point, vec3 origin, vec3 dir, float t) {
  vec3 albedo = groundAlbedo(point.xy, t);
  float viewLight = 0.25 + 0.75 * smoothstep(0.05, 0.45, -dir.z);
  vec3 light = lightOnSurface(point, vec3(0.0, 0.0, 1.0), origin);
  return albedo * (uConcrete * viewLight + light);
}

/* poleSpecular: блик стекла лампы на корпусе и слабое небо. */
vec3 poleSpecular(vec3 point, vec3 normal, vec3 dir, vec3 paint, float strength, vec3 head) {
  if (strength <= 0.0) return vec3(0.0);
  vec3 reflected = reflect(dir, normal);
  vec3 toHead = head - point;
  float distance = max(length(toHead), 1e-3);
  float alignment = max(dot(reflected, toHead / distance), 0.0);
  float lobe = pow(alignment, 48.0) * (8.0 / (1.0 + distance * 0.15));
  float peak = max(max(paint.x, paint.y), max(paint.z, 1e-6));
  vec3 tint = 0.45 + 0.55 * min(paint / peak, vec3(1.0));
  float sky = max(reflected.z, 0.0) * 0.004;
  return strength * tint * (uGlass * lobe + sky);
}

/* Ореолы дальних ламп: проступают дальше ~50 м (снято в игре), гаснут у края дальности вместе со столбом. */
vec3 coronaGlow(vec3 origin, vec3 dir) {
  if (uCorona.x < 0.5 || uCorona.y <= 0.0) return vec3(0.0);
  vec3 out3 = vec3(0.0);
  float width = 0.0045 * (1.0 + 0.35 * log2(1.0 + uCorona.z));
  for (int i = 0; i < ${HIGHWAY_MAX_POLES}; i++) {
    if (i >= uPoleCount) break;
    vec3 pole = uPoles[i];
    vec3 v = lampPositionOf(pole) - origin;
    float d = length(v);
    float visibility = clamp((d - uCorona.w) / (uCoronaEnd - uCorona.w), 0.0, 1.0) * poleVisibility(pole, origin);
    if (visibility <= 0.0) continue;
    float c = dot(v / d, dir);
    if (c < 0.995) continue;
    float angle = acos(clamp(c, -1.0, 1.0));
    out3 += uLightColour * exp(-pow(angle / width, 2.0)) * visibility * uCorona.y * 0.9;
  }
  return out3;
}

/* Стекло дальней лампы — точка света, видная всегда; вблизи её заменяет сам плафон. */
vec3 glassDots(vec3 origin, vec3 dir) {
  vec3 out3 = vec3(0.0);
  for (int i = 0; i < ${HIGHWAY_MAX_POLES}; i++) {
    if (i >= uPoleCount) break;
    vec3 pole = uPoles[i];
    vec3 v = lampPositionOf(pole) - origin;
    float d = length(v);
    float fade = smoothstep(20.0, 45.0, d) * poleVisibility(pole, origin);
    if (fade <= 0.0) continue;
    float c = dot(v / d, dir);
    if (c < 0.999) continue;
    float angle = acos(clamp(c, -1.0, 1.0));
    float width = 0.22 / d;
    out3 += uLightColour * uCalibration * exp(-pow(angle / width, 2.0)) * 1.2 * fade;
  }
  return out3;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 view = uInvProjection * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize((uCameraWorld * vec4(normalize(view.xyz / view.w), 0.0)).xyz);
  vec3 origin = uCameraWorld[3].xyz;

#ifdef OVERLAY
  /* Второй проход: ореолы дальних ламп поверх всего. */
  outColour = vec4(max(coronaGlow(origin, dir), vec3(0.0)), 1.0);
#else
  float t = dir.z < -1e-6 ? -origin.z / dir.z : 1e9;
  if (t <= 0.0) t = 1e9;
  // 0 небо, 1 земля, 2 металл, 3 стекло
  int surface = t < 1e8 ? 1 : 0;
  vec3 normal = vec3(0.0, 0.0, 1.0);
  int poleAt = -1;
  for (int i = 0; i < ${HIGHWAY_MAX_POLES}; i++) {
    if (i >= uPoleCount) break;
    vec3 pole = uPoles[i];
    if (poleVisibility(pole, origin) <= 0.0) continue;
    vec3 poleNormal;
    int part = hitPole(pole, origin, dir, t, poleNormal);
    if (part > 0) { surface = part + 1; normal = poleNormal; poleAt = i; }
  }

  vec3 colour;
  float depth = 1.0;
  if (surface == 0) {
    colour = shadeSky(dir);
  } else {
    vec3 point = origin + dir * t;
    if (surface == 3) {
      colour = uGlass;
    } else if (surface == 2) {
      vec3 pole = uPoles[poleAt];
      vec3 head = vec3(pole.x + pole.z * uHeadCentre.x, pole.y + uHeadCentre.y, uHeadCentre.z);
      vec3 light = lightOnSurface(point, normal, origin);
      colour = uSurface.y * uPolePaint * (uConcrete * 0.35 + light) + poleSpecular(point, normal, dir, uPolePaint, uPoleLook.x, head);
      /* Прозрачный корпус: за ним — земля или небо. */
      if (uPoleLook.y < 1.0) {
        float tGround = dir.z < -1e-6 ? -origin.z / dir.z : 1e9;
        vec3 behind = tGround > 0.0 && tGround < 1e8 ? shadeGround(origin + dir * tGround, origin, dir, tGround) : shadeSky(dir);
        colour = mix(behind, colour, uPoleLook.y);
        if (uPoleLook.y < 0.5) {
          if (tGround > 0.0 && tGround < 1e8) point = origin + dir * tGround;
          else surface = 0;
        }
      }
    } else {
      colour = shadeGround(point, origin, dir, t);
    }
    if (surface != 0) {
      vec3 forward = normalize((uCameraWorld * vec4(0.0, 0.0, -1.0, 0.0)).xyz);
      float z = max(dot(point - origin, forward), uNear);
      float ndcDepth = (uFar + uNear) / (uFar - uNear) - (2.0 * uFar * uNear) / ((uFar - uNear) * z);
      depth = clamp(ndcDepth * 0.5 + 0.5, 0.0, 1.0);
    }
  }
  colour += glassDots(origin, dir);
  gl_FragDepth = depth;
  outColour = vec4(max(colour, vec3(0.0)), 1.0);
#endif
}
`;

/* Сцена — до частиц; ореолы — после них, сложением. */
export const HIGHWAY_SCENE_FRAGMENT = `#define SCENE\n${HIGHWAY_SHADER_BODY}`;
export const HIGHWAY_OVERLAY_FRAGMENT = `#define OVERLAY\n${HIGHWAY_SHADER_BODY}`;

/* Тот же внешний угол, что у `lampCone` модели. */
const cosOuter = (degrees) =>
  Math.cos(
    Math.min(
      ((Math.min(89, Number(degrees) || 89) + LAMP_LIGHT_MODEL.coneMargin) *
        Math.PI) /
        180,
      Math.PI / 2,
    ),
  );

/* Коробка одного столба в его системе: от основания до плафона, с запасом на блеск и толщину линий. */
export function highwayPoleBounds(shape) {
  const reachX = [
    shape.pole.base,
    shape.pole.radius,
    shape.arm.from[0],
    shape.arm.to[0],
    shape.head.centre[0] - shape.head.radii[0],
  ];
  const reachY = Math.max(
    shape.pole.base,
    shape.head.radii[1],
    shape.head.radii[2],
  );
  const top = Math.max(
    shape.pole.height,
    shape.arm.from[2],
    shape.arm.to[2],
    shape.head.centre[2] + shape.head.radii[2],
  );
  return {
    min: [Math.min(...reachX, -shape.pole.base) - 0.1, -reachY - 0.1, -0.05],
    max: [Math.max(...reachX, shape.pole.base) + 0.1, reachY + 0.1, top + 0.1],
  };
}

/** Униформы шейдера по сцене (`highwayScene`): имя → значение. */
export function highwaySceneUniforms(scene) {
  const shape = scene.shape;
  const road = scene.road;
  const bounds = highwayPoleBounds(shape);
  const padded = scene.poles.slice(0, HIGHWAY_MAX_POLES);
  const poles = [
    ...padded,
    ...Array.from({ length: HIGHWAY_MAX_POLES - padded.length }, () => [
      0, 0, 1,
    ]),
  ];
  return {
    uModel: [
      LAMP_LIGHT_MODEL.quadratic,
      LAMP_LIGHT_MODEL.conePower,
      LAMP_LIGHT_MODEL.groundScale * LAMP_NIGHT.concreteLuminance,
      0,
    ],
    uLightColour: [...scene.light.colour],
    uLight: [
      scene.light.intensity,
      scene.light.falloff,
      scene.light.falloffExponent,
      cosOuter(scene.light.coneOuterAngle),
    ],
    uLightAxis: [
      -Math.sin((15 * Math.PI) / 180),
      0,
      -Math.cos((15 * Math.PI) / 180),
    ],
    uLampAt: [...shape.light],
    uGlass: [...scene.glass],
    uSkyZenith: [...LAMP_NIGHT.skyZenith],
    uSkyHorizon: [...LAMP_NIGHT.skyHorizon],
    uHills: [...LAMP_NIGHT.hills],
    uConcrete: [...LAMP_NIGHT.concrete],
    uSurface: [LAMP_NIGHT.asphalt, LAMP_NIGHT.metal, 0],
    uPole: [
      shape.pole.radius,
      shape.pole.height,
      shape.pole.base,
      shape.pole.baseHeight,
    ],
    uArmFrom: [...shape.arm.from, shape.arm.radius],
    uArmTo: [...shape.arm.to],
    uHeadCentre: [...shape.head.centre],
    uHeadRadii: [...shape.head.radii],
    uBoundMin: bounds.min,
    uBoundMax: bounds.max,
    uCorona: [
      scene.corona?.on ? 1 : 0,
      scene.corona?.intensity || 0,
      scene.corona?.size || 0,
      LAMP_LIGHT_MODEL.coronaFadeStart,
    ],
    uCoronaEnd: LAMP_LIGHT_MODEL.coronaFadeEnd,
    uCalibration: CALIBRATION_LUMINANCE,
    uPolePaint: [...scene.body.paint],
    uPoleLook: [0.12 * scene.body.metal ** 2, scene.body.opacity],
    uReach: [scene.reach, HIGHWAY_FADE],
    uPoleCount: scene.poles.length,
    uPoles: poles,
    uRoadA: [road.halfWidth, road.shoulder, road.edge, road.lane],
    uRoadB: [road.centre, road.line, road.dash, road.period],
    uRoadC: [road.albedo, road.ruts, 0, 0],
    uRoadTint: [...road.tint],
    uShoulder: [HIGHWAY_SHOULDER.albedo, ...HIGHWAY_SHOULDER.tint],
    uTerrain: [HIGHWAY_TERRAIN.albedo, ...HIGHWAY_TERRAIN.tint],
    uMarkWhite: [...MARK_WHITE],
    uMarkYellow: [...MARK_YELLOW],
  };
}
