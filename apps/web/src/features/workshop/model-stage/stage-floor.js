/*
 * Пол студии: круг, гаснущий к краю в прозрачность, с метровой сеткой вблизи — под предметом кадра.
 *
 * Один пол на всю мастерскую: его рисует кадр редакторов (`orbit-stage.js`) и кадр «NPC» (`npc-editor/npc-scene.js`), чтобы
 * модель стояла «на сеточке» одинаково везде (слово владельца 13.12.2026). Земля кадра — плоскость XY (Z вверх) у
 * редакторов и плоскость XZ (ось Y вверх, оси glTF) у кадра «NPC»: плоскость выбирает `createFloorMaterial`.
 *
 * Текст шейдера кадра редакторов — тот же, что был в `orbit-stage.js`, побайтно (запись вызовов GL `stage-upload-slices`
 * сверяет программу): другая плоскость и светлые линии — подменой в тексте, а не новым шейдером.
 */

import * as THREE from "three";

const FLOOR_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const FLOOR_FRAGMENT = /* glsl */ `
  uniform vec3 uCentre;
  uniform float uRadius;
  uniform vec3 uColour;
  uniform float uGrid;
  varying vec3 vWorld;
  void main() {
    float fade = 1.0 - smoothstep(uRadius * 0.45, uRadius, distance(vWorld.xy, uCentre.xy));
    vec2 cell = abs(fract(vWorld.xy / uGrid) - 0.5);
    float width = clamp(length(fwidth(vWorld.xy / uGrid)) * 1.2, 0.01, 0.25);
    float line = smoothstep(0.5 - width, 0.5, max(cell.x, cell.y)) * 0.45;
    gl_FragColor = vec4(uColour * (1.0 + 0.3 * line), fade * 0.9);
  }
`;

/* Пол студии: тёмный по умолчанию, светлый — под прозрачные и тёмные предметы обложек (`setBackdrop`); числа — отображаемые цвета. */
export const FLOOR_TONES = Object.freeze({
  dark: [0.085, 0.087, 0.093],
  light: [0.8, 0.8, 0.82],
});

/* Фрагментный шейдер под плоскость и светлые линии: подмена в тексте прежнего шейдера. */
function fragmentFor(plane, lines) {
  let source = FLOOR_FRAGMENT;
  if (plane === "xz")
    source = source
      .replaceAll("vWorld.xy", "vWorld.xz")
      .replaceAll("uCentre.xy", "uCentre.xz");
  if (lines > 0)
    source = source
      .replace(
        "uniform float uGrid;",
        "uniform float uGrid;\n  uniform vec3 uLineColour;\n  uniform float uLineStrength;",
      )
      .replace(
        "gl_FragColor = vec4(uColour * (1.0 + 0.3 * line), fade * 0.9);",
        "vec3 colour = uColour * (1.0 + 0.3 * line) + uLineColour * line * uLineStrength;\n    gl_FragColor = vec4(colour, fade * 0.9);",
      );
  return source;
}

/**
 * Материал пола: `plane` — `"xy"` (Z вверх, редакторы) или `"xz"` (Y вверх, оси glTF); `lines` — сила светлых линий сетки
 * (0 — прежний пол редакторов, линии на пару процентов светлее плиты). Юниформы: `uCentre`, `uRadius`, `uColour`, `uGrid`.
 */
export function createFloorMaterial({ plane = "xy", lines = 0 } = {}) {
  const uniforms = {
    uCentre: { value: new THREE.Vector3() },
    uRadius: { value: 40 },
    uColour: { value: new THREE.Color(...FLOOR_TONES.dark) },
    uGrid: { value: 1 },
  };
  if (lines > 0) {
    /* Светлые линии — тот же цвет воды, что у фона «Огня и взрывов» (`ptfx/matte-floor.js`, #c8ccd2). */
    uniforms.uLineColour = {
      value: new THREE.Color(200 / 255, 204 / 255, 210 / 255),
    };
    uniforms.uLineStrength = { value: lines };
  }
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FLOOR_VERTEX,
    fragmentShader: fragmentFor(plane, lines),
    transparent: true,
    depthWrite: false,
  });
}
