/*
 * Кадр квартала для обложки таймцикла (задача 5 ТЗ 18.10.2026): тот же
 * настоящий квартал из игры игрока, что в кадре редактора (`SkyBlockStage`),
 * но один раз — в картинку, без окна и без цикла кадров.
 *
 * Обложка таймцикла на полке мастерской (и в «Моих работах») — этот квартал под
 * небом и светом таймцикла: ясный день игрока (его `timecycle`, а не эталон) с
 * правками работы, облачные шапки игры, свет и туман квартала. Строится теми же
 * функциями, что и кадр редактора (`sky-preview.js`, `block-scene.js`), — обложка
 * не может разойтись с кадром.
 *
 * Квартал читается из игры игрока: в поставке Astral текстур и моделей Rockstar
 * нет. Нет игры, нет секции карты, видеокарта не рисует в буфер с плавающей
 * точкой — обложка не выдумывает кадр: возвращается причина, а обложка остаётся
 * нарисованным городом с подписью (`SkyCover.jsx`).
 */

import {
  COVER_CLOUD_LIGHT_SHARE,
  PREVIEW_WEATHER,
  createLook,
  groundCloudLayers,
  normalizeLook,
  parseKeyframeXml,
  referenceKeyframeDocument,
  sparsestCloudHat,
  urbanStrength,
} from "@modovik/timecycle";
import { readSkyBases } from "../../../api.js";
import {
  parseCloudBases,
  previewBand,
  previewCloudPick,
  previewCloudsAt,
  previewDocument,
  previewProject,
  previewState,
} from "../../../components/desktop/workshop/sky/sky-preview.js";
import { loadCloudHatSheet, loadCloudHatSheetOrThrow, loadCloudHats, loadCloudHatsOrThrow, sheetsForLayers } from "../../../components/desktop/workshop/sky/cloud-hat-data.js";
import { createSkyRendererAsync } from "../../../components/desktop/workshop/sky-renderer.js";
import { authorCloudSkies, clearestClouds, cloudTurnTimes } from "./author-cloud-hat.js";
import { createBlockScene } from "./block-scene.js";
import { framePost } from "./frame-post.js";
import { QUARTER_PLACE, SKY_FIRST_POSE } from "./block-quarter.js";

/* Размер кадра обложки: 5 : 3 — между плиткой полки (≈1,6) и широкой карточкой «Моих работ»; вписывается `object-fit: cover`. */
export const BLOCK_COVER_SIZE = Object.freeze({ width: 640, height: 384 });
/* Час кадра: яркий день — по нему видно и небо, и здания. */
export const BLOCK_COVER_HOUR = 14;
/* Глаз — в осях сцены (Y вверх), рыскание и тангаж — в осях игры: 0 — на север (`block-scene.js`). С 05.12.2026 — кадр «только небо» (`SKY_FIRST_POSE`, `block-quarter.js`):
   низ кадра над горизонтом, нарисованной земли за кругом квартала в кадре нет. Прежний вид — глаз над крышами, взгляд на горизонт: `{ eye: [-60, 10, 120], yaw: 0.25, pitch: 0, fov: 50 }`. */
export const BLOCK_COVER_POSE = SKY_FIRST_POSE;
/* Рамка орбиты кадра обложки: цель посреди квартала и пол полёта; глаз — `pose`. */
export const BLOCK_COVER_FRAME = Object.freeze({ target: [0, 6, 0], radius: 220, floor: 0.8 });
/* Квартал едет из игры и собирает программы: первый раз — десятки секунд на слабой машине. */
const READY_LIMIT_MS = 90_000;
/* Кадров подряд перед снимком: облачные шапки и туман ложатся со второго-третьего прохода. */
const SETTLE_FRAMES = 3;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* Причина отказа печи: что не прочиталось и текст хозяина чтения (в нём имя архива игры). */
const sourceReason = (what, error) => `источник игры не прочитан (${what}): ${String(error?.message || error).slice(0, 300)}`;

