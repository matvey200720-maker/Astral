/*
 * Доп. кадры семейств частей маппинга (владелец, 05.12.2026): у редукса, что меняет банкоматы или остановки, в карусели карточки после кадра части идёт
 * отдельный слайд «Банкоматы» / «Остановки» — модели автора этого семейства строем (до пяти) на нейтральной сцене мастерской.
 *
 * Здесь — решение без чтения файлов и без окна: к какому семейству относится модель и какие модели автора в него попадают. Съёмку и доставку кадров делает
 * `part-covers.js` (`familyGallery`): кадры едут в галерею части (`media.gallery`) со своей подписью — новых полей каталога нет.
 *
 * Семейство называет имя модели игры (`recolor-atms.js`: `prop_atm_01`, `prop_atm_02`, `prop_atm_03`, `prop_fleeca_atm`; `recolor-busstops.js`: `prop_busstop_02`, `_04`, `_05`).
 * Модель идёт в слайд, только если она правда авторская: её файл (`.ydr`/`.yft`) лежит в пакете части. Штатная модель с тем же именем, которую автор не менял
 * (файла нет), в слайд не идёт — ни по подсказке названия, ни по имени.
 */

import { planFamilyLineup, usableModel } from "./model-cover-plan.js";

/** Подписи слайдов. Это договор с каруселью (`apps/web/src/features/catalog/redux-gallery.js`: `FAMILY_CAPTIONS`) — менять только вместе. */
export const FAMILY_CAPTIONS = Object.freeze({ atm: "Банкоматы", busstop: "Остановки" });

/** Порядок слайдов: банкоматы, затем остановки. */
export const FAMILY_ORDER = Object.freeze(["atm", "busstop"]);

/** Слово в имени модели → семейство. */
const FAMILY_WORD = Object.freeze({ atm: "atm", busstop: "busstop" });

const stemOf = (name) => String(name || "").toLowerCase().replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]+$/, "");

/** Семейство модели по имени (`prop_fleeca_atm.ydr` → `atm`, `prop_busstop_02.yft` → `busstop`) или `null` — чужая модель. */
export function familyOfModelName(name) {
  const words = new Set(stemOf(name).split(/[^a-z0-9]+/).filter(Boolean));
  for (const family of FAMILY_ORDER) if (words.has(FAMILY_WORD[family])) return family;
  return null;
}

/**
 * Авторские модели семейств: `facts` — `[{ name, triangles, min, max }]` (`modelCoverPlan`), `files` — файлы пакета части (имена или `{ name }`).
 * Ответ — `Map(семейство → факты)`, только семейства с моделью. Нет файла модели в пакете — модели нет в ответе.
 */
export function authoredFamilies(facts, files) {
  const own = new Set(
    (files || [])
      .map((file) => String(typeof file === "string" ? file : file?.name || "").toLowerCase().replace(/^.*[\\/]/, ""))
      .filter((name) => /\.(ydr|yft)$/i.test(name)),
  );
  const found = new Map();
  for (const fact of facts || []) {
    const family = familyOfModelName(fact?.name);
    if (!family || !own.has(String(fact.name).toLowerCase().replace(/^.*[\\/]/, "")) || !usableModel(fact)) continue;
    found.set(family, [...(found.get(family) || []), fact]);
  }
  return found;
}

/** Планы доп. кадров: `[{ family, caption, models: [имя], plan }]` в порядке `FAMILY_ORDER`. */
export function planFamilyCovers(facts, files) {
  const found = authoredFamilies(facts, files);
  return FAMILY_ORDER.filter((family) => found.has(family)).map((family) => {
    const plan = planFamilyLineup(found.get(family));
    /* `count` — все авторские модели семейства в части (в кадр идёт до `FAMILY_MAX`): по нему карусель выбирает часть, если семейство есть в двух. */
    return { family, caption: FAMILY_CAPTIONS[family], count: found.get(family).length, models: plan.items.map((item) => item.name), plan };
  });
}

/**
 * Виды частей, чей пакет ставит модели мира: `.ydr`/`.yft` с именем штатной модели заменяет её по всему миру, в какой бы части он ни лежал (маппинг, места
 * редукса, арена, ангар, интерьер, зоны, фонари и растительность автора). Не одежда, не оружие, не эффекты и не худ.
 */
export const WORLD_MODEL_KINDS = Object.freeze(["mapping", "interiors", "arenas", "hangar", "zones", "lanterns", "trees", "terrain", "vegetation-world", "roads-layer"]);

/**
 * Виды (и слоты), у которых проход семейств идёт, — одно место решения. К видам с моделями мира добавлены те, чью обложку печь не рисует маршрутом `draw`
 * (`coverKindOf` их отсекает): оптимизация (главный источник банкоматов и остановок у редуксов), места (`interior`, `world-objects`).
 */
export const FAMILY_PART_KINDS = Object.freeze([...WORLD_MODEL_KINDS, "optimization", "interior", "world-objects"]);

/** Есть ли среди названных видов (вид печи, вид заявки, слот) вид, чей пакет ставит модели мира. */
export const wantsFamilyPass = (...kinds) => kinds.some((kind) => FAMILY_PART_KINDS.includes(String(kind || "")));

/** Имя кадра в галерее части: число моделей семейства в хвосте (`family-atm-3`) — его читает карусель. */
export const familyFrameName = (family, count) => `family-${family}-${count}`;

/** Есть ли среди файлов части модель с именем семейства (дёшево, по именам): читать размеры моделей других частей незачем. */
export const hasFamilyModelFile = (files) => (files || []).some((file) => /\.(ydr|yft)$/i.test(String(file?.name || "")) && familyOfModelName(file.name) !== null);
