import { variantOf } from "./closed-part/part-15.js";
import { GENDER_LABELS } from "@modovik/clothing/taxonomy";
import { withoutAttachmentCards } from "./features/catalog/attachment-cards.js";
import { catalogLabel } from "./features/catalog/catalog-words.js";
import { isReduxBase } from "./features/catalog/bundles/component-groups.js";
import { isHudColour } from "./features/catalog/hud-colour-hidden.js";
import { isAstralOptimization } from "./features/catalog/astral-optimization.js";
import { tr } from "./locales/ui.js";

// Модуль не знает ни оболочки, ни окружения сборки: его грузят и проверки ядра
// под Node без Vite, поэтому шаблон id облачного мода живёт здесь.
export const cloudCatalogIDPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// ---- общие помощники ----

const safe = (run, fallback) => {
  try {
    return run();
  } catch {
    return fallback;
  }
};
const pos = (n) => (n > 0 ? n : undefined);
const fileBytes = (f) => Number(f?.size) || 0;
const sumFiles = (files) => files.reduce((s, f) => s + fileBytes(f), 0);
const fin = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
// группа варианта мода или undefined
const grp = (mod) => variantOf(mod)?.group;

// ---- размеры словами ----

// Размер считается на каждой карточке при каждой перерисовке сетки, а формат
// чисел дорог (ТЗ 08.10, задача 6): форматы хранятся по строке локали.
const formats = {};
const nf = (locale, frac) =>
  (formats[frac + locale] ??= new Intl.NumberFormat(locale, {
    minimumFractionDigits: frac,
    maximumFractionDigits: frac && 2,
  }));

export const formatSizeNumber = (value, locale = "ru-RU") => nf(locale).format(value);

// ru и uk пишут кириллицей, но по языку окна (tr), а не по локали; fr — Go, Mo, Ko
// (шестой язык с 29.10.2026).
export const sizeUnits = (locale = "ru-RU") => {
  const tag = String(locale).toLowerCase();
  const [gb, mb, kb] = tag.startsWith("fr")
    ? ["Go", "Mo", "Ko"]
    : /^(ru|uk)/.test(tag) ? [tr("ГБ"), tr("МБ"), tr("КБ")] : ["GB", "MB", "KB"];
  return { gb, mb, kb };
};

// 1 КБ = 1000 байт; единица меняется там, где округление дошло бы до тысячи.
// Мусор на входе печатается как есть (вызывающие защищаются сами).
export const formatSize = (bytes, locale = "ru-RU") => {
  if (!bytes) return "";
  const [unit, div] = bytes < 999500 ? ["kb", 1e3] : bytes >= 999500000 ? ["gb", 1e9] : ["mb", 1e6];
  const n = bytes / div;
  const text = unit === "gb" ? nf(locale, 1).format(n) : nf(locale).format(Math.max(1, Math.round(n)));
  return `${text} ${sizeUnits(locale)[unit]}`;
};

// ---- размер мода и составы ----

// Т-21: индекс id → мод строится один раз на массив каталога (слабо, по ссылке).
const indexes = new WeakMap();
const byId = (all) =>
  Array.isArray(all) ? indexes.get(all) ?? indexes.set(all, new Map(all.map((m) => [m.id, m]))).get(all) : new Map();

/** Записи каталога по id — тот же справочник на массив (при повторе id — последняя запись, как `new Map(mods.map(…))`). */
export const catalogModsById = (all) => byId(all);

// Размер — первая ветвь, давшая число больше нуля (pos); 0 — «неизвестно».
// `trail` — id паков, которые раскрываются сейчас: замкнутый состав считается
// неизвестным, а не роняет стек (Т-99). Сумма состава берётся, только если
// известен размер каждой части: иначе чужой размер выдавался бы за свой.
const size = (m, all, trail) => {
  const code = m.publicationMode === "work" ? m.work?.code : null;
  if (typeof code === "string") return new Blob([code]).size;
  const ids = [m.includedModIds, m.modIds, m.manifest?.includedModIds].find(Boolean);
  const path = [...trail, m.id];
  const gun = m.domain?.weapon;
  return (
    pos(ids?.length && ids.map((id) => {
      const part = byId(all).get(id);
      return !part || path.includes(part.id) ? 0 : size(part, all, path);
    }).reduce((a, b) => (a > 0 && b > 0 ? a + b : 0))) ??
    pos(fin(m.sizeBytes ?? m.fileSizeBytes ?? m.totalSizeBytes ?? m.manifest?.sizeBytes ?? m.manifest?.totalSizeBytes)) ??
    pos(m.manifest?.files && sumFiles(m.manifest.files)) ??
    pos(fin(Number(gun?.bytes) || sumFiles(Array.isArray(gun?.files) ? gun.files : []))) ??
    0
  );
};

