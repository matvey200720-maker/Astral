/*
 * Сопоставление костей чужой модели с костями педа (14.12.2026).
 *
 * Скелет педа остаётся штатным (анимации и поведение NPC не ломаются), поэтому у каждой кости чужого скелета ищется кость педа, на которую
 * перейдут её веса. Имена у редакторов разные (Mixamo `mixamorig:LeftArm`, VRM `J_Bip_L_UpperArm`, Unity `LeftUpperArm`, 3ds Max Biped
 * `Bip01 L UpperArm`, Blender Rigify `DEF-upper_arm.L`, Daz `lShldrBend`), поэтому имя разбирается на слова, а роль кости — «таз», «позвоночник»,
 * «плечо», «предплечье», «кисть», «палец N, сустав K», «бедро», «голень», «стопа», «носок», «шея», «голова» — по словам, не по таблице имён.
 * Кость без роли (подвеска, плащ, лицо, «конец» цепочки) отдаёт свои веса ближайшему предку с ролью.
 *
 * Чистая функция над именами и иерархией: положение костей нужно только для порядка позвоночника.
 */

/* ------------------------------ разбор имени ------------------------------ */

const NOISE = new Set([
  "mixamorig",
  "def",
  "org",
  "mch",
  "tweak",
  "bip01",
  "bip",
  "j",
  "c",
  "armature",
  "skeleton",
  "root",
  "rig",
  "joint",
  "bone",
  "skel",
  "sk",
  "jnt",
  "bn",
  "cc",
  "base",
  "humanoid",
  "human",
  "char",
  "character",
  "body",
  "avatar",
  "metarig",
]);
const LEFT = new Set(["left", "l", "lft", "lf"]);
const RIGHT = new Set(["right", "r", "rgt", "rt"]);

/** Слова имени: без пространства имён (`ns:`, `a|b`), по границам регистра, цифр и разделителей. */
export function nameTokens(name) {
  let text = String(name || "");
  text = text.slice(Math.max(text.lastIndexOf(":"), text.lastIndexOf("|")) + 1);
  text = text
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/([A-Za-z])(\d)/g, "$1_$2")
    .replace(/(\d)([A-Za-z])/g, "$1_$2");
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const FINGER_NAMES = {
  thumb: 0,
  index: 1,
  pointer: 1,
  middle: 2,
  mid: 2,
  ring: 3,
  pinky: 4,
  little: 4,
  pinkie: 4,
};
const FINGER_STAGE = {
  proximal: 1,
  intermediate: 2,
  distal: 3,
  metacarpal: 0,
  meta: 0,
};

/**
 * Роль кости: `{ role, side, finger?, stage?, order? }` или `null` (роли нет).
 * Роли: `hips`, `spine`, `neck`, `head`, `shoulder`, `upper_arm`, `forearm`, `hand`, `finger`, `thigh`, `calf`, `foot`, `toe`, `end` (конец цепочки).
 */
