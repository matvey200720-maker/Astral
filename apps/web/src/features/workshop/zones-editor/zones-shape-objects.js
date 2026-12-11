/*
 * Форма зоны в кадре (задача 23 ТЗ 18.10.2026): ширина, высота стенки и неон.
 *
 * Сетка зоны мода из сцены кадра пропускается через ту же функцию, что строит модели в игре (`zoneShapeMesh`,
 * `@modovik/climb-contract/recolor/zones`): лента нужной ширины и стенка нужной высоты. Это объект кадра, а сетка
 * мода в сцене прячется (`hidden`). Цвет и прозрачность — те же, что у кадра мода (`zoneFrameLook`), эффект — цветом
 * вершин по той же проекции, что уедет в игру.
 *
 * Неон. В игре — шейдер со свечением (`emissive_alpha`), его глаз видит как сияние. У кадра студийный свет и нет
 * ночного свечения, поэтому неон здесь — яркий цвет без тонирования и мягкий ореол вокруг ленты (шире её в несколько
 * раз, складывается со сценой): это нарисовано, подпись кадра говорит об этом.
 *
 * Свечение вверх (06.12.2026) — та же шторка, что уйдёт в игру (`zoneRiseMesh`, лист `zoneRiseSheet`), но свет её здесь —
 * сложение со сценой, а не шейдер игры: это тоже нарисовано, и подпись кадра говорит об этом. Движение — сдвиг листа по V
 * с тем же периодом, что у клипа в игре.
 */

import * as THREE from "three";
import {
  ZONE_KINDS,
  ZONES_MOD_SHAPE,
  ZONES_RISE_MOTION,
  ZONES_RISE_SHEET,
  zoneKindHasWidth,
  zoneRiseLook,
  zoneRiseMesh,
  zoneRiseSheet,
  zoneShape,
  zoneShapeMesh,
  zonesRebuilt,
} from "@modovik/climb-contract/recolor/zones";
import { zoneFrameLook, zoneOfMaterial } from "./zones-text.js";

/* Ореол неона — три мягких слоя шире ленты (во сколько раз шире и какая доля яркости): ступени складываются в сияние. */
const HALO_LAYERS = Object.freeze([
  [2.5, 0.5],
  [5, 0.28],
  [9, 0.14],
]);
const HALO_LIFT = 0.04;

function colourAttribute(positions, look) {
  const out = new Float32Array(positions.length);
  const colour = new THREE.Color();
  for (let at = 0; at + 2 < positions.length; at += 3) {
    const [r, g, b] = look.colourAt(positions[at], positions[at + 1], positions[at + 2]);
    colour.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    out[at] = colour.r;
    out[at + 1] = colour.g;
    out[at + 2] = colour.b;
  }
  return new THREE.BufferAttribute(out, 3);
}

function geometryOf(mesh, look) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  if (look.colourAt) geometry.setAttribute("color", colourAttribute(mesh.positions, look));
  geometry.computeBoundingSphere();
  return geometry;
}

