/*
 * Сцена редактора «NPC» (13.12.2026): модель педа из файлов игры игрока, перекраска листов и прозрачность — так, как они лягут в игру.
 *
 * Модель приходит GLB (`apps/desktop/src/npc/npc-reads.js`): сетки и листы цвета — из `.ydd`/`.ytd` самой игры. Перекраска считается
 * теми же формулами, что у установщика (`@modovik/climb-contract/recolor`: `tintRgba`) и красит те же листы (`uppr_diff_*`,
 * `lowr_diff_*`): цвет в кадре — тот же, что в игре. Прозрачность в игре — альфа-канал листов цвета, умноженный на непрозрачность;
 * в кадре — прозрачность материалов с тем же множителем.
 *
 * Один контекст WebGL на окно (`docs/3D.md`, правило 1): рендерер берётся у окна (`claimWindowRenderer`), кадр подаётся копией в
 * обычный 2D-холст. Сцена в осях glTF (Y вверх).
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { meanLuma } from "@modovik/climb-contract/recolor/colour";
import { tintRgba } from "@modovik/climb-contract/recolor/pixels";
import { createFloorMaterial } from "../model-stage/stage-floor.js";
import {
  claimWindowRenderer,
  releaseGpu,
  releaseWindowRenderer,
} from "../engine/window-renderer.js";
import {
  VIEW_FOV,
  VIEW_PITCH,
  VIEW_YAW,
  fitBodyView,
} from "../animals-editor/animal-framing.js";
import { bonesByTag, poseAt, trackSlots } from "./npc-pose.js";

const FOV = VIEW_FOV;
const MAX_RATIO = 2;
const MAX_STAGE_PIXELS = 2_600_000;
const screenRatio = () =>
  Math.max(1, Math.min(MAX_RATIO, globalThis.devicePixelRatio || 1));
/* Листы, которые красит перекраска, — те же, что у установщика (`PAINT_SHEET` в `npc-reads.js`). */
const PAINT_NAME = /^(uppr|lowr)_diff_/i;
const DIFFUSE_NAME = /_diff_/i;
const SRGB = THREE.SRGBColorSpace;
/* Не больше стольких вершин на кадр: хватает силуэту при подборе камеры. */
const FRAME_POINTS = 4000;
/* Сила светлых линий сетки на полу кадра: пол студии тот же, что у кадров редакторов, но линии видны, как у фона «Огня и взрывов» (слово владельца 13.12.2026: «на сеточке стоит»). */
const FLOOR_LINES = 0.35;

/* Мягкая тень под педом: круг с радиальным градиентом. */
function shadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(0,0,0,0.5)");
  gradient.addColorStop(0.6, "rgba(0,0,0,0.2)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = SRGB;
  return texture;
}

/** Вершины тела в осях сцены, прореженные до `FRAME_POINTS`: по ним камера ставит педа в кадр. Вершины скинованных сеток — в нынешней позе костей. */
function bodyPoints(meshes) {
  let total = 0;
  for (const mesh of meshes)
    total += mesh.geometry.getAttribute("position")?.count || 0;
  if (!total) return null;
  const stride = Math.max(1, Math.ceil(total / FRAME_POINTS));
  const out = [];
  const point = new THREE.Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute("position");
    if (!position) continue;
    mesh.updateWorldMatrix(true, false);
    for (let index = 0; index < position.count; index += stride) {
      if (mesh.isSkinnedMesh) mesh.getVertexPosition(index, point);
      else point.fromBufferAttribute(position, index);
      point.applyMatrix4(mesh.matrixWorld);
      out.push(point.x, point.y, point.z);
    }
  }
  return out;
}

