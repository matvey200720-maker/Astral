/*
 * Подгонка чужой модели под пед: поворот осей, масштаб по росту педа, ноги на ноль, таз на таз (14.12.2026).
 *
 * Работает по рабочим осям Astral (Y вверх, лицом к +Z, левая сторона на +X; `ped-frame.js`). Модель после подгонки стоит в системе педа:
 * подошва на `ped.frame.floor`, таз над тазом педа, рост — по голове педа.
 *
 * Масштаб — один на всю модель (пропорции не искажаются): «подошва → самая высокая точка» к росту педа; только если над костью головы торчит больше
 * четверти роста (рога, шлем, причёска), берётся расстояние «подошва → кость головы» к тому же у педа. Пользователь потом может подвинуть масштаб ползунком.
 */

import { applyFrame, boundsOfPoints, samplePoints } from "./orient.js";

const refusal = (code, message) => Object.assign(new Error(message), { code });

/** Поворот осей: меши и положения суставов — копиями. */
export function rotateModel(model, rows) {
  const meshes = model.meshes.map((mesh) => {
    const positions = new Float32Array(mesh.positions.length);
    for (let at = 0; at < positions.length; at += 3)
      positions.set(
        applyFrame(rows, [
          mesh.positions[at],
          mesh.positions[at + 1],
          mesh.positions[at + 2],
        ]),
        at,
      );
    let normals = null;
    if (mesh.normals) {
      normals = new Float32Array(mesh.normals.length);
      for (let at = 0; at < normals.length; at += 3)
        normals.set(
          applyFrame(rows, [
            mesh.normals[at],
            mesh.normals[at + 1],
            mesh.normals[at + 2],
          ]),
          at,
        );
    }
    return { ...mesh, positions, normals };
  });
  const rig = model.rig
    ? {
        joints: model.rig.joints.map((joint) => ({
          ...joint,
          position: applyFrame(rows, joint.position),
        })),
      }
    : null;
  return { ...model, meshes, rig };
}

/** Рамка всех вершин. */
export function modelBounds(meshes) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes)
    for (let at = 0; at < mesh.positions.length; at += 3)
      for (let k = 0; k < 3; k += 1) {
        const value = mesh.positions[at + k];
        if (value < min[k]) min[k] = value;
        if (value > max[k]) max[k] = value;
      }
  return { min, max, size: max.map((value, k) => value - min[k]) };
}

/**
 * Середина таза без скелета: слой модели на высоте таза (46…56 % роста) — середина его рамки по X и Z; тонкие выступы (рука, меч) на середину
 * не влияют: берётся середина интервала, в котором лежит 80 % точек слоя.
 */
export function waistCentre(points, bounds) {
  const height = bounds.size[1];
  const band = points.filter(
    (p) =>
      p[1] >= bounds.min[1] + height * 0.46 &&
      p[1] <= bounds.min[1] + height * 0.56,
  );
  const pool = band.length >= 8 ? band : points;
  const centre = (axis) => {
    const values = pool.map((p) => p[axis]).sort((a, b) => a - b);
    const lo = values[Math.floor(values.length * 0.1)];
    const hi =
      values[Math.min(values.length - 1, Math.floor(values.length * 0.9))];
    return (lo + hi) / 2;
  };
  return [centre(0), centre(2)];
}

/**
 * Подгонка повёрнутой модели. `model` — уже в рабочих осях (`rotateModel`), `ped` — `pedFrame(...)`, `roles` — роли суставов (`classifyBone`) или `null`.
 * Ответ: `{ scale, shift: [x, y, z], how, before, after }`; позиция `p' = p · scale + shift`.
 */
export function fitPlan(model, ped, { roles = null } = {}) {
  const bounds = modelBounds(model.meshes);
  const height = bounds.size[1];
  if (!(height > 0) || !Number.isFinite(height))
    throw refusal(
      "NPC_CUSTOM_FLAT",
      "У модели нет высоты: она плоская или пустая.",
    );
  const frame = ped.frame;
  const head =
    model.rig && roles
      ? model.rig.joints.find((_, at) => roles[at]?.role === "head")
      : null;
  /* Рост — от подошвы до самой высокой точки. Но если над костью головы торчит больше четверти роста (рога, шлем, высокая причёска), тело выходит мельче
     педа: тогда масштаб — по кости головы, как у скелета. */
  let scale = frame.height / height;
  let how = "bounds";
  if (head) {
    const bodyHeight = head.position[1] - bounds.min[1];
    if (
      bodyHeight > height * 0.5 &&
      (bounds.max[1] - head.position[1]) / bodyHeight > 0.25
    ) {
      scale = (ped.at("SKEL_Head")[1] - frame.floor) / bodyHeight;
      how = "skeleton";
    }
  }
  /* Таз: кость таза скелета, а без скелета — середина слоя на высоте таза. */
  const hips =
    model.rig && roles
      ? model.rig.joints.find((_, at) => roles[at]?.role === "hips")
      : null;
  const points = samplePoints(model.meshes, 8000);
  const [cx, cz] = hips
    ? [hips.position[0], hips.position[2]]
    : waistCentre(points, bounds);
  const shift = [
    frame.pelvis[0] - cx * scale,
    frame.floor - bounds.min[1] * scale,
    frame.pelvis[1] - cz * scale,
  ];
  const after = {
    min: bounds.min.map((value, k) => value * scale + shift[k]),
    max: bounds.max.map((value, k) => value * scale + shift[k]),
  };
  return {
    scale,
    shift,
    how,
    before: { size: bounds.size, height },
    after: { ...after, height: after.max[1] - after.min[1] },
  };
}

/** Применить подгонку к мешам и суставам (копии). */
export function applyFit(model, plan) {
  const { scale, shift } = plan;
  const meshes = model.meshes.map((mesh) => {
    const positions = new Float32Array(mesh.positions.length);
    for (let at = 0; at < positions.length; at += 3)
      for (let k = 0; k < 3; k += 1)
        positions[at + k] = mesh.positions[at + k] * scale + shift[k];
    return { ...mesh, positions };
  });
  const rig = model.rig
    ? {
        joints: model.rig.joints.map((joint) => ({
          ...joint,
          position: joint.position.map((value, k) => value * scale + shift[k]),
        })),
      }
    : null;
  return { ...model, meshes, rig };
}

export { boundsOfPoints };
