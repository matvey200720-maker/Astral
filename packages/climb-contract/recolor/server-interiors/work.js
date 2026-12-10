/*
 * Работа «Интерьеры серверов» (договор студии, int-studio 27.11.2026): что человек изменил в интерьере.
 * Один корень на все интерьеры, ключ — `key` записи реестра. Установка читает эту форму (`apps/desktop/src/server-interiors/install.js`);
 * правка и просмотр переживают перезапуск. Зависимости — общие разборы пакета: отделка поверхности (`../finish.js`, нормализатор арены и завода)
 * и подгонка картинки (`SLOT_FITS` арены).
 *
 * Поля листа (28.11.2026, добавочные; старые работы читаются как раньше):
 *   `fit` — как своя картинка ложится на лист: `"contain"` (вписать) или `"cover"` (заполнить); `"stretch"` — прежнее поведение, не хранится
 *     (значения — `SLOT_FITS` арены); хранится только с `picture`;
 *   `fill: true` — `colour` ложится ровной заливкой на весь лист (без него цвет — тон по светотени, как раньше); хранится только с `colour`;
 *   `light: "sheet"` — метка формулы тона (05.12.2026): средний пиксель листа становится ровно `colour` (без метки — опора 0,5, как в работах до неё);
 *     хранится только с `colour`;
 *   `finish` — настройки отделки арены (узор, картинка или градиент: `normalizeFinishFields` из `finish.js`, режимы `pattern|image|gradient`);
 *   `hidden: true` — «убрать лист» (прозрачный лист, `{ transparent: true }`);
 *   `tone: "#rrggbb"` — цвет самого листа тоном по светотени (01.12): его пишет орган листа-наложения; на наложение ложится только он (на листе без прозрачности не читается), прозрачность листа
 *     не трогается. На одном листе он главнее `colour` и `fill`.
 * Старшинство на одном листе: `hidden` → `picture` (+ `fit`) → `finish` → `effect` → `tone` → `colour` (+ `fill`); `gloss` независим. Установка читает поля по таблице
 * возможностей (`capabilities.js`); пока признак выключен, поле хранится, но на пакет не влияет.
 */

import { SLOT_FITS } from "../arena-slots.js";
import { normalizeFinishFields } from "../finish.js";
import { normalizeColourEffect } from "../colour-effects.js";
import { interiorHasModels, normalizeInteriorModels } from "./work-models.js";
import {
  interiorHasGameObjects,
  normalizeInteriorGameObjects,
} from "./work-game-objects.js";

export const SERVER_INTERIORS_WORK_VERSION = 2;

/** Как своя картинка ложится на лист: вписать / заполнить (`SLOT_FITS` без «растянуть», оно — прежнее поведение и не хранится). */
export const SERVER_INTERIORS_SHEET_FITS = Object.freeze(
  SLOT_FITS.filter((fit) => fit !== "stretch"),
);
/** Старшинство полей на одном листе (первое перекрывает остальные); `gloss` независим, `tone` живёт вместе с `colour` и главнее него. Установка (`sheetOpOf`) идёт по этому порядку. */
export const SERVER_INTERIORS_SHEET_ORDER = Object.freeze([
  "hidden",
  "picture",
  "finish",
  "effect",
  "colour",
]);

/** Режимы отделки листа: узор, картинка, градиент (цвет — `colour`, «Стандарт» — нет правки). */
export const SERVER_INTERIORS_FINISH_MODES = Object.freeze([
  "pattern",
  "image",
  "gradient",
]);

const hex = (value) =>
  /^#[0-9a-f]{6}$/i.test(String(value || ""))
    ? String(value).toLowerCase()
    : null;
const clamp = (value, low, high) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(high, Math.max(low, number)) : null;
};

/** Предел множителя силы света: от «погашен» до «вчетверо ярче»; 1 — как в игре и не хранится. */
export const SERVER_INTERIORS_LIGHT_INTENSITY = Object.freeze({ min: 0, max: 4 });

