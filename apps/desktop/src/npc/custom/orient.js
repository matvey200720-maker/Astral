/*
 * Куда у чужой модели «вверх» и «вперёд» (14.12.2026).
 *
 * glTF обещает Y вверх и лицом к +Z, но модели из Blender без пересчёта осей приходят с Z вверх, а «лёжа» — после неудачного экспорта. Рабочие оси
 * Astral те же, что у окна: Y вверх, лицом к +Z, левая сторона на +X (`ped-frame.js`). Поворот — всегда один из 24 поворотов по осям (без
 * зеркала): человека не отражаем, а модели с наклоном не по осям не выравниваем (в отчёте «наклон не исправлен»).
 *
 * Два пути:
 *   • есть скелет с узнанными костями — оси из самих костей: вверх — от стоп к голове, влево — от правых бедра и плеча к левым, вперёд —
 *     «влево × вверх». Поза (T или A) на это не влияет;
 *   • скелета нет — из формы. Левая-правая ось — та, по которой облако точек зеркально симметрично; вверх — длинная из остальных двух;
 *     где голова — где сечение узко над широкими плечами и уже, чем у стоп; вперёд — куда смотрят носки стоп относительно голеней.
 *     Сомнение (симметрия не лучше соседних осей на 15 %, нет различимой разницы концов) — остаётся как есть (Y вверх, +Z) и это пишется в отчёт.
 */

const AXES = [0, 1, 2];
const norm3 = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const avg3 = (list) => {
  const out = [0, 0, 0];
  for (const p of list) for (const k of AXES) out[k] += p[k];
  return out.map((v) => v / Math.max(1, list.length));
};

/** Матрица поворота «осями» — строки `[левее, вверх, вперёд]` в осях модели: `v' = (v·левее, v·вверх, v·вперёд)`. */
export function frameRows(left, up, forward) {
  return [left, up, forward];
}
export const applyFrame = (rows, p) => [
  dot3(rows[0], p),
  dot3(rows[1], p),
  dot3(rows[2], p),
];
export const IDENTITY_FRAME = Object.freeze([
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]);

/** Подвыборка вершин всех сеток (не больше `limit`), для оценки формы. */
export function samplePoints(meshes, limit = 24000) {
  let total = 0;
  for (const mesh of meshes) total += mesh.positions.length / 3;
  const step = Math.max(1, Math.floor(total / limit));
  const out = [];
  let seen = 0;
  for (const mesh of meshes)
    for (let at = 0; at < mesh.positions.length; at += 3) {
      if (seen % step === 0)
        out.push([
          mesh.positions[at],
          mesh.positions[at + 1],
          mesh.positions[at + 2],
        ]);
      seen += 1;
    }
  return out;
}

/** Рамка облака. */
export function boundsOfPoints(points) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (const k of AXES) {
      if (p[k] < min[k]) min[k] = p[k];
      if (p[k] > max[k]) max[k] = p[k];
    }
  return { min, max, size: max.map((v, k) => v - min[k]) };
}

/** Ошибка зеркальной симметрии облака по оси `axis` (доля от размера модели): среднее расстояние отражённой точки до ближайшей настоящей. */
function symmetryError(points, axis, box) {
  const mid = (box.min[axis] + box.max[axis]) / 2;
  const diag = Math.hypot(...box.size) || 1;
  const cell = diag / 40;
  const grid = new Map();
  const key = (p) =>
    `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)},${Math.floor(p[2] / cell)}`;
  for (const p of points) {
    const k = key(p);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(p);
  }
  let sum = 0;
  let used = 0;
  const stride = Math.max(1, Math.floor(points.length / 3000));
  for (let i = 0; i < points.length; i += stride) {
    const p = points[i];
    const mirrored = [p[0], p[1], p[2]];
    mirrored[axis] = 2 * mid - p[axis];
    const cx = Math.floor(mirrored[0] / cell);
    const cy = Math.floor(mirrored[1] / cell);
    const cz = Math.floor(mirrored[2] / cell);
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx += 1)
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dz = -1; dz <= 1; dz += 1) {
          const bucket = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!bucket) continue;
          for (const q of bucket) {
            const d =
              (q[0] - mirrored[0]) ** 2 +
              (q[1] - mirrored[1]) ** 2 +
              (q[2] - mirrored[2]) ** 2;
            if (d < best) best = d;
          }
        }
    sum += Math.sqrt(Number.isFinite(best) ? best : cell * 9);
    used += 1;
  }
  return sum / Math.max(1, used) / diag;
}

/** Ширина слоя (разброс по оси `lateral`) и центр слоя по оси `depth` для слоёв вдоль `up`, от `t = 0` (низ) до 1. */
function slices(points, up, sign, lateral, depth, bins = 24) {
  const values = points.map((p) => p[up] * sign);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const out = Array.from({ length: bins }, () => ({
    min: Infinity,
    max: -Infinity,
    dMin: Infinity,
    dMax: -Infinity,
    dSum: 0,
    n: 0,
  }));
  points.forEach((p, index) => {
    const t = Math.min(
      bins - 1,
      Math.floor(((values[index] - lo) / span) * bins),
    );
    const slice = out[t];
    slice.min = Math.min(slice.min, p[lateral]);
    slice.max = Math.max(slice.max, p[lateral]);
    slice.dMin = Math.min(slice.dMin, p[depth]);
    slice.dMax = Math.max(slice.dMax, p[depth]);
    slice.dSum += p[depth];
    slice.n += 1;
  });
  return {
    span,
    slices: out.map((s) =>
      s.n
        ? {
            width: s.max - s.min,
            depth: s.dMax - s.dMin,
            centre: s.dSum / s.n,
            dMax: s.dMax,
            dMin: s.dMin,
            n: s.n,
          }
        : null,
    ),
  };
}