/**
 * Небо игрока, прочитанное один раз: ясный день его `timecycle` и облака
 * (`null`-основы нет — эталон). Кадры суток (таймцикл, фонари и светофоры) берут
 * из него состояние на любой час (`blockSkyAt`), не читая игру заново.
 */
export async function readBlockSkyBase(gameRoot, { strict = false } = {}) {
  /* Строгое чтение просит хозяина чтения о том же: `strictSources` — поле, которое он уже понимает (`timecycle-customizer.js`; печь ставит его сама, `sea-cover-kit.js`).
     Нет архива неба в папке игры — отказ с его именем, а не небо из оставшегося. Без `strict` запрос прежний: только папка игры. */
  const reading = Promise.resolve(readSkyBases(strict ? { gameRoot, strictSources: true } : { gameRoot }));
  /* `strict` — печь обложек: небо игры не прочиталось — это отказ с текстом хозяина чтения (в нём имя архива), а не эталонное небо вместо игрового. */
  const bases = strict ? await reading : await reading.catch(() => null);
  if (strict && !bases?.timecycles?.[PREVIEW_WEATHER]?.xml) throw new Error("небо игры не прочитано: в ответе нет таймцикла ясной погоды");
  const gameBase = bases?.timecycles?.[PREVIEW_WEATHER]?.xml || "";
  let baseDocument = null;
  if (gameBase) {
    try {
      baseDocument = parseKeyframeXml(gameBase);
    } catch {
      baseDocument = null;
    }
  }
  return { bases, baseDocument, fromGame: Boolean(baseDocument) && baseDocument.source !== "reference" };
}

/**
 * Основы облаков кадра. Обложка части редукса отдаёт тексты файлов облаков САМОЙ части (`cloudSources`: `clouds.xml`, `cloudkeyframes.xml`,
 * `weather.xml`) — они встают на место файлов игры: шапка, её вероятность и свет, а с `weather.xml` и сам набор облаков погоды читаются так, как их
 * прочтёт игра с установленной частью. Файла в части нет — он из игры. `own` — основы собраны с файлами части.
 */
function cloudBasesOf(bases, cloudSources, strict) {
  const text = (value) => (typeof value === "string" && value ? value : "");
  const clouds = text(cloudSources?.clouds);
  const cloudKeyframes = text(cloudSources?.cloudKeyframes);
  const weather = text(cloudSources?.weather);
  if (!clouds && !cloudKeyframes && !weather) return { parsed: parseCloudBases(bases), own: false };
  const merged = {
    ...bases,
    ...(clouds ? { clouds: { xml: clouds } } : {}),
    ...(cloudKeyframes ? { cloudKeyframes: { xml: cloudKeyframes } } : {}),
    ...(weather ? { weather: { xml: weather } } : {}),
  };
  /* Файл наборов автора без единого набора — автор убрал облака: это пустой список, а не негодный файл (у файла игры такого не бывает). */
  const parsed = parseCloudBases(merged, { allowEmptyKeyframes: Boolean(cloudKeyframes), gameComments: true });
  if (parsed) return { parsed, own: true };
  /* Пара файлов собрана, а разбор не прошёл — негоден файл части. Печь (`strict`) облака игры за облака автора не выдаёт. */
  if (strict && merged.clouds?.xml && merged.cloudKeyframes?.xml) throw new Error("облака части не разобраны: clouds.xml, cloudkeyframes.xml или weather.xml части не читается");
  return { parsed: parseCloudBases(bases), own: false };
}

