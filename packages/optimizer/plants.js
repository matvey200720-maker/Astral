/*
 * Правки таблицы растений `plantInfos` в `procedural.meta` по группам (13.12.2026).
 *
 * Файл у «Удаления объектов» и у мастерской «Растительность» один. Делят они его так:
 * оптимизатор правит `procObjInfos` (мусор) и плотность растений по группам, мастерская —
 * плотность, рост, ветер и разброс тех же записей. Обе правки — множители, а множители
 * переставляются местами, поэтому включённое в любом порядке остаётся в файле, а
 * выключенное снимает только свою долю:
 *
 *   — наложить: `Density` и `DensityRange` записи группы умножаются на множитель пункта;
 *   — снять пункт с множителем больше нуля: то же число делится на множитель, и всё, что
 *     мастерская успела умножить сверху, остаётся;
 *   — снять пункт, обнуливший плотность (множитель 0): делением не вернуть, число берётся
 *     из записи «до правок оптимизатора» (основа, на которую они легли) или штатной.
 *     Если мастерская правила эту запись после обнуления, её доля теряется: нуль на любой
 *     множитель остаётся нулём, а что стояло под ним, знает только основа.
 *
 * Группа записи определяется её тегом и флагами, а не позицией: порядок таблицы в новой
 * сборке игры может сдвинуться. Подводные записи (`PROCPLANT_UNDERWATER`) мастерская не
 * трогает вовсе, их ведёт только пункт про дно; пустая запись `_EMPTY_PLANT_` — заглушка.
 */
import { childElement, fieldValue, numericField } from "./procedural.js";

export const PLANTS_SECTION = "plantInfos";
const PLANT_FIELDS = Object.freeze(["Density", "DensityRange"]);
/* Те же потолки, что у мастерской: край ванильного разброса с запасом. */
const FIELD_LIMITS = Object.freeze({ Density: 8, DensityRange: 4 });
const EMPTY_PLANT_TAG = "_EMPTY_PLANT_";
const WRITE_DECIMALS = 6;
const SAME_NUMBER = 5e-7;
/* Туда и обратно: запись в шесть знаков (до 5e-7) и деление на множитель умножают ошибку. */
const ROUND_TRIP_LIMIT = 5e-6;

/* Склоны и кусты: теги записей гор, холмов и кустарника на склонах. */
const SLOPE_TAGS = new Set([
  "high_slopes_bushes",
  "high_slopes_bushes_dense",
  "high_slopes_greener_bushes",
  "high_slopes_greener_bushes_dense",
  "high_slopes_grasses_stones",
  "mountainside_lush",
  "mountainside_dry",
  "hillside_lush",
]);

export const PLANT_GROUPS = Object.freeze(["city", "wild", "slopes", "seabed"]);

const tagOf = (item) => String(fieldValue(item, "Tag") ?? "").trim();
const isUnderwater = (item) =>
  /PROCPLANT_UNDERWATER/.test(String(fieldValue(item, "Flags") ?? ""));

/**
 * Группа записи: `city` (теги `Urban_*`), `seabed` (подводные), `slopes` (склоны и
 * кусты в горах), `wild` (всё остальное наземное: луга, лес, пустыня, берега).
 * Пустая запись-заглушка — `null`.
 */
export function plantGroupOf(item) {
  const tag = tagOf(item);
  if (tag === "" || tag === EMPTY_PLANT_TAG) return null;
  if (isUnderwater(item)) return "seabed";
  const lower = tag.toLowerCase();
  if (lower.startsWith("urban_")) return "city";
  if (SLOPE_TAGS.has(lower)) return "slopes";
  return "wild";
}

/** Записи таблицы растений: `Item` раздела `plantInfos` в порядке файла. */
export function plantItems(document) {
  const section = childElement(document, PLANTS_SECTION);
  return section === null
    ? []
    : section.children.filter((child) => child.name === "Item");
}

const sameNumber = (left, right, slack = SAME_NUMBER) =>
  Math.abs(left - right) < slack;
const roundTripSlack = (factor) =>
  Math.min(SAME_NUMBER * (1 + 1 / factor), ROUND_TRIP_LIMIT);
const clampTo = (field, value) =>
  Math.min(Math.max(value, 0), FIELD_LIMITS[field] ?? Number.POSITIVE_INFINITY);
const written = (value) => value.toFixed(WRITE_DECIMALS);

/**
 * Накладывает множитель плотности на записи группы. Возвращает теги записей, у которых
 * число и правда сдвинулось (запись без сдвига — уже нулевая или уже в нужном виде).
 */
export function applyPlantRule(document, group, factor) {
  const adjusted = [];
  for (const item of plantItems(document)) {
    if (plantGroupOf(item) !== group) continue;
    let touched = false;
    for (const field of PLANT_FIELDS) {
      const child = childElement(item, field);
      const now = numericField(item, field);
      if (!child || now === null || child.attributes.value === undefined)
        continue;
      const next = clampTo(field, now * factor);
      if (sameNumber(now, next)) continue;
      child.attributes.value = written(next);
      touched = true;
    }
    if (touched) adjusted.push(tagOf(item));
  }
  return { adjusted };
}

/** Общий множитель правок, которые касаются записи (1 — запись не их). */
export function plantFactorOf(item, rules) {
  const group = plantGroupOf(item);
  if (group === null) return 1;
  let factor = 1;
  for (const rule of rules)
    if (rule.group === group) factor *= rule.action.density;
  return factor;
}

/* Записи «до правок» по номеру: тот же тег на том же месте — иначе таблица другая. */
function referenceField(references, index, tag, field) {
  const found = [];
  for (const document of references) {
    const item = document ? plantItems(document)[index] : undefined;
    if (!item || tagOf(item) !== tag) continue;
    const child = childElement(item, field);
    const number = numericField(item, field);
    if (child?.attributes.value !== undefined && number !== null)
      found.push({ number, text: child.attributes.value });
  }
  return found;
}

/**
 * Снимает правки `rules` с таблицы растений. `references` — деревья «до правок
 * оптимизатора» и штатное (любой может быть `null`): из них берётся исходный текст
 * числа и значение для обнулённых записей. Возвращает, сколько чисел вернулось и
 * сколько вернуть нечем (обнулённая запись, которой нет ни в основе, ни в штатном).
 */
export function revertPlantRules(document, rules, references = []) {
  let restored = 0;
  let missing = 0;
  plantItems(document).forEach((item, index) => {
    const factor = plantFactorOf(item, rules);
    if (factor === 1) return;
    const tag = tagOf(item);
    for (const field of PLANT_FIELDS) {
      const child = childElement(item, field);
      const now = numericField(item, field);
      if (!child || now === null || child.attributes.value === undefined)
        continue;
      const known = referenceField(references, index, tag, field);
      let next = null;
      if (factor > 0) next = clampTo(field, now / factor);
      else if (known.length > 0) next = known[0].number;
      if (next === null) {
        missing += 1;
        continue;
      }
      // Число совпало с тем, что стояло до правок, — вернуть его тем же текстом, что был.
      const slack = factor > 0 ? roundTripSlack(factor) : SAME_NUMBER;
      const same = known.find((reference) =>
        sameNumber(reference.number, next, slack),
      );
      const text = same ? same.text : written(next);
      if (child.attributes.value === text) continue;
      child.attributes.value = text;
      restored += 1;
    }
  });
  return { restored, missing };
}
