/*
 * Перенос чужой модели на кости штатного педа (14.12.2026): «приставить и повернуть».
 *
 * Скелет педа остаётся прежним — анимации и поведение NPC не ломаются, — поэтому вершины чужой модели нужно
 * поставить в позу привязки педа (A-поза, руки опущены под ~33° от вертикали) и дать им веса на кости педа (не больше четырёх на вершину).
 *
 *   1. Веса костей чужого скелета складываются по костям педа (`bone-map.js`: `target`), лишнее — предку.
 *   2. Для каждой кости педа находится «своя» кость чужого скелета (`rep`), то есть её положение `p` в чужой позе и положение `q` в педе.
 *   3. Кость поворачивается так, чтобы её направление (к следующей кости цепочки: плечо → локоть → кисть → средний палец) в чужой позе
 *      легло на направление педа: поворот по кратчайшей дуге; вдоль кости модель растягивается в отношении длин костей (0,6…1,6), поперёк — нет.
 *   4. Вершина — смесь по весам: `v' = Σ w · (A_b · v + t_b)`, нормаль — смесь поворотов. Сустав чужой модели ложится на сустав педа.
 *
 * T-поза → A-поза получается сама: рука чужой модели торчит горизонтально, у педа — вниз, поворот по дуге опускает руку вокруг плеча.
 * У кости без пары (нет в чужом скелете) преобразование берётся у родителя, у «хвоста» цепочки (голова, носок) — поворот родителя.
 */

import { pedBoneName } from "./bone-map.js";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Поворот (3×3 по строкам) кратчайшей дугой из единичного `a` в единичный `b`. */
export function arcRotation(a, b) {
  const c = dot(a, b);
  if (c > 0.999999) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (c < -0.999999) {
    /* Разворот на 180°: ось — любая, перпендикулярная a. */
    const helper = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const axis = unit(cross(a, helper));
    const [x, y, z] = axis;
    return [
      2 * x * x - 1,
      2 * x * y,
      2 * x * z,
      2 * x * y,
      2 * y * y - 1,
      2 * y * z,
      2 * x * z,
      2 * y * z,
      2 * z * z - 1,
    ];
  }
  const v = cross(a, b);
  const k = 1 / (1 + c);
  return [
    1 - (v[1] * v[1] + v[2] * v[2]) * k,
    -v[2] + v[0] * v[1] * k,
    v[1] + v[0] * v[2] * k,
    v[2] + v[0] * v[1] * k,
    1 - (v[0] * v[0] + v[2] * v[2]) * k,
    -v[0] + v[1] * v[2] * k,
    -v[1] + v[0] * v[2] * k,
    v[0] + v[1] * v[2] * k,
    1 - (v[0] * v[0] + v[1] * v[1]) * k,
  ];
}

const mulMat = (m, n) => {
  const out = new Array(9);
  for (let r = 0; r < 3; r += 1)
    for (let c = 0; c < 3; c += 1)
      out[r * 3 + c] =
        m[r * 3] * n[c] + m[r * 3 + 1] * n[3 + c] + m[r * 3 + 2] * n[6 + c];
  return out;
};
const mulVec = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

/* Следующая кость цепочки: по ней считается направление кости (первая найденная у чужого скелета). */
const NEXT = {
  SKEL_Pelvis: ["SKEL_Spine2", "SKEL_Spine3", "SKEL_Neck_1"],
  SKEL_Spine0: ["SKEL_Spine1", "SKEL_Spine2", "SKEL_Spine3"],
  SKEL_Spine1: ["SKEL_Spine2", "SKEL_Spine3", "SKEL_Neck_1"],
  SKEL_Spine2: ["SKEL_Spine3", "SKEL_Neck_1"],
  SKEL_Spine3: ["SKEL_Neck_1", "SKEL_Head"],
  SKEL_Neck_1: ["SKEL_Head"],
};
for (const side of ["L", "R"]) {
  NEXT[`SKEL_${side}_Clavicle`] = [`SKEL_${side}_UpperArm`];
  NEXT[`SKEL_${side}_UpperArm`] = [`SKEL_${side}_Forearm`];
  NEXT[`SKEL_${side}_Forearm`] = [`SKEL_${side}_Hand`];
  NEXT[`SKEL_${side}_Hand`] = [
    `SKEL_${side}_Finger20`,
    `SKEL_${side}_Finger10`,
  ];
  NEXT[`SKEL_${side}_Thigh`] = [`SKEL_${side}_Calf`];
  NEXT[`SKEL_${side}_Calf`] = [`SKEL_${side}_Foot`];
  NEXT[`SKEL_${side}_Foot`] = [`SKEL_${side}_Toe0`];
  for (let finger = 0; finger < 5; finger += 1)
    for (let stage = 0; stage < 2; stage += 1)
      NEXT[`SKEL_${side}_Finger${finger}${stage}`] = [
        `SKEL_${side}_Finger${finger}${stage + 1}`,
      ];
}

/** Роли, которым «своя» кость педа не нужна (кончики и скрутки): их веса уже ушли предку в `mapRig`. */
const DEAD_ROLES = new Set(["end", "twist"]);

/**
 * Кости педа ← кости чужой модели. `rig` — суставы в системе педа после подгонки, `map` — `mapRig`.
 * Ответ: `{ rep: Int16Array (кость педа → сустав чужой модели или −1), transforms }`, преобразование на кость педа — `{ a: 3×3, t: [x, y, z], from: суставом|null }`.
 */
