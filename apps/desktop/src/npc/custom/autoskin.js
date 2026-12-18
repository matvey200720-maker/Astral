/*
 * Модель без скелета (14.12.2026): Astral сам ставит скелет педа в позу модели и считает веса.
 *
 *   1. `estimateArmAngles` — из формы: на сколько руки отведены от тела (T-поза ≈ 90°, A-поза ≈ 40–60°, руки вдоль тела ≈ 10°): перебор
 *      углов, при каком полилиния «плечо → локоть → кисть» ближе всего к точкам модели сбоку от туловища.
 *   2. `synthesizeRig` — скелет педа в этой позе: руки поворачиваются вокруг плеча, остальное как в позе привязки педа.
 *      Получился «чужой скелет» с теми же именами: дальше работает общий перенос (`retarget.js`), он вернёт руки в A-позу педа.
 *   3. `autoSkin` — веса: у вершины на каждую кость-отрезок вес `1 / (расстояние + ε)^4` среди самых близких, потом сглаживание по рёбрам сетки
 *      (по уникальным позициям, чтобы шов развёртки не разъезжался). Пальцы не взвешиваются — кисть одной костью.
 *
 * Ограничения прототипа: рука считается прямой (изгиб локтя не ищется), расставленные ноги — тоже; плащ и длинные волосы получают веса
 * ближайших костей и висят вместе с телом.
 */

import { vertexNeighbours } from "./mesh-ops.js";
import { weld } from "@modovik/gun-studio/mesh-simplify";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

/** Расстояние от точки до отрезка. */
function distanceToSegment(p, a, b) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const apx = p[0] - a[0];
  const apy = p[1] - a[1];
  const apz = p[2] - a[2];
  const l2 = abx * abx + aby * aby + abz * abz;
  const t =
    l2 > 1e-12
      ? Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / l2))
      : 0;
  return Math.hypot(apx - abx * t, apy - aby * t, apz - abz * t);
}

/* Угол руки от «вниз» к «в сторону» в плоскости XY: прямая рука, ось — от плеча. */
const armDirection = (angle, side) => [
  (side === "l" ? 1 : -1) * Math.sin(angle),
  -Math.cos(angle),
  0,
];

/**
 * Угол отвода рук (радианы от «вниз»). `points` — точки модели в системе педа после подгонки.
 * Ответ: `{ l, r, ped, confident }`.
 */
export function estimateArmAngles(points, ped) {
  const arm = (side) => {
    const upper = ped.at(`SKEL_${side}_UpperArm`);
    const fore = ped.at(`SKEL_${side}_Forearm`);
    const hand = ped.at(`SKEL_${side}_Hand`);
    return {
      upper,
      upperLength: len(sub(fore, upper)),
      foreLength: len(sub(hand, fore)),
      pedAngle: Math.atan2(Math.abs(fore[0] - upper[0]), -(fore[1] - upper[1])),
    };
  };
  const result = { confident: true };
  for (const side of ["L", "R"]) {
    const key = side.toLowerCase();
    const { upper, upperLength, foreLength, pedAngle } = arm(side);
    const sign = key === "l" ? 1 : -1;
    const region = points.filter(
      (p) =>
        p[0] * sign > 0.27 && p[1] < upper[1] + 0.12 && p[1] > upper[1] - 0.95,
    );
    result.ped = pedAngle;
    if (region.length < 60) {
      result[key] = pedAngle;
      result.confident = false;
      continue;
    }
    let best = pedAngle;
    let bestScore = Infinity;
    for (let degrees = 0; degrees <= 100; degrees += 5) {
      const angle = (degrees * Math.PI) / 180;
      const d = armDirection(angle, key);
      const elbow = [
        upper[0] + d[0] * upperLength,
        upper[1] + d[1] * upperLength,
        upper[2],
      ];
      const wrist = [
        elbow[0] + d[0] * (foreLength + 0.1),
        elbow[1] + d[1] * (foreLength + 0.1),
        upper[2],
      ];
      let score = 0;
      for (const p of region) {
        const distance = Math.min(
          distanceToSegment(p, upper, elbow),
          distanceToSegment(p, elbow, wrist),
        );
        score += Math.min(distance, 0.14) ** 2;
      }
      if (score < bestScore) {
        bestScore = score;
        best = angle;
      }
    }
    result[key] = best;
  }
  return result;
}

