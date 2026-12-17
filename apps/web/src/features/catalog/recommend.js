import { GLOW_REASON, variantOf } from "../../closed-part/part-15.js";
import { isPlaceholderAuthor } from "./catalog-authors.js";
import { catalogCategoryForMod, catalogDownloadCount, listedCatalogMods, shelfCatalogMods } from "../../catalog-utils.js";

export const NEW_WINDOW_DAYS = 30;
export const POPULAR_HALF_LIFE_DAYS = 21;

const DAY_MS = 86400000;
const UNDATED_AGE_DAYS = 3 * POPULAR_HALF_LIFE_DAYS;

// Подстроки «преимущества» в полях мода (без учёта регистра).
const RISK_WORDS = ["tracer", "трейсер", "трассер", "wallbang", "прострел"];

const isObject = (value) => value !== null && typeof value === "object";

// Одно вычисление на объект записи: правка записи после первого вызова не видна.
const rememberedBy = (compute) => {
  const memo = new WeakMap();
  return (mod) => {
    if (!isObject(mod)) return compute(mod);
    if (!memo.has(mod)) memo.set(mod, compute(mod));
    return memo.get(mod);
  };
};

export const postedTime = rememberedBy((mod) => {
  const dates = [mod?.postedAt, mod?.origin?.postedAt, mod?.originPublishedAt, mod?.publishedAt, mod?.createdAt, mod?.addedAt];
  for (const date of dates) {
    const time = date ? Date.parse(String(date)) : NaN;
    if (Number.isFinite(time)) return time;
  }
  return 0;
});

export const isNewMod = (mod, now = Date.now()) => {
  const age = now - postedTime(mod);
  return postedTime(mod) > 0 && age >= 0 && age <= NEW_WINDOW_DAYS * DAY_MS;
};

// Конечное строго положительное число, иначе 0.
const positive = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0);

export const popularityScore = (mod, now = Date.now()) => {
  const downloads = catalogDownloadCount(mod);
  const likes = positive(mod.likes ?? mod.favoriteCount);
  const reactions = positive(mod.reactions ?? mod.discord?.reactions ?? mod.origin?.reactions);
  const signal = downloads + 3 * likes + 2 * reactions;
  if (signal === 0) return 0;
  const posted = postedTime(mod);
  const ageDays = posted ? Math.max(0, (now - posted) / DAY_MS) : UNDATED_AGE_DAYS;
  return Math.log1p(signal) * 0.5 ** (ageDays / POPULAR_HALF_LIFE_DAYS);
};

/*
 * Метка «преимущество» с одной причиной «светящееся снаряжение» — не риск: за светящееся оружие не банят (владелец, 13.11.2026, слова администрации).
 * Так старые записи каталога, пока их не перевыложили, не прячут паки; метка без перечня причин считается как прежде.
 */
const markedAdvantage = (risk) => {
  if (risk?.advantage !== true) return false;
  const reasons = Array.isArray(risk.reasons) ? risk.reasons : [];
  return reasons.length === 0 || reasons.some((reason) => reason !== GLOW_REASON);
};

export const advantageRisk = (mod, byId = null) => {
  if (!mod) return false;
  const flagged = mod.advantage === true || markedAdvantage(mod.risk);
  const words = [mod.catalogSlot, mod.catalogSubcategory, mod.category, mod.domain?.kind].filter(Boolean).join(" ").toLowerCase();
  const throughPack = () => Boolean(byId) && [...(mod.includedModIds ?? [])].some((id) => id !== mod.id && advantageRisk(byId.get(id)));
  return flagged || RISK_WORDS.some((word) => words.includes(word)) || throughPack();
};

// Признаки: вид, вес, откуда читать значение и список ли это значений.
const FEATURE_KINDS = [
  ["weapon", 3, (mod) => mod.domain?.weapon?.model || mod.domain?.weapon?.weaponId, false],
  ["slot", 2.5, (mod) => mod.catalogSlot || mod.domain?.weapon?.slot, false],
  ["sub", 2, (mod) => mod.catalogSubcategory, false],
  ["clothing", 2, (mod) => mod.domain?.clothing?.category, false],
  ["author", 1.5, (mod) => (isPlaceholderAuthor(mod.author) ? "" : mod.author), false],
  ["category", 1, (mod) => mod.catalogCategory || mod.category, false],
  ["tag", 1, (mod) => mod.tags ?? [], true],
  ["server", 0.5, (mod) => mod.platforms ?? [], true],
];

const tidyValue = (value) => (value ? String(value).trim().toLowerCase().replace(/\s+/g, " ") : "");

export const modFeatures = rememberedBy((mod) => {
  const features = new Map();
  if (!isObject(mod)) return features;
  for (const [kind, weight, read, isList] of FEATURE_KINDS) {
    const value = read(mod);
    for (const one of isList ? [...value] : [value]) {
      const text = tidyValue(one);
      if (text) features.set(`${kind}:${text}`, weight);
    }
  }
  return features;
});