export function classifyBone(name) {
  const tokens = nameTokens(name);
  const words = tokens.filter(
    (token) => !NOISE.has(token) || token === "l" || token === "r",
  );
  /* Сторона: слово «left/right», одиночное l/r, приставка lShldr. */
  let side = null;
  const rest = [];
  words.forEach((word, index) => {
    if (LEFT.has(word) && (word.length > 2 || words.length > 1))
      side = side ?? "l";
    else if (RIGHT.has(word) && (word.length > 2 || words.length > 1))
      side = side ?? "r";
    else rest.push(word);
    void index;
  });
  const has = (...list) => list.some((word) => rest.includes(word));
  const numbers = rest.filter((word) => /^\d+$/.test(word)).map(Number);
  const text = rest.join(" ");
  if (!rest.length) return null;
  /* Всё, что заканчивается словом end/top/nub/tip — кончик цепочки: веса уходят выше. */
  if (has("end", "nub", "tip", "site") || rest.at(-1) === "top")
    return { role: "end", side };
  if (has("twist", "roll")) return { role: "twist", side };
  if (
    has(
      "ik",
      "pole",
      "target",
      "control",
      "ctrl",
      "cnt",
      "helper",
      "dummy",
      "attach",
      "weapon",
      "prop",
      "cape",
      "cloak",
      "skirt",
      "hair",
      "tail",
      "breast",
      "pec",
      "boob",
      "cloth",
      "ear",
      "eye",
      "eyelid",
      "lid",
      "brow",
      "cheek",
      "lip",
      "tongue",
      "jaw",
      "teeth",
      "nose",
      "mouth",
      "face",
    )
  ) {
    return has(
      "jaw",
      "eye",
      "eyelid",
      "lid",
      "brow",
      "cheek",
      "lip",
      "tongue",
      "teeth",
      "nose",
      "mouth",
      "face",
      "ear",
      "hair",
    )
      ? { role: "head_part", side }
      : null;
  }
  /* Biped: `Finger0`, `Finger01`, `Finger02`, `Finger1`, `Finger11`: первая цифра — палец, вторая — сустав. */
  if (rest.includes("finger") && numbers.length) {
    const digits = String(rest.find((word) => /^\d+$/.test(word)));
    return {
      role: "finger",
      side,
      finger: Math.min(Number(digits[0]), 4),
      stage: digits.length > 1 ? Math.min(1 + Number(digits[1]), 4) : 1,
    };
  }
  const fingerWord = rest.find((word) => word in FINGER_NAMES);
  if (
    fingerWord !== undefined &&
    (has("hand", "finger") ||
      side ||
      numbers.length ||
      rest.some((word) => word in FINGER_STAGE))
  ) {
    const stageWord = rest.find((word) => word in FINGER_STAGE);
    const stage =
      stageWord !== undefined
        ? FINGER_STAGE[stageWord]
        : numbers.length
          ? numbers.at(-1)
          : 1;
    return {
      role: "finger",
      side,
      finger: FINGER_NAMES[fingerWord],
      stage: Math.min(Math.max(stage, 0), 4),
    };
  }
  if (has("hips", "hip", "pelvis", "cog") && !has("thigh"))
    return { role: "hips", side };
  if (has("spine", "chest", "abdomen", "torso", "waist", "stomach"))
    return { role: "spine", side, order: numbers.at(-1) ?? 0, text };
  if (has("neck")) return { role: "neck", side, order: numbers.at(-1) ?? 0 };
  if (has("head")) return { role: "head", side };
  if (has("shoulder", "clavicle", "collar", "scapula") && !has("shldr"))
    return { role: "shoulder", side };
  if (
    has("forearm", "lowerarm", "lowarm") ||
    (has("lower", "low") && has("arm")) ||
    (has("fore") && has("arm"))
  )
    return { role: "forearm", side };
  if (
    has("shldr") ||
    has("upperarm", "uparm") ||
    ((has("upper", "up") || has("arm")) && has("arm")) ||
    (has("upper") && has("arm"))
  )
    return { role: "upper_arm", side };
  if (has("arm") && !has("hand")) return { role: "upper_arm", side };
  if (has("hand", "wrist", "palm")) return { role: "hand", side };
  if (has("thigh", "upperleg", "upleg") || (has("upper", "up") && has("leg")))
    return { role: "thigh", side };
  if (
    has("calf", "shin", "lowerleg", "lowleg") ||
    (has("lower", "low") && has("leg"))
  )
    return { role: "calf", side };
  if (has("leg")) return { role: "calf", side };
  if (has("foot", "ankle")) return { role: "foot", side };
  if (has("toe", "toes", "toebase", "ball")) return { role: "toe", side };
  return null;
}

/* ------------------------------ кости педа ------------------------------ */

const PED_FINGER = ["Finger0", "Finger1", "Finger2", "Finger3", "Finger4"];

/** Имя кости педа по роли чужой кости или `null`; `spine` разбирается отдельно (по высоте). */
export function pedBoneName(role) {
  const sideName = (side, rest) => `SKEL_${side === "r" ? "R" : "L"}_${rest}`;
  switch (role.role) {
    case "hips":
      return "SKEL_Pelvis";
    case "neck":
      return "SKEL_Neck_1";
    case "head":
    case "head_part":
      return "SKEL_Head";
    case "shoulder":
      return sideName(role.side, "Clavicle");
    case "upper_arm":
      return sideName(role.side, "UpperArm");
    case "forearm":
      return sideName(role.side, "Forearm");
    case "hand":
      return sideName(role.side, "Hand");
    case "thigh":
      return sideName(role.side, "Thigh");
    case "calf":
      return sideName(role.side, "Calf");
    case "foot":
      return sideName(role.side, "Foot");
    case "toe":
      return sideName(role.side, "Toe0");
    case "finger": {
      /* У педа три сустава на палец: 00, 01, 02 (стадия 0 — пястная кость — кладётся на кисть). */
      if (role.stage <= 0) return sideName(role.side, "Hand");
      return sideName(
        role.side,
        `${PED_FINGER[role.finger]}${Math.min(role.stage, 3) - 1}`,
      );
    }
    default:
      return null;
  }
}

const SPINE_NAMES = [
  "SKEL_Spine0",
  "SKEL_Spine1",
  "SKEL_Spine2",
  "SKEL_Spine3",
];

const SIDED = new Set([
  "shoulder",
  "upper_arm",
  "forearm",
  "hand",
  "finger",
  "thigh",
  "calf",
  "foot",
  "toe",
]);

/**
 * Каждой кости чужого скелета — кость педа.
 * `rig` — `{ joints: [{ name, parent, position }] }` (положение — в осях работы после подгонки, нужно позвоночнику);
 * `ped` — из `pedFrame`. Ответ:
 *   target    — `Int16Array`: на каждую кость чужого скелета номер кости педа (в `ped.joints`), для безымянных — кость ближайшего предка;
 *   roles     — найденные роли;
 *   missing   — чего человеку не хватает: `["hips", "l_upper_arm", …]` (то, без чего скелет не считается человеческим);
 *   humanoid  — хватает ли ролей для человека;
 *   unmatched — имена костей без роли (их веса ушли предку).
 */
