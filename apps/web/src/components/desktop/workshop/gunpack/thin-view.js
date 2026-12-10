/*
 * Ось вида кадра ствола. Профиль смотрит вдоль z и показывает ширину по x; у кастета и подобных вещей x узкая, а глубина z больше полутора ширин —
 * вид сбоку выходит тонкой полосой «ребром». У такой модели камера встаёт вдоль x (видна её широкая грань); обычные стволы, пистолеты и нож не меняются.
 */
export const THIN_RATIO = 1.5;
const FACE_ON = [1, 0.12, 0.3];

const isThin = (span) => span.z > THIN_RATIO * span.x;

/** Направление камеры (единичное) для модели с такими размерами по осям; прежнее — если модель не «ребром». */
export function thinViewDirection(direction, span) {
  if (!isThin(span)) return direction;
  const length = Math.hypot(...FACE_ON);
  return FACE_ON.map((value) => value / length);
}

/** Длина модели в метрах для раскладки коллажа: у снятой широкой гранью — видимая ширина (z), увеличенная в 2,5 раза, чтобы мелкий предмет читался. */
export function collageLengthOf(span) {
  return isThin(span) ? 2.5 * span.z : span.x;
}
