/*
 * Ручки своей модели в кадре мастерской (задача 4 владельца 07.12.2026: «двигать, вращать по трём осям, размер —
 * ручками в кадре и числами»).
 *
 * `TransformControls` three.js держится за невидимую ручку в группе украшений: группа — ребёнок корня модели, её оси —
 * оси модели ствола, в которых лежат и украшения (`decorationFrame`). Пока стрелку тянут, сетка модели не
 * пересобирается: её сдвигает матрица «ручка сейчас × ручка в начале⁻¹», поэтому тяжёлая модель ходит за мышью без
 * пересборки. На отпускании ручка отдаёт новую позу (`onCommit`), проект её запоминает одним шагом отмены, и
 * пересобранная сетка встаёт на место матрицы.
 *
 * Приклеенная модель (`stick`) после «Двигать» ложится на поверхность ствола: луч из новой точки вдоль прежней нормали
 * ищет ствол (`surface`); свободная модель остаётся там, где её отпустили.
 */

import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { decorationFrame } from "@modovik/gun-studio";

const MODES = new Set(["translate", "rotate", "scale"]);
/* Насколько выше точки пускать луч приклеенной модели и как далеко искать ствол, в метрах модели. */
const SURFACE_REACH = 0.03;
const SURFACE_RANGE = 0.09;

/* Ручка размера тянет одну ось или все: модель растёт равномерно — берём ту ось, что ушла дальше всех от единицы. */
const uniformGrow = (scale) =>
  [scale.x, scale.y, scale.z].reduce(
    (best, value) => (Math.abs(value - 1) > Math.abs(best - 1) ? value : best),
    1,
  );