const medianOf = (values) => {
  const list = values.filter(Number.isFinite).sort((a, b) => a - b);
  return list.length ? list[Math.floor(list.length / 2)] : 0;
};

/**
 * Оси по форме. `{ rows, how: "shape", confident, notes }`: `rows` — `[левее, вверх, вперёд]` в осях модели.
 * Перебираются все 24 поворота по осям; побеждает тот, где нижний конец шире верхнего (голова уже стоп), плечи — самое широкое место
 * выше середины, а носки стоп смотрят вперёд; ось симметрии становится боковой.
 */
export function orientFromShape(points) {
  const box = boundsOfPoints(points);
  const symmetry = AXES.map((axis) => symmetryError(points, axis, box));
  const candidates = [];
  for (const up of AXES)
    for (const upSign of [1, -1])
      for (const forward of AXES) {
        if (forward === up) continue;
        for (const forwardSign of [1, -1]) {
          const lateral = 3 - up - forward;
          const profile = slices(points, up, upSign, lateral, forward);
          const s = profile.slices;
          const bins = s.length;
          const widthAt = (from, to) =>
            medianOf(
              s
                .slice(Math.floor(bins * from), Math.ceil(bins * to))
                .map((slice) => slice?.width),
            );
          const top = widthAt(0.88, 1);
          const bottom = widthAt(0, 0.1);
          const shoulders = Math.max(
            ...s
              .slice(Math.floor(bins * 0.6), Math.ceil(bins * 0.9))
              .map((slice) => slice?.width ?? 0),
          );
          const widest = Math.max(...s.map((slice) => slice?.width ?? 0)) || 1;
          /* Голова уже стоп и уже плеч. */
          const headNarrow = (Math.max(bottom, shoulders) - top) / widest;
          /* Плечи (или руки) — самое широкое место выше середины. */
          const peakAt =
            s.reduce(
              (best, slice, at) =>
                (slice?.width ?? 0) > (s[best]?.width ?? 0) ? at : best,
              0,
            ) / bins;
          const shouldersUp = peakAt >= 0.5 ? 1 : -1;
          /* Носки вперёд: центр слоя стоп смещён вперёд относительно слоя голеней. */
          const feet = s
            .slice(0, Math.max(1, Math.ceil(bins * 0.06)))
            .filter(Boolean);
          const shins = s
            .slice(Math.floor(bins * 0.12), Math.ceil(bins * 0.3))
            .filter(Boolean);
          const toeAt = feet.length
            ? medianOf(feet.map((slice) => slice.centre))
            : 0;
          const shinAt = shins.length
            ? medianOf(shins.map((slice) => slice.centre))
            : 0;
          const toes = (toeAt - shinAt) * forwardSign;
          const extentUp = box.size[up];
          const extentForward = box.size[forward];
          const tall = extentUp >= extentForward * 1.1 ? 0 : -1;
          const score =
            headNarrow * 1.5 +
            shouldersUp * 0.5 +
            Math.sign(toes) *
              Math.min(1, Math.abs(toes) / (extentUp * 0.05 || 1)) *
              0.6 +
            tall -
            symmetry[lateral] * 6;
          candidates.push({
            up,
            upSign,
            forward,
            forwardSign,
            lateral,
            score,
            headNarrow,
            toes,
            symmetry: symmetry[lateral],
          });
        }
      }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const unit = (axis, sign) => [0, 0, 0].map((_, k) => (k === axis ? sign : 0));
  const upVector = unit(best.up, best.upSign);
  const forwardVector = unit(best.forward, best.forwardSign);
  /* Левая сторона: «вверх × вперёд» (правая тройка X = Y × Z). */
  const leftVector = cross3(upVector, forwardVector);
  const second =
    candidates.find((c) => c.up !== best.up || c.upSign !== best.upSign) ??
    candidates[1];
  return {
    rows: frameRows(leftVector, upVector, forwardVector),
    how: "shape",
    confident: best.score - second.score > 0.15,
    notes: { symmetry, score: best.score, gap: best.score - second.score },
  };
}

/**
 * Оси по костям. `joints` — `[{ position }]`, `roles` — роли костей (`classifyBone`), без роли — `null`. Нужны стороны: бедро или плечо слева и справа,
 * голова или шея, стопа или голень. Не хватает — `null` (тогда форма).
 */
export function orientFromRig(joints, roles) {
  const pick = (role, side) =>
    joints
      .filter(
        (_, at) =>
          roles[at]?.role === role && (!side || roles[at].side === side),
      )
      .map((joint) => joint.position);
  const lefts = [...pick("thigh", "l"), ...pick("upper_arm", "l")];
  const rights = [...pick("thigh", "r"), ...pick("upper_arm", "r")];
  const tops = [...pick("head"), ...pick("neck")];
  const bottoms = [...pick("foot"), ...pick("calf")];
  if (!lefts.length || !rights.length || !tops.length || !bottoms.length)
    return null;
  const up = norm3(sub3(avg3(tops), avg3(bottoms)));
  /* Бедра и плечи слева/справа дают боковую ось; убираем её составляющую вдоль «вверх». */
  let left = sub3(avg3(lefts), avg3(rights));
  left = norm3(
    sub3(
      left,
      up.map((value) => value * dot3(left, up)),
    ),
  );
  if (!Number.isFinite(left[0]) || Math.hypot(...left) < 0.5) return null;
  const forward = norm3(cross3(left, up));
  return {
    rows: frameRows(left, up, forward),
    how: "skeleton",
    confident: true,
    notes: {},
  };
}
