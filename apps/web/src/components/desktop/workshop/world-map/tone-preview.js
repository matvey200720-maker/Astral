/*
 * Тон подложки большой карты на лету (альфа 154, слово владельца: «полностью оптимизировать… плавно… без профризов»).
 *
 * Яркость, контраст, насыщенность и подкраска запекаются в пиксели подложки: таблица цвета 64³, рисунок в потоке,
 * картинка, раскодирование. Пока ползунок тянут, это не делается вовсе: проект не меняется, история и сцена стоят, а
 * уже показанная картинка проходит SVG-фильтр, который переводит её из тона, с которым её запекли, в тон под рукой.
 * Отпустили — одна правка проекта, одна запечка; пока она идёт, тот же фильтр держит вид. Запечённая картинка встала —
 * фильтр снимается: в окне и в игре ровно то, что считает таблица цвета (`buildBaseColorMap`), как и раньше.
 *
 * Фильтр — обратный тон запечённого кадра и прямой тон цели в порядке таблицы: снять подкраску, яркость-контраст-
 * насыщенность одной аффинной матрицей (обе стороны — та же `saturate()`, их произведение — снова она), подкраска цели.
 * Точен там, где запечка ничего не обрезала; обрезанное (пересвет, ноль насыщенности, подкраска 100 %) возвращает
 * только запечка — фильтр показывает его приближённо, пока она не готова.
 */

/** Поля тона в `config.base` — те же, что ведёт таблица цвета. */
export const TONE_FIELDS = Object.freeze([
  "brightness",
  "contrast",
  "saturation",
  "tintColor",
  "tintBlend",
  "tintOpacity",
]);

const NEUTRAL = Object.freeze({
  brightness: 100,
  contrast: 100,
  saturation: 100,
  tintColor: "#000000",
  tintBlend: "color",
  tintOpacity: 0,
});

/* Режимы наложения подкраски, которые умеет `feBlend` (все, что предлагает «Наложение цвета»). */
const BLEND_MODES = new Set([
  "normal",
  "multiply",
  "screen",
  "overlay",
  "soft-light",
  "color",
  "hue",
  "lighten",
  "darken",
]);

/* Подкраска сильнее — снять её нельзя: в пикселях почти один её цвет. Фильтр её тогда не снимает. */
const UNDO_TINT_CEILING = 0.95;
/* Насыщенность запечки ниже — цвета в пикселях уже нет, вернуть его фильтру не из чего. */
const SATURATION_FLOOR = 0.05;

const numberOr = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const hexColour = (value) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : NEUTRAL.tintColor;

/** Тон из `config.base` (или части с полями тона): числа, цвет `#rrggbb`, режим наложения. */
export function toneOf(base) {
  const source = base || NEUTRAL;
  return {
    brightness: numberOr(source.brightness, NEUTRAL.brightness),
    contrast: numberOr(source.contrast, NEUTRAL.contrast),
    saturation: numberOr(source.saturation, NEUTRAL.saturation),
    tintColor: hexColour(source.tintColor),
    tintBlend: BLEND_MODES.has(source.tintBlend)
      ? source.tintBlend
      : NEUTRAL.tintBlend,
    tintOpacity: numberOr(source.tintOpacity, NEUTRAL.tintOpacity),
  };
}

/** Нейтральный тон: картинка как есть. */
export const neutralTone = () => toneOf(NEUTRAL);

/** Строка-отпечаток тона: одинаковый тон — одна строка. */
export const toneKey = (tone) =>
  TONE_FIELDS.map((field) => (tone ? tone[field] : "")).join("|");

export const sameTone = (left, right) => toneKey(left) === toneKey(right);

const tintAlpha = (tone) =>
  Math.max(0, Math.min(1, numberOr(tone.tintOpacity, 0) / 100));

const sameTint = (left, right) =>
  tintAlpha(left) === tintAlpha(right) &&
  (tintAlpha(left) === 0 ||
    (left.tintColor === right.tintColor && left.tintBlend === right.tintBlend));

const sameLevels = (left, right) =>
  left.brightness === right.brightness &&
  left.contrast === right.contrast &&
  left.saturation === right.saturation;

/* Матрица `saturate(r)` из Filter Effects — та же, что в таблице цвета. */
function saturateRows(r) {
  return [
    [0.213 + 0.787 * r, 0.715 - 0.715 * r, 0.072 - 0.072 * r],
    [0.213 - 0.213 * r, 0.715 + 0.285 * r, 0.072 - 0.072 * r],
    [0.213 - 0.213 * r, 0.715 - 0.715 * r, 0.072 + 0.928 * r],
  ];
}

const tidy = (value) => {
  const rounded = Math.round(value * 1e6) / 1e6;
  return Object.is(rounded, -0) ? 0 : rounded;
};

/*
 * Яркость b, контраст c, насыщенность s: x → c·b·S(s)·x + ½(1 − c)·1 (у `saturate()` строки дают в сумме 1).
 * Перевод из запечки в цель — k·S(s₁/s₀)·y + t, где k = c₁b₁/(c₀b₀), t = ½((1 − c₁) − k(1 − c₀)).
 */
