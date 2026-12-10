/*
 * Кадр «Проблесковые маячки»: полицейская машина из игры игрока ночью на
 * матовом полу, и маячки на ней мигают по записи игры с настройками работы
 * (`applyVehicleSirens` — теми же значениями, что уедут в игру).
 *
 * Рисует тот же рисовальщик, что кадр дыма (`createPtfxRenderer`, общий
 * контекст окна): пол — своим шейдером со светом маячков, машина и ореолы —
 * своими объектами, свечение — блумом кадра. Цикл кадров — только пока кадр
 * на экране (`start`/`stop`) и не чаще 60 кадров в секунду; на паузе и без
 * машины кадр стоит.
 */

import * as THREE from "three";
import {
  INVERSE_FILMIC_GLSL,
  filmicUniforms,
  matteFloorUniforms,
} from "../../../../components/desktop/workshop/ptfx/matte-floor.js";
import { sceneLighting } from "../../../../components/desktop/workshop/ptfx/ptfx-lighting.js";
import { createPtfxRenderer } from "../../../../components/desktop/workshop/ptfx/ptfx-renderer.js";
import { createStageCamera } from "../../model-stage/stage-camera.js";
import { createSirenCar, parseSirenCar } from "./siren-car.js";
import {
  SIREN_LIGHT_GLSL,
  sirenFrame,
  sirenLightUniforms,
  writeSirenLights,
} from "./siren-lights.js";

const HOUR = 13;
const FOV = 36;
const FRAME_MS = 1000 / 60 - 3;
const MAX_STEP = 0.05;
/* Дольше этого кадры не стоят без `stop()`: больший разрыв — окно спало. */
const MAX_CLOCK_STEP = 1;
const CORONA_SLOTS = 20;
const GRID = Object.freeze([0.5, 2.5, 0.2, 8]);

/* Машина боком спереди-справа: видна крыша с маячком, решётка и ливрея. */
const FRAME = Object.freeze({
  target: [0, 0.15, 0.85],
  width: 7.6,
  height: 3.5,
  view: { yaw: 2.42, pitch: 0.2, zoom: 1 },
});

function cameraFrame(aspect) {
  const tanY = Math.tan((FOV * Math.PI) / 360);
  const fit = () =>
    Math.max(
      FRAME.width / 2 / (tanY * Math.max(0.2, aspect())),
      FRAME.height / 2 / tanY,
    );
  return {
    target: [...FRAME.target],
    radius: fit(),
    view: FRAME.view,
    zoomRange: [0.3, 2],
    pitchRange: [-0.02, 1.25],
    distance: (zoom) => fit() * zoom,
    fov: FOV,
    bounds: { min: [-24, -24, 0.15], max: [24, 24, 14] },
    floor: 0.15,
  };
}

/* Матовый фон (`matte-floor.js`) плюс свет маячков на земле — в HDR, поверх. */
const FLOOR_FRAGMENT = /* glsl */ `
precision highp float;
uniform mat4 uInvProjection;
uniform mat4 uCameraWorld;
uniform vec4 uFilmic0;
uniform vec4 uFilmic1;
uniform float uGamma;
uniform float uExposure;
uniform vec3 uMatteFrom;
uniform vec3 uMatteTo;
uniform vec3 uGridColour;
uniform vec4 uGrid;
uniform float uGridFade;
in vec2 vUv;
out vec4 outColour;
${INVERSE_FILMIC_GLSL}
${SIREN_LIGHT_GLSL}
float gridLines(vec2 point, float step) {
  vec2 cell = point / step;
  vec2 width = max(fwidth(cell), vec2(1e-5));
  vec2 line = abs(fract(cell - 0.5) - 0.5) / width;
  return 1.0 - min(min(line.x, line.y), 1.0);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 view = uInvProjection * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize((uCameraWorld * vec4(normalize(view.xyz / view.w), 0.0)).xyz);
  vec3 origin = uCameraWorld[3].xyz;
  float diagonal = clamp((vUv.x + (1.0 - vUv.y)) * 0.5, 0.0, 1.0);
  vec3 display = mix(uMatteFrom, uMatteTo, diagonal);
  vec3 ground = vec3(0.0);
  bool hit = dir.z < -1e-5;
  float fade = 0.0;
  if (hit) {
    float t = -origin.z / dir.z;
    ground = origin + dir * t;
    fade = 1.0 - smoothstep(uGrid.w, uGridFade, length(ground.xy));
    float line = max(gridLines(ground.xy, uGrid.x) * 0.55, gridLines(ground.xy, uGrid.y));
    display = mix(display, uGridColour, clamp(line * uGrid.z * fade, 0.0, 1.0));
  }
  vec3 hdr = vec3(inverseFilmic(display.r), inverseFilmic(display.g), inverseFilmic(display.b)) / uExposure;
  if (hit) {
    /* Мокрый на вид асфальт: свет маячков ложится пятном и чуть бликует. */
    hdr += sirenLighting(ground, vec3(0.0, 0.0, 1.0), normalize(origin - ground), vec3(0.11), 0.35, 40.0) * fade;
  }
  gl_FragDepth = 1.0;
  outColour = vec4(hdr, 1.0);
}
`;