/** Скелет педа, у которого руки отведены на `angles` (положения суставов; роли — как у разобранного чужого скелета). */
export function synthesizeRig(ped, angles) {
  const positions = ped.joints.map((joint) => [...joint.position]);
  for (const side of ["L", "R"]) {
    const key = side.toLowerCase();
    const upper = ped.byName.get(`SKEL_${side}_UpperArm`);
    const delta = (angles[key] - angles.ped) * (key === "l" ? 1 : -1);
    const c = Math.cos(delta);
    const s = Math.sin(delta);
    const pivot = upper.position;
    const below = (index) => {
      for (
        let at = index, guard = 0;
        at >= 0 && guard < 512;
        at = ped.joints[at].parent, guard += 1
      )
        if (at === upper.index) return true;
      return false;
    };
    ped.joints.forEach((joint, index) => {
      if (index === upper.index || !below(index)) return;
      const dx = joint.position[0] - pivot[0];
      const dy = joint.position[1] - pivot[1];
      positions[index] = [
        pivot[0] + dx * c - dy * s,
        pivot[1] + dx * s + dy * c,
        joint.position[2],
      ];
    });
  }
  const skin = (joint) =>
    joint.name.startsWith("SKEL_") &&
    joint.name !== "SKEL_ROOT" &&
    joint.name !== "SKEL_Spine_Root";
  const rig = {
    joints: ped.joints.map((joint, index) => ({
      node: index,
      name: joint.name,
      parent: joint.parent,
      position: positions[index],
    })),
  };
  const map = {
    target: Int16Array.from(ped.joints, (_, index) => index),
    roles: ped.joints.map((joint) =>
      skin(joint) ? { role: "ped", side: null } : { role: "end", side: null },
    ),
    humanoid: true,
    missing: [],
    unmatched: [],
  };
  return { rig, map };
}

/** Отрезки-кости для весов: `[{ bone, a, b }]` в позе модели. */
function skinSegments(rig, ped) {
  const at = (name) => rig.joints[ped.byName.get(name).index].position;
  const bone = (name) => ped.byName.get(name).index;
  const plus = (p, d) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
  const segs = [
    { bone: bone("SKEL_Pelvis"), a: at("SKEL_Pelvis"), b: at("SKEL_Spine1") },
    { bone: bone("SKEL_Spine1"), a: at("SKEL_Spine1"), b: at("SKEL_Spine2") },
    { bone: bone("SKEL_Spine2"), a: at("SKEL_Spine2"), b: at("SKEL_Spine3") },
    { bone: bone("SKEL_Spine3"), a: at("SKEL_Spine3"), b: at("SKEL_Neck_1") },
    { bone: bone("SKEL_Neck_1"), a: at("SKEL_Neck_1"), b: at("SKEL_Head") },
    {
      bone: bone("SKEL_Head"),
      a: at("SKEL_Head"),
      b: plus(at("SKEL_Head"), [0, 0.2, 0]),
    },
  ];
  for (const side of ["L", "R"]) {
    const sign = side === "L" ? 1 : -1;
    segs.push(
      {
        bone: bone(`SKEL_${side}_Clavicle`),
        a: at(`SKEL_${side}_Clavicle`),
        b: at(`SKEL_${side}_UpperArm`),
      },
      {
        bone: bone(`SKEL_${side}_UpperArm`),
        a: at(`SKEL_${side}_UpperArm`),
        b: at(`SKEL_${side}_Forearm`),
      },
      {
        bone: bone(`SKEL_${side}_Forearm`),
        a: at(`SKEL_${side}_Forearm`),
        b: at(`SKEL_${side}_Hand`),
      },
      /* Кисть — от запястья на длину кисти по направлению предплечья. */
      {
        bone: bone(`SKEL_${side}_Hand`),
        a: at(`SKEL_${side}_Hand`),
        b: (() => {
          const hand = at(`SKEL_${side}_Hand`);
          const fore = at(`SKEL_${side}_Forearm`);
          const d = sub(hand, fore);
          const l = len(d) || 1;
          return plus(hand, [
            (d[0] / l) * 0.17,
            (d[1] / l) * 0.17,
            (d[2] / l) * 0.17,
          ]);
        })(),
      },
      {
        bone: bone(`SKEL_${side}_Thigh`),
        a: at(`SKEL_${side}_Thigh`),
        b: at(`SKEL_${side}_Calf`),
      },
      {
        bone: bone(`SKEL_${side}_Calf`),
        a: at(`SKEL_${side}_Calf`),
        b: at(`SKEL_${side}_Foot`),
      },
      {
        bone: bone(`SKEL_${side}_Foot`),
        a: at(`SKEL_${side}_Foot`),
        b: at(`SKEL_${side}_Toe0`),
      },
      {
        bone: bone(`SKEL_${side}_Toe0`),
        a: at(`SKEL_${side}_Toe0`),
        b: plus(at(`SKEL_${side}_Toe0`), [0, 0, 0.07]),
      },
    );
    void sign;
  }
  return segs;
}