/**
 * Небо части — то, что от часа не зависит и считается один раз на всю часть: документ погоды с правками проекта, вид, предпросмотр, разобранные основы
 * облаков, план облаков и выбранная шапка (у суток она одна на все часы), признак «небо из игры» и лента суток. Час считает `blockSkyHour`.
 * Строгие отказы печи (`strict`: нет основы погоды, негодные файлы облаков части) бросаются здесь, а не на часе.
 *
 * `band` — лента суток части (`previewBand`, тринадцать цветов): считается по первому обращению и один раз — кадру обложки и неба часа она не нужна.
 *
 * `place` — место кадра в мире игры (по умолчанию квартал Davis, `QUARTER_PLACE`). По нему регион таймцикла, как в игре: сила URBAN
 * (`urbanStrength`) — в городе небо и свет берутся из URBAN файла погоды, а не из GLOBAL (снимок RenderDoc 30.11: в 14:00 `sky_hdr` 18 против 32).
 * Правки вида тогда ложатся на оба региона, как их запишет установка.
 */
export function blockSkyPart(
  { bases, baseDocument, fromGame },
  { project = null, weather = PREVIEW_WEATHER, strict = false, cloudSources = null, place = QUARTER_PLACE } = {},
) {
  /* Погода кадра (обложки частей редукса): не ясная по умолчанию, а та, что тронул автор — основа берётся из игры на ту же погоду, правки проекта ложатся на неё. */
  let own = weather === PREVIEW_WEATHER ? baseDocument : null;
  if (!own && bases?.timecycles?.[weather]?.xml) {
    try {
      own = parseKeyframeXml(bases.timecycles[weather].xml);
    } catch {
      own = null;
    }
  }
  /* Печь обложек (`strict`): основы этой погоды из игры нет или она не разобралась — отказ, а не эталон лаунчера под видом неба игры. */
  if (strict && !own) throw new Error(`небо игры не прочитано: в основе нет разобранной погоды ${weather}`);
  const document = previewDocument(own || referenceKeyframeDocument(weather), project, weather);
  const look = normalizeLook(project?.look);
  const urban = urbanStrength(place);
  const preview = previewProject(document, look, weather, "look", { allRegions: urban > 0 });
  const cloudBases = cloudBasesOf(bases, cloudSources, strict);
  /* Файлы части уже несут выбор шапок (маску ясного набора): выбор, который разбор вывел из той же маски (`look.clouds`), поверх них не кладётся. */
  const cloudLook = cloudBases.own ? { ...look, clouds: createLook().clouds } : look;
  /* С файлами части набор облаков берётся для ПОГОДЫ КАДРА — тот, что ей назначает `weather.xml` (части, а без него игры), как сделает игра; набора
     с таким именем в файле наборов нет — шапки нет. Без файлов части путь прежний: набор «ясного дня» игрока с правками вида. */
  /* Обложка берёт шапку по своему правилу (`hatRule: "cover"`), а не самую вероятную: и у облаков игры, и у облаков из файлов части. Здесь, без
     WebGL, это типичная шапка и список шапок набора (`cloudPick.choices`); кадр квартала меряет их и берёт самую редкую (`chooseCoverCloudHat`). */
  const cloudPlan = cloudBases.own && cloudBases.parsed?.settings?.[weather] ? { mode: "style", base: weather, hatRule: "cover" } : { hatRule: "cover" };
  const cloudPick = previewCloudPick(cloudBases.parsed, cloudLook, null, cloudPlan);
  let band = null;
  return {
    weather,
    document,
    look,
    preview,
    urban,
    cloudBases,
    cloudPlan,
    cloudPick,
    /* Прямой свет шапки — белый малой доли (`COVER_CLOUD_LIGHT_SHARE`) только у облаков из файлов части (обложка): у облаков игры и в редакторе по ключу. */
    coverCloudLight: cloudBases.own ? [COVER_CLOUD_LIGHT_SHARE, COVER_CLOUD_LIGHT_SHARE, COVER_CLOUD_LIGHT_SHARE] : null,
    fromGame: weather === PREVIEW_WEATHER ? fromGame : Boolean(own) && fromGame,
    get band() {
      if (!band) band = previewBand(document, preview, weather);
      return band;
    },
  };
}

