import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { discoverGames } from "@modovik/game-discovery";
import { downloadSignedPackage, trustedPackageUrl, verifyManifest } from "@modovik/install-engine";

import { gameReadHostFor } from "./game-read-host.js";

/*
 * Предпросмотр мест части в окне каталога (WP5, P1, 26.11.2026): ОДИН канал главного процесса (`WORKSHOP_PLACE_PREVIEW`, `readPlacePreview`) и общий «конверт» для всех видов мест, которые
 * окно покажет кадром мастерской поверх файлов части: штатные сцены с листами автора (`stat`, этот шаг), дальше — ангар, модели, комнаты. Шаги сборки у видов разные, конверт один:
 * проверка заявки → игра → подпись и хост пакета → отбор файлов по имени и потолку → скачивание только этих файлов → нить → ответ.
 *
 * Ответ — всегда значение, а не ошибка: успех `{ version: 1, kind, … }` либо отказ `{ refused: { code, message } }`. Причина отказа едет КОДОМ (`PLACE_*`): через мост окна ошибка Desktop доезжает
 * одним текстом, и окну пришлось бы разбирать слова (так вышло у зала арены, `arena-preview-hall.js: hallReasonOf`). Слова на шести языках — на стороне окна по коду; `message` — запасные русские.
 *
 * Два отказа «листов штатной сцены не набралось» различает состав файлов части по манифесту (`hasAuthorModels`): у части с моделями и расстановкой автора (здание, дорога, деревья — свои
 * модели и карта) это `PLACE_MODELS` («живой предпросмотр таких мест ещё не готов»), у остальных (словари, не совпавшие со сценой) — `PLACE_NO_MATCH`. Решить это до скачивания нельзя: листы сцены
 * бывают и внутри моделей, и в словарях, и узнаются только после разбора файлов, а часть с моделями и совпавшими листами показывается как всегда.
 *
 * `PLACE_MODELS` ответа `stat` окно (P3, 28.11.2026) читает как «собрать место из файлов части»: второй заявкой `models` (нить `place-preview-models.js`, шаги печи `buildModelPlace`). Её собственный
 * `PLACE_MODELS` — место собрать нельзя: закрытая оболочка (зал — следующий шаг), серые модели (доля без листа от `MODELS_BARE_SHARE`), либо нет сцены; слишком большая сцена — `PLACE_TOO_LARGE`.
 *
 * Модуль грузится по первой заявке (`arena-ipc.js`: `import("./place-preview.js")`), в граф старта главного процесса не входит. Тяжёлое — в нити (`place-preview-thread.js`). Папку
 * исходников интерфейса главный процесс не читает: в сборке игрока её нет, а нужное от штатной сцены (список её листов) окно присылает само.
 *
 * Заявка `stat`: `{ kind: "stat", manifest, baseUrl, scenes: [{ scene, textures: [{ game?, set?, resource?, texture }] }] }`. Ответ: `{ version: 1, kind: "stat", scenes: [{ scene, hits, distinct }]
 * (совпавшие, лучшая первой), sheets: [{ key, bytes: ArrayBuffer(WebP) }] (только листы автора: листы игры окно читает само), stats: { files, bytes, sheets, ms, cached } }`.
 */

export const PLACE_CODES = Object.freeze({
  kind: "PLACE_KIND",
  package: "PLACE_PACKAGE",
  game: "PLACE_GAME",
  tooLarge: "PLACE_TOO_LARGE",
  noMatch: "PLACE_NO_MATCH",
  models: "PLACE_MODELS",
  enclosed: "PLACE_ENCLOSED",
  hall: "PLACE_HALL",
  empty: "PLACE_EMPTY",
  noPlaces: "PLACE_NO_PLACES",
  untrusted: "PLACE_UNTRUSTED",
  failed: "PLACE_FAILED",
});