/**
 * Свет помещения (простой режим, «Свет», 01.12.2026): `{ colour?, intensity? }` — цвет всех ламп моделей интерьера и множитель их силы. Свет записан в самой модели,
 * поэтому цвет один на все её экземпляры. Нет правки (нет цвета, сила как в игре) — `null`, поля в работе нет: прежние работы и их отпечатки не меняются.
 */
export function normalizeInteriorLight(raw) {
  const colour = hex(raw?.colour);
  const asked = clamp(raw?.intensity, SERVER_INTERIORS_LIGHT_INTENSITY.min, SERVER_INTERIORS_LIGHT_INTENSITY.max);
  const intensity = asked === null ? null : Math.round(asked * 100) / 100;
  const light = { ...(colour ? { colour } : {}), ...(intensity !== null && intensity !== 1 ? { intensity } : {}) };
  return Object.keys(light).length ? light : null;
}

/** Правка одной вещи (сущность MLO): цвет, блеск, спрятана ли. */
export function normalizeEntityEdit(raw) {
  const edit = {};
  const colour = hex(raw?.colour);
  if (colour) edit.colour = colour;
  const gloss = clamp(raw?.gloss, 0, 1);
  if (gloss !== null) edit.gloss = gloss;
  if (raw?.hidden === true) edit.hidden = true;
  return edit;
}

/**
 * Отделка листа: `{ mode, pattern, image, gradient, shade }` — те же поля, что у поверхности арены и завода (`normalizeFinishFields`). Нет режима из
 * `SERVER_INTERIORS_FINISH_MODES` или «Картинка» без файла — `null` (красить нечем, лист остаётся как был).
 */
export function normalizeSheetFinish(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!SERVER_INTERIORS_FINISH_MODES.includes(raw.mode)) return null;
  const finish = { mode: raw.mode, ...normalizeFinishFields(raw) };
  if (finish.mode === "image" && !finish.image.asset) return null;
  return finish;
}

/** Экран, который в игре рисует скрипт (лист `script_rt_…`, например экран монитора): цветом вещи его не красят. */
export const isScriptScreenSheet = (name) => /^script_rt_/i.test(String(name || ""));

/** Сколько островов развёртки несёт лист и каким должно быть соотношение сторон острова (для `aspect`). */
export const SERVER_INTERIORS_ISLANDS_LIMIT = 64;
/** Потолок вершин треугольников одного острова (`triangles` — по два числа на вершину): крупнее окно «только эту поверхность» не предлагает. */
export const SERVER_INTERIORS_ISLAND_VERTICES = 1500;
const ASPECT_LIMIT = 64;
const unit = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : null;
};

/* Треугольники развёртки поверхности: тройками вершин (шесть чисел), доли листа 0…1, четыре знака; иное — без поля. */
function trianglesOf(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length % 6 || raw.length > SERVER_INTERIORS_ISLAND_VERTICES * 2) return null;
  if (!raw.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) return null;
  return raw.map((value) => Math.round(value * 10000) / 10000);
}

/**
 * Острова развёртки листа, куда ложится своя картинка (вторая волна, 28.11.2026): `[{ rect: [u0, v0, u1, v1], aspect?, flipU?, flipV?, swap? }]` — доли листа 0…1, те же, что
 * у арены (`placeImageInIslands`, опись островов окна). Негодный остров (не прямоугольник, нулевая площадь) отбрасывается; нет годных — `null`.
 */
export function normalizeSheetIslands(raw) {
  if (!Array.isArray(raw)) return null;
  const islands = [];
  for (const item of raw.slice(0, SERVER_INTERIORS_ISLANDS_LIMIT)) {
    const rect = Array.isArray(item?.rect) ? item.rect.map(unit) : [];
    if (rect.length !== 4 || rect.some((value) => value === null)) continue;
    if (rect[2] <= rect[0] || rect[3] <= rect[1]) continue;
    const island = { rect };
    const aspect = Number(item.aspect);
    if (Number.isFinite(aspect) && aspect > 0)
      island.aspect = Math.min(ASPECT_LIMIT, aspect);
    for (const flag of ["flipU", "flipV", "swap"])
      if (item[flag] === true) island[flag] = true;
    const triangles = trianglesOf(item.triangles);
    if (triangles) island.triangles = triangles;
    islands.push(island);
  }
  return islands.length ? islands : null;
}