/** Небо часа по части (`blockSkyPart`): состояние неба часа и свет выбранной шапки в этот час — без повторного разбора. Без WebGL. */
export function blockSkyHour(part, hour = BLOCK_COVER_HOUR) {
  const state = previewState(part.document, part.preview, hour, part.weather, { urban: part.urban ?? 0 });
  return {
    state,
    clouds: previewCloudsAt(part.cloudPick, hour, part.coverCloudLight),
    fromGame: part.fromGame,
  };
}

/** Небо на час по прочитанной основе: ясный день игрока с правками работы, его облака. Без WebGL. */
export function blockSkyAt(base, { hour = BLOCK_COVER_HOUR, ...options } = {}) {
  return blockSkyHour(blockSkyPart(base, options), hour);
}

/**
 * Основа обложки: ясный день игрока (или эталон, если базу не прочитали) с
 * правками работы, облака игрока и признак «небо из игры». Без WebGL —
 * годится для тестов и для ключа кадра.
 */
export async function blockCoverSky({ gameRoot, project = null, hour = BLOCK_COVER_HOUR, weather = PREVIEW_WEATHER, cloudSources = null }) {
  return blockSkyAt(await readBlockSkyBase(gameRoot), { project, hour, weather, cloudSources });
}

const DEGREE = Math.PI / 180;
/* Взгляды замера шапки обложки: восемь сторон света на подъёме 20° и 45° и зенит, поле 50° по вертикали — верхняя полусфера, от вида кадра не
   зависит. Кадр мелкий: нужна доля, а не картинка. */
const HAT_SURVEY_VIEWS = Object.freeze([
  ...[20, 45].flatMap((pitch) =>
    Array.from({ length: 8 }, (_, side) => Object.freeze({ yaw: side * 45 * DEGREE, pitch: pitch * DEGREE, fov: 50 * DEGREE, time: 0 })),
  ),
  Object.freeze({ yaw: 0, pitch: 89 * DEGREE, fov: 50 * DEGREE, time: 0 }),
]);
const HAT_SURVEY_SIZE = Object.freeze([96, 72]);
/* Ширина замера облаков автора в кадре обложки; высота — по пропорции кадра. */
const AUTHOR_SURVEY_WIDTH = 160;

/**
 * Шапка обложки по замеру: каждая шапка набора из `part.cloudPick.choices` рисуется проходом шапки (`renderer.cloudHatCover`) в час обложки,
 * берётся та, что закрывает меньше всего неба (`sparsestCloudHat`), — одна и та же для обложки и всех кадров галереи: час замера один.
 * `loadSheet(name)` — лист облаков или `null`. Шапка, у которой не дочитался хоть один лист, из выбора выпадает: без листа она выглядела бы
 * реже, чем есть. Ответ — `{ pick, name, cover, measured: [{ name, cover }] }` или `null`, когда выбирать не из чего или не измерилась ни одна.
 */
export async function chooseCoverCloudHat(part, tools) {
  const measured = await measureCloudHats(part, part?.cloudPick?.choices, tools);
  const frag = sparsestCloudHat(measured, (candidate) => measured.find((item) => item.frag === candidate)?.cover);
  const chosen = measured.find((item) => item.frag === frag);
  if (!chosen) return null;
  return {
    pick: { ...part.cloudPick, frag, layerFiles: chosen.layerFiles },
    name: frag.name,
    cover: chosen.cover,
    measured: measured.map((item) => ({ name: item.frag.name, cover: item.cover })),
  };
}

/**
 * Погода и шапка обложки части «Облака»: из небес `skies` (`authorCloudSkies`: погоды и шапки с работой автора) — та, где под облаками около половины кадра.
 * Меряется сам кадр обложки (`pose` камеры, `size` кадра), а не всё небо: у TEIKO по всему небу облаков хватало, а в кадр попадали два.
 * Каждая шапка меряется по полному обороту вокруг купола (`cloudTurnTimes`): `time` — момент, в который её и снимать; в `measured` — лучший момент каждой.
 * Ответ — `{ part, pick, name, cover, time, measured: [{ weather, name, cover }] }` или `null`, когда не измерилась ни одна.
 */