const WORDS = Object.freeze({
  [PLACE_CODES.kind]: "Для этой части предпросмотр места не открывается.",
  [PLACE_CODES.package]: "У этой части нет пакета, который можно скачать.",
  [PLACE_CODES.game]: "Место собирается из файлов вашей игры — подключите GTA V.",
  [PLACE_CODES.tooLarge]: "Файлы части слишком большие для предпросмотра.",
  [PLACE_CODES.noMatch]: "В файлах части нет листов штатной сцены.",
  [PLACE_CODES.models]: "Место собрано из моделей автора: живой предпросмотр таких мест ещё не готов.",
  [PLACE_CODES.enclosed]: "Место закрыто оболочкой: его зал собирается отдельной заявкой.",
  [PLACE_CODES.hall]: "Не удалось собрать зал этого места.",
  [PLACE_CODES.empty]: "В пакете части нет моделей и словарей, из которых можно собрать место.",
  [PLACE_CODES.noPlaces]: "В файлах части нет моделей на местах ангара.",
  [PLACE_CODES.untrusted]: "Пакет части не прошёл проверку подписи.",
  [PLACE_CODES.failed]: "Не удалось собрать место.",
});

const refused = (code, message = "") => ({ refused: { code, message: message || WORDS[code] } });

/** Файлы части, из которых строится штатная сцена: модели и словари (`GAME_RESOURCES` печи обложек, `part-covers.js`). */
export const STAT_FILES = /\.(ytd|ydr|yft|ydd)$/i;

/* Свои модели автора и их расстановка: модели — `.ydr/.yft/.ydd`, карта — `.ymap` (где стоят) или `.ytyp` (что за модели). */
export const AUTHOR_MODEL_FILES = /\.(ydr|yft|ydd)$/i;
export const AUTHOR_MAP_FILES = /\.(ymap|ytyp)$/i;

const MOD_ID = /^[a-z0-9][a-z0-9._-]{0,95}$/i;
/* Словари и модели мест — до сотен мегабайт (текстуры дорог и земли); как у зала арены, с запасом, но не весь диск. */
const MAX_BYTES = 640 * 1024 * 1024;
const MAX_FILES = 2000;
const MAX_SCENES = 8;
const MAX_TEXTURES = 4000;
const SCENE_NAME = /^[a-z][a-z0-9-]{0,31}$/;
/* Версия сборки конверта: входит в ключ кэша, меняется вместе с логикой отбора и нити. */
const BUILD = 2;
/*
 * Ответ дороже этого кэш держит только недолго: пик главного процесса — не память под повтор. Место из моделей автора — до `MODELS_MAX_BYTES` (мегамолл: сцена 3 МБ и 502 листа на 69 МБ,
 * нить — 30 с; Electron 29.11: повтор открытия шёл 33 с, как первое, потому что ответ дороже 48 МБ в кэш не попадал). Такой ответ живёт `CACHE_BIG_MS` после последнего открытия и отпускается.
 */
const CACHE_BYTES = 48 * 1024 * 1024;
export const CACHE_BIG_MS = 3 * 60 * 1000;

const THREAD_HREF = new URL("./place-preview-thread.js", import.meta.url).href;
const callThread = (method, request) => gameReadHostFor(THREAD_HREF, null).callWithTools(method, [request], null, { transfer: true });

const entryName = (file) => String(file?.entry || file?.target || "").split(/[\\/]/).pop();
const usable = (file) => Boolean(file?.source) && file.action !== "delete";

/* Имя файла без расширения и без «+hi» / «+hidr» (HD-копия того же словаря): так игра узнаёт файл, который подменяет её словарь или модель. */
const stemOf = (name) =>
  String(name || "")
    .split(/[\\/]/)
    .pop()
    .toLowerCase()
    .replace(/\+hi(?:dr)?(?=\.[a-z0-9]+$)/, "")
    .replace(/\.[a-z0-9]+$/, "");
const GAME_FILE = /\.(ytd|ydr|yft|ydd)$/i;

/**
 * Файлы игры, чьи листы просит окно: у штатной сцены каждая запись листа называет словарь или модель игры (`…/z_prop_tree_oak1.ytd`). Лист автора ложится на лист игры, когда его файл
 * называется так же (мод подменяет словарь игры по имени), так что часть сначала смотрят только по таким файлам. `null` — сузить нельзя: у какой-то записи нет файла игры (папка словарей, набор
 * Astral), тогда читаются все файлы части, как раньше.
 */
export function sceneStems(scenes) {
  const stems = new Set();
  for (const { textures } of scenes || []) {
    for (const entry of textures || []) {
      if (!entry.game || !GAME_FILE.test(entry.game)) return null;
      stems.add(stemOf(entry.game));
    }
  }
  return stems.size ? stems : null;
}