const CORONA_VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uRadius;
uniform float uPull;
in vec3 position;
out vec2 vQuad;
void main() {
  vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  /* pull — как в игре: ореол вытягивается к камере, чтобы стекло его не резало. */
  centre.xyz += normalize(-centre.xyz) * uPull;
  vQuad = position.xy;
  gl_Position = projectionMatrix * (centre + vec4(position.xy * uRadius, 0.0, 0.0));
}
`;

const CORONA_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uColour;
in vec2 vQuad;
out vec4 outColour;
void main() {
  float r2 = dot(vQuad, vQuad);
  if (r2 > 1.0) discard;
  float glow = exp(-r2 * 22.0) + 0.2 * exp(-r2 * 4.0);
  outColour = vec4(uColour * glow * (1.0 - r2), 1.0);
}
`;

function createCoronas() {
  const group = new THREE.Group();
  group.name = "siren-coronas";
  const geometry = new THREE.PlaneGeometry(2, 2);
  const slots = Array.from({ length: CORONA_SLOTS }, () => {
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: CORONA_VERTEX,
      fragmentShader: CORONA_FRAGMENT,
      uniforms: {
        uColour: { value: new THREE.Vector3() },
        uRadius: { value: 0.3 },
        uPull: { value: 0.2 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    group.add(mesh);
    return mesh;
  });
  return {
    object: group,
    set(list) {
      slots.forEach((mesh, index) => {
        const item = list[index];
        mesh.visible = Boolean(item);
        if (!item) return;
        mesh.position.set(...item.position);
        mesh.material.uniforms.uColour.value.set(...item.colour);
        mesh.material.uniforms.uRadius.value = item.radius;
        mesh.material.uniforms.uPull.value = item.pull;
      });
    },
    dispose() {
      geometry.dispose();
      for (const mesh of slots) mesh.material.dispose();
    },
  };
}

function lightingFor() {
  const base = sceneLighting({ light: null, hour: HOUR });
  /* Блум сильнее, чем у кадра дыма: свечение маячков и есть предмет кадра. */
  return {
    ...base,
    particleExposure: 1,
    post: { ...base.post, bloomIntensity: 0.5, bloomThreshold: 0.95 },
  };
}

/**
 * Сцена на холсте. `onStatus({ car, failure })` — есть ли машина и что не
 * собралось; `onCamera(mode, info)` — режим общей камеры.
 */
export function createVehicleSirensScene({
  canvas,
  onStatus = null,
  onCamera = null,
  share = true,
  paused = false,
}) {
  const lighting = lightingFor();
  const renderer = createPtfxRenderer({ canvas, lighting, share });
  const shared = {
    uEye: { value: new THREE.Vector3() },
    uFilmic0: { value: new THREE.Vector4() },
    uFilmic1: { value: new THREE.Vector4() },
    uGamma: { value: 2.2 },
    uExposure: { value: 1 },
    ...sirenLightUniforms(),
  };
  const filmic = filmicUniforms(lighting);
  shared.uFilmic0.value.set(...filmic.uFilmic0);
  shared.uFilmic1.value.set(...filmic.uFilmic1);
  shared.uGamma.value = filmic.uGamma;
  shared.uExposure.value = filmic.uExposure;
  const floorUniforms = matteFloorUniforms(lighting, { grid: GRID, fade: 22 });
  const coronas = createCoronas();

  let size = { width: 0, height: 0, ratio: 1 };
  let car = null;
  let carTicket = 0;
  let failure = "";
  let entry = null;
  let clock = 0;
  let stopped = Boolean(paused);
  let lit = true;
  let running = false;
  let frame = 0;
  let last = 0;
  let drawnAt = Number.NEGATIVE_INFINITY;
  let dirty = true;
  let stillFrame = 0;
  let disposed = false;
  let shown = { levels: new Map(), lights: [], coronas: [] };

  const aspectOf = () =>
    size.width && size.height ? size.width / size.height : 16 / 9;
  const eye = createStageCamera({
    camera: renderer.camera,
    canvas,
    up: "z",
    memoryKey: "workshop:vehicle-sirens",
    onChange: () => {
      dirty = true;
      wake();
    },
    onKick: () => wake(),
    onMode: (mode, info) => onCamera?.(mode, info),
  });
  eye.setFrame(cameraFrame(aspectOf));

  const report = () => onStatus?.({ car: Boolean(car), failure });

  function draw() {
    eye.apply();
    renderer.camera.updateMatrixWorld(true);
    const camera = renderer.camera.position;
    shared.uEye.value.copy(camera);
    shown =
      car && entry
        ? sirenFrame({
            entry,
            positions: car.sirens,
            time: clock,
            camera,
            on: lit,
          })
        : { levels: new Map(), spins: new Map(), lights: [], coronas: [] };
    writeSirenLights(shared, shown.lights);
    car?.setGlow(shown.levels);
    car?.setSpins(shown.spins);
    coronas.set(shown.coronas);
    renderer.setSceneShader({
      fragmentShader: FLOOR_FRAGMENT,
      uniforms: {
        ...floorUniforms,
        uSirenCount: shared.uSirenCount.value,
        uSirenPosition: shared.uSirenPosition.value,
        uSirenColour: shared.uSirenColour.value,
        uSirenAxis: shared.uSirenAxis.value,
        uSirenShape: shared.uSirenShape.value,
      },
    });
    renderer.render([], [], null, []);
    dirty = false;
  }

  /* Мигаем, пока не на паузе и есть что показать. */
  const animating = () => Boolean(car && entry) && !stopped;

  function tick(now) {
    frame = 0;
    if (!running) return;
    if (now - drawnAt < FRAME_MS && animating()) {
      schedule();
      return;
    }
    drawnAt = now;
    const real = (now - (last || now)) / 1000;
    last = now;
    if (eye.moving()) eye.step(Math.min(real, MAX_STEP));
    if (animating()) {
      /* Мигание идёт по настоящему времени и на редких кадрах: иначе на слабом ПК маячки «замедлялись» бы. */
      clock += Math.min(real, MAX_CLOCK_STEP);
      draw();
    } else if (dirty || eye.moving()) draw();
    schedule();
  }

  function schedule() {
    if (running && !frame && (animating() || dirty || eye.moving()))
      frame = requestAnimationFrame(tick);
  }

  /* Кадр стоит (окно в фоне, кадр за краем) — правка рисуется неподвижным кадром. */
  function wake() {
    if (running) {
      schedule();
      return;
    }
    if (stillFrame || disposed) return;
    stillFrame = window.setTimeout(() => {
      stillFrame = 0;
      if (!running && dirty && !disposed) draw();
    }, 0);
  }

  function mount(asset) {
    car?.dispose();
    car = createSirenCar(asset, shared);
    renderer.setSceneObjects([car.object, coronas.object]);
    failure = "";
    dirty = true;
    report();
    wake();
  }

  function resize(width, height, ratio = 1) {
    const next = {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
      ratio,
    };
    if (
      next.width === size.width &&
      next.height === size.height &&
      next.ratio === size.ratio
    )
      return;
    size = next;
    renderer.resize(size.width, size.height, ratio);
    dirty = true;
    wake();
  }

  return {
    resize,
    /** Машина из игры игрока: ответ `readVehicleSirensCar` (`{ glb, car }`) или `null` — в кадре один пол. */
    setCar(next) {
      const ticket = ++carTicket;
      if (!next?.glb) {
        car?.dispose();
        car = null;
        renderer.setSceneObjects([]);
        dirty = true;
        report();
        wake();
        return;
      }
      parseSirenCar(next.glb, next.car || {})
        .then((asset) => {
          if (disposed || ticket !== carTicket) return;
          mount(asset);
        })
        .catch((error) => {
          if (disposed || ticket !== carTicket) return;
          failure = String(error?.message || error);
          report();
        });
    },
    /** Запись маячков с настройками работы (`applyVehicleSirens`). */
    setEntry(next) {
      entry = next || null;
      dirty = true;
      wake();
    },
    setPaused(value) {
      stopped = Boolean(value);
      dirty = true;
      wake();
    },
    /** Маячки горят или выключены (видна сама машина). */
    setLit(value) {
      lit = Boolean(value);
      dirty = true;
      wake();
    },
    setView: (view) => eye.setView(view),
    resetView: () => eye.reset(),
    toggleFly: () => eye.toggleFly(),
    setSpeed: (speed) => eye.setSpeed(speed),
    start() {
      running = true;
      last = 0;
      schedule();
    },
    stop() {
      running = false;
      eye.releaseKeys();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    },
    /* Прогнать часы вперёд без показа и нарисовать (стенд и снимок). */
    seek(seconds) {
      clock = Math.max(0, Number(seconds) || 0);
      dirty = true;
      wake();
    },
    renderNow: () => draw(),
    stats: () => ({
      running,
      paused: stopped,
      car: Boolean(car),
      failure,
      clock,
      lights: shown.lights.length,
      coronas: shown.coronas.length,
      lit: [...shown.levels]
        .filter(([, level]) => level > 0.5)
        .map(([siren]) => siren),
      model: car?.stats() || null,
      entry: entry
        ? { id: entry.id, bpm: entry.bpm, falloffMax: entry.falloffMax }
        : null,
    }),
    dispose() {
      disposed = true;
      running = false;
      if (frame) cancelAnimationFrame(frame);
      if (stillFrame) window.clearTimeout(stillFrame);
      eye.dispose();
      car?.dispose();
      coronas.dispose();
      renderer.dispose();
    },
  };
}