export async function chooseAuthorClouds(skies, { pose, size, ...tools }) {
  const survey = [AUTHOR_SURVEY_WIDTH, Math.round((AUTHOR_SURVEY_WIDTH * size.height) / size.width)];
  const measured = [];
  for (const { part, choices } of skies) {
    for (const frag of choices) {
      const turns = [];
      for (const time of cloudTurnTimes(frag)) {
        const views = [{ yaw: pose.yaw, pitch: pose.pitch, fov: pose.fov * DEGREE, time }];
        for (const item of await measureCloudHats(part, [frag], { ...tools, views, size: survey })) turns.push({ ...item, part, time });
      }
      const top = clearestClouds(turns) || turns[0];
      if (top) measured.push(top);
    }
  }
  const best = clearestClouds(measured);
  if (!best) return null;
  return {
    part: best.part,
    pick: { ...best.part.cloudPick, frag: best.frag, layerFiles: best.layerFiles },
    name: best.frag.name,
    cover: best.cover,
    time: best.time,
    measured: measured.map((item) => ({ weather: item.part.weather, name: item.frag.name, cover: item.cover })),
  };
}

/* Доля неба под каждой шапкой `choices` погоды `part`: `[{ frag, layerFiles, cover }]`, `cover: null` — не дочитался лист или рисовать нечего. */
async function measureCloudHats(part, choices, { renderer, hats, loadSheet, views = HAT_SURVEY_VIEWS, size = HAT_SURVEY_SIZE }) {
  const pick = part?.cloudPick;
  if (!pick || !Array.isArray(choices) || !choices.length || typeof renderer?.cloudHatCover !== "function") return [];
  const { state } = blockSkyHour(part, BLOCK_COVER_HOUR);
  const measured = [];
  for (const frag of choices) {
    const layerFiles = groundCloudLayers(frag).map((layer) => layer.file);
    let complete = true;
    for (const name of sheetsForLayers(hats, layerFiles)) {
      if (renderer.hasCloudHatSheet(name)) continue;
      const image = await loadSheet(name);
      if (image) renderer.setCloudHatSheet(name, image);
      else complete = false;
    }
    const clouds = previewCloudsAt({ ...pick, frag, layerFiles }, BLOCK_COVER_HOUR, part.coverCloudLight);
    measured.push({ frag, layerFiles, cover: complete ? renderer.cloudHatCover(state, clouds, views, size) : null });
  }
  return measured;
}

/**
 * Решение глаза игры на последнем кадре компоновщика: `{ exposure, ev, share, L, model, ratio }` или `null`. `L` — яркость, с которой считалась экспозиция, `model` — модель кадра игры
 * (`gameFrameLuminance`, только числа таймцикла), `ratio = L / model` — во сколько раз содержимое кадра изменило яркость против неба без него (`CONTENT_RANGE`).
 */
export function eyeReading(compositor, state) {
  const read = compositor?.measureEye?.();
  if (!read) return null;
  const model = framePost({ state }).luminance;
  return { exposure: read.exposure, ev: read.ev, share: read.share, L: read.luminance, model, ratio: model > 0 ? read.luminance / model : 0 };
}

/** Строка журнала по решению глаза: короткие числа. */
export const eyeLine = (eye) => (eye ? `ev ${eye.ev.toFixed(3)} множитель ${eye.exposure.toFixed(3)} L ${eye.L.toFixed(4)} модель ${eye.model.toFixed(4)} поправка ${eye.ratio.toFixed(3)} доля тёмного ${eye.share.toFixed(2)}` : "нет");

/**
 * Кадр квартала — `{ url, fromGame }` или `{ reason }`, когда снять нельзя.
 * `project` — работа таймцикла (разобранная) или `null` для штатного неба.
 */