/**
 * Есть ли в манифесте части свои модели автора с картой или описанием: хотя бы один `.ydr/.yft/.ydd` и хотя бы один `.ymap/.ytyp` среди файлов, которые ставятся (не удаляются). Читает только список
 * файлов манифеста — ни скачивания, ни разбора. Только словари без моделей (или модели без карты) — не «место из моделей автора»: у них прежний отказ `PLACE_NO_MATCH`.
 */
export function hasAuthorModels(manifest) {
  let models = false;
  let map = false;
  for (const file of Array.isArray(manifest?.files) ? manifest.files : []) {
    if (!usable(file)) continue;
    const name = entryName(file);
    if (AUTHOR_MODEL_FILES.test(name)) models = true;
    else if (AUTHOR_MAP_FILES.test(name)) map = true;
    if (models && map) return true;
  }
  return false;
}

/* Заявка окна → чистый список сцен: окно — не доверенная сторона для полей, которые попадают в поток. */
function scenesOf(input) {
  const list = Array.isArray(input?.scenes) ? input.scenes.slice(0, MAX_SCENES) : [];
  const out = [];
  for (const raw of list) {
    const scene = String(raw?.scene || "");
    if (!SCENE_NAME.test(scene)) continue;
    const textures = [];
    for (const entry of (Array.isArray(raw.textures) ? raw.textures : []).slice(0, MAX_TEXTURES)) {
      const texture = String(entry?.texture || "").slice(0, 256);
      if (!texture) continue;
      if (entry.game) textures.push({ game: String(entry.game).slice(0, 512), texture });
      else if (entry.set) textures.push({ set: String(entry.set).slice(0, 128), resource: String(entry.resource || "").slice(0, 256), texture });
    }
    if (textures.length) out.push({ scene, textures });
  }
  return out;
}

/* Вид заявки → что ему нужно: файлы пакета, игра, нить. Новый вид — новая строка и свой метод нити. */
/* Модели автора на местах ангара: только `.ydr` (листы вшиты в модель; `part-covers.js`: `pickOwn(/\.ydr$/i)`). */
export const HANGAR_FILES = /\.ydr$/i;
/* Свои модели автора с картами: модели, словари, карты и описания, коллизии (их число решает «объекты в небе»); `place-preview-models.js: MODEL_FILES`. */
const MODEL_FILES = /\.(ytd|ydr|yft|ydd|ymap|ytyp|ybn)$/i;
const MAX_HINT = 4000;

/* Подсказка листов штатного ангара от окна: записи `{ game, texture }` — главный процесс веб-ресурсы не читает. */
function hintEntriesOf(input) {
  const out = [];
  for (const entry of (Array.isArray(input?.hint) ? input.hint : []).slice(0, MAX_HINT)) {
    const texture = String(entry?.texture || "").slice(0, 256);
    const game = String(entry?.game || "").slice(0, 512);
    if (texture && game) out.push({ game, texture });
  }
  return out;
}

/* Серых моделей (без листа) не показываем: печь метит такой кадр `models-bare` при доле от `BARE_SHARE` (`part-covers.js`). */
export const MODELS_BARE_SHARE = 0.05;
/* Сцена и листы, что окно держит разом: больше — отказ «слишком большие», окно не получает сотни мегабайт одним ответом. */
export const MODELS_MAX_BYTES = 192 * 1024 * 1024;

/**
 * Ответ нити вида `models`: тело ответа, `{ refuse: код }` (закрытая оболочка — зал строится как интерьер, следующий шаг; серые модели; слишком большая сцена) или `null` (собирать не из чего).
 */
export function modelsAnswer(made) {
  if (!made) return null;
  /* Закрытая оболочка (P4): окно собирает её зал второй заявкой `hall` (вариант `enclosed`), а не показывает отказ. */
  if (made.hall) return { refuse: PLACE_CODES.enclosed };
  if (!made.scene) return null;
  const drawn = (made.bare || 0) + (made.textured || 0) + (made.filled || 0);
  if (drawn > 0 && made.bare >= MODELS_BARE_SHARE * drawn) return { refuse: PLACE_CODES.models };
  const bytes = (made.sheets || []).reduce((sum, sheet) => sum + (sheet.bytes?.byteLength || 0), made.scene.byteLength || 0);
  if (bytes > MODELS_MAX_BYTES) return { refuse: PLACE_CODES.tooLarge };
  const { scene, sheets, frame, head, bare, textured, filled, ghost, gameSheets, ownSheets } = made;
  return { scene, sheets: sheets || [], frame, head, ghost, counts: { bare, textured, filled, gameSheets, ownSheets } };
}

