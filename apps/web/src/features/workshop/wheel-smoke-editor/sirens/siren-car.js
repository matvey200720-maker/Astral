/*
 * Машина кадра маячков: разбор GLB (`readVehicleSirensCar`) и объекты сцены.
 *
 * Стёкла маячка (`lamp_N`) — свой лист игры; горящая кость N светит этим же
 * листом (цвет стекла берётся из текстуры машины, а не из настроек, как в
 * игре). Отражатели прожекторов (`part_N`) крутятся вокруг своей кости. Свет
 * огней на кузов считается тем же шейдером, что на пол (`siren-lights.js`).
 * Студийный свет приглушён: маячки должны быть видны.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { INVERSE_FILMIC_GLSL } from "../../../../components/desktop/workshop/ptfx/matte-floor.js";
import { SIREN_LIGHT_GLSL } from "./siren-lights.js";

const PART_NAME = /^(lamp|part)_(\d{1,2})/;

/** GLB и опись машины → сетки кадра: кузов, стёкла по сиренам, отражатели и колесо. */
export async function parseSirenCar(glb, car) {
  const gltf = await new Promise((resolve, reject) =>
    new GLTFLoader().parse(glb, "", resolve, reject),
  );
  const materials = [];
  const index = new Map();
  const meshes = [];
  const wheel = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return;
    const source = object.material;
    let at = index.get(source);
    if (at === undefined) {
      at = materials.length;
      index.set(source, at);
      const extras = source.userData || {};
      if (source.map) source.map.anisotropy = 8;
      materials.push({
        role: extras.role || "trim",
        colour: extras.colour || null,
        texture: source.map || null,
      });
    }
    const attributes = object.geometry.attributes;
    const part = PART_NAME.exec(object.name);
    const entry = {
      positions: attributes.position.array,
      normals: attributes.normal?.array || null,
      uvs: attributes.uv?.array || null,
      indices: object.geometry.index.array,
      material: at,
      kind: /^wheel/.test(object.name) ? "wheel" : part ? part[1] : "body",
      siren: part ? Number(part[2]) : 0,
    };
    (entry.kind === "wheel" ? wheel : meshes).push(entry);
  });
  if (!meshes.some((mesh) => mesh.kind === "lamp"))
    throw new Error("в модели машины нет стёкол маячка");
  return {
    name: car.name,
    wheels: car.wheels,
    bounds: car.bounds,
    sirens: new Map(
      (car.sirens || []).map((item) => [item.index, item.position]),
    ),
    materials,
    meshes,
    wheelMeshes: wheel,
  };
}

/* Поверхности по роли: x — сколько студийного света берёт, y — блик, z — узость блика, w — отражение по Френелю. */
const SURFACES = Object.freeze({
  paint: [1, 0.55, 90, 0.9],
  trim: [0.9, 0.14, 30, 0.25],
  glass: [0.6, 0.9, 160, 1],
  interior: [0.8, 0.02, 8, 0.05],
  lights: [1, 0.6, 120, 0.6],
  lamp: [1, 0.7, 140, 0.8],
  badge: [1, 0.7, 60, 0.6],
  decal: [1, 0.5, 80, 0.7],
  tyre: [0.85, 0.05, 12, 0.08],
  rim: [1, 0.9, 70, 0.75],
});
const GLASS_ALPHA = 0.5;
/* Во сколько светится стекло горящей сирены (HDR: свечение делает блум). */
const LAMP_GLOW = 7;
/* Доля студийного света: ночь, чтобы маячки читались. */
const STUDIO = 0.42;

const VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
in vec3 normal;
in vec2 uv;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uEye;
uniform vec3 uColour;
uniform vec4 uSurface;
uniform float uAlpha;
uniform float uGlow;
uniform float uStudio;
uniform vec4 uFilmic0;
uniform vec4 uFilmic1;
uniform float uGamma;
uniform float uExposure;
uniform sampler2D uMap;
uniform float uHasMap;
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
out vec4 outColour;
${INVERSE_FILMIC_GLSL}
${SIREN_LIGHT_GLSL}
const vec3 KEY = vec3(-0.42, 0.33, 0.85);
const vec3 FILL = vec3(0.62, -0.52, 0.33);
const vec3 BOX = vec3(-0.18, 0.12, 0.98);

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 v = normalize(uEye - vWorld);
  vec3 key = normalize(KEY);
  float hemi = 0.5 + 0.5 * n.z;
  vec3 albedo = uColour;
  float alpha = uAlpha;
  vec3 texel = vec3(1.0);
  if (uHasMap > 0.5) {
    vec4 sampled = texture(uMap, vUv);
    texel = sampled.rgb;
    albedo *= sampled.rgb;
    alpha *= sampled.a;
  }
  vec3 lit = albedo * (0.16 + 0.3 * hemi + 0.72 * max(dot(n, key), 0.0) + 0.22 * max(dot(n, normalize(FILL)), 0.0)) * uSurface.x;
  vec3 r = reflect(-v, n);
  vec3 env = mix(vec3(0.015), vec3(0.4), smoothstep(-0.1, 0.5, r.z));
  env += vec3(1.4) * smoothstep(0.86, 0.97, dot(r, normalize(BOX)));
  float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 spec = vec3(uSurface.y * pow(max(dot(n, normalize(key + v)), 0.0), uSurface.z));
  vec3 colour = (lit + env * fresnel * uSurface.w + spec) * uStudio;
  colour = 1.0 - exp(-colour * 1.1);
  vec3 display = pow(clamp(colour, 0.0, 1.0), vec3(1.0 / 2.2));
  vec3 hdr = vec3(inverseFilmic(display.r), inverseFilmic(display.g), inverseFilmic(display.b)) / uExposure;
  /* Свет маячков — на кузов и обратно в глаз, в HDR, поверх студии. */
  hdr += sirenLighting(vWorld, n, v, albedo, uSurface.y, uSurface.z);
  /* Горящее стекло светится листом машины. */
  hdr += texel * uGlow;
  outColour = vec4(hdr, alpha);
}
`;

function srgbToLinear(value) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function linearColour(hex) {
  const text = /^#[0-9a-f]{6}$/i.test(String(hex || "")) ? hex : "#808080";
  const channel = (at) =>
    srgbToLinear(parseInt(text.slice(at, at + 2), 16) / 255);
  return new THREE.Vector3(channel(1), channel(3), channel(5));
}

function material(role, map, hex, shared) {
  const blend =
    role === "glass" || (map && (role === "badge" || role === "decal"));
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...shared,
      uColour: { value: linearColour(map ? "#ffffff" : hex || "#808080") },
      uSurface: {
        value: new THREE.Vector4(...(SURFACES[role] || SURFACES.trim)),
      },
      uAlpha: { value: role === "glass" ? GLASS_ALPHA : 1 },
      uGlow: { value: 0 },
      uStudio: { value: STUDIO },
      uMap: { value: map },
      uHasMap: { value: map ? 1 : 0 },
    },
    transparent: Boolean(blend),
    depthTest: true,
    depthWrite: !blend,
    side: role === "glass" ? THREE.DoubleSide : THREE.FrontSide,
    blending: blend ? THREE.NormalBlending : THREE.NoBlending,
  });
}

function geometryOf(mesh, offset = null) {
  const geometry = new THREE.BufferGeometry();
  const positions = offset
    ? Float32Array.from(mesh.positions, (value, at) => value - offset[at % 3])
    : mesh.positions;
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  if (mesh.normals)
    geometry.setAttribute("normal", new THREE.BufferAttribute(mesh.normals, 3));
  if (mesh.uvs)
    geometry.setAttribute("uv", new THREE.BufferAttribute(mesh.uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  if (!mesh.normals) geometry.computeVertexNormals();
  return geometry;
}

/* Тень под машиной — мягкий прямоугольник. */
const SHADOW_VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
out vec3 vLocal;
void main() {
  vLocal = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;
const SHADOW_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec2 uHalf;
in vec3 vLocal;
out vec4 outColour;
void main() {
  vec2 edge = abs(vLocal.xy) / uHalf;
  float shade = (1.0 - smoothstep(0.55, 1.0, max(edge.x, edge.y * 0.92))) * 0.7;
  outColour = vec4(0.0, 0.0, 0.0, shade);
}
`;

