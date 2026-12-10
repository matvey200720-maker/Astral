/*
 * Общие правки слоя клона — «цвет», «прозрачность», «форма» — для дыма
 * колёс, воздушного пакета, огня выхлопа и обычного дыма из трубы
 * (`wheel-smoke.js` и `wheel-smoke-exhaust.js`). Отдельным модулем, чтобы
 * два этих файла не ссылались друг на друга по кругу.
 */

export const WHEEL_SMOKE_COLOUR_MODES = Object.freeze([
  Object.freeze({
    id: "game",
    label: "Как в игре",
    note: "цвет игры: серый дым, оранжевые искры",
  }),
  Object.freeze({ id: "one", label: "Свой цвет", note: "один цвет" }),
  Object.freeze({
    id: "two",
    label: "Два цвета",
    note: "каждой частице — случайный оттенок между двумя",
  }),
  Object.freeze({
    id: "rainbow",
    label: "Радуга",
    note: "цвет бежит по кругу за жизнь частицы",
  }),
]);

export const round = (value, digits = 3) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

/* Поля работы: «одно из», цвет, число в пределах ползунка и галка. */
const HEX = /^#[0-9a-f]{6}$/i;
export const pick = (value, allowed, fallback) =>
  allowed.has(value) ? value : fallback;
export const hexColour = (value, fallback) =>
  HEX.test(String(value || "")) ? String(value).toLowerCase() : fallback;
export const bounded = (value, { min, max, step }, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number / step) * step));
};
export const flag = (value, fallback) =>
  typeof value === "boolean" ? value : fallback;

export const rgbFloat = (hex) =>
  [1, 3, 5].map((at) => round(parseInt(hex.slice(at, at + 2), 16) / 255, 4));

/* Цвет кадров клона: помощник красит «цвет × яркость кадра донора» и режет
   по единице, поэтому у тусклых доноров цвет поднимается множителем. */
export const lifted = (hex, lift) =>
  rgbFloat(hex).map((value) => round(Math.min(4, value * lift), 4));

/* Цвет слоя по режиму работы. `lift` — во сколько поднять цвет у тусклого
   донора; «как в игре» — без цвета. */
export function colourTune(project, lift = 1) {
  if (project.colourMode === "game") return {};
  if (project.colourMode === "two")
    return {
      colourMode: "duo",
      colour: lifted(project.colour, lift),
      colour2: lifted(project.colour2, lift),
    };
  if (project.colourMode === "rainbow")
    return { colourMode: "rainbow", colour: lifted(project.colour, lift) };
  return { colour: lifted(project.colour, lift) };
}

/* Общие ползунки слоя: густота, размер, срок жизни. `spawn` — своя густота
   слоя при 100 %. */
export function shapeTune(project, { spawn = 1, size = 1 } = {}) {
  const tune = {};
  const density = round(
    Math.min(8, Math.max(0.1, spawn * (project.density / 100))),
  );
  if (density !== 1) tune.spawnScale = density;
  const scales = [];
  const sizeFactor = round(Math.min(8, size * (project.size / 100)));
  if (sizeFactor !== 1)
    scales.push({ prop: "ptxEmitterRule:m_sizeScalarKFP", factor: sizeFactor });
  if (project.length !== 100)
    scales.push({
      prop: "ptxEmitterRule:m_particleLifeKFP",
      factor: round(project.length / 100),
    });
  if (scales.length) tune.scales = scales;
  return tune;
}

export const alphaTune = (scale) => {
  const value = round(Math.min(4, Math.max(0.05, scale)));
  return value === 1 ? {} : { alphaScale: value };
};