/**
 * Веса по расстоянию до костей. `mesh` — в системе педа; `rig` — скелет в позе модели (из `synthesizeRig`).
 * Ответ — сетка с `joints` (номера костей педа) и `weights`, по четыре на вершину.
 */
export function autoSkin(mesh, rig, ped, { smoothing = 3, power = 4 } = {}) {
  const segs = skinSegments(rig, ped);
  const welded = weld(mesh.positions);
  const points = welded.positions.length / 3;
  const S = segs.length;
  const raw = new Float32Array(points * S);
  for (let i = 0; i < points; i += 1) {
    const p = [
      welded.positions[i * 3],
      welded.positions[i * 3 + 1],
      welded.positions[i * 3 + 2],
    ];
    let min = Infinity;
    const d = new Float64Array(S);
    for (let s = 0; s < S; s += 1) {
      d[s] = distanceToSegment(p, segs[s].a, segs[s].b);
      if (d[s] < min) min = d[s];
    }
    let total = 0;
    for (let s = 0; s < S; s += 1) {
      /* Берутся только близкие к самой близкой кости: далёкая кость не тянет вершину. */
      const w = d[s] <= min * 1.8 + 0.03 ? 1 / (d[s] + 0.01) ** power : 0;
      raw[i * S + s] = w;
      total += w;
    }
    for (let s = 0; s < S; s += 1) raw[i * S + s] /= total || 1;
  }
  /* Соседи — по сваренным позициям. */
  const neighbours = vertexNeighbours({
    positions: welded.positions,
    indices: Uint32Array.from(mesh.indices, (v) => welded.map[v]),
  });
  let current = raw;
  for (let pass = 0; pass < smoothing; pass += 1) {
    const next = new Float32Array(current.length);
    for (let i = 0; i < points; i += 1) {
      const list = neighbours[i];
      for (let s = 0; s < S; s += 1) {
        let sum = 0;
        for (const j of list) sum += current[j * S + s];
        next[i * S + s] = list.length
          ? current[i * S + s] * 0.5 + (sum / list.length) * 0.5
          : current[i * S + s];
      }
    }
    current = next;
  }
  const count = mesh.positions.length / 3;
  const joints = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  const order = Array.from({ length: S }, (_, s) => s);
  for (let v = 0; v < count; v += 1) {
    const base = welded.map[v] * S;
    order.sort((a, b) => current[base + b] - current[base + a]);
    let total = 0;
    for (let k = 0; k < 4; k += 1) total += current[base + order[k]];
    for (let k = 0; k < 4; k += 1) {
      joints[v * 4 + k] = segs[order[k]].bone;
      weights[v * 4 + k] =
        total > 0 ? current[base + order[k]] / total : k === 0 ? 1 : 0;
    }
  }
  return { ...mesh, joints, weights };
}