/**
 * Правка листа (поверхность корпуса или вещи): цвет, блеск, своя картинка (имя файла в студии текстур), как она ложится (`fit`), ровная заливка (`fill`),
 * отделка (`finish`), «убрать лист» (`hidden`). `fit` хранится только с картинкой, `fill` — только с цветом: без них поле ничего не значило бы.
 */
export function normalizeSheetEdit(raw) {
  const edit = normalizeEntityEdit({ ...raw, hidden: false });
  const picture = String(raw?.picture || "").slice(0, 200);
  if (picture) edit.picture = picture;
  if (picture && SERVER_INTERIORS_SHEET_FITS.includes(raw?.fit))
    edit.fit = raw.fit;
  /* Острова — у картинки (её места) и у цвета или тона («только эта поверхность»): без них поле ничего не значило бы. */
  const islands = picture || edit.colour || hex(raw?.tone) ? normalizeSheetIslands(raw?.islands) : null;
  if (islands) edit.islands = islands;
  if (edit.colour && raw?.fill === true) edit.fill = true;
  if (edit.colour && raw?.light === "sheet") edit.light = "sheet";
  const tone = hex(raw?.tone);
  if (tone) edit.tone = tone;
  const finish = normalizeSheetFinish(raw?.finish);
  if (finish) edit.finish = finish;
  /* Эффект цвета (вторая волна, 28.11.2026): градиент, радуга, перелив, линия вдоль листа. `solid` — тот же ровный цвет, его пишет `colour`: поле не заводится. */
  if (raw?.effect && typeof raw.effect === "object") {
    const effect = normalizeColourEffect(raw.effect);
    if (effect.mode !== "solid") edit.effect = effect;
  }
  if (raw?.hidden === true) edit.hidden = true;
  /* Файлы игры листа штатной вещи (04.12.2026, находки ведущей 1 и 7): поле есть, только когда у правки есть что ставить. */
  const files = normalizeSheetFiles(raw?.files);
  if (files.length && Object.keys(edit).length) edit.files = files;
  return edit;
}

/* Не больше стольких файлов игры у одного листа штатной вещи. */
export const SERVER_INTERIORS_SHEET_FILES_LIMIT = 32;
const SHEET_FILE = /^[a-z0-9_+.-]{1,100}\.(ytd|ydr|yft)$/;

/**
 * Свои файлы штатных моделей интерьера, где лежит лист (`files` правки листа): окно пишет их по сцене (у каждого листа кадра — его файл игры), установка
 * читает только их — а не все свои файлы всех штатных моделей помещения — и красит в каждом только листы, что окно в нём нашло. Имена файлов без пути,
 * строчными, без повторов, по алфавиту; чужое (путь, другое расширение) отбрасывается.
 */
export function normalizeSheetFiles(raw) {
  return [...sheetFileNames(raw)].sort().slice(0, SERVER_INTERIORS_SHEET_FILES_LIMIT);
}

function sheetFileNames(raw) {
  const names = new Set();
  if (!Array.isArray(raw)) return names;
  for (const item of raw) {
    const name = String(item ?? "").trim().toLowerCase();
    if (SHEET_FILE.test(name)) names.add(name);
  }
  return names;
}

/** Сколько файлов листа `normalizeSheetFiles` отбросит сверх предела (0 — все поместились): установка называет обрезку в отчёте (обзор 04.12, находка 6). */
export function sheetFilesOver(raw) {
  return Math.max(0, sheetFileNames(raw).size - SERVER_INTERIORS_SHEET_FILES_LIMIT);
}

