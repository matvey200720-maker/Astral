/*
 * «Своя модель» NPC: от байт `.glb` до того, что пишется в пед (14.12.2026, прототип этапа 1).
 *
 * `prepareCustomModel(glb, pedBones, options)` — чистая функция без обращений к игре и диску (разбор в потоке, как у `clothing-combo.js`):
 *   1. разбор `.glb` с костями (`glb-rig.js`) — отказ с понятной причиной на всём, что небезопасно или не читается;
 *   2. оси: из скелета или из формы (`orient.js`), масштаб по росту педа, ноги на пол, таз на таз (`fit.js`);
 *   3. сетка склеена и упрощена до потолка высокой детализации (`mesh-ops.js`);
 *   4. кости: человеческий скелет чужой модели — перенос весов на кости педа и поза A (`retarget.js`); без скелета (или не человеческий) —
 *      скелет педа ставится в позу модели и веса считаются заново (`autoskin.js`);
 *   5. средняя и низкая детализация — упрощением высокой с переносом весов;
 *   6. части `head`/`uppr`/`lowr` и куски по 4 000 вершин (`parts.js`).
 * Ответ — готовое для записи (`parts.<имя>.<lod>` — геометрии) и отчёт «что Astral поправил» для окна.
 */

import { applyFit, fitPlan, modelBounds, rotateModel } from "./fit.js";
import { autoSkin, estimateArmAngles, synthesizeRig } from "./autoskin.js";
import { mapRig } from "./bone-map.js";
import {
  ensureNormals,
  mergeMeshes,
  simplifyIndexed,
  triangleCount,
} from "./mesh-ops.js";
import { fitHeight, pivotOf } from "./height.js";
import { NPC_OUTPUT_LIMITS } from "./limits.js";
import { orientFromRig, orientFromShape, samplePoints } from "./orient.js";
import { pedFrame } from "./ped-frame.js";
import { readRiggedGlb } from "./glb-rig.js";
import { PART_NAMES, splitParts } from "./parts.js";
import { silhouetteOf } from "./preview.js";
import { buildBoneTransforms, retargetMeshes } from "./retarget.js";

const LEVELS = ["high", "medium", "low"];
const refusal = (code, message) => Object.assign(new Error(message), { code });

/**
 * @param {Uint8Array} glb байты `.glb`
 * @param {Array} pedBones кости педа из `readDrawable` (`{ name, tag, parent, matrix }`)
 * @param {{ gender?: "male"|"female", limits?: object, height?: number }} options
 *   `height` — рост относительно педа (`NPC_HEIGHT`: 0,92…1,08; по умолчанию рост педа)
 */
