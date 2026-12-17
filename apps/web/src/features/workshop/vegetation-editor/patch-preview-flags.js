/*
 * Флаги разработки кадра «Засаженность вживую» (15.12.2026). Работают только в разработке и в сборке замера
 * (`vite build --mode perf`); в поставке тестерам их нет, и кадр всегда показывает то, что сажает установщик.
 *
 *   localStorage["astral.patch.dense"] = "3"   — «а если густее»: между соседними местами ряда добавляются места
 *                                                 (в 2…5 раз гуще). Предпросмотр предложения, установщик не трогается;
 *   localStorage["astral.patch.view"]  = '{"zoom":0.6,"pitch":0.45,"height":3}' — свой вид камеры вместо вида участка.
 */

const dev = () =>
  Boolean(import.meta.env?.DEV || import.meta.env?.MODE === "perf");

const stored = (key) => {
  try {
    return globalThis.localStorage?.getItem(key) ?? "";
  } catch {
    return "";
  }
};

/** Во сколько раз гуще места ряда в предпросмотре: 1 (как у установщика) … 5. */
export function denseFactor() {
  if (!dev()) return 1;
  const value = Math.round(Number(stored("astral.patch.dense")));
  return value >= 2 && value <= 5 ? value : 1;
}

/** Свой вид камеры для проб: `{ yaw?, pitch?, zoom?, height?, span? }` или `null`. */
export function viewOverride() {
  if (!dev()) return null;
  const text = stored("astral.patch.view");
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object") return null;
    const out = {};
    for (const key of ["yaw", "pitch", "zoom", "height", "span"])
      if (Number.isFinite(Number(value[key])) && value[key] !== null)
        out[key] = Number(value[key]);
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

/**
 * Приписка к ключу кадра для своего вида: камера помнит позу участка по ключу, и без приписки второй заход на тот же
 * участок с другим видом вернул бы прежнюю позу, а не новый вид. Без флага — пустая строка.
 */
export function viewKey() {
  const view = viewOverride();
  return view ? `:${JSON.stringify(view)}` : "";
}

/* Ряд мест: соседи одного ряда стоят не дальше `REACH` метров (шаг плана — 10…14 м, второй ряд — вразбежку). */
const REACH = 18;
/* Новые места стоят друг от друга не ближе `MIN_STEP` метров: ближе дерево встало бы вплотную. */
const MIN_STEP = 1.5;

const hash = (x, y, k) =>
  (Math.imul(x | 0, 73856093) ^
    Math.imul(y | 0, 19349663) ^
    Math.imul(k + 1, 83492791)) >>>
  0;

/**
 * Расстановка участка, где между соседними местами ряда добавлено `factor - 1` мест (линейно по линии соседей).
 * Место плана — `[x10, y10, z10, роль, ступень, класс, участок ряда, район]`. Соседи — ближайшие два места той же роли и района,
 * лежащие по разные стороны (ряд) или одно ближайшее (конец ряда). Новое место наследует роль, класс, участок (породу) и район;
 * ступень у него своя, по хешу места, ровно по 1…100 %: при 100 % стоят все, при 50 % — примерно половина новых и половина прежних.
 * Это «а если густее» для глаз, а не пересчёт установщика: плану по дорогам и земле пересчёт сделал бы сам. Рощи и Rockstar не трогаются.
 */
export function densifyPatchData(data, factor) {
  const times = Math.round(Number(factor));
  if (!(times >= 2) || !Array.isArray(data?.slots) || !data.slots.length)
    return data;
  const slots = data.slots;
  const reach = REACH * 10;
  const edges = new Map();
  for (let i = 0; i < slots.length; i += 1) {
    const a = slots[i];
    let first = -1;
    let firstDistance = Infinity;
    for (let j = 0; j < slots.length; j += 1) {
      if (j === i || slots[j][3] !== a[3] || slots[j][7] !== a[7]) continue;
      const distance = Math.hypot(slots[j][0] - a[0], slots[j][1] - a[1]);
      if (distance < reach && distance < firstDistance) {
        first = j;
        firstDistance = distance;
      }
    }
    if (first < 0) continue;
    let second = -1;
    let secondDistance = Infinity;
    for (let j = 0; j < slots.length; j += 1) {
      if (
        j === i ||
        j === first ||
        slots[j][3] !== a[3] ||
        slots[j][7] !== a[7]
      )
        continue;
      const distance = Math.hypot(slots[j][0] - a[0], slots[j][1] - a[1]);
      if (distance >= reach || distance >= secondDistance) continue;
      /* По другую сторону от первого соседа: угол между направлениями тупой. */
      const along =
        (slots[first][0] - a[0]) * (slots[j][0] - a[0]) +
        (slots[first][1] - a[1]) * (slots[j][1] - a[1]);
      if (along < 0) {
        second = j;
        secondDistance = distance;
      }
    }
    for (const j of second < 0 ? [first] : [first, second]) {
      const key = i < j ? `${i}:${j}` : `${j}:${i}`;
      if (!edges.has(key)) edges.set(key, i < j ? [i, j] : [j, i]);
    }
  }
  const added = [];
  for (const [i, j] of edges.values()) {
    const a = slots[i];
    const b = slots[j];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < MIN_STEP * 10 * times) continue;
    for (let k = 1; k < times; k += 1) {
      const t = k / times;
      const x = Math.round(a[0] + (b[0] - a[0]) * t);
      const y = Math.round(a[1] + (b[1] - a[1]) * t);
      added.push([
        x,
        y,
        Math.round(a[2] + (b[2] - a[2]) * t),
        a[3],
        1 + (hash(x, y, k) % 100),
        a[5],
        a[6],
        a[7],
      ]);
    }
  }
  return { ...data, slots: [...slots, ...added] };
}
