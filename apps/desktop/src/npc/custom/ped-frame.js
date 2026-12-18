/*
 * Рамка педа для «Своей модели» NPC (14.12.2026): рост, подошва, таз и кости штатного педа, который заменяем — всё из его же скелета (`.yft`).
 *
 * Оси работы — те же, что у GLB окна (`readNpc` → `drawableToGlb`): Y вверх, лицом к +Z, левая сторона на +X. Кости игры (RAGE: Z вверх, лицом
 * к −Y) пересчитываются `(x, y, z) → (x, z, −y)`.
 *
 * Замер 16 штатных педов (`tools/ingame-qa/npc-custom-glb-1412/head-top.mjs`): скелет у всех мужчин один и тот же (кость головы на 0,642 м
 * над тазовой осью, подошва — `IK_L_Foot` на −1,000), у женщин кость головы на 0,573; макушка головы над костью головы — 0,146…0,199 м
 * (мужчины 0,17…0,19, женщины 0,15…0,17). Рост «голого» педа — от подошвы до макушки: мужчина ≈ 1,82, женщина ≈ 1,73 м.
 */

const refusal = (code, message) => Object.assign(new Error(message), { code });

/** Макушка над костью головы (м): медиана по замеру штатных педов, по полу. */
export const HEAD_TOP_ABOVE_BONE = Object.freeze({ male: 0.18, female: 0.16 });

/** Кость игры → оси работы. */
export const rageToWork = ([x, y, z]) => [x, z, -y];

/**
 * Скелет педа в осях работы.
 * `bones` — кости `readDrawable` (`{ name, tag, parent, matrix }`, матрица по столбцами в осях RAGE). Ответ:
 *   joints   — `[{ index, name, tag, parent, position: [x, y, z] }]` (поза привязки);
 *   byName   — имя кости → запись; `at(name)` — её положение;
 *   frame    — `{ floor, height, headTop, pelvis: [x, z], gender }`: Y подошвы, рост от подошвы до макушки, где ставить таз.
 */
export function pedFrame(bones, { gender = null } = {}) {
  if (!bones?.length)
    throw refusal(
      "NPC_CUSTOM_SKELETON",
      "У педа нет скелета: подогнать модель не по чему.",
    );
  const joints = bones.map((bone, index) => ({
    index,
    name: String(bone.name || ""),
    tag: Number(bone.tag),
    parent: bone.parent,
    position: rageToWork([bone.matrix[12], bone.matrix[13], bone.matrix[14]]),
  }));
  const byName = new Map(joints.map((joint) => [joint.name, joint]));
  const need = (name) => {
    const joint = byName.get(name);
    if (!joint)
      throw refusal(
        "NPC_CUSTOM_SKELETON",
        `В скелете педа нет кости ${name}: такого педа Astral не подгоняет.`,
      );
    return joint;
  };
  const head = need("SKEL_Head");
  const pelvis = need("SKEL_Pelvis");
  const foot = byName.get("IK_L_Foot") ?? need("SKEL_L_Foot");
  const sex = gender ?? (head.position[1] > 0.6 ? "male" : "female");
  const floor = foot.position[1];
  const headTop =
    head.position[1] +
    HEAD_TOP_ABOVE_BONE[sex === "female" ? "female" : "male"];
  return {
    joints,
    byName,
    at: (name) => need(name).position,
    frame: {
      floor,
      headTop,
      height: headTop - floor,
      pelvis: [pelvis.position[0], pelvis.position[2]],
      gender: sex,
    },
  };
}