/**
 * Ответ нити вида `hall` (P4): зал целиком (сцена, листы, глаз) либо `{ refuse: PLACE_HALL, message }` (печь зал не собрала: нет игры/комнаты/годного взгляда, листов нет нигде — причина словами
 * в `message`), либо `PLACE_TOO_LARGE` (сцена и листы больше потолка окна), либо `null` (собрать не из чего).
 */
export function hallAnswer(made) {
  if (!made) return null;
  if (made.why) return { refuse: PLACE_CODES.hall, message: made.why };
  if (!made.scene || !made.pose) return null;
  const bytes = (made.sheets || []).reduce((sum, sheet) => sum + (sheet.bytes?.byteLength || 0), made.scene.byteLength || 0);
  if (bytes > MODELS_MAX_BYTES) return { refuse: PLACE_CODES.tooLarge };
  const { scene, sheets, frame, pose, poses, gameSheets, ownSheets } = made;
  return { scene, sheets: sheets || [], frame, pose, poses: poses || [pose], counts: { gameSheets, ownSheets } };
}

/* Ряд мастерской с моделями автора (`props`, 16.12.2026): семейства печи обложек (`family-covers.js: FAMILY_ORDER`; копия списка — модуль печи сюда не тянем, тест сверяет). */
export const PROP_FAMILIES = Object.freeze(["atm", "busstop"]);
/* Модели семейства по имени файла — слово модели, как `family-covers.js: familyOfModelName` (`prop_atm_02.ydr`, `prop_fleeca_atm.ydr`, `prop_busstop_05.yft`); словари `.ytd` части — все:
   лист модели бывает в словаре рядом. */
export function propFamilyFile(family, name) {
  const file = String(name || "").toLowerCase();
  if (/\.ytd$/.test(file)) return true;
  if (!/\.(ydr|yft)$/.test(file)) return false;
  return stemOf(file).split(/[^a-z0-9]+/).includes(family);
}
export const PROPS_FILES = /\.(ydr|yft|ytd)$/i;

/*
 * `parse(input)` — чистая часть заявки (нет — отказ `PLACE_KIND`); `request(parsed, game)` — что уходит нити (`game`: `{ root, keys }` игры игрока); `answer(made)` — тело
 * успешного ответа либо `null` (нить ничего не собрала: отказ кодом `empty(manifest)`).
 */
