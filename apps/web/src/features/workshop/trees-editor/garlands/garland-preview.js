/*
 * Гирлянда в кадре дерева. Сетки считает тот же код, что соберёт модель для
 * игры (`treeGarlandMeshes`, зерно — от имени модели, `treeSeed`), поэтому кадр
 * показывает то, что встанет в игру. Расчёт — в потоке (`garland-compute.js`):
 * ствол и крона находятся по самой модели игрока один раз на дерево, правка
 * ползунка пересобирает только сетки.
 *
 * От кадра нужно:
 *   `scene.addObject(object)` → функция, которая убирает объект (или
 *      `scene.add` / `scene.remove` у обычной сцены three);
 *   `scene.invalidate()` — нарисовать ещё раз (если есть).
 * Объекты — в осях модели читалки (Y вверх), там же, где сама модель дерева;
 * `drawable` — её разбор (`readDrawable`, ближний уровень).
 *
 *   const garland = attachGarland(scene, { garlands, tree, drawable });
 *   garland.update(garlands);   // правка работы (весь раздел)
 *   garland.dispose();          // смена дерева или выход
 */

import * as THREE from "three";
import {
  decorCellColour,
  decorEmissive,
} from "@modovik/street-light-contract/lamps";
import { treeGarlandSettings } from "@modovik/tree-fx/garland-section.js";
import { placeLost, treeSeed } from "@modovik/tree-fx/garlands.js";
import {
  packTriangles,
  treeTriangles,
} from "@modovik/tree-fx/tree-geometry.js";
import { createGarlandCompute } from "./garland-compute.js";

/* Свет сцены на единицу множителя `emissive` (как у украшений фонарей в кадре) и усиление в HDR кадра. */
export const GARLAND_GLOW_UNIT = 2.2 / 16;
export const GARLAND_GLOW_BOOST = 4;
/* Ползунок пересобирает гирлянду не чаще этого: разбор уже в потоке, но сетки считаются каждый раз. */
export const GARLAND_REBUILD_MS = 120;

const srgbToLinear = (value) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const hexLinear = (hex) =>
  [1, 3, 5].map((offset) =>
    srgbToLinear(
      Number.parseInt(String(hex).slice(offset, offset + 2), 16) / 255,
    ),
  );

/** Что из раздела меняет сетки дерева: всё, что действует на него, и ничего чужого. */
export function garlandPreviewKey(garlands, tree) {
  const { on, look } = treeGarlandSettings(garlands, tree);
  return on ? JSON.stringify(look) : "off";
}

/**
 * Объекты сцены по сеткам `{ body, glow }` (оси игры, Z вверх → оси читалки, Y
 * вверх): тело — серый провод, огоньки светят сами цветом клетки листа.
 */
export function garlandObjects(built, look) {
  const group = new THREE.Group();
  group.name = "tree-garland";
  const owned = [];
  const emissive = decorEmissive(look.glow) * GARLAND_GLOW_UNIT;
  for (const role of ["body", "glow"]) {
    const mesh = built?.[role];
    if (!mesh) continue;
    const count = mesh.vertices;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    for (let at = 0; at < count; at += 1) {
      positions[at * 3] = mesh.positions[at * 3];
      positions[at * 3 + 1] = mesh.positions[at * 3 + 2];
      positions[at * 3 + 2] = -mesh.positions[at * 3 + 1];
      normals[at * 3] = mesh.normals[at * 3];
      normals[at * 3 + 1] = mesh.normals[at * 3 + 2];
      normals[at * 3 + 2] = -mesh.normals[at * 3 + 1];
      const [r, g, b] = hexLinear(decorCellColour(look, mesh.cells[at]));
      colours[at * 3] = r;
      colours[at * 3 + 1] = g;
      colours[at * 3 + 2] = b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    geometry.setIndex(
      new THREE.BufferAttribute(Uint32Array.from(mesh.indices), 1),
    );
    let material;
    if (role === "glow") {
      material = new THREE.MeshBasicMaterial({ vertexColors: true });
      /* Огоньки светят сами: цвет клетки листа на силу свечения, в HDR кадра. */
      material.color.setScalar(Math.max(0.6, emissive * GARLAND_GLOW_BOOST));
    } else {
      material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.55,
        metalness: 0.1,
      });
    }
    const object = new THREE.Mesh(geometry, material);
    object.castShadow = role !== "glow";
    object.receiveShadow = role !== "glow";
    object.frustumCulled = false;
    group.add(object);
    owned.push(geometry, material);
  }
  return { group, owned };
}