export function buildBoneTransforms(rig, ped, map) {
  const count = ped.joints.length;
  const rep = new Int16Array(count).fill(-1);
  const bestGap = new Float64Array(count).fill(Infinity);
  rig.joints.forEach((joint, at) => {
    const role = map.roles[at];
    const target = map.target[at];
    if (target < 0 || !role || DEAD_ROLES.has(role.role)) return;
    /* Стадия 0 пальца (пясть) лежит на кисти, но кисть — это запястье: берём запястье, а не пясть. */
    if (role.role === "finger" && ped.joints[target].name.endsWith("_Hand"))
      return;
    const gap = Math.hypot(...sub(joint.position, ped.joints[target].position));
    if (gap < bestGap[target]) {
      bestGap[target] = gap;
      rep[target] = at;
    }
  });
  const transforms = new Array(count).fill(null);
  const done = new Uint8Array(count);
  const build = (index, depth = 0) => {
    if (done[index]) return transforms[index];
    done[index] = 1;
    const bone = ped.joints[index];
    const parent =
      bone.parent >= 0 && depth < 512 ? build(bone.parent, depth + 1) : null;
    const fallback = parent ?? {
      a: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      t: [0, 0, 0],
      from: null,
    };
    if (rep[index] < 0) {
      transforms[index] = { ...fallback, own: false };
      return transforms[index];
    }
    const p = rig.joints[rep[index]].position;
    const q = bone.position;
    let rotation = fallback.rotation;
    let a = rotation;
    for (const nextName of NEXT[bone.name] ?? []) {
      const next = ped.byName.get(nextName);
      if (!next || rep[next.index] < 0) continue;
      const srcDir = sub(rig.joints[rep[next.index]].position, p);
      const pedDir = sub(next.position, q);
      if (len(srcDir) < 1e-5 || len(pedDir) < 1e-5) continue;
      const from = unit(srcDir);
      rotation = arcRotation(from, unit(pedDir));
      /* Растяжение вдоль кости: R · (I + (k − 1) d dᵀ). */
      const k = Math.min(1.6, Math.max(0.6, len(pedDir) / len(srcDir)));
      const stretch = [
        1 + (k - 1) * from[0] * from[0],
        (k - 1) * from[0] * from[1],
        (k - 1) * from[0] * from[2],
        (k - 1) * from[1] * from[0],
        1 + (k - 1) * from[1] * from[1],
        (k - 1) * from[1] * from[2],
        (k - 1) * from[2] * from[0],
        (k - 1) * from[2] * from[1],
        1 + (k - 1) * from[2] * from[2],
      ];
      a = mulMat(rotation, stretch);
      break;
    }
    const moved = mulVec(a, p);
    transforms[index] = {
      a,
      rotation,
      t: [q[0] - moved[0], q[1] - moved[1], q[2] - moved[2]],
      from: rep[index],
      own: true,
    };
    return transforms[index];
  };
  for (let index = 0; index < count; index += 1) build(index);
  return { rep, transforms };
}

/**
 * Поставить сетки на кости педа. `meshes` — из `readRiggedGlb` после подгонки (`joints` — номера суставов чужой модели), либо уже с весами
 * на кости педа (`pedWeights: true`, их даёт `autoskin.js`). Ответ — копии с `joints`/`weights` на кости педа (по четыре на вершину).
 */
export function retargetMeshes(
  meshes,
  { ped, map, transforms, pedWeights = false },
) {
  const out = [];
  for (const mesh of meshes) {
    const count = mesh.positions.length / 3;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const joints = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    const rootIndex = ped.byName.get("SKEL_Pelvis").index;
    for (let v = 0; v < count; v += 1) {
      const p = [
        mesh.positions[v * 3],
        mesh.positions[v * 3 + 1],
        mesh.positions[v * 3 + 2],
      ];
      const n = mesh.normals
        ? [
            mesh.normals[v * 3],
            mesh.normals[v * 3 + 1],
            mesh.normals[v * 3 + 2],
          ]
        : [0, 1, 0];
      /* Складываем веса по костям педа. */
      const sums = new Map();
      if (mesh.joints && mesh.weights) {
        for (let k = 0; k < 4; k += 1) {
          const w = mesh.weights[v * 4 + k];
          if (!(w > 0)) continue;
          const bone = pedWeights
            ? mesh.joints[v * 4 + k]
            : map.target[mesh.joints[v * 4 + k]];
          sums.set(bone, (sums.get(bone) ?? 0) + w);
        }
      }
      if (!sums.size) sums.set(rootIndex, 1);
      const top = [...sums.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = top.reduce((s, [, w]) => s + w, 0) || 1;
      let x = 0;
      let y = 0;
      let z = 0;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      top.forEach(([bone, w], k) => {
        const f = w / total;
        const tr = transforms[bone] ?? transforms[rootIndex];
        const moved = mulVec(tr.a, p);
        x += f * (moved[0] + tr.t[0]);
        y += f * (moved[1] + tr.t[1]);
        z += f * (moved[2] + tr.t[2]);
        const turned = mulVec(tr.rotation ?? tr.a, n);
        nx += f * turned[0];
        ny += f * turned[1];
        nz += f * turned[2];
        joints[v * 4 + k] = bone;
        weights[v * 4 + k] = f;
      });
      positions.set([x, y, z], v * 3);
      const normal = unit([nx, ny, nz]);
      normals.set(normal, v * 3);
    }
    out.push({ ...mesh, positions, normals, joints, weights });
  }
  return out;
}

export { pedBoneName };