const KINDS = Object.freeze({
  stat: {
    files: STAT_FILES,
    needsGame: true,
    maxBytes: MAX_BYTES,
    method: "statSheets",
    parse: (input) => {
      const scenes = scenesOf(input);
      return scenes.length ? { scenes } : null;
    },
    request: ({ scenes }) => ({ scenes }),
    /* Сначала только файлы, что называются как словари и модели игры из просьбы окна (`sceneStems`); не вышло — все, как раньше. */
    narrow: ({ scenes }) => {
      const stems = sceneStems(scenes);
      return stems ? (file) => stems.has(stemOf(entryName(file))) : null;
    },
    answer: (made) => (made?.scenes?.length ? { scenes: made.scenes, sheets: made.sheets || [] } : null),
    empty: (manifest) => (hasAuthorModels(manifest) ? PLACE_CODES.models : PLACE_CODES.noMatch),
  },
  hangar: {
    files: HANGAR_FILES,
    needsGame: true,
    maxBytes: MAX_BYTES,
    readsGame: true,
    method: "hangarPlace",
    parse: (input) => {
      const hint = hintEntriesOf(input);
      return hint.length ? { hint } : null;
    },
    request: ({ hint }, game) => ({ hint, root: game.root, keysDirectory: game.keys }),
    answer: (made) => (made?.scene ? { scene: made.scene, sheets: made.sheets || [], game: made.game || [], frame: made.frame, models: made.models, placed: made.placed } : null),
    empty: () => PLACE_CODES.noPlaces,
  },
  /* Свои модели автора (маппинг, мегамолл, растительность): сцена печи обложек (`buildModelPlace`), нить `place-preview-models.js`. Собрать нечем — `PLACE_MODELS`. */
  models: {
    files: MODEL_FILES,
    needsGame: true,
    maxBytes: MAX_BYTES,
    readsGame: true,
    method: "modelsPlace",
    parse: (input) => ({ hint: String(input?.manifest?.id || "").slice(0, 128) }),
    request: ({ hint }, game) => ({ hint, name: hint, root: game.root, keysDirectory: game.keys }),
    answer: modelsAnswer,
    empty: () => PLACE_CODES.models,
  },
  /* Зал (P4): интерьер редукса (`interior`) или закрытая оболочка маппинга (`enclosed`) — ход печи `buildHallPlace`, нить `place-preview-hall.js`. */
  hall: {
    files: MODEL_FILES,
    needsGame: true,
    maxBytes: MAX_BYTES,
    readsGame: true,
    method: "hallPlace",
    parse: (input) => ({ variant: input?.variant === "enclosed" ? "enclosed" : "interior", hint: String(input?.manifest?.id || "").slice(0, 128) }),
    request: ({ variant, hint }, game) => ({ variant, hint, name: hint, root: game.root, keysDirectory: game.keys }),
    answer: hallAnswer,
    empty: () => PLACE_CODES.hall,
  },
  /* Ряд мастерской (банкоматы, остановки) с моделями автора вместо штатных одноимённых; нить `place-preview-props.js`. Моделей семейства у автора нет — `PLACE_NO_PLACES`. */
  props: {
    files: PROPS_FILES,
    needsGame: true,
    maxBytes: MAX_BYTES,
    readsGame: true,
    method: "propsPlace",
    parse: (input) => {
      const family = String(input?.family || "");
      return PROP_FAMILIES.includes(family) ? { family } : null;
    },
    request: ({ family }, game) => ({ family, root: game.root, keysDirectory: game.keys }),
    /* Качаются только модели семейства и словари части: чужие модели ряду не нужны. */
    narrow: ({ family }) => (file) => propFamilyFile(family, entryName(file)),
    narrowOnly: true,
    /* Ответ — как у моделей автора (серые модели — отказ `PLACE_MODELS`, большая сцена — `PLACE_TOO_LARGE`): окно рисует его тем же видом `ModelsPlace`. */
    answer: (made) => {
      const body = modelsAnswer(made);
      return body && !body.refuse ? { ...body, family: made.family, models: made.models || [] } : body;
    },
    empty: () => PLACE_CODES.noPlaces,
  },
});

/* Последний собранный ответ: открыли ту же часть снова — нить не гоняем. Один (сотни листов — десятки мегабайт); дороже `CACHE_BYTES` — с таймером отпускания. */
let last = null;
let lastTimer = null;

const digestOf = (value) => createHash("sha1").update(JSON.stringify(value)).digest("hex");
const bytesOfAnswer = (answer) => answer.sheets.reduce((sum, sheet) => sum + (sheet.bytes?.byteLength || 0), (answer.scene?.byteLength || 0));

function dropLater(ms) {
  clearTimeout(lastTimer);
  lastTimer = null;
  if (!last?.big) return;
  lastTimer = setTimeout(() => {
    last = null;
    lastTimer = null;
  }, ms);
  lastTimer.unref?.();
}

function remember(key, answer, ms) {
  const bytes = bytesOfAnswer(answer);
  last = bytes <= MODELS_MAX_BYTES ? { key, answer, big: bytes > CACHE_BYTES } : null;
  dropLater(ms);
}

/** Для тестов: забыть последний ответ. */
export function forgetPlacePreview() {
  clearTimeout(lastTimer);
  lastTimer = null;
  last = null;
}

/** Для тестов: держит ли кэш ответ и с таймером ли он. */
export const placePreviewCacheState = () => ({ held: Boolean(last), big: Boolean(last?.big), timer: Boolean(lastTimer) });

/** Файлы пакета нужного вида: пути внутри корня загрузки, которые лежат на месте. */
async function placedFiles(root, selected) {
  const out = [];
  for (const file of selected) {
    const from = path.resolve(root, file.source);
    if (!from.startsWith(root + path.sep)) continue;
    const present = await fs.stat(from).then((info) => info.isFile(), () => false);
    if (present) out.push({ name: entryName(file), path: from });
  }
  return out;
}

