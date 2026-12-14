/*
 * Поза NPC по дорожке анимации (13.12.2026) — расчёт без three.js и без видеокарты, чтобы его можно было проверить.
 *
 * Дорожка приходит из главного процесса (`readNpcTrack`): повороты костей по кадрам (по четыре числа на кость, оси RAGE) и «мувер» (поворот
 * и высота корня клипа). Кости скелета педа в GLB зовутся `bone_<номер>_<тег>`, дорожка называет их тегами. Расчёт тот же, что у окна
 * «Анимации» (`animations-editor/animation-pose.js`): кубическая кривая между кадрами, мягкий шов круга, наклон тела по муверу только там, где
 * пед лежит или стоит на четвереньках. Корневое движение (путь по земле) не играется: пед стоит на месте, как стоит в окне.
 */

import {
  boneName,
  cubicInto,
  frameAround,
  moverPosture,
  sceneQuaternion,
  seamBlend,
  slerpInto,
} from "../animations-editor/animation-pose.js";

/** Кость по номеру слота дорожки: `byTag` — теги костей скелета; слот без кости — `null`. */
export function trackSlots(track, byTag) {
  return (track?.tags || []).map((tag) => byTag.get(tag) || null);
}

/** Теги костей по именам узлов скелета (`bone_<номер>_<тег>`): `Map<тег, узел>`. */
export function bonesByTag(bones) {
  const byTag = new Map();
  for (const bone of bones || []) {
    const parsed = boneName(bone.name);
    if (parsed) byTag.set(parsed.tag, bone);
  }
  return byTag;
}

const scratch = () => ({
  a: [0, 0, 0, 1],
  b: [0, 0, 0, 1],
  c: [0, 0, 0, 1],
  d: [0, 0, 0, 1],
  out: [0, 0, 0, 1],
  rest: [0, 0, 0, 1],
});

/** Предел высоты тела по муверу: пед не уходит под пол и не взлетает. */
const HEIGHT_LIMITS = Object.freeze([-0.3, 0.8]);

/**
 * Поза момента `seconds`: для каждой кости слота вызывается `onBone(slot, [x, y, z, w])` (поворот в осях сцены), ответ — поворот и высота тела
 * по муверу: `{ posture: [x, y, z, w], height }`. Клип идёт по кругу.
 */
export function poseAt(track, seconds, onBone, work = scratch()) {
  const { before, first, second, after, alpha } = frameAround(track, seconds);
  const count = track.tags.length;
  const between = alpha > 0.001 && track.frames > 1;
  /* Меньше четырёх кадров в круге — кривой не из чего: плавный переход по дуге. */
  const cubic = between && track.frames > 3;
  const rotations = track.rotations;
  /* Конец круга у клипа, чей последний кадр не равен первому: плавный переход к первому кадру, а не прыжок на стыке. */
  const seam = seamBlend(track, seconds);
  for (let slot = 0; slot < count; slot += 1) {
    sceneQuaternion(work.b, rotations, (first * count + slot) * 4);
    let result = work.b;
    if (cubic) {
      sceneQuaternion(work.a, rotations, (before * count + slot) * 4);
      sceneQuaternion(work.c, rotations, (second * count + slot) * 4);
      sceneQuaternion(work.d, rotations, (after * count + slot) * 4);
      result = cubicInto(work.out, work.a, work.b, work.c, work.d, alpha);
    } else if (between) {
      sceneQuaternion(work.c, rotations, (second * count + slot) * 4);
      result = slerpInto(work.out, work.b, work.c, alpha);
    }
    if (seam > 0) {
      sceneQuaternion(work.rest, rotations, slot * 4);
      result = slerpInto(work.out, result, work.rest, seam);
    }
    onBone(slot, result);
  }
  const mover = track.mover;
  if (!mover || mover.length < (first + 1) * 7)
    return { posture: [0, 0, 0, 1], height: 0 };
  sceneQuaternion(work.a, mover, first * 7);
  let height = mover[first * 7 + 6];
  if (between) {
    sceneQuaternion(work.b, mover, second * 7);
    slerpInto(work.out, work.a, work.b, alpha);
    work.a[0] = work.out[0];
    work.a[1] = work.out[1];
    work.a[2] = work.out[2];
    work.a[3] = work.out[3];
    height += (mover[second * 7 + 6] - height) * alpha;
  }
  if (seam > 0) {
    sceneQuaternion(work.b, mover, 0);
    slerpInto(work.out, work.a, work.b, seam);
    work.a[0] = work.out[0];
    work.a[1] = work.out[1];
    work.a[2] = work.out[2];
    work.a[3] = work.out[3];
    height += (mover[6] - height) * seam;
  }
  moverPosture(work.rest, work.a);
  return {
    posture: [work.rest[0], work.rest[1], work.rest[2], work.rest[3]],
    height: Math.max(HEIGHT_LIMITS[0], Math.min(HEIGHT_LIMITS[1], height)),
  };
}