export function createDecorationGizmo(ctx) {
  let controls = null;
  let helper = null;
  let bound = null;
  /* Модель выбрали, а её сетка ещё строится (только что поставили или пришла картинка): ручки встанут, когда сетка
     придёт (`retry` из `setDecorations`). */
  let pending = null;
  const handle = new THREE.Object3D();
  handle.name = "astral-decoration-gizmo-handle";
  handle.userData.astralOverlay = true;
  const start = new THREE.Matrix4();
  const startInverse = new THREE.Matrix4();
  const delta = new THREE.Matrix4();

  const mesh = () => (bound ? ctx.decorations.meshOf(bound.id) : null);

  function place(decoration) {
    const frame = decorationFrame(decoration);
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...frame.x),
      new THREE.Vector3(...frame.y),
      new THREE.Vector3(...frame.z),
    );
    handle.position.set(...frame.origin);
    handle.quaternion.setFromRotationMatrix(basis);
    handle.scale.set(1, 1, 1);
    handle.updateMatrix();
  }

  /* Сетка повторяет ручку, пока её тянут. */
  function follow() {
    const target = mesh();
    if (!target || !controls?.dragging) return;
    if (controls.mode === "scale") {
      const grow = uniformGrow(handle.scale);
      handle.scale.set(grow, grow, grow);
    }
    handle.updateMatrix();
    delta.multiplyMatrices(handle.matrix, startInverse);
    target.matrixAutoUpdate = false;
    target.matrix.copy(delta);
    target.matrixWorldNeedsUpdate = true;
    ctx.requestRender();
  }

  /* Поверхность ствола под точкой приклеенной модели: `{ point, normal }` в осях модели или null. */
  function surfaceUnder(origin, normal) {
    const root = ctx.root;
    if (!root) return null;
    root.updateMatrixWorld(true);
    const n = new THREE.Vector3(...normal).normalize();
    const from = new THREE.Vector3(...origin).addScaledVector(n, SURFACE_REACH);
    const worldFrom = root.localToWorld(from.clone());
    const worldDir = n.clone().negate().transformDirection(root.matrixWorld);
    ctx.ray.set(worldFrom, worldDir);
    const scale =
      new THREE.Vector3().setFromMatrixScale(root.matrixWorld).x || 1;
    const hit = ctx.ops.describeHit(
      ctx.ray.intersectObject(root, true),
      worldFrom,
      (SURFACE_REACH + SURFACE_RANGE) * scale,
    );
    return hit?.model
      ? { point: hit.model.point, normal: hit.model.normal }
      : null;
  }

  function commit() {
    if (!bound) return;
    const { decoration, onCommit } = bound;
    handle.updateMatrix();
    const changed = !handle.matrix.equals(start);
    const pose = {
      mode: controls.mode,
      origin: handle.position.toArray(),
      x: new THREE.Vector3()
        .setFromMatrixColumn(handle.matrix, 0)
        .normalize()
        .toArray(),
      y: new THREE.Vector3()
        .setFromMatrixColumn(handle.matrix, 1)
        .normalize()
        .toArray(),
      z: new THREE.Vector3()
        .setFromMatrixColumn(handle.matrix, 2)
        .normalize()
        .toArray(),
      grow: controls.mode === "scale" ? uniformGrow(handle.scale) : 1,
      surface: null,
    };
    if (changed && controls.mode === "translate" && decoration.stick) {
      const { normal } = decoration;
      pose.surface = surfaceUnder(pose.origin, [normal.x, normal.y, normal.z]);
    }
    /* Ничего не сдвинули или поверхности нет — сетка возвращается на место сразу; иначе — когда придёт пересобранная. */
    const kept = changed && onCommit?.(pose) !== false;
    if (!kept) settle();
  }

  function settle() {
    const target = mesh();
    if (target) {
      target.matrixAutoUpdate = true;
      target.matrix.identity();
    }
    if (bound) place(bound.decoration);
    ctx.requestRender();
  }

  function ensure() {
    if (controls) return controls;
    controls = new TransformControls(ctx.camera, ctx.canvas);
    controls.setSize(0.75);
    controls.addEventListener("dragging-changed", (event) => {
      ctx.controls.enabled = !event.value;
      if (event.value) {
        handle.updateMatrix();
        start.copy(handle.matrix);
        startInverse.copy(start).invert();
        ctx.decorations.setOutlineVisible(false);
      } else {
        ctx.decorations.setOutlineVisible(true);
        commit();
      }
    });
    controls.addEventListener("objectChange", follow);
    controls.addEventListener("change", () => ctx.requestRender());
    helper = controls.getHelper();
    helper.traverse((node) => {
      node.userData.astralOverlay = true;
    });
    ctx.scene.add(helper);
    return controls;
  }

  return {
    /**
     * Ручки у украшения `decoration` (своя модель в кадре) или `null` — убрать. `mode` — `translate`, `rotate`,
     * `scale`; `onCommit(pose)` — отпустили ручку: `{ mode, origin, x, y, z, grow, surface }` в осях модели;
     * вернуть `false`, если позу не взяли.
     */
    bind(decoration, options = {}) {
      const { mode = "translate", onCommit = null } = options;
      if (!decoration || !ctx.decorations.meshOf(decoration.id)) {
        this.unbind();
        pending = decoration ? { decoration, options } : null;
        return;
      }
      pending = null;
      if (controls?.dragging && bound?.id === decoration.id) return;
      const gizmo = ensure();
      if (bound && bound.id !== decoration.id) settle();
      bound = { id: decoration.id, decoration, onCommit };
      ctx.decorations.group.add(handle);
      place(decoration);
      gizmo.setMode(MODES.has(mode) ? mode : "translate");
      gizmo.setSpace(mode === "translate" ? "world" : "local");
      if (gizmo.object !== handle) gizmo.attach(handle);
      helper.visible = true;
      ctx.requestRender();
    },
    /* Пересобранная сетка пришла: матрица перетаскивания больше не нужна. */
    settle,
    /* Сетки украшений обновились: ручки, которые ждали сетку выбранной модели, встают на неё. */
    retry() {
      if (pending && ctx.decorations.meshOf(pending.decoration.id)) {
        this.bind(pending.decoration, pending.options);
      }
    },
    unbind() {
      pending = null;
      if (!bound && !controls?.object) return;
      settle();
      bound = null;
      controls?.detach();
      handle.removeFromParent();
      if (helper) helper.visible = false;
      ctx.controls.enabled = true;
      ctx.requestRender();
    },
    /* Мышь над стрелкой или её тянут: щелчок — ручкам, а не выбору украшения и не камере. */
    busy: () =>
      Boolean(
        controls && bound && (controls.dragging || controls.axis !== null),
      ),
    /* Снимок кадра — без ручек. */
    hide(hidden) {
      if (helper) helper.visible = !hidden && Boolean(bound);
    },
    dispose() {
      bound = null;
      pending = null;
      if (controls) {
        controls.detach();
        controls.dispose();
      }
      helper?.removeFromParent();
      handle.removeFromParent();
      controls = null;
      helper = null;
    },
  };
}