/** Ход скачивания для окна: доля и байты этого прохода (`totalBytes` — заявленный размер скачиваемых файлов), не чаще раза в `PROGRESS_EVERY_MS`. */
export const PROGRESS_EVERY_MS = 200;
function progressOf(env, { id, kind, totalBytes, files }, now) {
  if (typeof env.progress !== "function") return env.context?.onProgress || null;
  let sentAt = -Infinity;
  const send = (payload) => {
    try {
      env.progress({ id, kind, files, totalBytes, ...payload });
    } catch {
      /* окно закрылось — ход ему больше не нужен */
    }
  };
  send({ phase: "download", fraction: 0, doneBytes: 0 });
  return (status) => {
    if (status?.phase && status.phase !== "download") return;
    const at = now();
    const fraction = Math.min(1, Math.max(0, Number(status?.fraction) || 0));
    if (fraction < 1 && at - sentAt < PROGRESS_EVERY_MS) return;
    sentAt = at;
    send({ phase: "download", fraction, doneBytes: Math.round(fraction * totalBytes) });
  };
}

async function download({ manifest, input, deps, env, wanted, only, totalBytes, count }) {
  const storage = await env.installOptions();
  const trust = env.catalogPackages();
  const publicKey = await trust.publicKey();
  const request = {
    manifest,
    baseUrl: String(input?.baseUrl || ""),
    publicKey,
    stateDir: storage.stateDir,
    downloadsDir: storage.downloadsDir || null,
    allowInsecureLocalhost: Boolean(trust.allowInsecureLocalhost),
    allowedHosts: trust.allowedHosts ?? null,
    maxTotalBytes: wanted.maxBytes,
    onProgress: progressOf(env, { id: String(manifest.id), kind: String(input?.kind || ""), totalBytes, files: count }, deps.now || Date.now),
    only,
  };
  return (deps.download || downloadSignedPackage)(request);
}

/** Подпись и хост пакета проверяются ДО скачивания: отказ — кодом, а не текстом ошибки загрузки. */
async function trustOf({ manifest, input, deps, env }) {
  const trust = env.catalogPackages();
  const publicKey = await trust.publicKey();
  if (!(deps.verify || verifyManifest)(manifest, publicKey)) return false;
  try {
    (deps.trusted || trustedPackageUrl)(String(input?.baseUrl || ""), { allowInsecureLocalhost: Boolean(trust.allowInsecureLocalhost), allowedHosts: trust.allowedHosts ?? null });
  } catch {
    return false;
  }
  return true;
}

/* Архивы игры, без которых виды, что сами читают игру (ангар, модели, зал), собрать не из чего: папка с одним `GTA5.exe` — не игра. */
const GAME_ARCHIVES = Object.freeze(["common.rpf", "x64a.rpf"]);

/** Есть ли в папке игры её основные архивы. */
export async function gameHasArchives(dir) {
  for (const name of GAME_ARCHIVES) {
    const present = await fs.stat(path.join(String(dir || ""), name)).then((info) => info.isFile(), () => false);
    if (!present) return false;
  }
  return true;
}

async function gameFound(deps, readsGame) {
  const games = await (deps.discover || discoverGames)();
  const candidates = (games || []).filter((game) => game?.path);
  /* Без архивов сборка вернула бы пусто, и окно сказало бы «предпросмотр ещё не готов» вместо «подключите GTA V» (замер в Electron 28.11). */
  if (!readsGame || deps.discover) return candidates[0] || null;
  for (const game of candidates) if (await gameHasArchives(game.path)) return game;
  return null;
}

/* Источник игры для нити: папка игры и папка ключей чтения архивов. Ключи не подготовились — игра «не читается»: отказ `PLACE_GAME`. */
async function gameSourceOf(game, env, deps) {
  try {
    const storage = await env.installOptions();
    const support = await (deps.provision || env.provisionArchiveSupport)({ stateDir: storage.stateDir });
    return support?.directory ? { root: game.path, keys: support.directory } : null;
  } catch {
    return null;
  }
}

/**
 * Одна заявка окна. `env`: `{ installOptions, catalogPackages, context? }` (главный процесс), `deps` — подмена для проверок: `discover`, `verify`, `trusted`, `download`, `thread`, `now`.
 * Не бросает: любой сбой — `{ refused }`.
 */