export async function captureBlockFrame({
  gameRoot,
  project = null,
  hour = BLOCK_COVER_HOUR,
  /* Погода кадра: по умолчанию ясный день игрока; обложка части редукса просит ту, что изменил автор (`coverWeather`, `sky-quarter-cover.js`). */
  weather = PREVIEW_WEATHER,
  size = BLOCK_COVER_SIZE,
  pose = BLOCK_COVER_POSE,
  frame = BLOCK_COVER_FRAME,
  /* Секция карты вместо квартала Davis (обложка «Воды» — море у Венис-Бич). */
  sectionId = "",
  /* Прожекторы уличных ламп (обложка «Фонарей»): число постоянное — оно входит в шейдер квартала. */
  lampSlots = 0,
  /* Детали, которых в игре на этом месте нет (мачта светофора у дороги): `{ piece, at, yaw }`. */
  extraPlacements = [],
  /* Подготовка сцены, когда квартал приехал и программы собраны: `async (scene) => void` (ставит лампы). */
  prepare = null,
  /* Объём кадра (`makeVolume`, `block-void.js`): за его краями чёрная пустота, как в кадре редактора «Фонарей» (Хелпер 19, 27.10.2026). */
  volume = null,
  /* Детали секции всегда в полной детализации, без подмен издалека (кадры «Фонарей»). */
  fixedDetail = false,
  /* Печь обложек: источник игры не прочитался (нет архива неба или облаков) — отказ с причиной, а не кадр с эталонным небом и облаками купола. */
  strictSources = false,
  /* Обложка части редукса: тексты файлов облаков самой части `{ clouds?, cloudKeyframes? }` — облака кадра берутся из них, а не из игры (`cloudBasesOf`). */
  cloudSources = null,
  /* Обложка части редукса: байты словаря неба части (`skydome.ytd`) — его текстуры шума встают в облака купола вместо игровых. */
  skyDome = null,
  /* Обложка части «Облака»: номер облаков автора, открытых печью (`apps/desktop/src/author-clouds.js`), — шапки и листы кадра из его архива. */
  authorClouds = "",
}) {
  if (!gameRoot) return { reason: "no-game" };
  /* Небо части без часа: шапку обложки выбирает замер ниже, час считается после выбора (`blockSkyHour`). */
  let part;
  let partFor;
  try {
    const base = await (strictSources ? readBlockSkyBase(gameRoot, { strict: true }) : readBlockSkyBase(gameRoot));
    /* Шапки автора ходят по наборам погод: редукс своих `clouds.xml` и `cloudkeyframes.xml` не несёт — наборы игры, но тем же ходом, что у файлов части. */
    const sources = cloudSources || (authorClouds && base.bases?.clouds?.xml ? { clouds: base.bases.clouds.xml } : null);
    partFor = (name) => blockSkyPart(base, { project, weather: name, cloudSources: sources, ...(strictSources ? { strict: true } : {}) });
    part = partFor(weather);
  } catch (error) {
    return { reason: sourceReason("небо", error) };
  }
  let sky = blockSkyHour(part, hour);
  let cloudHat = null;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  let renderer = null;
  let scene = null;
  try {
    renderer = await createSkyRendererAsync(canvas);
    /* Облачные шапки игры и их листы — до первого кадра: без них купол рисует свои облака. */
    let hats = null;
    try {
      hats = strictSources ? await loadCloudHatsOrThrow(gameRoot, authorClouds) : await loadCloudHats(gameRoot).catch(() => null);
    } catch (error) {
      return { reason: sourceReason("облачные шапки", error) };
    }
    if (hats) {
      renderer.setCloudHats(hats);
      renderer.setSkyDomeDictionary?.(skyDome);
      /* Облака автора: погода и шапки, на которых видна его работа (`author-cloud-hat.js`); не видна нигде — отказ: кадр с облаками игры за авторский не выдаётся. */
      const changed = Boolean(hats.changed?.drawables.length || hats.changed?.sheets.length);
      const skies = changed ? authorCloudSkies(part, hats, partFor) : [];
      if (changed && !skies.length) return { reason: "изменённые автором облака не показывает ни одна погода" };
      const tools = {
        renderer,
        hats,
        loadSheet: (name) => (authorClouds ? loadCloudHatSheetOrThrow(gameRoot, name, authorClouds) : loadCloudHatSheet(gameRoot, name)).catch(() => null),
      };
      /* Облака автора — погода и шапка, где их видно лучше всего (`chooseAuthorClouds`). Прочим — самая редкая шапка набора по замеру прохода шапки
         (`chooseCoverCloudHat`); не измерилась — остаётся типичная. */
      cloudHat = skies.length ? await chooseAuthorClouds(skies, { ...tools, pose, size }) : await chooseCoverCloudHat(part, tools);
      if (skies.length && !cloudHat) return { reason: "облака автора не измерились: листы его архива не прочитались" };
      if (cloudHat?.part && cloudHat.part !== part) part = cloudHat.part;
      if (cloudHat) sky = blockSkyHour({ ...part, cloudPick: cloudHat.pick }, hour);
      for (const name of sheetsForLayers(hats, sky.clouds?.layerFiles)) {
        if (renderer.hasCloudHatSheet?.(name)) continue;
        let image = null;
        try {
          image = strictSources ? await loadCloudHatSheetOrThrow(gameRoot, name, authorClouds) : await loadCloudHatSheet(gameRoot, name).catch(() => null);
        } catch (error) {
          return { reason: sourceReason(`лист облаков «${name}»`, error) };
        }
        if (image) renderer.setCloudHatSheet(name, image);
      }
    }
    const outcome = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ status: "unavailable", reason: "slow" }), READY_LIMIT_MS);
      const settle = (next) => {
        if (next.status !== "ready" && next.status !== "unavailable") return;
        clearTimeout(timer);
        resolve(next);
      };
      /* Кадр неподвижный: тень как в игре (каскады, тень соседей и пропов) ему по карману. */
      scene = createBlockScene({ canvas, sky: renderer, quality: "medium", fineShadows: true, lampSlots, sectionId, extraPlacements, ...(volume ? { volume } : {}), ...(fixedDetail ? { fixedDetail } : {}), onStatus: settle });
      scene.resize(size.width, size.height, 1);
      /* Вид обложки — шире и ниже вида редактора: плитка вытянута, и ей нужны здания, а не пустая земля. */
      scene.camera.setFrame({ target: frame.target, radius: frame.radius, inside: pose, fly: false, floor: frame.floor });
      scene.set({ state: sky.state, weather: null, clouds: sky.clouds, ...(cloudHat?.time ? { time: cloudHat.time } : {}) });
      settle(scene.status);
    });
    if (outcome.status !== "ready") return { reason: outcome.reason || "unavailable" };
    if (prepare) await prepare(scene);
    for (let pass = 0; pass < SETTLE_FRAMES; pass += 1) {
      scene.renderOnce();
      await pause(60);
    }
    /* Снимок — в той же задаче, что и последний кадр: буфер холста ещё не сброшен. */
    scene.renderOnce();
    /* Шапка кадра и её доля неба идут наружу: печь пишет их в журнал (`cloudHat`, `cloudHatSky`). */
    const hatNote = cloudHat ? { cloudHat: cloudHat.name, cloudHatSky: cloudHat.cover, cloudHats: cloudHat.measured } : {};
    const url = canvas.toDataURL("image/webp", 0.9);
    /* Что решил глаз игры на этом кадре (после снимка: чтение точки останавливает конвейер): печь пишет в журнал, обложки сравнивают экспозицию. */
    return { url, fromGame: sky.fromGame, weather: part.weather, eye: eyeReading(scene.compositor, sky.state), ...hatNote };
  } finally {
    scene?.dispose();
    renderer?.dispose();
  }
}