export function prepareCustomModel(
  glb,
  pedBones,
  { gender = null, limits = NPC_OUTPUT_LIMITS, height = 1 } = {},
) {
  const model = readRiggedGlb(glb);
  const ped = pedFrame(pedBones, { gender });
  const report = {
    warnings: [...model.warnings],
    input: { ...model.stats },
    steps: [],
  };

  /* Скелет чужой модели. Человеческий — переносим веса; нет — считаем веса сами. */
  const map = model.rig ? mapRig(model.rig, ped) : null;
  const humanoid = Boolean(map?.humanoid);
  report.skeleton = model.rig
    ? humanoid
      ? "humanoid"
      : "not-humanoid"
    : "none";
  if (model.rig && !humanoid)
    report.warnings.push(`rig-not-humanoid:${map.missing.join(",")}`);

  /* Оси. */
  let orient = humanoid ? orientFromRig(model.rig.joints, map.roles) : null;
  if (!orient) orient = orientFromShape(samplePoints(model.meshes));
  const rotated = rotateModel(model, orient.rows);
  report.orient = {
    how: orient.how,
    confident: orient.confident !== false,
    rows: orient.rows.map((row) => row.map((v) => Math.round(v))),
  };

  /* Масштаб и положение. */
  const plan = fitPlan(rotated, ped, { roles: humanoid ? map.roles : null });
  const fitted = applyFit(rotated, plan);
  report.fit = {
    scale: plan.scale,
    how: plan.how,
    heightBefore: plan.before.height,
    heightAfter: plan.after.height,
  };

  /* Сетка и упрощение до высокой детализации. */
  const merged = mergeMeshes(fitted.meshes);
  const mergedTriangles = triangleCount(merged);
  let highSource = merged;
  report.triangles = { input: mergedTriangles };
  if (mergedTriangles > limits.triangles.high) {
    const reduced = simplifyIndexed(merged, limits.triangles.high);
    highSource = reduced.mesh;
    report.steps.push({
      kind: "simplify",
      level: "high",
      from: reduced.from,
      to: reduced.to,
      rounds: reduced.rounds,
    });
    if (reduced.to > limits.triangles.high * 1.25)
      throw refusal(
        "NPC_CUSTOM_HEAVY",
        "Модель не удалось упростить до нужного размера: слишком много мелких деталей.",
      );
  } else highSource = ensureNormals(merged);

  /* Кости педа: веса и поза. */
  let high;
  if (humanoid) {
    const { transforms } = buildBoneTransforms(fitted.rig, ped, map);
    high = retargetMeshes([highSource], {
      rig: fitted.rig,
      ped,
      map,
      transforms,
    })[0];
    report.skinning = "transferred";
    /* Перенос подтянул кости к костям педа, подошвы могли уйти на пару сантиметров под пол или над ним: ставим на пол. */
    let lowest = Infinity;
    for (let at = 1; at < high.positions.length; at += 3)
      lowest = Math.min(lowest, high.positions[at]);
    const lift = ped.frame.floor - lowest;
    if (Math.abs(lift) < 0.12) {
      for (let at = 1; at < high.positions.length; at += 3)
        high.positions[at] += lift;
      report.groundShift = lift;
    }
  } else {
    const points = samplePoints([highSource], 12000);
    const arms = estimateArmAngles(points, ped);
    const synth = synthesizeRig(ped, arms);
    const skinned = autoSkin(highSource, synth.rig, ped);
    const { transforms } = buildBoneTransforms(synth.rig, ped, synth.map);
    high = retargetMeshes([skinned], {
      ped,
      map: synth.map,
      transforms,
      pedWeights: true,
    })[0];
    report.skinning = "automatic";
    report.arms = {
      left: Math.round((arms.l * 180) / Math.PI),
      right: Math.round((arms.r * 180) / Math.PI),
      ped: Math.round((arms.ped * 180) / Math.PI),
      confident: arms.confident,
    };
  }

  /* Рост: Astral ставит рост педа, ползунок двигает его в пределах `NPC_HEIGHT`. Масштаб — от пола и оси
     таза, веса не меняются: уровни ниже берутся уже из подогнанной высокой детализации. */
  report.height = fitHeight(high, ped, height);

  /* Уровни. */
  const meshes = { high };
  for (const [level, from] of [
    ["medium", "high"],
    ["low", "medium"],
  ]) {
    const source = meshes[from];
    if (triangleCount(source) > limits.triangles[level]) {
      const reduced = simplifyIndexed(source, limits.triangles[level]);
      meshes[level] = reduced.mesh;
      report.steps.push({
        kind: "simplify",
        level,
        from: reduced.from,
        to: reduced.to,
      });
    } else meshes[level] = source;
  }
  report.triangles = {
    ...report.triangles,
    high: triangleCount(meshes.high),
    medium: triangleCount(meshes.medium),
    low: triangleCount(meshes.low),
  };

  /* Части. */
  const parts = {};
  for (const level of LEVELS) {
    const split = splitParts(meshes[level], ped, {
      maxVertices: limits.geometryVertices,
    });
    for (const name of PART_NAMES) (parts[name] ??= {})[level] = split[name];
  }
  report.parts = Object.fromEntries(
    PART_NAMES.map((name) => [
      name,
      Object.fromEntries(
        LEVELS.map((level) => [
          level,
          {
            geometries: parts[name][level].length,
            vertices: parts[name][level].reduce(
              (s, m) => s + m.positions.length / 3,
              0,
            ),
            triangles: parts[name][level].reduce(
              (s, m) => s + triangleCount(m),
              0,
            ),
          },
        ]),
      ),
    ]),
  );
  const bounds = modelBounds([meshes.high]);
  report.bounds = { min: bounds.min, max: bounds.max, height: bounds.size[1] };
  /* Для окна: контур спереди — низкая детализация, она и так лёгкая. */
  const preview = silhouetteOf(meshes.low);
  return {
    preview,
    pivot: pivotOf(ped),
    parts,
    meshes,
    ped,
    report,
    model,
    triangleMaterials: merged.materials,
  };
}