export function mapRig(rig, ped) {
  const own = mapAstralPedRig(rig, ped);
  if (own) return own;
  const count = rig.joints.length;
  const roles = rig.joints.map((joint) => classifyBone(joint.name));
  /* Сторона из положения, если имя её не назвало: левая сторона — +X (ось работы). */
  roles.forEach((role, index) => {
    if (role && SIDED.has(role.role) && !role.side)
      role.side = rig.joints[index].position[0] >= 0 ? "l" : "r";
  });
  const target = new Int16Array(count).fill(-1);
  const index = (name) => ped.byName.get(name)?.index ?? -1;

  /* Позвоночник: кости-позвонки по высоте на ближайшие четыре кости педа. */
  const spineJoints = rig.joints
    .map((joint, at) => ({ joint, at }))
    .filter(({ at }) => roles[at]?.role === "spine")
    .sort((a, b) => a.joint.position[1] - b.joint.position[1]);
  const pedSpine = SPINE_NAMES.map((name) => ped.byName.get(name)).filter(
    Boolean,
  );
  let floorIndex = 0;
  for (const { joint, at } of spineJoints) {
    let best = floorIndex;
    let bestGap = Infinity;
    for (let k = floorIndex; k < pedSpine.length; k += 1) {
      const gap = Math.abs(pedSpine[k].position[1] - joint.position[1]);
      if (gap < bestGap) {
        bestGap = gap;
        best = k;
      }
    }
    target[at] = pedSpine[best].index;
    floorIndex = best;
  }
  rig.joints.forEach((joint, at) => {
    const role = roles[at];
    if (
      !role ||
      role.role === "spine" ||
      role.role === "end" ||
      role.role === "twist"
    )
      return;
    const name = pedBoneName(role);
    if (name) target[at] = index(name);
  });
  /* Кости без роли и «концы»: кость ближайшего предка с ролью; без предка — таз. */
  const resolve = (at, depth = 0) => {
    if (target[at] >= 0) return target[at];
    const parent = rig.joints[at].parent;
    if (parent >= 0 && depth < 512) {
      target[at] = resolve(parent, depth + 1);
      return target[at];
    }
    target[at] = index("SKEL_Pelvis");
    return target[at];
  };
  for (let at = 0; at < count; at += 1) resolve(at);

  const have = new Set(
    roles.filter(Boolean).map((role) => `${role.side ?? ""}_${role.role}`),
  );
  const essentials = [
    "_hips",
    "l_upper_arm",
    "r_upper_arm",
    "l_thigh",
    "r_thigh",
  ];
  const missing = essentials
    .filter((key) => !have.has(key))
    .map((key) => key.replace(/^_/, ""));
  if (!have.has("_head") && !have.has("_neck")) missing.push("head");
  if (!spineJoints.length && !have.has("_neck")) missing.push("spine");
  return {
    target,
    roles,
    missing,
    humanoid: missing.length === 0,
    unmatched: rig.joints
      .filter((_, at) => !roles[at])
      .map((joint) => joint.name),
  };
}

/**
 * Модель, выгруженная самим Astral (`readNpc` → GLB): кости названы `bone_<номер>_<тег>` по скелету педа. Такой скелет — скелет педа, сопоставление
 * по номеру (тег сверяется). Не она — `null`, и работает разбор по именам.
 */
export function mapAstralPedRig(rig, ped) {
  const count = rig.joints.length;
  const target = new Int16Array(count).fill(-1);
  let hits = 0;
  rig.joints.forEach((joint, at) => {
    const match = /^bone_(\d+)_(-?\d+)$/.exec(joint.name);
    if (!match) return;
    const index = Number(match[1]);
    const pedJoint = ped.joints[index];
    if (pedJoint && pedJoint.tag === Number(match[2])) {
      target[at] = index;
      hits += 1;
    }
  });
  if (!count || hits < count * 0.8) return null;
  const pelvis = ped.byName.get("SKEL_Pelvis").index;
  const resolve = (at, depth = 0) => {
    if (target[at] >= 0) return target[at];
    const parent = rig.joints[at].parent;
    target[at] =
      parent >= 0 && depth < 512 ? resolve(parent, depth + 1) : pelvis;
    return target[at];
  };
  for (let at = 0; at < count; at += 1) resolve(at);
  const roles = rig.joints.map((joint, at) =>
    /^bone_/.test(joint.name)
      ? classifyBone(ped.joints[target[at]].name)
      : null,
  );
  return {
    target,
    roles,
    missing: [],
    humanoid: true,
    unmatched: [],
    astral: true,
  };
}