/** Сцена или `null`, если рендерер окна занят другим кадром (или WebGL2 нет). */
export function createNpcScene({ onChange = null } = {}) {
  const owner = {};
  const windowed = claimWindowRenderer(owner, {
    antialias: true,
    strict: false,
  });
  if (!windowed) return null;
  const { renderer } = windowed;
  renderer.outputColorSpace = SRGB;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.environment = windowed.roomEnvironment();
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2.4, 3.2, 2.6);
  const fill = new THREE.DirectionalLight(0xbcd0ff, 0.7);
  fill.position.set(-2.6, 1.6, 1.8);
  const rim = new THREE.DirectionalLight(0xffffff, 1.1);
  rim.position.set(-0.8, 2.4, -2.8);
  scene.add(key, fill, rim, new THREE.AmbientLight(0xffffff, 0.35));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 200);

  const body = new THREE.Group();
  scene.add(body);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.visible = false;
  scene.add(shadow);

  /* Пол студии — тот же, что под моделями остальных редакторов (`model-stage/stage-floor.js`): матовая плашка и сетка по метру. */
  const floorMaterial = createFloorMaterial({
    plane: "xz",
    lines: FLOOR_LINES,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -3;
  floor.visible = false;
  scene.add(floor);

  const current = {
    id: "",
    bounds: null,
    points: null,
    meshes: [],
    materials: [],
    /* Скелет педа и дорожка анимации: кости по тегам, их поза привязки, время кадра. */
    bones: [],
    bind: [],
    byTag: new Map(),
    track: null,
    slots: null,
    startedAt: null,
    seconds: 0,
  };
  const view = {
    yaw: VIEW_YAW,
    pitch: VIEW_PITCH,
    zoom: 1,
    aspect: 1.6,
    target: new THREE.Vector3(),
    fit: 4,
  };
  let applied = null;
  let disposed = false;
  const holds = () => !disposed && windowed.held();

  function refit() {
    if (!current.bounds) return;
    const fitted = fitBodyView(
      current.points ? { points: current.points } : current.bounds,
      { aspect: view.aspect },
    );
    view.target.set(...fitted.target);
    view.fit = fitted.distance;
  }

  function frame(bounds) {
    const [minX, minY, minZ] = bounds.min;
    const [maxX, maxY, maxZ] = bounds.max;
    const radius = Math.max(
      0.3,
      Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2,
    );
    refit();
    shadow.scale.set(radius * 3.2, radius * 3.2, 1);
    shadow.position.set((minX + maxX) / 2, minY + 0.01, (minZ + maxZ) / 2);
    shadow.visible = true;
    const reach = Math.max(4, radius * 3.2);
    floor.position.set((minX + maxX) / 2, minY - 0.004, (minZ + maxZ) / 2);
    floor.scale.set(reach, reach, 1);
    floorMaterial.uniforms.uCentre.value.set(
      (minX + maxX) / 2,
      minY,
      (minZ + maxZ) / 2,
    );
    floorMaterial.uniforms.uRadius.value = reach;
    floor.visible = true;
  }

  function clearBody() {
    for (const child of [...body.children]) {
      body.remove(child);
      child.traverse?.((node) => {
        node.geometry?.dispose?.();
      });
    }
    for (const entry of current.materials) {
      entry.material.map?.dispose?.();
      entry.material.dispose?.();
    }
    current.meshes = [];
    current.materials = [];
    current.bones = [];
    current.bind = [];
    current.byTag = new Map();
    current.track = null;
    current.slots = null;
    current.startedAt = null;
    body.position.set(0, 0, 0);
    body.quaternion.identity();
  }

  /** Тело из GLB игры: листы цвета запоминаются, чтобы перекраску можно было менять без перечитывания. */
  async function load(glb, info) {
    clearBody();
    const gltf = await new GLTFLoader().parseAsync(
      glb.slice ? glb.slice(0) : glb,
      "",
    );
    if (!holds()) return;
    gltf.scene.traverse((node) => {
      if (!node.isMesh) return;
      node.frustumCulled = false;
      const source = node.material;
      const image = source.map?.image;
      /* Прозрачность листа — как в игре: пряди волос и ресницы — вырез по альфе (`ped_hair_*`), наклейки и стёкла — смешивание (`ped_decal`, `ped_alpha`).
         Без этого волосы — сплошная шапка, а наклейки — сплошные заплатки. */
      const material = new THREE.MeshStandardMaterial({
        map: source.map || null,
        normalMap: source.normalMap || null,
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0,
        side: THREE.DoubleSide,
        alphaTest: source.alphaTest || 0,
        transparent: source.transparent === true,
        depthWrite: source.depthWrite !== false,
      });
      if (source.transparent === true) node.renderOrder = 2;
      if (material.map) material.map.colorSpace = SRGB;
      const entry = {
        material,
        clear: source.transparent === true,
        name: String(source.name || ""),
        original: null,
        canvas: null,
        mean: 0.5,
        paint: PAINT_NAME.test(String(source.name || "")),
      };
      if (image && DIFFUSE_NAME.test(entry.name)) {
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (context) {
          context.drawImage(image, 0, 0);
          entry.canvas = canvas;
          entry.original = context.getImageData(
            0,
            0,
            canvas.width,
            canvas.height,
          );
          entry.mean = meanLuma(entry.original.data);
          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = SRGB;
          texture.flipY = false;
          texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
          texture.anisotropy = 4;
          material.map = texture;
        }
      }
      node.material = material;
      current.materials.push(entry);
      current.meshes.push(node);
    });
    body.add(gltf.scene);
    /* Скелет педа: кости ставятся в позу дорожки по тегам; без скелета (пед не скинован) пед остаётся в позе привязки. */
    const skinned = current.meshes.find((node) => node.isSkinnedMesh);
    current.bones = skinned?.skeleton?.bones || [];
    current.bind = current.bones.map((bone) => bone.quaternion.clone());
    current.byTag = bonesByTag(current.bones);
    current.id = info.id;
    current.bounds = info.bounds;
    current.points = bodyPoints(current.meshes);
    view.zoom = 1;
    frame(info.bounds);
    onChange?.();
  }

  /** Перекраска: пиксели красимых листов заново из исходных (формулы установщика). `colour` — `{ on, hex, strength, brightness }`. */
  function paint(colour) {
    for (const entry of current.materials) {
      if (!entry.original || !entry.canvas || !entry.paint) continue;
      const context = entry.canvas.getContext("2d");
      if (!colour?.on) {
        context.putImageData(entry.original, 0, 0);
      } else {
        const tinted = tintRgba(
          entry.original.data,
          entry.canvas.width,
          entry.canvas.height,
          {
            kind: "tint",
            colour: colour.hex,
            ref: entry.mean,
            brightness: colour.brightness,
            strength: colour.strength,
          },
        );
        context.putImageData(
          new ImageData(tinted, entry.canvas.width, entry.canvas.height),
          0,
          0,
        );
      }
      entry.material.map.needsUpdate = true;
    }
  }

  /** Прозрачность: `{ on, value }`, значение — непрозрачность 0…1 (в игре — альфа листов, умноженная на неё). */
  function fade(opacity) {
    const value = opacity?.on ? opacity.value : 1;
    for (const entry of current.materials) {
      entry.material.transparent = entry.clear || value < 1;
      entry.material.opacity = value;
      entry.material.needsUpdate = true;
    }
  }

  /** Кости — в позу момента `seconds` дорожки; тело — в поворот и высоту мувера. Без дорожки — поза привязки. */
  function pose(seconds) {
    current.bones.forEach((bone, index) =>
      bone.quaternion.copy(current.bind[index]),
    );
    const track = current.track;
    if (!track || !current.slots) {
      body.position.set(0, 0, 0);
      body.quaternion.identity();
      return;
    }
    const moved = poseAt(track, seconds, (slot, rotation) =>
      current.slots[slot]?.quaternion.set(
        rotation[0],
        rotation[1],
        rotation[2],
        rotation[3],
      ),
    );
    body.quaternion.set(...moved.posture);
    body.position.set(0, moved.height, 0);
    body.updateMatrixWorld(true);
  }

  /**
   * Анимация: дорожка `{ fps, duration, frames, tags, rotations, mover }` (`readNpcTrack`) — пед в кадре начинает её играть сразу. `null` —
   * стойка привязки. Камера ставится по первой позе дорожки, а не по руками-в-стороны привязки.
   */
  function setTrack(track) {
    if (!current.bones.length) return;
    const same = track && current.track === track;
    current.track =
      track && track.frames > 0 && track.tags?.length ? track : null;
    current.slots = current.track
      ? trackSlots(current.track, current.byTag)
      : null;
    current.startedAt = null;
    current.seconds = 0;
    if (same) return;
    pose(0);
    if (current.meshes.length && current.bounds) {
      current.points = bodyPoints(current.meshes);
      refit();
    }
    onChange?.();
  }

  /** Время кадра: `now` — часы окна в миллисекундах; дорожка идёт по кругу. Правда, если кадр изменился. */
  function advance(now) {
    if (!current.track || current.track.frames < 2) return false;
    if (current.startedAt === null) current.startedAt = now;
    const seconds = Math.max(0, (now - current.startedAt) / 1000);
    if (seconds === current.seconds) return false;
    current.seconds = seconds;
    pose(seconds);
    return true;
  }

  /** Идёт ли анимация: тогда кадр просит следующий. */
  const animating = () =>
    Boolean(current.track && current.track.frames > 1 && holds());

  function aim(aspect) {
    if (Math.abs(aspect - view.aspect) > 0.001) {
      view.aspect = aspect;
      refit();
    }
    const distance = view.fit * view.zoom;
    const flat = Math.cos(view.pitch) * distance;
    const centre = view.target;
    camera.position.set(
      centre.x + Math.sin(view.yaw) * flat,
      centre.y + Math.sin(view.pitch) * distance,
      centre.z + Math.cos(view.yaw) * flat,
    );
    camera.aspect = aspect;
    camera.lookAt(centre.x, centre.y, centre.z);
    camera.updateProjectionMatrix();
  }

  function render(target, [width, height]) {
    if (!holds()) return false;
    const ratio = (() => {
      const pixels = width * height * screenRatio() ** 2;
      return pixels > MAX_STAGE_PIXELS
        ? Math.max(0.5, screenRatio() * Math.sqrt(MAX_STAGE_PIXELS / pixels))
        : screenRatio();
    })();
    if (
      !applied ||
      applied.width !== width ||
      applied.height !== height ||
      applied.ratio !== ratio
    ) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      applied = { width, height, ratio };
    }
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    aim(width / height);
    renderer.render(scene, camera);
    windowed.present(target);
    return true;
  }

  function orbit(dx, dy) {
    view.yaw -= dx * 0.008;
    view.pitch = Math.max(0.02, Math.min(1.2, view.pitch + dy * 0.006));
  }
  function zoom(factor) {
    view.zoom = Math.max(0.35, Math.min(16, view.zoom * factor));
  }
  function reset() {
    view.yaw = VIEW_YAW;
    view.pitch = VIEW_PITCH;
    view.zoom = 1;
  }

  function dispose() {
    disposed = true;
    clearBody();
    shadowMaterial.map?.dispose();
    shadowMaterial.dispose();
    shadow.geometry.dispose();
    floor.geometry.dispose();
    floorMaterial.dispose();
    releaseGpu(scene, scene.environment);
    releaseWindowRenderer(owner);
  }

  return {
    load,
    paint,
    fade,
    setTrack,
    advance,
    animating,
    render,
    orbit,
    zoom,
    reset,
    dispose,
    hasBody: () => current.meshes.length > 0,
    bounds: () => current.bounds,
  };
}