/* Шторка свечения вверх: сетка, лист (повтор по V — полосы бегут) и сложение со сценой. */
function riseObject(source, rise, width) {
  const curtain = zoneRiseMesh(source, { width, height: rise.height, sheetWidth: ZONES_RISE_SHEET.width, repeats: ZONES_RISE_SHEET.repeats });
  if (!curtain.indices.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(curtain.positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(curtain.uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(curtain.indices, 1));
  geometry.computeBoundingSphere();
  const sheet = zoneRiseSheet(rise);
  const texture = new THREE.DataTexture(new Uint8Array(sheet.rgba.buffer), sheet.width, sheet.height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    /* Яркость — та же доля, что у множителя свечения в игре (×1,5…×6). */
    opacity: Math.min(1, 0.45 + rise.emissive / 10),
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 5;
  mesh.raycast = () => {};
  /* Движение: лист съезжает по V на период за `duration` секунд — полосы бегут вверх, как у клипа в игре. */
  const update = rise.motion
    ? (clock) => {
        texture.offset.y = -((clock / ZONES_RISE_MOTION.duration) % 1);
      }
    : null;
  return { mesh, update, disposables: [geometry, material, texture] };
}

/* Пусто — один и тот же ответ: кадр не получает новый список объектов (рамка и тени заново) на каждый пересчёт. */
const NO_SHAPES = Object.freeze({ objects: Object.freeze([]), hidden: new Set() });

/**
 * Объекты кадра для зон части `partIndex` сцены (вида `kind`): `{ objects: [{ object, dispose }], hidden: Set(id зон) }`.
 * Форма вида как у мода — пусто: кадр рисует сетку мода из сцены. `partIndex: null` — местность: зоны всех видов,
 * что лежат в сцене места (у каждой — форма её вида), а `shiftOf(зона)` — на сколько их сетка сдвинута от точки зоны.
 */
export function buildZoneShapeObjects({ asset, partIndex, project, kind, shiftOf = null }) {
  const everywhere = partIndex === null;
  if (!asset || (!everywhere && partIndex < 0)) return NO_SHAPES;
  if (!everywhere && !zonesRebuilt(project, kind)) return NO_SHAPES;
  /* На месте из игры сеток тысячи, а форма у всех видов как у мода — обходить нечего (10.12: обход шёл на каждую правку). */
  if (everywhere && !ZONE_KINDS.some((item) => zonesRebuilt(project, item))) return NO_SHAPES;
  const objects = [];
  const hidden = new Set();
  for (const source of asset.meshes) {
    if (!everywhere && source.part !== partIndex) continue;
    const zone = zoneOfMaterial(asset.materials[source.material]);
    if (!zone || (!everywhere && zone.kind !== kind)) continue;
    if (!zonesRebuilt(project, zone.kind)) continue;
    const shape = zoneShape(project, zone.kind);
    const look = zoneFrameLook(project, zone, shiftOf ? shiftOf(zone) : null);
    /* Невидимая зона не рисуется вовсе: сетка мода уже скрыта обликом. */
    if (!look.visible) continue;
    hidden.add(zone.id);
    const mesh = zoneShapeMesh({ positions: source.positions, indices: source.indices }, { width: shape.width, height: shape.height });
    const geometry = geometryOf(mesh, look);
    const neon = shape.neon;
    /* Неон — цвет без тонирования кадра (ярче) и ореол; прозрачность — ровно та, что задана видом. */
    const material = new THREE.MeshBasicMaterial({
      color: look.colourAt ? 0xffffff : new THREE.Color(look.colour),
      vertexColors: Boolean(look.colourAt),
      transparent: true,
      opacity: look.opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: !neon,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const group = new THREE.Group();
    group.name = `zone-shape:${zone.id}`;
    /* Щелчок по зоне берёт её (`hit.pick`): сетка мода в сцене спрятана и целиться в неё нечем. */
    group.userData.pick = { kind: "zone", id: zone.id };
    const body = new THREE.Mesh(geometry, material);
    body.renderOrder = 4;
    group.add(body);
    const disposables = [geometry, material];
    if (neon && zoneKindHasWidth(zone.kind)) {
      /* Ореол: три ленты шире основной, мягкие и складывающиеся со сценой (у заливки без ширины ореола нет — свечение даёт сам цвет). */
      const base = shape.width ?? ZONES_MOD_SHAPE[zone.kind].width;
      const strength = 0.35 + (shape.glow / 20) * 0.65;
      for (const [factor, share] of HALO_LAYERS) {
        const halo = zoneShapeMesh({ positions: source.positions, indices: source.indices }, { width: Math.max(base * factor, base + 0.6), height: 0 });
        for (let at = 2; at < halo.positions.length; at += 3) halo.positions[at] += HALO_LIFT;
        const haloGeometry = geometryOf(halo, look);
        const haloMaterial = new THREE.MeshBasicMaterial({
          color: look.colourAt ? 0xffffff : new THREE.Color(look.colour),
          vertexColors: Boolean(look.colourAt),
          transparent: true,
          opacity: Math.min(0.8, share * strength * (0.5 + look.opacity * 0.5)),
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const glow = new THREE.Mesh(haloGeometry, haloMaterial);
        glow.renderOrder = 3;
        glow.raycast = () => {};
        group.add(glow);
        disposables.push(haloGeometry, haloMaterial);
      }
    }
    const rise = zoneRiseLook(project, zone);
    const risen = rise ? riseObject({ positions: source.positions, indices: source.indices }, rise, zoneKindHasWidth(zone.kind) ? shape.width : null) : null;
    if (risen) {
      group.add(risen.mesh);
      disposables.push(...risen.disposables);
    }
    objects.push({
      object: group,
      ...(risen?.update ? { update: risen.update } : {}),
      dispose() {
        for (const item of disposables) item.dispose();
      },
    });
  }
  return { objects, hidden };
}