export async function readPlacePreview(input, env = {}, deps = {}) {
  try {
    const wanted = KINDS[String(input?.kind || "")];
    if (!wanted) return refused(PLACE_CODES.kind);
    const manifest = input?.manifest;
    const id = String(manifest?.id || "");
    if (!MOD_ID.test(id) || !manifest?.version || !env.installOptions || !env.catalogPackages) return refused(PLACE_CODES.package);
    const parsed = wanted.parse(input);
    if (!parsed) return refused(PLACE_CODES.kind);
    let game = null;
    if (wanted.needsGame) {
      const found = await gameFound(deps, wanted.readsGame);
      /* Ключи чтения архивов нужны только виду, что сам читает файлы игры (ангар); листы штатной сцены читает окно. */
      game = found ? (wanted.readsGame ? await gameSourceOf(found, env, deps) : { root: found.path }) : null;
      if (!game) return refused(PLACE_CODES.game);
    }
    if (!(await trustOf({ manifest, input, deps, env }))) return refused(PLACE_CODES.untrusted);

    const selected = (manifest.files || []).filter((file) => usable(file) && wanted.files.test(entryName(file))).slice(0, MAX_FILES);
    if (!selected.length) return refused(PLACE_CODES.empty);
    const sizeOf = (list) => list.reduce((sum, file) => sum + (Number(file.size) > 0 ? Number(file.size) : 0), 0);

    const key =`${id}@${manifest.version}|${input.kind}|${digestOf(parsed)}|${game?.root || ""}|${BUILD}`;
    if (last?.key === key) {
      dropLater(deps.keepMs ?? CACHE_BIG_MS);
      return { ...last.answer, stats: { ...last.answer.stats, cached: true } };
    }

    const now = deps.now || Date.now;
    const began = now();
    /* Проходы: сначала узкий (файлы, что называются как словари и модели игры из просьбы, `sceneStems`), потом все. Узкий дал сцену — остальное не качается; не дал — докачивается остальное. */
    const narrow = wanted.narrow?.(parsed) || null;
    const first = narrow ? selected.filter(narrow) : [];
    /* Узкий отбор вида может быть единственным (`narrowOnly`: ряду мастерской чужие модели части не нужны вовсе). */
    if (narrow && wanted.narrowOnly && !first.length) return refused(wanted.empty(manifest));
    const passes = narrow && wanted.narrowOnly ? [first] : first.length && first.length < selected.length ? [first, selected] : [selected];
    const speak = (payload) => {
      try {
        env.progress?.({ id, kind: String(input.kind), ...payload });
      } catch {
        /* окно закрылось */
      }
    };
    for (const [index, list] of passes.entries()) {
      const lastPass = index === passes.length - 1;
      const declared = sizeOf(list);
      if (declared > wanted.maxBytes) {
        if (lastPass) return refused(PLACE_CODES.tooLarge);
        continue;
      }
      const sources = new Set(list.map((file) => file.source));
      let downloaded;
      try {
        downloaded = await download({ manifest, input, deps, env, wanted, only: (file) => sources.has(file.source), totalBytes: declared, count: list.length });
      } catch (error) {
        const message = String(error?.message || error || "");
        if (/Цифровая подпись/.test(message)) return refused(PLACE_CODES.untrusted);
        if (/превышает допустимый размер/.test(message)) return refused(PLACE_CODES.tooLarge);
        return refused(PLACE_CODES.package, message);
      }
      const root = path.resolve(downloaded.packageRoot);
      const files = await placedFiles(root, list);
      if (!files.length) {
        if (lastPass) return refused(PLACE_CODES.empty);
        continue;
      }

      speak({ phase: "read", files: files.length, totalBytes: declared });
      const made = await (deps.thread || callThread)(wanted.method, { files, ...wanted.request(parsed, game) });
      /* Нить ничего не собрала. Штатная сцена: листов не набралось — у части со своими моделями и картой «предпросмотра таких мест ещё нет», у остальных «листов сцены нет». Ангар: на его местах нет моделей автора. */
      const body = wanted.answer(made);
      if (!body) {
        if (lastPass) return refused(wanted.empty(manifest));
        continue;
      }
      if (body.refuse) return refused(body.refuse, body.message || "");
      const sheets = body.sheets;
      const answer = {
        version: 1,
        kind: String(input.kind),
        ...body,
        stats: { files: files.length, bytes: declared, sheets: sheets.length, ms: now() - began, cached: false, passes: index + 1 },
      };
      remember(key, answer, deps.keepMs ?? CACHE_BIG_MS);
      return answer;
    }
    return refused(PLACE_CODES.empty);
  } catch (error) {
    return refused(PLACE_CODES.failed, String(error?.message || error || ""));
  }
}
