/*
 * Предел близости пачки частиц (`batch.nearest`, метры вдоль взгляда; 0 — предела нет). Им рисуется выход пули при виде со стороны стрелка
 * (`frame-hit-fx.js`): картинки выхода вытянуты вдоль полёта, и хвост брызг `blood_spray_dir` тянется от точки старта к стрелку на 0,55 м — он
 * протыкал тело и вылезал на грудь. Вершина ближе предела отодвигается на предел ПО ЛУЧУ ВЗГЛЯДА: её место на экране, размер и развёртка
 * прежние, меняется только глубина. За телом картинка не видна, по краям силуэта — видна, как и должна.
 *
 * Куски для вершинных шейдеров частиц: `projectionMatrix` объявлен до вставки, `view` — точка в осях камеры, `clip` — она же на экране.
 */
export const NEAREST_GLSL = /* glsl */ `
uniform float uNearest;
vec4 pushedBack(vec4 view, vec4 clip) {
  if (uNearest <= 0.0 || -view.z >= uNearest) return clip;
  vec4 wall = projectionMatrix * vec4(0.0, 0.0, -uNearest, 1.0);
  return vec4(clip.xy, wall.z / wall.w * clip.w, clip.w);
}
`;

/** Значение предела из пачки: число больше нуля или 0 — предела нет. */
export const nearestOf = (batch) => (batch?.nearest > 0 ? batch.nearest : 0);