export const modSizeBytes = (mod, allMods = []) => size(mod, allMods, []);

export const formatModSize = (mod, allMods = [], locale = "ru-RU") => formatSize(modSizeBytes(mod, allMods), locale);

export const packMembers = (mod, allMods = []) =>
  mod?.includedModIds?.length ? mod.includedModIds.map((id) => byId(allMods).get(id)).filter(Boolean) : [];

// Паки по id части — один справочник на массив каталога (страница мода спрашивает его по нескольку раз на открытие; perf-catalog-ui-0912). Состав не
// списком (строка) — справочника нет, прежний проход: `includes` у строки ищет подстроку.
const containers = new WeakMap();
const containersOf = (allMods) => {
  if (containers.has(allMods)) return containers.get(allMods);
  const index = allMods.every((o) => !o.includedModIds || Array.isArray(o.includedModIds)) ? new Map() : null;
  for (const o of index ? allMods : []) {
    for (const id of new Set(o.includedModIds || [])) {
      if (!index.has(id)) index.set(id, []);
      index.get(id).push(o);
    }
  }
  containers.set(allMods, index);
  return index;
};

export const packsContaining = (mod, allMods = []) => {
  if (!mod?.id) return [];
  const index = Array.isArray(allMods) ? containersOf(allMods) : null;
  return index
    ? (index.get(mod.id) ?? []).filter((o) => o.id !== mod.id)
    : allMods.filter((o) => o.id !== mod.id && (o.includedModIds || []).includes(mod.id));
};

// ---- варианты и витринная выдача ----

// «по умолчанию» первым, затем order (нет — 99), затем подпись.
const cmp = (a, b) => +!a.default - +!b.default || (a.order ?? 99) - (b.order ?? 99) || a.label.localeCompare(b.label);

// Моды группы вариантов в порядке массива — один справочник на массив каталога: раздел «Редуксы» спрашивал версии каждого редукса проходом по 13 000 модов
// с разбором `domain.variant` у каждого (~110 мс одной задачей на вход в раздел; perf-catalog-ui-0912). Правка массива на месте справочнику не видна, как и `byId`.
const variantGroups = new WeakMap();
const variantGroupsOf = (allMods) => {
  if (variantGroups.has(allMods)) return variantGroups.get(allMods);
  const index = new Map();
  for (const o of allMods) {
    const group = grp(o);
    if (group === undefined) continue;
    if (!index.has(group)) index.set(group, []);
    index.get(group).push(o);
  }
  variantGroups.set(allMods, index);
  return index;
};

export const variantSiblings = (mod, allMods = []) => {
  const group = grp(mod);
  if (group === undefined) return [mod];
  const members = Array.isArray(allMods) ? (variantGroupsOf(allMods).get(group) ?? []) : allMods.filter((o) => grp(o) === group);
  return [mod, ...members.filter((o) => o.id !== mod.id)].sort((a, b) => cmp(variantOf(a), variantOf(b)));
};

// Имя пары вариантов на плитке и над переключателем (16.12.2026, GRAY WORLD: плитка была «… (Files)», а внутри переключатель Files/Gray).
// Имя одного варианта, с которого начинаются имена всех остальных, — оно; иначе имя записи без хвоста « (подпись варианта)»; вне группы — имя записи.
// Само имя записи не меняется: поиск находит пару и по хвосту, и по общему имени.
export const variantPairName = (mod, allMods = []) => {
  const name = String(mod?.name ?? "");
  const siblings = variantSiblings(mod, allMods);
  if (siblings.length < 2) return name;
  const names = siblings.map((one) => String(one?.name ?? "").trim());
  const base = names.find((one) => one && names.every((other) => other.toLowerCase().startsWith(one.toLowerCase())));
  if (base) return base;
  const label = String(variantOf(mod)?.label ?? "").trim();
  const tail = label && ` (${label})`;
  return tail && name.toLowerCase().endsWith(tail.toLowerCase()) && name.length > tail.length ? name.slice(0, -tail.length).trim() : name;
};