/**
 * Машина на сцене. `shared` — общие униформы кадра (свет, глаз, кривая).
 * Возвращает объект и ручки: свечение стёкол и поворот отражателей по сиренам.
 */
export function createSirenCar(asset, shared) {
  const root = new THREE.Group();
  root.name = "vehicle-sirens-car";
  const disposables = [];
  const keep = (item) => {
    disposables.push(item);
    return item;
  };
  const shared_ = new Map();
  const materialOf = (at) => {
    if (!shared_.has(at)) {
      const info = asset.materials[at] || {};
      if (info.texture) keep(info.texture);
      shared_.set(
        at,
        keep(material(info.role, info.texture, info.colour, shared)),
      );
    }
    return shared_.get(at);
  };
  const lamps = new Map();
  const lampMaterial = (siren, at) => {
    const key = `${siren}|${at}`;
    if (!lamps.has(key)) {
      const info = asset.materials[at] || {};
      if (info.texture) keep(info.texture);
      lamps.set(key, {
        siren,
        material: keep(material("lamp", info.texture, info.colour, shared)),
      });
    }
    return lamps.get(key).material;
  };
  const rotors = new Map();
  const add = (parent, mesh, chosen, offset = null) => {
    const object = new THREE.Mesh(keep(geometryOf(mesh, offset)), chosen);
    object.frustumCulled = false;
    if (chosen.transparent) object.renderOrder = -1;
    parent.add(object);
  };

  for (const mesh of asset.meshes) {
    if (mesh.kind === "lamp")
      add(root, mesh, lampMaterial(mesh.siren, mesh.material));
    else if (mesh.kind === "part" && asset.sirens.has(mesh.siren)) {
      const pivot = asset.sirens.get(mesh.siren);
      let rotor = rotors.get(mesh.siren);
      if (!rotor) {
        rotor = new THREE.Group();
        rotor.position.set(...pivot);
        rotors.set(mesh.siren, rotor);
        root.add(rotor);
      }
      add(rotor, mesh, materialOf(mesh.material), pivot);
    } else add(root, mesh, materialOf(mesh.material));
  }

  for (const wheel of asset.wheels) {
    const side = wheel.position[0] >= 0 ? 1 : -1;
    const mirror = new THREE.Group();
    mirror.position.set(...wheel.position);
    if (side > 0) mirror.scale.x = -1;
    for (const part of asset.wheelMeshes)
      add(mirror, part, materialOf(part.material));
    root.add(mirror);
  }

  const bounds = asset.bounds;
  const halfX = (bounds.max[0] - bounds.min[0]) / 2 + 0.22;
  const halfY = (bounds.max[1] - bounds.min[1]) / 2 + 0.2;
  const shadow = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(halfX * 2, halfY * 2)),
    keep(
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SHADOW_VERTEX,
        fragmentShader: SHADOW_FRAGMENT,
        uniforms: { uHalf: { value: new THREE.Vector2(halfX, halfY) } },
        transparent: true,
        depthTest: true,
        depthWrite: false,
      }),
    ),
  );
  shadow.position.set(0, (bounds.max[1] + bounds.min[1]) / 2, 0.002);
  shadow.frustumCulled = false;
  shadow.renderOrder = -2;
  root.add(shadow);

  return {
    object: root,
    sirens: asset.sirens,
    /** Свечение стёкол: `levels` — яркость 0…1 по номеру сирены. */
    setGlow(levels) {
      for (const lamp of lamps.values())
        lamp.material.uniforms.uGlow.value =
          (levels.get(lamp.siren) || 0) * LAMP_GLOW;
    },
    /** Повороты отражателей: радианы вокруг вертикали по номеру сирены. */
    setSpins(spins) {
      for (const [siren, rotor] of rotors)
        rotor.rotation.z = spins.get(siren) || 0;
    },
    stats: () => ({
      lamps: new Set([...lamps.values()].map((lamp) => lamp.siren)).size,
      rotors: rotors.size,
    }),
    dispose() {
      for (const item of new Set(disposables)) item.dispose();
      disposables.length = 0;
    },
  };
}