function placeInScene(scene, object) {
  if (typeof scene?.addObject === "function") {
    const remove = scene.addObject(object);
    return typeof remove === "function"
      ? remove
      : () => scene.removeObject?.(object);
  }
  if (typeof scene?.add === "function") {
    scene.add(object);
    return () => scene.remove?.(object);
  }
  throw new TypeError(
    "Кадр гирлянды принимает объекты через scene.addObject или scene.add.",
  );
}

const clock = () => globalThis.performance?.now?.() ?? Date.now();

/**
 * Гирлянда на дереве кадра. `tree` — запись описи (`tree-set.js`), `drawable` —
 * разбор модели дерева. `onStatus({ state, place? })`: `off` (на этом дереве
 * гирлянда выключена), `building`, `ready`, `empty` (вешать не на что — нет ни
 * коры, ни листвы), `failed`.
 *
 * Возвращает `{ update(garlands), dispose() }`.
 */
export function attachGarland(
  scene,
  {
    garlands,
    tree,
    drawable,
    onStatus = null,
    compute = createGarlandCompute(),
  },
) {
  const triangles = treeTriangles(drawable);
  const loaded = compute
    .load(
      packTriangles(triangles.bark),
      packTriangles(triangles.leaves),
      packTriangles(triangles.hard),
    )
    .catch((error) => {
      onStatus?.({ state: "failed", message: String(error?.message || error) });
      return null;
    });
  let shown = null;
  let shownKey = "";
  let wanted = garlands;
  let timer = 0;
  let building = false;
  let lastStart = -Infinity;
  let disposed = false;

  const clear = () => {
    if (!shown) return;
    shown.remove();
    for (const item of shown.owned) item.dispose?.();
    shown = null;
  };

  async function rebuild() {
    if (disposed) return;
    const key = garlandPreviewKey(wanted, tree);
    if (key === shownKey) return;
    if (key === "off") {
      clear();
      shownKey = key;
      onStatus?.({ state: "off" });
      scene.invalidate?.();
      return;
    }
    building = true;
    lastStart = clock();
    onStatus?.({ state: "building" });
    const { look } = treeGarlandSettings(wanted, tree);
    try {
      if (!(await loaded)) return;
      const built = await compute.build({
        look,
        group: tree?.group || "",
        seed: treeSeed(tree?.model || ""),
        lod: "high",
      });
      if (disposed) return;
      clear();
      shownKey = key;
      if (!built.place || (!built.body && !built.glow)) {
        onStatus?.({ state: "empty" });
      } else {
        const objects = garlandObjects(built, look);
        shown = {
          owned: objects.owned,
          remove: placeInScene(scene, objects.group),
        };
        /* `lost` — чего просили и не нашлось (ствол или крона): раздел говорит это словами, а не молча подменяет место. */
        onStatus?.({
          state: "ready",
          place: built.place,
          lost: placeLost(look.place, tree?.group || "", built.place),
        });
      }
      scene.invalidate?.();
    } catch (error) {
      if (!disposed)
        onStatus?.({
          state: "failed",
          message: String(error?.message || error),
        });
    } finally {
      building = false;
      /* Пока считалось, раздел успел смениться: досчитать последнюю правку. */
      if (
        !disposed &&
        garlandPreviewKey(wanted, tree) !== shownKey &&
        shownKey !== ""
      )
        schedule();
    }
  }

  function schedule() {
    if (disposed || timer || building) return;
    const wait = Math.max(0, GARLAND_REBUILD_MS - (clock() - lastStart));
    timer = setTimeout(() => {
      timer = 0;
      rebuild();
    }, wait);
  }

  schedule();

  return {
    update(next) {
      wanted = next;
      schedule();
    },
    dispose() {
      disposed = true;
      if (timer) clearTimeout(timer);
      timer = 0;
      clear();
      compute.dispose();
      scene.invalidate?.();
    },
  };
}
