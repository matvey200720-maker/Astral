/*
 * Материал подложки порталов с небом (`portal-sky.js`): цвет берётся из граней куба по направлению взгляда, ниже горизонта — запасной цвет
 * (землю не придумываем). Пиксели граней уже готовы к экрану, поэтому ни тонмаппинга, ни перевода цветов. Рисуется, как запасная подложка,
 * первой и без глубины.
 */
import * as THREE from "three";

const VERTEX = `varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/* Грань смотрит вперёд `f`, вправо — `r`; вверх — их произведение (как у шейдера неба). */
const FRAGMENT = `uniform sampler2D north, east, south, west, zenith;
uniform vec3 ground;
varying vec3 vWorld;
vec3 face(sampler2D map, vec3 d, vec3 f, vec3 r) {
  vec3 u = cross(r, f);
  return texture2D(map, vec2(dot(d, r), dot(d, u)) / dot(d, f) * 0.5 + 0.5).rgb;
}
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  vec3 a = abs(d);
  vec3 colour;
  if (d.z < 0.0) colour = ground;
  else if (a.z >= a.x && a.z >= a.y) colour = face(zenith, d, vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0));
  else if (a.y >= a.x) colour = d.y > 0.0 ? face(north, d, vec3(0.0, 1.0, 0.0), vec3(1.0, 0.0, 0.0)) : face(south, d, vec3(0.0, -1.0, 0.0), vec3(-1.0, 0.0, 0.0));
  else colour = d.x > 0.0 ? face(east, d, vec3(1.0, 0.0, 0.0), vec3(0.0, -1.0, 0.0)) : face(west, d, vec3(-1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0));
  gl_FragColor = vec4(colour, 1.0);
}`;

/** Грани по порядку `SKY_FACES` (север, восток, юг, запад, зенит); `ground` — цвет `0xRRGGBB`, как на экране. */
export function createSkyMaterial([north, east, south, west, zenith], ground) {
  const channel = (shift) => ((ground >> shift) & 255) / 255;
  return new THREE.ShaderMaterial({
    uniforms: {
      north: { value: north },
      east: { value: east },
      south: { value: south },
      west: { value: west },
      zenith: { value: zenith },
      ground: { value: new THREE.Vector3(channel(16), channel(8), channel(0)) },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
}