// Группа вариантов в каталоге — одна карточка (Т-77), её лидер остаётся на своём
// месте; при равных рангах лидер — первый в списке.
export const listedCatalogMods = (mods = []) => {
  const lead = [...mods].reduce((acc, m) => {
    const g = grp(m);
    return g !== undefined && !(acc.has(g) && cmp(variantOf(acc.get(g)), variantOf(m)) <= 0) ? acc.set(g, m) : acc;
  }, new Map());
  return mods.filter((m) => grp(m) === undefined || lead.get(grp(m)) === m);
};

// Карточки обвесов живут в студии ствола (ТЗ 24.10.2026, п. 4), витрина игрока их
// скрывает; лидер-карточка уносит с собой группу. «Основа редукса» (`redux-base`) карточкой
// не идёт нигде — ни на Главной, ни среди похожих: она живёт только внутри своего редукса. Так же «Оптимизация Astral» (`astral-optimization.js`).
export const shelfCatalogMods = (mods = [], options) => withoutAttachmentCards(listedCatalogMods(mods, options)).filter((mod) => !isReduxBase(mod) && !isHudColour(mod) && !isAstralOptimization(mod));

// Подпись варианта — слова через « · »: части переводятся по отдельности, число
// идёт в готовый перевод, незнакомая часть остаётся как есть.
export const variantLabelText = (label) =>
  label
    ? String(label).split(" · ").map((part) => {
        /* «Версия N» — подпись версии редукса, когда папки автора назвать нечем (`versionLabels`, 14.12.2026). */
        const m = /^(Обновление |ред\. |Версия )(\d+)$/.exec(part);
        return m ? tr(m[1] + "{count}").replace("{count}", m[2]) : tr(part);
      }).join(" · ")
    : "";

// ---- посты ----

// Ссылка на общий пост Discord объединяет заявки в набор (Т-73).
const isPost = (s) => s?.type === "discord" && s.url;
export const postKeyOf = (mod) => String((mod?.attribution?.sources || []).find(isPost)?.url ?? "");

// Не соседи: сам мод, паки с ним, любые части паков, варианты самого мода и целые
// группы, чей вариант лежит в каком-нибудь паке (вариант по умолчанию в сборке
// уводит всю группу).
// Что для соседей по посту нужно от всего каталога, — один раз на массив, а не на каждое открытие мода (perf-catalog-ui-0912: 13 000 записей):
// id частей паков, группы с вариантом в паке и витрина, разложенная по постам в своём порядке.
const postIndexes = new WeakMap();
const postIndexOf = (allMods) => {
  if (postIndexes.has(allMods)) return postIndexes.get(allMods);
  const packed = new Set(allMods.flatMap((o) => o.includedModIds || []));
  const packedGroups = new Set(allMods.map((o) => packed.has(o.id) && grp(o)).filter(Boolean));
  const byPost = new Map();
  for (const o of listedCatalogMods(allMods)) {
    const key = postKeyOf(o);
    if (!byPost.has(key)) byPost.set(key, []);
    byPost.get(key).push(o);
  }
  postIndexes.set(allMods, { packed, packedGroups, byPost });
  return postIndexes.get(allMods);
};

const matesOf = (mod, allMods, key) => {
  const { packed, packedGroups, byPost } = postIndexOf(allMods);
  const skipIds = new Set([mod.id, ...packsContaining(mod, allMods).map((p) => p.id)]);
  const own = grp(mod);
  const skipGroup = (group) => Boolean(group) && (group === own || packedGroups.has(group));
  return (byPost.get(key) ?? []).filter((o) => !skipIds.has(o.id) && !packed.has(o.id) && !skipGroup(grp(o)));
};

// Справочники страницы мода по каталогу (паки по части, соседи по посту) — заранее, в простое (`features/catalog/warm.js`).
export const warmCatalogIndexes = (allMods) => {
  if (!Array.isArray(allMods)) return;
  byId(allMods);
  containersOf(allMods);
  postIndexOf(allMods);
  variantGroupsOf(allMods);
};