// Сумма весов признаков записи — одна на объект, как и сами признаки.
const featureWeight = rememberedBy((mod) => {
  let total = 0;
  for (const weight of modFeatures(mod).values()) total += weight;
  return total;
});

/*
 * Доля общего: вес общих признаков к весу всех признаков обоих модов. Вес признака задан его видом, у общего признака он один и тот же; веса кратны 0,5,
 * поэтому суммы точные в любом порядке — ответ тот же, что у сложения через объединение, без объединения на каждую пару (страница мода сравнивает
 * мод со всем каталогом, 13 000 пар; perf-catalog-ui-0912).
 */
const likenessTo = (first) => {
  const left = [...modFeatures(first)];
  const weight = featureWeight(first);
  return (second) => {
    const right = modFeatures(second);
    let shared = 0;
    for (const [key, one] of left) if (right.has(key)) shared += one;
    const everything = weight + featureWeight(second) - shared;
    return everything ? shared / everything : 0;
  };
};

export const similarity = (first, second) => likenessTo(first)(second);

// Составной порядок: первый ключ с ненулевой разностью решает; NaN считается «ничья».
const orderBy =
  (...keys) =>
  (a, b) => {
    for (const key of keys) {
      const diff = key(a, b);
      if (diff) return diff;
    }
    return 0;
  };

const lessRisky = (a, b) => a.risky - b.risky;
const morePopular = (a, b) => b.popularity - a.popularity;
const fresher = (a, b) => postedTime(b.mod) - postedTime(a.mod);
const sectionOf = (mod) => mod?.catalogCategory || mod?.category;

/*
 * Первые `limit` записей по `compare` — то же, что устойчивая сортировка и срез: при равенстве раньше та, что раньше в списке. Порядок «Похожих» —
 * числа без NaN, поэтому отбор вставкой даёт ровно ту же голову, а не сортирует тысячи похожих ради двенадцати. Нецелый или непозитивный предел — как раньше.
 */
const firstBy = (entries, compare, limit) => {
  if (!Number.isInteger(limit) || limit < 1) return [...entries].sort(compare).slice(0, limit);
  const best = [];
  for (const entry of entries) {
    if (best.length === limit && compare(entry, best[limit - 1]) >= 0) continue;
    let at = best.length;
    while (at > 0 && compare(entry, best[at - 1]) < 0) at -= 1;
    best.splice(at, 0, entry);
    if (best.length > limit) best.pop();
  }
  return best;
};

/*
 * Выбор «Похожих» из готовой полки: сначала похожие, дальше добивка. Риск и популярность считаются только у тех, кого сравнивают (у похожих, а в добивке —
 * у всех), а не у всего каталога заранее: это только числа порядка, выдача та же.
 */
const pickSimilar = (mod, shelf, { riskOf, now, limit }) => {
  const likeness = likenessTo(mod);
  const rated = shelf.map((candidate) => ({ mod: candidate, likeness: likeness(candidate) }));
  const scored = (entry) => {
    if (entry.risky === undefined) Object.assign(entry, { risky: riskOf(entry.mod), popularity: popularityScore(entry.mod, now) });
    return entry;
  };

  const alike = firstBy(
    rated.filter((entry) => entry.likeness > 0).map(scored),
    orderBy(lessRisky, (a, b) => b.likeness - a.likeness, morePopular, fresher),
    limit,
  ).map((entry) => entry.mod);
  if (alike.length >= limit) return alike;

  // Добивка: тот же раздел первым, дальше по популярности и свежести.
  const chosen = new Set(alike.map((one) => one.id));
  const sameSection = (entry) => Number(sectionOf(entry.mod) === sectionOf(mod));
  const filler = firstBy(
    rated.filter((entry) => !chosen.has(entry.mod.id)).map(scored),
    orderBy(lessRisky, (a, b) => sameSection(b) - sameSection(a), morePopular, fresher),
    limit - alike.length,
  ).map((entry) => entry.mod);
  return [...alike, ...filler];
};

// Кандидат годится в «Похожие»: не сам мод, не служебная запись и не вариант той же группы (`groupOf` — группа кандидата).
const fitsBeside = (mod, group, groupOf = (candidate) => variantOf(candidate)?.group) => (candidate) =>
  candidate && candidate.id !== mod?.id && !candidate.internal && (!group || groupOf(candidate) !== group);

export const similarMods = (mod, candidates = [], { now = Date.now(), limit = 6 } = {}) => {
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const shelf = shelfCatalogMods(candidates).filter(fitsBeside(mod, variantOf(mod)?.group));
  return pickSimilar(mod, shelf, { riskOf: (candidate) => Number(advantageRisk(candidate, byId)), now, limit });
};

/* ---------- «Похожие» страницы мода: каталог готовится один раз ---------- */

// Свой риск записи — без её стволов (`advantageRisk` без справочника); одно вычисление на объект.
const ownRisk = rememberedBy((mod) => advantageRisk(mod));