/* Поля `entities[вещь].own`, которые установка ставит вещи (остальные поля листа читаются, но называются в отчёте: `itemSheetField`). */
export const SERVER_INTERIORS_OWN_FIELDS = Object.freeze(["colour", "gloss"]);

/**
 * Правка вещи интерьера: цвет, блеск, «спрятать» (`normalizeEntityEdit`) и `own` — облик ОДНОЙ вещи (этап 6): `{ <лист>: правка листа }`, листы этой вещи, а не всех вещей с теми
 * же листами. Установка ставит его копией модели вещи (`item-copies.js`). Поля `own` нет, пока облик не задан: прежние работы и их отпечатки не меняются.
 */
export function normalizeInteriorEntityEdit(raw) {
  const edit = normalizeEntityEdit(raw);
  const own = mapOf(raw?.own, normalizeSheetEdit);
  if (Object.keys(own).length) edit.own = own;
  return edit;
}

const mapOf = (raw, normalize) => {
  const out = {};
  for (const [id, value] of Object.entries(
    raw && typeof raw === "object" ? raw : {},
  )) {
    const edit = normalize(value);
    if (Object.keys(edit).length) out[String(id).slice(0, 120)] = edit;
  }
  return out;
};

/** Правки одного интерьера: по сущностям (номер из описи) и по листам; `additions` — ставить ли слой «добавлено Astral» при установке. */
export function normalizeInteriorWork(raw) {
  const models = normalizeInteriorModels(raw?.models);
  const gameObjects = normalizeInteriorGameObjects(raw?.gameObjects);
  const light = normalizeInteriorLight(raw?.light);
  return {
    entities: mapOf(raw?.entities, normalizeInteriorEntityEdit),
    sheets: mapOf(raw?.sheets, normalizeSheetEdit),
    additions: raw?.additions === true,
    /* Свои новые объекты интерьера (28.11.2026, `work-models.js`): список моделей той же формы, что у мест мастерской. Поле есть, только когда объекты есть: прежние работы и их отпечатки не меняются. */
    ...(models.length ? { models } : {}),
    /* Объекты из игры (`work-game-objects.js`): штатные модели игры по имени. Поле есть, только когда они есть. */
    ...(gameObjects.length ? { gameObjects } : {}),
    /* Свет помещения (простой режим, «Свет»): цвет и сила ламп моделей. Поле есть, только когда правка есть. */
    ...(light ? { light } : {}),
    /* Корпус снаружи (версия 2): штатное здание игры (Diamond), его модели — `entities` (ключ — номер части сцены «Снаружи»), листы — `sheets` (по имени листа).
       Форма та же, что внутри; ставит корпус установка зданий (`recolor-buildings.js`), одной кнопкой с внутренностью. */
    exterior: {
      entities: mapOf(raw?.exterior?.entities, normalizeEntityEdit),
      sheets: mapOf(raw?.exterior?.sheets, normalizeSheetEdit),
    },
  };
}

export const interiorWorkIsEmpty = (work) =>
  !Object.keys(work?.entities || {}).length &&
  !Object.keys(work?.sheets || {}).length &&
  !Object.keys(work?.exterior?.entities || {}).length &&
  !Object.keys(work?.exterior?.sheets || {}).length &&
  !interiorHasModels(work) &&
  !interiorHasGameObjects(work) &&
  !normalizeInteriorLight(work?.light) &&
  work?.additions !== true;

/** Корень работы: ключ интерьера → его правки; пустые не хранятся. */
export function normalizeServerInteriorsWork(raw) {
  const interiors = {};
  for (const [key, value] of Object.entries(
    raw?.interiors && typeof raw.interiors === "object" ? raw.interiors : {},
  )) {
    const work = normalizeInteriorWork(value);
    if (!interiorWorkIsEmpty(work)) interiors[String(key).slice(0, 200)] = work;
  }
  return { version: SERVER_INTERIORS_WORK_VERSION, interiors };
}

export const createServerInteriorsWork = () => normalizeServerInteriorsWork({});
