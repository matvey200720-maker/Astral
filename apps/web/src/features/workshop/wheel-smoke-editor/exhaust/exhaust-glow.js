/*
 * Отсвет вспышки выхлопа на полу кадра — тот самый свет `ptxu_Light`
 * (`exhaust-light.js`), что падает на кузов. Матовый фон пола рисует шейдер
 * сцены, а свет добавляется поверх него отдельной плоскостью чуть выше пола
 * (в HDR, сложением), с глубиной: машина и частицы встают поверх.
 */

import * as THREE from "three";
import {
  FIRE_LIGHT_GLSL,
  createFireUniforms,
  writeFireUniforms,
} from "./exhaust-light.js";

/* Плоскость шире любой дальности света у выхлопа, на 3 мм выше пола. */
const SIZE = 16;
const HEIGHT = 0.003;
/* Сколько света отдаёт тёмный асфальт кадра. */
const FLOOR_ALBEDO = 0.14;

const VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec3 uEye;
in vec3 position;
out vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uEye;
uniform float uExposure;
uniform float uAlbedo;
in vec3 vWorld;
out vec4 outColour;
${FIRE_LIGHT_GLSL}
void main() {
  vec3 light = fireLight(vWorld, vec3(0.0, 0.0, 1.0), normalize(uEye - vWorld), 0.06, 24.0);
  outColour = vec4(light * uAlbedo / uExposure, 1.0);
}
`;

export function createExhaustFloorGlow() {
  const uniforms = {
    ...createFireUniforms(),
    uEye: { value: new THREE.Vector3() },
    uExposure: { value: 1 },
    uAlbedo: { value: FLOOR_ALBEDO },
  };
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE);
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const object = new THREE.Mesh(geometry, material);
  object.name = "wheel-smoke-fire-floor";
  object.position.z = HEIGHT;
  object.frustumCulled = false;
  object.renderOrder = -1;
  object.visible = false;
  return {
    object,
    /** Огни кадра; без огней плоскость не рисуется. */
    setLights(lights) {
      writeFireUniforms(uniforms, lights);
      object.visible = Boolean(lights?.length);
    },
    setEye(position) {
      uniforms.uEye.value.set(position.x, position.y, position.z);
    },
    setExposure(value) {
      if (Number.isFinite(value) && value > 0) uniforms.uExposure.value = value;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