// Запись без раздела получает его копией, одной на запись: признаки (`modFeatures`) помнятся по объекту, и копия на каждое открытие считала бы их заново.
const sectioned = new WeakMap();
const withSection = (entry) => {
  if (!isObject(entry) || entry.catalogCategory) return entry;
  if (!sectioned.has(entry)) sectioned.set(entry, { ...entry, catalogCategory: catalogCategoryForMod(entry) });
  return sectioned.get(entry);
};

/*
 * Каталог для «Похожих» — один на массив каталога: записи с разделом, полка, группы вариантов. Страница мода раньше на каждое открытие собирала всё это
 * заново по 13 000 записей (~30 мс на кадр щелчка; perf-catalog-ui-0912).
 */
const pools = new WeakMap();
const poolOf = (catalog) => {
  if (pools.has(catalog)) return pools.get(catalog);
  const entries = catalog.map(withSection);
  const groupOf = new Map();
  const members = new Map();
  const groupsById = new Map();
  for (const entry of entries) {
    const group = variantOf(entry)?.group;
    if (group === undefined) continue;
    groupOf.set(entry, group);
    if (!members.has(group)) members.set(group, []);
    members.get(group).push(entry);
    if (!groupsById.has(entry?.id)) groupsById.set(entry?.id, new Set());
    groupsById.get(entry?.id).add(group);
  }
  const byId = new Map(entries.map((entry) => [entry?.id, entry]));
  // id стволов записи со своим риском — по всему каталогу; без пропущенных их отсеет `relatedMods`.
  const riskyParts = rememberedBy((entry) => [...(entry.includedModIds ?? [])].filter((id) => id !== entry.id && ownRisk(byId.get(id))));
  const pool = { entries, byId, groupOf, members, groupsById, riskyParts, shelf: new Set(shelfCatalogMods(entries)) };
  pools.set(catalog, pool);
  return pool;
};

/*
 * Полка без пропущенных — та же, что `shelfCatalogMods` каталога без них: лидер группы вариантов выбирается внутри группы, поэтому заново считаются только
 * группы, из которых что-то пропущено, а у остальных полка каталога верна как есть.
 */
const shelfWithout = (pool, skipped) => {
  const touched = new Map();
  for (const id of skipped) {
    for (const group of pool.groupsById.get(id) ?? []) {
      if (!touched.has(group)) touched.set(group, new Set(shelfCatalogMods(pool.members.get(group).filter((one) => !skipped.has(one?.id)))));
    }
  }
  return pool.entries.filter((entry) => {
    if (skipped.has(entry?.id)) return false;
    const group = pool.groupOf.get(entry);
    return touched.has(group) ? touched.get(group).has(entry) : pool.shelf.has(entry);
  });
};

// Каталог «Похожих» — заранее, в простое (`warm.js`): первое открытие мода находит его готовым.
export const warmRelated = (catalog) => {
  if (Array.isArray(catalog)) poolOf(catalog);
};

/* Признаки и собственный риск записей полки — кусками до `until` (`warm.js`, по куску на простой): первое открытие мода считало их у ~13 000 записей
   в кадре щелчка (~20 мс). Ответ — всё ли посчитано. */
export const warmRelatedSlice = (catalog, until) => {
  if (!Array.isArray(catalog)) return true;
  const pool = poolOf(catalog);
  pool.warmList ??= [...pool.shelf];
  pool.warmAt ??= 0;
  while (pool.warmAt < pool.warmList.length && performance.now() < until) {
    const entry = pool.warmList[pool.warmAt];
    pool.warmAt += 1;
    featureWeight(entry);
    ownRisk(entry);
  }
  return pool.warmAt >= pool.warmList.length;
};

/*
 * «Похожие» страницы мода: `similarMods(mod, каталог без skipped)`, тот же ответ, но каталог готовится один раз на массив. Риск пака по стволам — по стволам,
 * которые остались в каталоге без пропущенных, как у справочника `similarMods`.
 */
export const relatedMods = (mod, catalog = [], skipped = new Set(), { now = Date.now(), limit = 6 } = {}) => {
  if (!Array.isArray(catalog)) return similarMods(mod, [], { now, limit });
  const pool = poolOf(catalog);
  const riskOf = (candidate) => Number(ownRisk(candidate) || pool.riskyParts(candidate).some((id) => !skipped.has(id)));
  const shelf = shelfWithout(pool, skipped).filter(fitsBeside(mod, variantOf(mod)?.group, (candidate) => pool.groupOf.get(candidate)));
  return pickSimilar(mod, shelf, { riskOf, now, limit });
};

export const workshopOrder = (mods = [], { now = Date.now() } = {}) => {
  const listed = listedCatalogMods(mods);
  const byId = new Map(mods.map((one) => [one.id, one]));
  return listed
    .map((mod) => ({ mod, risky: Number(advantageRisk(mod, byId)), popularity: popularityScore(mod, now) }))
    .sort(orderBy(lessRisky, morePopular, fresher))
    .map((entry) => entry.mod);
};