function levelsMatrix(target, baked) {
  const b0 = baked.brightness / 100;
  const c0 = baked.contrast / 100;
  const s0 = baked.saturation / 100;
  const b1 = target.brightness / 100;
  const c1 = target.contrast / 100;
  const s1 = target.saturation / 100;
  if (!(b0 > 0 && c0 > 0)) return null;
  const k = (c1 * b1) / (c0 * b0);
  const t = 0.5 * (1 - c1 - k * (1 - c0));
  const ratio = s0 >= SATURATION_FLOOR ? s1 / s0 : 1;
  const rows = saturateRows(ratio).map((row) => [
    ...row.map((cell) => tidy(cell * k)),
    0,
    tidy(t),
  ]);
  return [...rows, [0, 0, 0, 1, 0]].flat().join(" ");
}

const tintPart = (tone) => ({
  colour: tone.tintColor,
  mode: tone.tintBlend,
  alpha: tintAlpha(tone),
});

/**
 * Что сделать с картинкой, запечённой тоном `baked`, чтобы она выглядела тоном `target`.
 * `null` — ничего (тон тот же). Иначе `{ undo, matrix, apply }`: снять подкраску запечки (`{colour, mode, alpha}`),
 * матрица `feColorMatrix` (строка из двадцати чисел), подкраска цели; любое из трёх может быть `null`.
 */
export function tonePlan(target, baked) {
  if (!target || !baked || sameTone(target, baked)) return null;
  const tintsDiffer = !sameTint(target, baked);
  const levelsDiffer = !sameLevels(target, baked);
  /* Подкраска лежит поверх яркости: менять яркость под ней — значит снять её и положить снова. */
  const redoTint = tintsDiffer || (levelsDiffer && tintAlpha(baked) > 0);
  const bakedAlpha = tintAlpha(baked);
  const undo =
    redoTint && bakedAlpha > 0 && bakedAlpha < UNDO_TINT_CEILING
      ? tintPart(baked)
      : null;
  const apply = redoTint && tintAlpha(target) > 0 ? tintPart(target) : null;
  const matrix = levelsDiffer ? levelsMatrix(target, baked) : null;
  if (!undo && !apply && !matrix) return null;
  return { undo, matrix, apply };
}

/**
 * Шаги SVG-фильтра для плана: `[{ tag, attrs }]` по порядку, без React — их рисует `MapTonePreview.jsx`.
 * Подкраска: заливка её цветом, наложение на текущую картинку, маска по её прозрачности и смесь
 * `arithmetic` (k2·картинка + k3·наложение): снять — k2 = 1/(1−a), k3 = −a/(1−a); положить — k2 = 1−a, k3 = a.
 */
export function toneFilterSteps(plan) {
  if (!plan) return [];
  const steps = [];
  let current = "SourceGraphic";
  const tint = (part, name, k2, k3) => {
    steps.push({
      tag: "feFlood",
      attrs: { floodColor: part.colour, result: `${name}-flood` },
    });
    steps.push({
      tag: "feBlend",
      attrs: {
        mode: part.mode,
        in: `${name}-flood`,
        in2: current,
        result: `${name}-blend`,
      },
    });
    steps.push({
      tag: "feComposite",
      attrs: {
        operator: "in",
        in: `${name}-blend`,
        in2: current,
        result: `${name}-mask`,
      },
    });
    steps.push({
      tag: "feComposite",
      attrs: {
        operator: "arithmetic",
        in: current,
        in2: `${name}-mask`,
        k1: 0,
        k2: tidy(k2),
        k3: tidy(k3),
        k4: 0,
        result: name,
      },
    });
    current = name;
  };
  if (plan.undo) {
    const a = plan.undo.alpha;
    tint(plan.undo, "tone-undo", 1 / (1 - a), -a / (1 - a));
  }
  if (plan.matrix) {
    steps.push({
      tag: "feColorMatrix",
      attrs: {
        type: "matrix",
        in: current,
        values: plan.matrix,
        result: "tone-levels",
      },
    });
    current = "tone-levels";
  }
  if (plan.apply) {
    const a = plan.apply.alpha;
    tint(plan.apply, "tone-apply", 1 - a, a);
  }
  return steps;
}

/**
 * Живой тон одного редактора: значение под рукой, пока ползунок тянут (`{ brightness: 140 }`), иначе `null`.
 * Подписчики — только обёртки картинок подложки (`ToneImage`): остальное окно о ползунке не знает.
 */
export function createTonePreview() {
  let live = null;
  const listeners = new Set();
  return {
    get: () => live,
    set(next) {
      const value = next && Object.keys(next).length ? { ...next } : null;
      if (value === null && live === null) return;
      live = value;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Тон, который должен быть виден: под рукой поверх принятого в проекте. */
export const targetTone = (committed, live) =>
  live ? toneOf({ ...committed, ...live }) : committed;
