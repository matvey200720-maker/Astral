/*
 * Кадр плитки «Деревья»: дерево из игры игрока на матовом полу и рой листьев
 * вокруг его кроны.
 *
 * Дерево — модель игры (`readTreeFrame` → GLB): листва вырезом по листу,
 * кора непрозрачная, теневая сетка `trees_shadow_proxy` в кадр не идёт. Рой —
 * правила частиц ядра игрока, собранные тем же заказом, что уйдёт установщику
 * (`leaves/leaf-swarm.js`); сцена даёт ему то, что он просит: `addParticles`
 * и `invalidate`. Рисует их тот же рисовальщик частиц, что у «Настройки
 * автомобиля» (`createPtfxRenderer`).
 *
 * Свет — таймцикл игрока (`base.light`) на выбранный час: ночью листва кадра
 * темна, листья роя не светятся. Камера — общая на всю мастерскую
 * (`stage-camera.js`); она встаёт к кроне ближе пятнадцати метров — дальше
 * листья дуба и фикуса игра не рисует.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  INVERSE_FILMIC_GLSL,
  MATTE_FLOOR_FRAGMENT,
  filmicUniforms,
  matteFloorUniforms,
} from "../../../components/desktop/workshop/ptfx/matte-floor.js";
import { sceneLighting } from "../../../components/desktop/workshop/ptfx/ptfx-lighting.js";
import { createPtfxRenderer } from "../../../components/desktop/workshop/ptfx/ptfx-renderer.js";
import { createStageCamera } from "../model-stage/stage-camera.js";

export const TREE_FRAME_HOUR = 13;
const FOV = 38;
const MAX_STEP = 0.05;
/* Предел частоты идущего кадра (запас 3 мс — как у `stage-loop.js`). */
const FRAME_MS = 1000 / 60 - 3;
/* Камера у кроны: дальше 15 м дуб и фикус игра не рисует (`leaf-swarm.js`). */
const CROWN_REACH = 14;
/* У дерева шире 28 м глаз встаёт у края кроны, но не дальше этого. */
const CROWN_REACH_MAX = 22;
const MIN_REACH = 5;
const GRID = Object.freeze([0.5, 2.5, 0.3, 14]);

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
uniform vec3 uSun;
uniform float uDay;
uniform vec3 uColour;
uniform float uLeaf;
uniform float uCutoff;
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
void main() {
  vec3 albedo = uColour;
  float alpha = 1.0;
  if (uHasMap > 0.5) {
    vec4 texel = texture(uMap, vUv);
    albedo *= texel.rgb;
    alpha = texel.a;
  }
  /* Листва — вырез по листу, как в игре. */
  if (uLeaf > 0.5 && alpha < uCutoff) discard;
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  float hemi = 0.5 + 0.5 * n.z;
  float key = max(dot(n, -uSun), 0.0);
  /* Листва просвечивает: с обратной стороны от солнца она не чернеет. */
  float back = uLeaf > 0.5 ? 0.28 * max(dot(-n, -uSun), 0.0) : 0.0;
  vec3 lit = albedo * (0.2 + 0.34 * hemi + 0.8 * key + back);
  vec3 colour = 1.0 - exp(-lit * 1.15);
  colour *= uDay;
  vec3 display = pow(clamp(colour, 0.0, 1.0), vec3(1.0 / 2.2));
  vec3 hdr = vec3(inverseFilmic(display.r), inverseFilmic(display.g), inverseFilmic(display.b)) / uExposure;
  outColour = vec4(hdr, 1.0);
}
`;

/* Свет кадра на час: дневной коэффициент относительно полудня той же погоды — ночью листва тёмная, а не светится. */
function dayFactor(light, hour) {
  const noon = sceneLighting({ light, hour: TREE_FRAME_HOUR }).post
    .sceneLuminance;
  const now = sceneLighting({ light, hour }).post.sceneLuminance;
  if (!(noon > 0)) return 1;
  return Math.min(1, Math.max(0.07, (now / noon) ** 0.42));
}

/* Подгонка света частиц и блума кадра (стенд разработки: `scene.tune`). */
const tuning = {
  particleExposure: 0.3,
  bloomIntensity: 0.12,
  bloomThreshold: 3,
};

function lightingFor(light, hour) {
  const base = sceneLighting({ light, hour });
  return {
    ...base,
    particleExposure: tuning.particleExposure,
    post: {
      ...base.post,
      bloomIntensity: tuning.bloomIntensity,
      bloomThreshold: tuning.bloomThreshold,
    },
  };
}

function treeMaterial(source, shared) {
  const role =
    source.userData?.role || (source.alphaTest > 0 ? "leaf" : "bark");
  const leaf = role === "leaf";
  const map = source.map || null;
  if (map) map.anisotropy = 8;
  /* Цвет материала GLTFLoader кладёт уже линейным; с листом он множитель — белый. */
  const colour = map
    ? [1, 1, 1]
    : [source.color.r, source.color.g, source.color.b];
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...shared,
      uColour: {
        value: new THREE.Vector3(...colour),
      },
      uLeaf: { value: leaf ? 1 : 0 },
      uCutoff: { value: source.alphaTest || 0.4 },
      uMap: { value: map },
      uHasMap: { value: map ? 1 : 0 },
    },
    side: leaf ? THREE.DoubleSide : THREE.FrontSide,
    transparent: false,
    depthWrite: true,
  });
}

/** Дерево из ответа главного процесса (`readTreeFrame`): сетка и рамка в осях игры. */
export async function treeFrameObject(glb, shared) {
  const gltf = await new Promise((resolve, reject) =>
    new GLTFLoader().parse(glb, "", resolve, reject),
  );
  const group = new THREE.Group();
  const materials = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return;
    if (!materials.has(object.material))
      materials.set(object.material, treeMaterial(object.material, shared));
    const mesh = new THREE.Mesh(
      object.geometry,
      materials.get(object.material),
    );
    mesh.frustumCulled = false;
    group.add(mesh);
  });
  const box = new THREE.Box3().setFromObject(group);
  return { object: group, box, materials: [...materials.values()] };
}

/**
 * Сцена на холсте. `onStatus({ tree, failure })` — что в кадре; `onCamera(mode)`
 * — режим общей камеры.
 */
export function createTreeScene({
  canvas,
  onStatus = null,
  onCamera = null,
  share = true,
}) {
  let hour = TREE_FRAME_HOUR;
  let light = null;
  let lighting = lightingFor(light, hour);
  const renderer = createPtfxRenderer({ canvas, lighting, share });
  let size = { width: 0, height: 0, ratio: 1 };
  let source = null;
  let sourceRevision = -1;
  let tree = null;
  let treeObject = null;
  /* Чужие объекты кадра (гирлянда): в осях читалки, Y вверх — их кладём в группу, повёрнутую в оси игры. */
  const extras = new Set();
  const extraRoot = new THREE.Group();
  extraRoot.rotation.x = Math.PI / 2;
  let failure = "";
  let ticket = 0;
  let running = false;
  let frame = 0;
  let last = 0;
  let drawnAt = Number.NEGATIVE_INFINITY;
  let dirty = true;
  let stillFrame = 0;
  let disposed = false;
  const shared = {
    uSun: { value: new THREE.Vector3(0, 0, -1) },
    uDay: { value: 1 },
    uFilmic0: { value: new THREE.Vector4() },
    uFilmic1: { value: new THREE.Vector4() },
    uGamma: { value: 2.2 },
    uExposure: { value: 1 },
  };
  const aspectOf = () =>
    size.width && size.height ? size.width / size.height : 16 / 9;

  const eye = createStageCamera({
    camera: renderer.camera,
    canvas,
    up: "z",
    memoryKey: "workshop:trees",
    onChange: () => {
      dirty = true;
      wake();
    },
    onKick: () => wake(),
    onMode: (mode, info) => onCamera?.(mode, info),
  });

  /* Рамка камеры: цель — крона, глаз — не дальше `CROWN_REACH` от неё. */
  function cameraFrame(box) {
    /* Цель — середина точек кроны: так видна вся крона снаружи, а не одно её место изнутри. */
    const points = tree?.crown?.points || [];
    const target = points.length
      ? [0, 1, 2].map(
          (axis) =>
            points.reduce((sum, point) => sum + point[axis], 0) / points.length,
        )
      : [0, 0, (box?.max?.z || 4) * 0.6];
    const height = Math.max(1, (box?.max?.z || 4) - (box?.min?.z || 0));
    /* Крупное дерево (дуб шириной 28 м) шире досягаемости листьев: на 14 м глаз оказывался внутри кроны.
       Глаз встаёт у её края (+3 м) — ближние к нему листья в пределах 15 м, дальние гаснут, как в игре. */
    const half = box
      ? Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2
      : 0;
    const reach = Math.max(CROWN_REACH, Math.min(CROWN_REACH_MAX, half + 3));
    const tanY = Math.tan((FOV * Math.PI) / 360);
    const fit = () => {
      const wide = Math.max(0.2, aspectOf());
      const need = Math.max(
        ((tree?.crown?.spread || 2) * 2.6) / (tanY * wide),
        ((tree?.crown?.spread || 2) * 2.4) / tanY,
      );
      return Math.min(
        reach,
        Math.max(MIN_REACH, need, Math.min(height * 0.6, reach)),
      );
    };
    return {
      target: [target[0], target[1], target[2]],
      radius: fit(),
      view: { yaw: 0.5, pitch: 0.12, zoom: 1 },
      zoomRange: [0.25, 2.4],
      pitchRange: [-0.05, 1.3],
      distance: (zoom) => fit() * zoom,
      fov: FOV,
      bounds: { min: [-60, -60, 0.15], max: [60, 60, 60] },
      floor: 0.15,
    };
  }

  eye.setFrame(cameraFrame(null));

  const report = () =>
    onStatus?.({
      tree: tree?.model || "",
      failure,
      drawn: Boolean(treeObject),
    });

  function applyLighting() {
    renderer.setLighting(lighting);
    renderer.setSceneShader({
      fragmentShader: MATTE_FLOOR_FRAGMENT,
      uniforms: matteFloorUniforms(lighting, { grid: GRID, fade: 60 }),
    });
    const uniforms = filmicUniforms(lighting);
    shared.uFilmic0.value.set(...uniforms.uFilmic0);
    shared.uFilmic1.value.set(...uniforms.uFilmic1);
    shared.uGamma.value = uniforms.uGamma;
    shared.uExposure.value = uniforms.uExposure;
    shared.uSun.value.set(...lighting.sun.direction);
    shared.uDay.value = dayFactor(light, hour);
    dirty = true;
  }
  applyLighting();

  const animating = () => Boolean(source?.alive);

  function draw() {
    dirty = false;
    /* Глаз общей камеры — на камеру рисовальщика перед каждым кадром. */
    eye.apply();
    const camera = renderer.camera;
    camera.updateMatrixWorld(true);
    let sprites = [];
    let models = [];
    if (source) {
      if (source.revision !== sourceRevision) {
        sourceRevision = source.revision;
        renderer.setMeshes(source.meshes || {});
      }
      const e = camera.matrixWorld.elements;
      ({ sprites, models } = source.batches({
        position: camera.position.toArray(),
        right: [e[0], e[1], e[2]],
        up: [e[4], e[5], e[6]],
      }));
    }
    renderer.render(
      sprites,
      models,
      source ? (name) => source.lookup(name) : null,
    );
  }

  function tick(now) {
    frame = 0;
    if (!running) return;
    if (now - drawnAt < FRAME_MS && animating()) {
      schedule();
      return;
    }
    drawnAt = now;
    const dt = Math.min((now - (last || now)) / 1000, MAX_STEP);
    last = now;
    if (eye.moving()) eye.step(dt);
    if (animating()) {
      source.step(dt);
      draw();
    } else if (dirty || eye.moving()) draw();
    schedule();
  }

  function schedule() {
    if (running && !frame && (animating() || dirty || eye.moving()))
      frame = requestAnimationFrame(tick);
  }

  /* Кадр стоит (окно в фоне) — правка рисуется неподвижным кадром. */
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

  function syncObjects() {
    renderer.setSceneObjects([
      ...(treeObject ? [treeObject.object] : []),
      ...(extras.size ? [extraRoot] : []),
    ]);
  }

  function mountTree(next) {
    treeObject?.materials.forEach((material) => material.dispose());
    treeObject = next;
    syncObjects();
    renderer.invalidateShadows?.();
    eye.setFrame(cameraFrame(next?.box));
    dirty = true;
    report();
    wake();
  }

  return {
    resize(width, height, ratio = 1) {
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
      applyLighting();
      wake();
    },
    /** Запись описи дерева кадра (крона в осях игры) и его модель — ответ `readTreeFrame` или `null`. */
    setTree(record, reply = null) {
      tree = record || null;
      failure = "";
      const mine = ++ticket;
      if (!reply?.glb) {
        if (reply?.reason) failure = reply.reason;
        mountTree(null);
        return;
      }
      treeFrameObject(reply.glb, shared)
        .then((object) => {
          if (disposed || mine !== ticket) return;
          mountTree(object);
        })
        .catch((error) => {
          if (disposed || mine !== ticket) return;
          failure = `дерево не разобралось: ${String(error?.message || error)}`;
          mountTree(null);
        });
    },
    /** База из игры (`readTreeLeaves`): свет таймцикла игрока для кадра. */
    setLight(next) {
      light = next || null;
      lighting = lightingFor(light, hour);
      applyLighting();
      wake();
    },
    tune(patch) {
      Object.assign(tuning, patch);
      lighting = lightingFor(light, hour);
      applyLighting();
      wake();
    },
    setHour(next) {
      hour = Number.isFinite(next) ? next : TREE_FRAME_HOUR;
      lighting = lightingFor(light, hour);
      applyLighting();
      wake();
    },
    /** Рой листьев (`leaf-swarm.js`): источник частиц; возвращает «отцепить». */
    addParticles(next) {
      source = next;
      sourceRevision = -1;
      dirty = true;
      wake();
      return () => {
        if (source === next) source = null;
        dirty = true;
        wake();
      };
    },
    /** Объект в осях читалки (гирлянда, `garland-preview.js`); возвращает «убрать». */
    addObject(object) {
      extras.add(object);
      extraRoot.add(object);
      syncObjects();
      dirty = true;
      wake();
      return () => {
        extras.delete(object);
        extraRoot.remove(object);
        syncObjects();
        dirty = true;
        wake();
      };
    },
    invalidate() {
      dirty = true;
      wake();
    },
    resetView: () => eye.reset(),
    toggleFly: () => eye.toggleFly(),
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
    dispose() {
      disposed = true;
      running = false;
      if (frame) cancelAnimationFrame(frame);
      if (stillFrame) window.clearTimeout(stillFrame);
      eye.dispose();
      treeObject?.materials.forEach((material) => material.dispose());
      renderer.dispose();
    },
    /** Прогнать рой вперёд без показа (снимок, стенд). */
    renderNow: () => draw(),
    stats: () => ({
      camera: renderer.camera.position
        .toArray()
        .map((value) => Math.round(value * 10) / 10),
      fov: renderer.camera.fov,
      running,
      tree: tree?.model || "",
      drawn: Boolean(treeObject),
      failure,
      animating: animating(),
    }),
  };
}