export const postMates = (mod, allMods = []) => {
  const key = postKeyOf(mod);
  if (!key) return [];
  /* Цвета интерфейса из того же поста соседом не идут: в составе сборки их уже нет. */
  return matesOf(mod, allMods, key).filter((mate) => !isHudColour(mate));
};

// ---- счётчики и признаки ----

export const catalogDownloadCount = (mod) => {
  const n = Number(mod.downloads ?? mod.downloadCount);
  return n >= 0 && n < Infinity ? n : 0;
};

// Нет конечных лайков — оценка: 16 % от скачиваний.
export const catalogLikeCount = (mod) => {
  const n = Number(mod.likes ?? mod.favoriteCount);
  return Number.isFinite(n) ? n : Math.round(catalogDownloadCount(mod) * 0.16);
};

// Сборка редукса своего пакета не имеет, части ставятся своими кнопками (Т-81c, Т-81d).
export const isCatalogBundle = (mod) => [mod?.publicationMode, mod?.packageStatus].includes("bundle");

// Облачный мод без релиза — витрина: облако на установку отвечает отказом.
export const catalogModWithoutPackage = (mod) =>
  mod?.packageStatus === "preview" && !(mod.manifest || mod.releaseId) && cloudCatalogIDPattern.test(mod.id || "");

// Размер шрифта героя подстраивается по длине в кодовых точках (data-length).
export const heroTitleLength = (name) => {
  const n = Array.from(String(name || "")).length;
  return [undefined, "long", "very-long"][(n > 40) + (n > 90)];
};

// ---- избранное и ссылка ----

const FAVORITES = "astral-catalog-favorites";

// Недоступное хранилище не показывается человеку ошибкой: избранное живёт в сеансе.
export const readCatalogFavoriteIds = () =>
  safe(() => new Set(JSON.parse(window.localStorage.getItem(FAVORITES)) || []), new Set());

export const writeCatalogFavoriteIds = (ids) => {
  safe(() => window.localStorage.setItem(FAVORITES, JSON.stringify([...ids])));
};

// astral://mods/<id>: ссылка приходит и со слэшем на конце, и с продолжением пути
// (ТЗ 29.10, п. 5), поэтому берётся первый непустой отрезок.
export const modIdFromDeepLink = (value) =>
  safe(() => {
    const url = new URL(`${value || ""}`);
    return url.protocol + url.hostname === "astral:mods" ? decodeURIComponent(url.pathname.match(/[^/]+/)?.[0] ?? "") : "";
  }, "");

// ---- раздел, пол и подпись над названием ----

// Порядок важен: побеждает первый подошедший раздел (ищется подстрока).
const SECTIONS = [
  ["clothing", /cloth|outfit|одеж|armor|mask/],
  ["sounds", /sound|audio|сирен|звук/],
  ["skins", /weapon|gun|оруж|skin/],
  ["interface", /hud|map|interface|прицел|crosshair/],
  ["effects", /effect|tracer|smoke|дым|попадан/],
  ["packs", /pack|redux|сбор/],
];

export const catalogCategoryForMod = (mod) => {
  const text = "catalogSection catalogSlot category categoryLabel name"
    .split(" ")
    .map((key) => mod[key] || "")
    .join(" ")
    .toLowerCase();
  return SECTIONS.find(([, re]) => re.test(text))?.[0] ?? "improvements";
};

// Т-95: у мужской и женской версий вещи разные пакеты, плитки в сетке «Все» не
// отличались; слово пола то же, что в витрине «Одежды».
export const clothingGenderLabel = (mod, language = "ru") => {
  const word = GENDER_LABELS[[mod?.domain, mod].map((o) => o?.clothing?.gender).find(Boolean)];
  return (word && catalogLabel(word, language)) || "";
};

// Строки с автором над названием нет (решение владельца 16.10): плитка называет раздел,
// author оставлен ради формы ответа. Раздел из облака вне таблицы остаётся как есть.
export const modCardKickerParts = (mod, fallback = "", language = "ru") => {
  const section = String(mod?.categoryLabel || "").trim();
  return {
    text: (section && catalogLabel(section, language)) || fallback,
    author: false,
    gender: clothingGenderLabel(mod, language),
  };
};

// Подпись без языка окна: всегда по-русски.
export const modCardKicker = (mod, fallback = "") => modCardKickerParts(mod, fallback).text;
