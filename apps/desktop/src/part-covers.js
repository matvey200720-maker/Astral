import os from "node:os";
import path from "node:path";
import * as zlib from "node:zlib";
import * as gfx from "@modovik/gfx";
import * as drawableLib from "@modovik/rage-drawable";
import * as ddsLib from "@modovik/dds";
import * as yptLib from "@modovik/ypt";
import * as reticleCover from "@modovik/reticle-pack/workshop-cover";
import * as vectorMap from "@modovik/vector-map";
import * as rpfNode from "@modovik/rpf7/node";
import * as vegetation from "@modovik/climb-contract/recolor/vegetation";
import * as fingerprints from "@modovik/rpf-inspector/place-fingerprints";
import * as fastEntry from "@modovik/rpf-inspector/fast-entry";
import * as optimizationCover from "./optimization-cover.js";
import * as climbCover from "./climb-cover.js";
import * as zoneShapes from "./zone-footprints.js";
import * as placeScene from "./mod-place-scene.js";
import * as scheduleCover from "./schedule-cover.js";
import * as zoneOutlines from "./zone-outlines-cover.js";
import * as painters from "./part-cover-painters.js";
import * as mapPlaces from "./map-places.js";
import * as readHost from "./game-read-host.js";
import * as arenaBlank from "./arena-blank.js";
import * as hallModule from "./arena-hall-cover.js";
import { readWebAssetOrNull, reportWebAssetFailure } from "./web-assets.js";
import * as modelSceneApi from "./mod-model-scene.js";
import { familyFrameName, familyOfModelName, hasFamilyModelFile, wantsFamilyPass } from "./family-covers.js";
import { workshopRows } from "./workshop-row-cover.js";
import * as hangarProps from "./hangar-stock-props.js";
import * as isolation from "./place-isolation.js";
import * as mapEntities from "./map-entities-append.js";
import * as stockBuilding from "./stock-building.js";
import * as worldMarks from "./world-marks-cover.js";
import * as mappingWorld from "./mapping-world-cover.js";
import * as textureSheet from "./texture-sheet-cover.js";
import * as skyObjects from "./sky-objects-cover.js";
import { positionCaption } from "./minimap-position-cover.js";
import { minimapKeptLookOf, minimapRadarMaskOf, minimapRadarZoomOf } from "./minimap-request-fields.js";
import { emptyModelCover } from "./empty-model-cover.js";
import * as mapCard from "./map-card-cover.js";
import { blankRasterTiles, vectorTileFiles } from "./big-map-blank-tiles.js";
import * as hudColours from "./hudcolor-cover.js";
import { chooseMinimapRadar } from "./minimap-radar-source.js";
import * as ownModels from "./own-model-cover.js";
import * as lanternStreet from "./lantern-street-cover.js";
import * as modelLights from "./model-lights.js";
import * as fontCovers from "./font-cover.js";
import * as cloudCovers from "./cloud-cover.js";
import { gameSourceMissing, keepMissing, missingArchiveLabel, readFirstPlace } from "./game-source-missing.js";
import { PROP_EXTENT, overviewOf, usableModel } from "./model-cover-plan.js";
import * as interiorsMeta from "./project-interiors/meta.js";

// Обложки частей редукса: выбор файлов вида, сцены мастерской, склейка кадров.

// Файлы мода и игры: ресурсы GTA, карты размещения.
const GAME_RESOURCES = /\.(ytd|ydr|yft|ydd)$/i;
const YMAP_FILE = /\.ymap$/i;
/* Интерьер редукса без карты: комната — модели, словари и типы автора (`redux-interior-cover.js`); карта `.ymap` — прежний вид «интерьеры». */
const INTERIOR_ROOM_FILES = /\.(ydr|yft|ydd|ytd|ytyp)$/i;

export const PART_COVER_FILES = Object.freeze(
  Object.fromEntries([
    ["reticle", /^hud_reticle\.gfx$/i],
    ["large-map", /^minimap(_sea)?_\d+_\d+\.ytd$/i],
    ["large-map-vector", /^([^/\\]+\.ydd|geometry\.apg1)$/i],
    ["tracers", /^(core\.ypt|tracer\.dds|tracer-work\.code|ptfx_bullet_tr?acer[a-z0-9_]*\.dds)$/i],
    ["large-map-zoom", /^mapzoomdata\.meta$/i],
    ["sounds", /\.(awc|rel)$/i],
    /* `weather.xml` части назначает погодам наборы облаков (`CloudSettingsName`): кадр квартала берёт набор из него, а не из файла игры. */
    ["timecycle", /^(w_[a-z0-9_]+\.xml|clouds\.xml|cloudkeyframes\.xml|weather\.xml|timecycle_mods_\d+\.xml|visualsettings\.dat)$/i],
    ["kill-effects", /^(timecycle_mods_\d+\.xml|visualsettings\.dat)$/i],
    ["minimap", /^minimap\.gfx$/i],
    ["minimap-position", /^frontend\.xml$/i],
    /* Быстрый вход: цифры самого файла автора (пролёт камеры, ожидание) — «было → стало». */
    ["fast-entry", /^playerswitch\.meta$/i],
    ["water", /^water\.xml$/i],
    /* Цвета интерфейса: таблица автора, обложка — кадр мини-карты с её цветами полос (`drawHudColour`). */
    ["hudcolor", /^hudcolor\.dat$/i],
    ["grass", /_grass_\d+\.ymap$/i],
    ["mapping", YMAP_FILE],
    /* «МСЛ-зоны» редукса: обложка — плитка мастерской, файлы автора окну не нужны; манифест контейнера — лишь знак, что пакет на месте. */
    ["msl-zones", /^_manifest\.ymf$/i],
    /* Правка крови при ядре автора у соседа снимается этим ядром: печь кладёт файлы кадра «Эффектов (ядро)» (`cover-stage.js: routedAuthorHitFiles`). */
    ["blood-routing", /^(bloodfx-routing\.json|bloodfx-base\.dat|core-merge\.json|clip-grids\.json|own-export\.json|[a-z0-9_.-]+\.dds)$/i],
    ["core-effects", /^(core-merge\.json|rules\.json|clip-rows\.json|clip-grids\.json|own-export\.json|author-tracer\.json|[a-z0-9_.-]+\.dds)$/i],
    ["interiors", /\.(ymap|ydr|yft|ydd|ytd|ytyp)$/i],
    /* `.ycd` — клипы экранов зала (`clip@…`): по ним экран показывает первый кадр клипа, а не лист-раскладку кадров целиком. */
    ["arenas", /\.(ytd|ydr|yft|ydd|ytyp|ycd)$/i],
    /* Метки залазов: своё имя, имя с приставкой автора (`kifin_arrow.ydr`) и словари текстур набора — метка без своих листов красится из словаря рядом. */
    ["climbs", /^(([a-z0-9]+[_-])*(arrow|stay|jump|firstpov|thirdpov|rightclick|car|teamneed|hit|q)\.ydr|[^/\\]+\.(ymap|ytd))$/i],
    ["zones", /\.(ydr|ymap|ytd)$/i],
    ["schedule", scheduleCover.SCHEDULE_MODEL],
    ["hangar", GAME_RESOURCES],
    ["roads-layer", GAME_RESOURCES],
    ["trees", GAME_RESOURCES],
    ["terrain", GAME_RESOURCES],
    ["vegetation-world", GAME_RESOURCES],
    /* Фонари редукса: свои модели автора (`lanterns.rpf`) со своими листами — обложка снимает их как модели (`own-model-cover.js`). */
    ["lanterns", GAME_RESOURCES],
    /* Шрифт редукса: библиотека шрифтов Scaleform автора; обложка — образцы, набранные её глифами (`font-cover.js`). */
    ["font", /^font_lib[a-z0-9_]*\.gfx$/i],
    /* Облака редукса: архив шапок `v_clouds.rpf` целиком или россыпь моделей и словарей; обложка — небо с ними (`cloud-cover.js`). Вид выбирает этап обложек по слоту описи (`drawingKindOf`). */
    ["clouds", /(?:\.(?:ytd|ydr)|(?:^|[\\/])v_clouds\.rpf)$/i],
  ]),
);

export const SCENE_COVERS = Object.freeze(
  Object.fromEntries([
    ["mapping", ["megamall"]],
    ["hangar", ["hangar"]],
    ["roads-layer", ["roads"]],
    ["trees", ["oak"]],
    ["terrain", ["terrain"]],
    ["vegetation-world", ["terrain", "oak", "bush", "hedge"]],
  ]),
);

export const MINIMAP_RADAR_FILE = "radar.apg1";
export const SCENE_COVER_FILES = GAME_RESOURCES;
export const WORK_CODE_FILE = "tracer-work.code";
/* Первый файл «Трейсеров» правилом автора (`cover-stage.js: ownTracerFiles`, окно — `shooter-service.js: authorRuleTracer`). */
const TRACER_RULE_FILE = "core-merge.json";
export const PART_COVER_CAPTION = "";

// Размеры, пределы и доли.
const SEAM = 6;
const ARENA_MIN_SHEETS = 8;
const STRIP_TRIES = 3;
const SPECIES_MODELS = 4;
const OWN_MODELS = 6;
const STUB_TRIANGLES = 4;
const MIN_ZONES = 3;
const BARE_SHARE = 0.05;
/* Главный объект части (`mainObjectShot`): если без листов больше половины треугольников сцены — кадр был бы серой заглушкой, отказ. */
const MAIN_BARE_MAX = 0.5;

// Тексты, цвета и признаки.
const NO_FRAME = "Окно снимков ответило без кадра — повторите отрисовку.";
const CLIP_FAILED = "ролик не вышел";
const SEAM_COLOUR = "#0c0c0c";
const ODD_MODEL = /fallen|stump|log|dead|burnt|lod|wint|snow|autumn/i;
const LOW_DETAIL = /(^|[_.])(l\d|hi)($|[_.])/;
const NEXT = Symbol("next");

// Наборы видов и пород.
const NEUTRAL_SPECIES = new Set(["bush", "plant", "tree"]);
const STRIP_SCENES = new Set(["vegetation-world"]);
const SPLIT_SCENES = new Set(["terrain"]);
const SCENE_KINDS = new Set(Object.keys(SCENE_COVERS));
const WINDOW_KINDS = new Set(["timecycle", "kill-effects", "minimap", "minimap-position", "water", "blood-routing", "core-effects", "msl-zones"]);
const ARENA_SERVERS = ["gta5rp", "majestic"];

/* Подписи кадров галереи арены из архивов двух серверов (VEX REDUX, 15.11.2026): у каждого кадра сказано, чей это зал. Переводы — `locales/ui-text/zone-empty-model-1411.js`. */
export const ARENA_SERVER_CAPTION = Object.freeze({ majestic: "Арена Majestic", gta5rp: "Арена GTA 5 RP" });
/* Сколько своих файлов сервера должно быть в наборе, чтобы зал этого сервера считался присутствующим (общий квартал и штатные файлы не в счёт). */
const ARENA_SECOND_MIN = 5;

/** Второй сервер арены автора из архивов двух серверов: чьих файлов не меньше ARENA_SECOND_MIN, кроме `server`; иначе `null`. */
export function otherArenaServer(names, server) {
  const counts = new Map();
  for (const name of names || []) {
    const owner = fingerprints.arenaFileOwner(name);
    if (ARENA_SERVERS.includes(owner)) counts.set(owner, (counts.get(owner) ?? 0) + 1);
  }
  return ARENA_SERVERS.find((other) => other !== server && (counts.get(other) ?? 0) >= ARENA_SECOND_MIN) ?? null;
}

// Где лежат листы потока; сцены мастерской отдаёт поставщик файлов окна (`web-assets.js`).
const SHEETS_HREF = new URL("./part-sheets.js", import.meta.url).href;
const encoder = new TextEncoder();

function debug(...parts) {
  if (!process.env.ASTRAL_COVER_DEBUG) return;
  console.error("[cover]", ...parts);
}

export function partCoverCaption(_kind, _options = {}) {
  return PART_COVER_CAPTION;
}

// ---------------------------------------------------------------- чистые помощники

const lowered = (entry) => String(entry.texture || "").toLowerCase();

// Сколько различных листов из списка есть у мода.
function hitsIn(textures, mod) {
  const distinct = Array.from(new Set(textures.map(lowered)));
  return { distinct, hits: distinct.filter((texture) => mod.has(texture)).length };
}

export function sceneMatches(need, mod) {
  const { distinct, hits } = hitsIn(need, mod);
  return hits >= Math.max(2, Math.ceil(0.1 * distinct.length)) ? hits : 0;
}

const folderOf = (at) => {
  const text = String(at || "");
  return text.includes("/") ? text.slice(0, text.lastIndexOf("/")) : null;
};
const oddness = (model) => (ODD_MODEL.test(model.name) ? 1 : 0);
const isModelFile = (entry) => /\.ydr$/i.test(String(entry));

// Строки по ключу: Map «ключ -> строки»; порядок ключей — по первому появлению.
function groupBy(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  return groups;
}

// Значения групп, собранные заново: Map «ключ -> результат».
const mapGroups = (groups, make) => new Map(Array.from(groups, ([key, rows]) => [key, make(rows)]));

// Запись предмета описи: порода, число его листьев у мода, листья с владельцем и пригодность как модели.
function itemRecord(item, species, mod) {
  const present = (item.leaves || []).map((text) => String(text).toLowerCase()).filter((leaf) => mod.has(leaf));
  const owned = present
    .map((leaf) => {
      const found = vegetation.vegetationSpeciesOf(leaf);
      return { leaf, owner: NEUTRAL_SPECIES.has(found) ? species : found };
    })
    .filter(({ owner }) => !NEUTRAL_SPECIES.has(owner))
    .map(({ leaf, owner }) => ({ leaf, owner, folder: folderOf(item.at) }));
  const fitsName = /\.ydr$/i.test(String(item.name || ""));
  return { item, species, hits: present.length, owned, asModel: !NEUTRAL_SPECIES.has(species) && fitsName && Boolean(item.at) };
}

// Порода -> модели игры, у которых есть листья мода. Порядок строится по таблице моделей.
export function speciesModels(trees = [], mod = new Set(), names = []) {
  const records = [...trees].flatMap((item) => {
    const species = String(item?.species || "");
    return species ? [itemRecord(item, species, mod)] : [];
  });
  const owned = records.flatMap((record) => record.owned);
  const leafSets = mapGroups(groupBy(owned, (row) => row.owner), (rows) => new Set(rows.map((row) => row.leaf)));
  const foldersByOwner = groupBy(owned.filter((row) => row.folder !== null), (row) => row.owner);
  const folderLists = mapGroups(foldersByOwner, (rows) => [...new Set(rows.map((row) => row.folder))]);
  const modelRecords = groupBy(records.filter((record) => record.asModel), (record) => record.species);
  const ownModels = mapGroups(modelRecords, (rows) => rows.map((record) => record.item));
  const viaNames = Array.from(folderLists)
    .filter(([species]) => ownModels.has(species) === false)
    .map(([species, dirs]) => {
      const fits = names.filter((entry) => isModelFile(entry) && vegetation.vegetationSpeciesOf(String(entry)) === species);
      return [species, dirs.flatMap((dir) => fits.map((entry) => ({ name: entry, at: `${dir}/${entry}` })))];
    });
  const hitsOf = new Map(records.map((record) => [record.item, record.hits]));
  const byRank = (a, b) => oddness(a) - oddness(b) || (hitsOf.get(b) || 0) - (hitsOf.get(a) || 0);
  const eligible = [...ownModels, ...viaNames].filter(([species, list]) => list.length && leafSets.has(species));
  const bySize = eligible.sort(([one], [two]) => leafSets.get(two).size - leafSets.get(one).size);
  return bySize.map(([species, list]) => ({ species, models: [...list].sort(byRank).slice(0, SPECIES_MODELS) }));
}

const sceneCandidates = (found) => found.map(({ scene }) => ({ scene }));

// Дерево: порода oak заменяется дубовыми сценами (если они есть), остальные — своими моделями.
function treeCandidates(oakScenes, species) {
  const stock = species.flatMap((item) =>
    item.species === "oak" && oakScenes.length ? sceneCandidates(oakScenes) : item.models.map((model) => ({ model })),
  );
  const missingOak = oakScenes.length > 0 && !species.some((item) => item.species === "oak");
  return missingOak ? [...stock, ...sceneCandidates(oakScenes.slice(0, 1))] : stock;
}

// Группы по порядку: какие сцены берёт группа и чем собирает кандидатов.
const GROUP_PLAN = [
  { group: "terrain", scenes: ["terrain"], build: sceneCandidates },
  { group: "tree", scenes: ["oak"], build: treeCandidates },
  { group: "bush", scenes: ["bush", "hedge"], build: sceneCandidates },
];

export function stripGroups(matched = [], species = []) {
  return GROUP_PLAN.flatMap(({ group, scenes, build }) => {
    const ranked = matched.filter((probe) => scenes.includes(probe.scene)).sort((a, b) => b.hits - a.hits);
    const candidates = build(ranked, species);
    return candidates.length ? [{ group, candidates }] : [];
  });
}

export function isStubModel(bytes) {
  try {
    const { drawables } = drawableLib.readDrawable(new Uint8Array(bytes), { inflateRaw: rpfNode.inflateRawNode });
    const meshes = drawables[0]?.meshes || [];
    const triangles = meshes.reduce((sum, mesh) => sum + (mesh.indices?.length || 0) / 3, 0);
    return triangles <= STUB_TRIANGLES;
  } catch {
    return false;
  }
}

const modelCost = (name) => (name.includes("weeds_") ? 0 : name.includes("weed") ? 1 : 2);

const byCostThenName = (a, b) => modelCost(a.record.name) - modelCost(b.record.name) || a.record.name.localeCompare(b.record.name);

function* roundRobin(lanes) {
  for (let round = 0; lanes.some((lane) => lane.length > round); round += 1) {
    for (const lane of lanes) if (lane[round]) yield lane[round];
  }
}

// Модели игры по строчному имени (первая запись побеждает) и файлы мода, которые на них попадают.
function createModelShelf(trees) {
  const known = new Map();
  trees.forEach((item) => {
    const key = String(item?.name).toLowerCase();
    const fresh = /\.ydr$/i.test(item?.name) && item.at && !known.has(key);
    if (fresh) known.set(key, item);
  });

  function* claims(files) {
    for (const file of files) {
      const key = String(file?.name).toLowerCase();
      const record = known.get(key);
      if (record && !ODD_MODEL.test(key) && !LOW_DETAIL.test(key)) yield { record, file };
    }
  }

  // «tree» и «bush» -> дорожки по породам, длинные дорожки первыми.
  return {
    lanesFor(files) {
      const bySpecies = new Map();
      for (const claim of claims(files)) {
        const bucket = bySpecies.get(claim.record.species) || [];
        bySpecies.set(claim.record.species, [...bucket, claim]);
      }
      const groups = { tree: [], bush: [] };
      bySpecies.forEach((list, species) => {
        groups[NEUTRAL_SPECIES.has(species) ? "bush" : "tree"].push([...list].sort(byCostThenName));
      });
      return Object.entries(groups).map(([group, lanes]) => [group, lanes.sort((a, b) => b.length - a.length)]);
    },
  };
}

// Кандидат от своей модели мода: имя и путь, байты, признак «растение» и признак «заглушка».
function candidateOf(record, own, plant) {
  return {
    model: { name: record.name, at: record.at },
    own,
    ...(plant ? { frame: "plant" } : {}),
    ...(isStubModel(own) ? { removal: true } : {}),
  };
}

async function harvest(lanes, plant) {
  const candidates = [];
  for (const { record, file } of roundRobin(lanes)) {
    if (candidates.length >= OWN_MODELS) break;
    const raw = await bytesOf(file);
    if (raw) candidates.push(candidateOf(record, new Uint8Array(raw), plant));
  }
  return candidates;
}

export async function ownModelGroups(files = [], trees = []) {
  const shelf = createModelShelf(trees);
  const harvested = [];
  for (const [group, lanes] of shelf.lanesFor(files)) {
    harvested.push({ group, candidates: await harvest(lanes, group === "bush") });
  }
  return harvested.filter(({ candidates }) => candidates.length);
}

export function sheetSourceFromEnv(env = process.env) {
  const root = env.ASTRAL_GAME_PARTS || env.ASTRAL_GAME_ROOT || (env.ASTRAL_GAME_SHEETS ? "" : undefined);
  const keys = env.ASTRAL_RPF_KEYS;
  return root === undefined || !keys ? null : { root, keys };
}

export function pickArena(scenes, mod, names = []) {
  const scored = Object.entries(scenes).map(([server, textures]) => ({ server, hits: hitsIn(textures, mod).hits, textures }));
  const best = scored.reduce((top, row) => (!top || row.hits > top.hits ? row : top), null);
  /* Арена автора из архивов двух серверов (VEX REDUX, 15.11.2026: зал GTA 5 RP в `vex_gg.rpf` и арена Majestic в трёх `arena_mizaro*`): листов набирают оба сервера,
     и зал брался у того, чья сцена богаче листами, — у GTA 5 RP, хотя файлов Majestic в наборе больше. Зал снимается у сервера, чьих файлов больше. */
  const proven = scored.filter((row) => row.hits >= ARENA_MIN_SHEETS);
  if (proven.length > 1 && names.length) {
    const owned = (server) => names.filter((name) => fingerprints.arenaFileOwner(name) === server).length;
    const ranked = [...proven].sort((left, right) => owned(right.server) - owned(left.server) || right.hits - left.hits);
    if (owned(ranked[0].server) > owned(ranked[1].server)) return ranked[0];
  }
  if (best && best.hits >= ARENA_MIN_SHEETS) return best;
  const server = fingerprints.arenaServerOf(names);
  const known = Boolean(server) && Object.hasOwn(scenes, server);
  return known ? { server, hits: 0, textures: scenes[server] } : null;
}

// ---------------------------------------------------------------- файлы, поток чтения игры, окно

const bytesOf = async (file) => file.bytes ?? (typeof file.read === "function" ? await file.read() : null);
const named = (files, pattern) => files.filter((file) => pattern.test(String(file?.name || "")));

const withBytes = (file, raw) => ({ name: file.name, bytes: new Uint8Array(raw) });

async function takeBytes(file) {
  const raw = await bytesOf(file);
  return raw ? withBytes(file, raw) : null;
}

// Файлы списка, прочитанные по очереди; пустые чтения отбрасываются.
async function collectBytes(list) {
  const taken = [];
  for (const entry of list) taken.push(await takeBytes(entry));
  return taken.filter(Boolean);
}

// Свои файлы вида: подходящие по имени.
const pickOwn = (pattern, files) => collectBytes(named(files, pattern));

// Мягкое чтение: сбой чтения и пустые байты просто пропускают файл.
async function softFiles(chosen) {
  const raws = [];
  for (const file of chosen) raws.push(await bytesOf(file).catch(() => null));
  return raws.flatMap((raw, at) => (raw?.length ? [withBytes(chosen[at], raw)] : []));
}

// Чтение байтов файла игры по пути в архиве.
const gameBytesReader = (source) => (at) => sheetsThread("gameBytesOf", { root: source.root, keysDirectory: source.keys, at });

function sheetsThread(method, request) {
  return readHost.gameReadHostFor(SHEETS_HREF, null).callWithTools(method, [request], null, { transfer: true });
}

/*
 * Свои файлы сцены идут потоку листов порциями. Поток получает файлы копией одного `postMessage`, а сообщение в 1,9 ГБ роняет Electron без дампа:
 * код 0xFFFF7003, в stderr только «crashpad … not connected». Так было на «Дорогах» NICK REDUX V4 (04.12.2026): 969 файлов, 1 972 988 745 байт,
 * падение 4 из 4. Зонд в том же Electron: 980 МБ проходят, 1,88 ГБ — падение.
 * Файл с путём на диске (`path`, его кладёт этап обложек) уходит потоку без байтов: поток читает его сам. Нужных файлов «Дорог» NICK — 286 на 987 МБ,
 * одним сообщением и они на грани. Файлы без пути читаются здесь и уходят порциями не больше SCENE_PORTION_BYTES.
 * Дальше идут только файлы с нужными листами, и байтов в сообщении всего не больше SCENE_MESSAGE_BYTES.
 */
export const SCENE_PORTION_BYTES = 256 * 1024 * 1024;
export const SCENE_MESSAGE_BYTES = 768 * 1024 * 1024;

const bytesTotal = (files) => files.reduce((sum, file) => sum + (file.bytes?.length || 0), 0);

/* Файл с путём и без своих байтов: потоку уходит `{ name, path }`, читает он сам. */
const pathOnly = (file) => (file?.bytes == null && typeof file?.path === "string" && file.path ? { name: file.name, path: file.path } : null);

/**
 * Свои файлы сцены и имена их листов. Файлы с путём уходят потоку без байтов, прочие читаются здесь и идут порциями (`portion` байт).
 * `wanted` — только эти листы. Файлы без них отбрасываются, если не задано `keepAll`.
 * `keepAll` — для полос растительности: им нужны листы моделей, которых нет в `wanted`.
 */
export async function sceneModFiles(chosen, { wanted = null, keepAll = false, portion = SCENE_PORTION_BYTES, thread = sheetsThread } = {}) {
  const names = new Set();
  const kept = [];
  let batch = [];
  const flush = async () => {
    if (!batch.length) return;
    const lists = await thread("modNamesByFile", { files: batch, wanted });
    batch.forEach((file, at) => {
      const found = lists?.[at] || [];
      for (const name of found) names.add(name);
      if (keepAll || found.length) kept.push(file);
    });
    batch = [];
  };
  for (const file of chosen) {
    const [ready] = pathOnly(file) ? [pathOnly(file)] : await softFiles([file]);
    if (!ready) continue;
    const size = ready.bytes?.length || 0;
    if (batch.length && bytesTotal(batch) + size > portion) await flush();
    batch.push(ready);
  }
  await flush();
  return { files: kept, names };
}

/* Своих файлов с нужными листами больше, чем выдержит одно сообщение потоку: отказ словами (сбой части в журнале печи), а не падение всей печи. */
export function refuseHeavyScene(files, limit = SCENE_MESSAGE_BYTES) {
  const total = bytesTotal(files);
  if (total <= limit) return;
  const mb = (value) => Math.round(value / (1024 * 1024));
  throw new Error(`своих файлов с листами сцены ${files.length} на ${mb(total)} МБ — больше ${mb(limit)} МБ одним сообщением потоку листов`);
}

const jsonFile = (name, value) => ({ name, bytes: encoder.encode(JSON.stringify(value)) });
const sheetFiles = (sheets) => sheets.map(({ key, bytes }) => ({ name: key, bytes }));
const frameOf = (shot) => (shot?.png?.length ? shot.png : null);

// Запрос обычного вида: kind, partKind, files, name и флаги [ключ, включён, значение] по порядку.
function plainRequest(partKind, files, name, flags = []) {
  const extras = flags.filter(([, on]) => on).map(([key, , value]) => [key, value]);
  return { kind: "redux-part", partKind, files, name, ...Object.fromEntries(extras) };
}

// Ответ окна по общему правилу: кадр, «рисовать нечего» либо отказ.
function verdictOf(shot) {
  const hasFrame = Boolean(shot?.png?.length);
  if (!hasFrame && shot?.reason !== "nothing") throw new Error(NO_FRAME);
  if (hasFrame) return shot;
  if (shot.fxReason) return { png: null, fxReason: shot.fxReason };
  if (!shot.refused) return null;
  return { png: null, refused: shot.refused, rules: shot.rules || [] };
}

async function consult(render, partKind, files, name, flags) {
  if (typeof render !== "function") return null;
  return verdictOf(await render(plainRequest(partKind, files, name, flags)));
}

// Окно для сцен мастерской: kind, partKind, name, files.
function makeCamera(render, name) {
  const shoot = (partKind, files) => render({ kind: "redux-part", partKind, name, files });
  return {
    shoot,
    probe: (scene) => shoot("scene", [jsonFile("scene.json", { scene, probe: true })]),
    async frame(head, bin, sheets) {
      const binFile = bin ? [{ name: "scene.bin", bytes: bin }] : [];
      const files = [jsonFile("scene.json", head), ...binFile, ...sheetFiles(sheets)];
      return frameOf(await shoot("scene", files));
    },
  };
}

async function rootsOf(textures) {
  const sets = [...new Set([...textures].map((entry) => entry.set).filter(Boolean))];
  if (!sets.length) return {};
  const { recolorResourceRoot } = await import("./recolor-customizer.js");
  const pairs = await Promise.all(sets.map(async (set) => [set, await recolorResourceRoot(set)]));
  return Object.fromEntries(pairs);
}

async function sheetRequest(textures, files, source) {
  const setRoots = await rootsOf(textures);
  return { textures, files, root: source.root, keysDirectory: source.keys, setRoots };
}

const sheetsFor = async (textures, files, source) =>
  sheetsThread("sceneSheetsOf", await sheetRequest(textures, files, source));

// Сцены мастерской рядом с приложением: zlib, "ARS1", версия, длина заголовка, JSON-заголовок.
async function workshopScene(file) {
  const key = `assets/workshop/${file}`;
  const bytes = await readWebAssetOrNull(key, { what: "сцена мастерской для обложки" });
  if (!bytes) return null;
  try {
    const raw = zlib.inflateSync(bytes);
    return JSON.parse(raw.subarray(12, 12 + raw.readUInt32LE(8)).toString("utf8"));
  } catch (error) {
    reportWebAssetFailure(key, error, { what: "сцена мастерской для обложки" });
    return null;
  }
}

async function hangarHint() {
  const scene = await workshopScene("hangar/scene.bin");
  const hint = new Map();
  try {
    scene.textures.forEach((entry) => {
      if (!entry?.game || !entry?.texture) return;
      const key = String(entry.texture).toLowerCase();
      if (key && !hint.has(key)) hint.set(key, entry.game);
    });
  } catch {
    return new Map();
  }
  return hint;
}

// Результат внутреннего рисования -> байты кадра или ответ окна.
function shapeAnswer(result, detail) {
  if (!result) return null;
  if (result instanceof Uint8Array) return detail ? { png: result } : result;
  return detail ? result : result.png;
}

// ---------------------------------------------------------------- склейка кадров (sharp)

// Композиция на фоне шва: pieces — список [вход, left], слои кладутся с top: 0.
const blankCanvas = (sharp, width, height) => sharp({ create: { width, height, channels: 4, background: SEAM_COLOUR } });

async function stitch(sharp, size, pieces) {
  const canvas = blankCanvas(sharp, size.width, size.height);
  const composed = await canvas.composite(pieces.map(([input, left]) => ({ input, left, top: 0 }))).png().toBuffer();
  return new Uint8Array(composed);
}

// Вырезки по порядку: левая берётся из «до» (растянутого до размера «после»), правая — из «после».
function* cutouts(before, after, frame, half) {
  yield { source: before, at: 0, stretch: true };
  yield { source: after, at: frame.width - half, stretch: false };
}

// Одна вырезка: левая растягивается до размера «после», правая берётся как есть.
async function cutPiece(sharp, cut, frame, half) {
  const source = sharp(cut.source);
  const shaped = cut.stretch ? source.resize(frame.width, frame.height, { fit: "fill" }) : source;
  const region = { left: cut.at, top: 0, width: half, height: frame.height };
  return [await shaped.extract(region).toBuffer(), cut.at];
}

export async function splitShots(before, after) {
  const { default: sharp } = await import("sharp");
  const frame = await sharp(after).metadata();
  const half = Math.floor((frame.width - SEAM) / 2);
  if (half <= 0) return after;
  const pieces = [];
  for (const cut of cutouts(before, after, frame, half)) pieces.push(await cutPiece(sharp, cut, frame, half));
  return stitch(sharp, frame, pieces);
}

const PROBE_SIZE = { width: 240, height: 160, fit: "fill" };
const BACKDROP_REACH = 12;
const CHANGE_REACH = 28;
const VISIBLE_SHARE = 0.06;

function* pixelOffsets(length) {
  for (let at = 0; at < length; at += 3) yield at;
}

export async function visiblyChanged(before, after) {
  const { default: sharp } = await import("sharp");
  const rawOf = (png) => sharp(png).resize({ ...PROBE_SIZE }).removeAlpha().raw().toBuffer();
  const [older, newer] = await Promise.all([rawOf(before), rawOf(after)]);
  const apart = (one, i, two, j, reach) =>
    [0, 1, 2].some((channel) => Math.abs(one[i + channel] - two[j + channel]) > reach);
  const tally = { shown: 0, moved: 0 };
  for (const at of pixelOffsets(newer.length)) {
    if (!apart(newer, at, newer, 0, BACKDROP_REACH) && !apart(older, at, newer, 0, BACKDROP_REACH)) continue;
    tally.shown += 1;
    if (apart(older, at, newer, at, CHANGE_REACH)) tally.moved += 1;
  }
  return tally.shown > 0 && tally.moved / tally.shown >= VISIBLE_SHARE;
}

// Чистое разбиение признаков на серии: подряд идущие матовые сливаются, остальные идут по одной.
const seriesOf = (flags) =>
  flags.reduce((series, flag, index) => {
    const last = series.at(-1);
    if (flag && last?.matte) last.to = index;
    else series.push({ from: index, to: index, matte: flag });
    return series;
  }, []);

async function matteParts(sharp, parts, slice, height) {
  const { isOnMatte, unbake } = await import("./cover-unbake.js");
  const { workshopMatteRgba } = await import("@modovik/gfx/workshop-matte");
  // Одно общее поле на серию, затем сами полосы серии без своего фона.
  const coverSeries = async (series) => {
    const span = series.at(-1).left + slice - series[0].left;
    const rgba = workshopMatteRgba(span, height);
    const field = await sharp(Buffer.from(rgba.buffer), { raw: { width: span, height, channels: 4 } }).png().toBuffer();
    const layers = [{ input: field, left: series[0].left, top: 0 }];
    for (const part of series) layers.push({ input: (await unbake(part.input)).png, left: part.left, top: 0 });
    return layers;
  };
  const flags = await Promise.all(parts.map((part) => isOnMatte(part.input)));
  const runs = seriesOf(flags).map(({ from, to, matte }) => ({ matte, series: parts.slice(from, to + 1) }));
  const rebuilt = [];
  for (const { matte, series } of runs) rebuilt.push(...(matte ? await coverSeries(series) : series));
  parts.splice(0, parts.length, ...rebuilt);
}

// Одна полоса, подогнанная под ширину среза.
async function fitStrip(sharp, strip, index, slice, height) {
  const fitted = sharp(strip).resize(slice, height, { fit: "cover", position: "centre" });
  return { input: await fitted.toBuffer(), left: index * (slice + SEAM), top: 0 };
}

export async function stripShots(strips, width, { seamless = false } = {}) {
  const [first] = strips;
  const { default: sharp } = await import("sharp");
  const { height } = await sharp(first).metadata();
  const slice = Math.floor((width - SEAM * (strips.length - 1)) / strips.length);
  if (!(slice > 0)) return first;
  const parts = [];
  for (const [index, strip] of strips.entries()) parts.push(await fitStrip(sharp, strip, index, slice, height));
  if (seamless) await matteParts(sharp, parts, slice, height);
  const composed = await blankCanvas(sharp, width, height).composite(parts).png().toBuffer();
  return new Uint8Array(composed);
}

// ---------------------------------------------------------------- растительность полосами

const probeHead = (scene, width, frame) => ({ scene, probe: false, width, frame });

// Один кандидат полосы: что снимать у мода и (если есть) «как в игре», как склеить и как снять итог.
class StripRun {
  constructor(camera, source, modFiles, needs) {
    Object.assign(this, { camera, source, modFiles, needs });
    this.tries = 0;
  }

  modSheets(textures) {
    return sheetsFor(textures, this.modFiles, this.source);
  }

  async stockSheets(textures) {
    const request = await sheetRequest(textures, [], this.source);
    return sheetsThread("sceneSheetsOf", request).catch(() => null);
  }

  stockBytes(at) {
    const { source } = this;
    /* Архива штатной модели в папке игры нет — отказ с его именем (сцена без игровой модели — дыра), а не «модели нет». */
    return readFirstPlace(source.root, [at], gameBytesReader(source), "штатных моделей");
  }

  shortage(label, answer) {
    debug(label, "нет листов:", answer.missing.slice(0, 6).join(", "));
    return null;
  }

  broken(label) {
    debug(label, "сцена модели не собралась");
    return null;
  }

  async sceneLane(scene) {
    const need = this.needs.get(scene);
    const mod = await this.modSheets(need);
    if (mod.missing.length) return this.shortage(scene, mod);
    this.tries += 1;
    const stock = await this.stockSheets(need);
    const head = probeHead(scene);
    const land = scene === "terrain";
    return {
      label: scene,
      mine: { head, sheets: mod.sheets },
      theirs: stock && !stock.missing.length ? { head, sheets: stock.sheets } : null,
      join: (against, shot) => splitShots(against, shot),
      final: async (width, shot) => {
        const landing = probeHead(scene, land ? undefined : width, land ? "land" : undefined);
        return (await this.camera.frame(landing, null, mod.sheets)) ?? (land ? shot : null);
      },
    };
  }

  async modelLane({ model, frame: kind }) {
    const bytes = await this.stockBytes(model.at);
    const scene = bytes ? placeScene.stockModelScene({ bytes, at: model.at }) : null;
    if (!scene) return this.broken(model.name);
    const mod = await this.modSheets(scene.textures);
    if (mod.missing.length) return this.shortage(model.name, mod);
    if (!mod.fromMod) return null;
    this.tries += 1;
    const stock = await this.stockSheets(scene.textures);
    const frame = kind || "tree";
    const mine = { head: probeHead("mod", undefined, frame), bin: scene.bytes, sheets: mod.sheets };
    const theirs = stock && !stock.missing.length ? { ...mine, sheets: stock.sheets } : null;
    return this.treeLane(model.name, frame, mine, theirs);
  }

  async ownLane(candidate) {
    const { model, own: bytes, removal } = candidate;
    const stockBytes = await this.stockBytes(model.at);
    const ownScene = placeScene.stockModelScene({ bytes, at: model.at });
    if (!ownScene) return this.broken(model.name);
    const stockScene = removal && stockBytes ? placeScene.stockModelScene({ bytes: stockBytes, at: model.at }) : null;
    if (removal && !stockScene) return null;
    const mod = await this.modSheets(ownScene.textures);
    if (mod.missing.length) return this.shortage(model.name, mod);
    this.tries += 1;
    const frame = candidate.frame || "tree";
    const head = probeHead("mod", undefined, frame);
    const mine = { head, bin: ownScene.bytes, sheets: mod.sheets };
    if (!removal) return this.treeLane(model.name, frame, mine, null);
    const stock = await this.stockSheets(stockScene.textures);
    const theirs = stock && !stock.missing.length ? { head, bin: stockScene.bytes, sheets: stock.sheets } : null;
    return this.treeLane(model.name, frame, mine, theirs);
  }

  // Дерево: слева игра, справа мод, каждое занимает половину ширины кадра.
  treeLane(label, frame, mine, theirs) {
    const side = (src, width) => this.camera.frame(probeHead("mod", width, frame), src.bin, src.sheets);
    return {
      label,
      mine,
      theirs,
      join: async (against, shot) => {
        const ruler = await rulerOf(shot);
        const pair = [];
        for (const src of [theirs, mine]) pair.push(await side(src, ruler.lane(2)));
        return pair.every(Boolean) ? stripShots(pair, ruler.width) : shot;
      },
      final: (width) => side(mine, width),
    };
  }

  skip(label, why) {
    debug(label, why);
    return null;
  }

  async settle(lane) {
    const { label, mine, theirs } = lane;
    const shot = await this.camera.frame(mine.head, mine.bin, mine.sheets);
    if (!shot) return this.skip(label, "кадра нет");
    const against = theirs ? await this.camera.frame(theirs.head, theirs.bin, theirs.sheets) : null;
    if (against && !(await visiblyChanged(against, shot))) return this.skip(label, "мод на кадре не виден");
    debug(label, "кадр взят");
    const frame = against ? await lane.join(against, shot) : shot;
    // Полос в кадре: игра | мод — две, если склейка удалась; иначе один кадр мода.
    return { frame, lanes: against && frame !== shot ? 2 : 1, final: (width) => lane.final(width, shot) };
  }

  // Какой дорожкой снимать кандидата: сцена, своя модель или модель игры.
  laneFor(candidate) {
    if (candidate.scene) return this.sceneLane(candidate.scene);
    return candidate.own ? this.ownLane(candidate) : this.modelLane(candidate);
  }

  async pick(group) {
    this.tries = 0;
    for (const candidate of group.candidates) {
      if (this.tries >= STRIP_TRIES) break;
      const lane = await this.laneFor(candidate);
      const pair = lane && (await this.settle(lane));
      if (pair) return pair;
    }
    return null;
  }

  async collect(groups) {
    const pairs = [];
    for (const group of groups) pairs.push(await this.pick(group));
    return pairs.filter(Boolean);
  }
}

// Ширина кадра и её деление на равные полосы со швом.
async function rulerOf(png) {
  const { default: sharp } = await import("sharp");
  const { width } = await sharp(png).metadata();
  return { width, lane: (count) => Math.floor((width - SEAM * (count - 1)) / count) };
}

async function joinStrips(pairs, onGallery) {
  if (pairs.length === 1) return { png: pairs[0].frame, lanes: pairs[0].lanes };
  const ruler = await rulerOf(pairs[0].frame);
  const lane = ruler.lane(pairs.length);
  const finals = [];
  for (const pair of pairs) finals.push(await pair.final(lane));
  if (!finals.every(Boolean)) return { png: pairs[0].frame, lanes: pairs[0].lanes };
  if (typeof onGallery === "function") await onGallery(pairs.map((pair) => pair.frame));
  return { png: await stripShots(finals, ruler.width), lanes: finals.length };
}

// Запасной путь: полосы из своих моделей мода.
async function collectOwn(run, files, trees) {
  const own = await ownModelGroups(files, trees);
  debug("своих моделей:", JSON.stringify(own.map((entry) => [entry.group, entry.candidates.map((c) => c.model.name)])));
  if (own.length) run.names = (await sceneModFiles(run.modFiles, { keepAll: true })).names;
  return run.collect(own);
}

async function stripCover({ run, matched, trees, models, modNames, files, onGallery }) {
  const stock = await run.collect(stripGroups(matched, speciesModels(trees, modNames, models)));
  const pairs = stock.length ? stock : await collectOwn(run, files, trees);
  /* Кадр полос: ворота судят середину каждой полосы (`cover-gate.js: STRIPS_MODE`), а не середину всего кадра со швом посередине. */
  const joined = pairs.length ? await joinStrips(pairs, onGallery) : null;
  return joined ? { ...joined, layout: "strips" } : null;
}

// ---------------------------------------------------------------- сцены мастерской, ангар, арена

const STOP = Symbol("stop");

// Конвейер именованных шагов над общим контекстом: шаг, вернувший STOP, обрывает работу.
async function pipe(context, steps) {
  for (const step of steps) if ((await step(context)) === STOP) break;
  return context.out ?? null;
}

// Пробы сцен по порядку: сохраняются только те, где окно назвало листы.
async function probeScenes(camera, scenes) {
  const probes = [];
  for (const scene of scenes) {
    const shot = await camera.probe(scene);
    if (shot?.need?.length) probes.push({ scene, need: shot.need });
  }
  return probes;
}

// Имена листов, которые просим у потока: сперва листы проб, затем листья описи.
function wantedNames(probes, trees) {
  const fromProbes = probes.flatMap(({ need }) => need.map(lowered));
  const fromTrees = trees.flatMap((tree) => tree.leaves || []).map((leaf) => String(leaf).toLowerCase());
  return [...fromProbes, ...fromTrees];
}

async function plainScene(run, { scene, need }) {
  const mod = await run.modSheets(need);
  if (mod.missing.length) return run.shortage(scene, mod);
  const stock = await run.stockSheets(need);
  const intact = stock && !stock.missing.length;
  const head = probeHead(scene);
  const modShot = await run.camera.frame(head, null, mod.sheets);
  if (!modShot || !(SPLIT_SCENES.has(scene) && intact)) return modShot;
  const gameShot = await run.camera.frame(head, null, stock.sheets);
  return gameShot ? splitShots(gameShot, modShot) : modShot;
}

async function sceneCover(job) {
  const { kind, files, name, render, sheets, onGallery } = job;
  const source = sheets || sheetSourceFromEnv();
  if (!source) return null;
  const camera = makeCamera(render, name);
  const probes = await probeScenes(camera, SCENE_COVERS[kind]);
  const stripped = STRIP_SCENES.has(kind);
  const inventory = stripped ? (await import("@modovik/climb-contract/recolor/inventory/vegetation")).default : null;
  const trees = inventory?.trees || [];
  const wanted = new Set(wantedNames(probes, trees));
  if (!wanted.size) return null;
  /* Порциями, и дальше только файлы с нужными листами (у полос растительности — все): «Дороги» NICK REDUX V4 одним сообщением роняли печь (`SCENE_PORTION_BYTES`). */
  const { files: modFiles, names: modNames } = await sceneModFiles(named(files, SCENE_COVER_FILES), { wanted: [...wanted], keepAll: stripped });
  refuseHeavyScene(modFiles);
  const scored = probes.map(({ scene, need }) => ({ scene, hits: sceneMatches(need, modNames), need }));
  const matched = scored.filter((probe) => probe.hits).sort((a, b) => b.hits - a.hits);
  const needs = new Map(probes.map(({ scene, need }) => [scene, need]));
  const run = new StripRun(camera, source, modFiles, needs);
  if (stripped) {
    return stripCover({ run, matched, trees, models: inventory?.models || [], modNames, files, onGallery });
  }
  return matched.length ? plainScene(run, matched[0]) : null;
}

// Словарь имён игры: sheetAt(txd) или null, если любой шаг цепочки отказал.
const gameNames = (source) =>
  import("@modovik/rpf7/node")
    .then(({ keysFromDirectory }) => keysFromDirectory(source.keys))
    .then(async (keys) => {
      const { openGameNames } = await import("./project-interiors/game-names.js");
      const cacheFile = path.join(os.tmpdir(), "astral-cover-game-names.json");
      return openGameNames(source.root, { keys, cacheFile });
    })
    .then(async (names) => {
      const { joaatName } = await import("./place-isolation.js");
      return (txd) => names.sheetAt(joaatName(txd));
    })
    .catch(() => null);

// Запрос листов игры без файлов мода: { textures, files: [], root, keysDirectory, size: 512 }.
const gameSheetRequest = (textures, source) => ({
  textures,
  files: [],
  root: source.root,
  keysDirectory: source.keys,
  size: 512,
});

// Вещи игры в ангаре: подсказка листов, опись места, словарь имён, вещи.
async function hangarGear(source, hangar) {
  const hint = await hangarHint();
  const plan = await isolation.readPlaceIsolation("hangar");
  const sheetAt = await gameNames(source);
  const read = gameBytesReader(source);
  const { centre, boxes } = hangar;
  const props = { plan, centre, box: boxes.interior, read, readMap: interiorsMeta.readMapData, sheetAt };
  const extras = await hangarProps.hangarStockProps(props).catch(() => []);
  return { stock: { read, hint, fallback: modelSceneApi.FILL_GAME }, extras };
}

async function gameLeaves(source, textures) {
  const answer = await sheetsThread("sceneSheetsOf", gameSheetRequest(textures, source));
  return (answer?.sheets || []).filter((sheet) => sheet?.bytes?.length);
}

const HANGAR_STEPS = [
  (c) => (typeof c.render === "function" ? undefined : STOP),
  async (c) => {
    c.inventory = (await import("@modovik/climb-contract/recolor/hangar")).HANGAR_INVENTORY;
    c.places = c.inventory.hangar?.placements || [];
    return placeScene.placedModModels(c.places, c.files).length ? undefined : STOP;
  },
  async (c) => {
    c.models = await pickOwn(/\.ydr$/i, c.files);
    c.source = c.sheets || sheetSourceFromEnv();
    c.hangar = c.inventory.hangar;
    c.gear = c.source?.root ? await hangarGear(c.source, c.hangar) : { stock: null, extras: [] };
    c.scene = await placeScene.modPlaceScene({
      placements: [...c.places, ...c.gear.extras],
      files: c.models,
      centre: c.hangar.centre,
      stock: c.gear.stock,
    });
    return c.scene ? undefined : STOP;
  },
  async (c) => {
    const withGame = c.source?.root && c.scene.game?.length;
    const sheetList = withGame ? [...c.scene.sheets, ...(await gameLeaves(c.source, c.scene.game))] : c.scene.sheets;
    const packed = [
      jsonFile("scene.json", { scene: "mod", frame: "hangar-inside" }),
      { name: "scene.bin", bytes: c.scene.bytes },
      ...sheetFiles(sheetList),
    ];
    c.out = frameOf(await makeCamera(c.render, c.name).shoot("scene", packed));
  },
];

const hangarCover = (job) => pipe({ ...job }, HANGAR_STEPS);

// Файлы запроса арены: arena.json, модели зала, листы зала, затем листы сцены (Map: повтор ключа — последние байты).
function arenaFiles(arena, hall, near, far) {
  const bins = [["hall.bin", hall?.inside], ["hall-outside.bin", hall?.outside]];
  const hallSheets = [...(hall?.inside?.sheets || []), ...(hall?.outside?.sheets || [])];
  const farSheets = !far.missing.length || hall?.outside ? far.sheets : [];
  const mapped = new Map([...near.sheets, ...farSheets].map((sheet) => [sheet.key, sheet.bytes]));
  return [
    jsonFile("arena.json", arena),
    ...bins.filter(([, piece]) => piece).map(([file, piece]) => ({ name: file, bytes: piece.bytes })),
    ...sheetFiles(hallSheets),
    ...Array.from(mapped, ([key, bytes]) => ({ name: key, bytes })),
  ];
}

// Сцены мастерской по серверам: изнутри — только читаемые, снаружи — по умолчанию пусто.
async function readArenaScenes() {
  const inside = {};
  const outside = {};
  for (const server of ARENA_SERVERS) {
    const near = await workshopScene(`arenas/${server}-inside.bin`);
    if (near) inside[server] = near.textures || [];
    outside[server] = (await workshopScene(`arenas/${server}-outside.bin`))?.textures || [];
  }
  return { inside, outside };
}

/* Арена редукса снимается только изнутри (владелец 12.11.2026: «превью снимать только изнутри: как арена выглядит внутри, со „звёздочкой“ и всем
   визуалом»): обложка кадров снаружи не несёт никогда. Штатная сцена «снаружи» (`ARENA_COVER_OUTSIDE`) выключена; а своя сборка фасада из файлов мода (`sp1_10_*`, HALLOWEN 240,
   13.11.2026: «автор менял фасад») идёт в галерею 2–3 кадрами, если у мода есть непустые модели фасада (`arena-hall-cover.js: hasOwnFacade`). */
export const ARENA_COVER_OUTSIDE = false;

/* Метка строки журнала печи «зал не нашёл архив игры»: за ней — имена архивов через запятую, затем « · » и часть. */
export const GAME_ARCHIVE_LOST_MARK = "[game-archive-lost]";

/* Причина отказа зала одной строкой журнала: без переводов строк, не длиннее 300 знаков. */
const hallReasonText = (error) => String(error?.message || error || "причина не названа").replace(/\s+/g, " ").trim().slice(0, 300);
const HALL_REASONS_KEPT = 6;
const numberOrNull = (value) => (Number.isFinite(value) ? value : null);
const lengthOrNull = (value) => (Array.isArray(value) ? value.length : null);

/* Чем снимается обложка зала (`shooter-service.js: filmArena`): зала нет — штатная сцена мастерской; иначе поза планировщика (`views.cover` главнее), запасная поза холла
   `ARENA_LOBBY_COVER`, пул поз (окно выбирает по картинке) или развороты окна, когда поз нет вовсе. */
function hallCoverSource(hall) {
  if (!hall?.inside) return "stock";
  if (hall.views?.cover) return "plan";
  if (hall.cover) return "lobby";
  return hall.views?.coverPool?.length ? "pool" : "window";
}

/* Отчёт планировщика поз коротко: у стадиона — сколько мест, поз и сколько из них годных (`arena-stadium-views.js`, строка `candidates`), у обоих — сколько поз взято. */
function hallPlanNote(report) {
  if (!Array.isArray(report)) return null;
  const tried = report.find((row) => row?.id === "candidates");
  const picked = report.reduce((sum, row) => sum + (Number(row?.picked) || 0), 0);
  return { ...(tried ? { places: numberOrNull(tried.places), poses: numberOrNull(tried.poses), usable: numberOrNull(tried.usable) } : {}), picked };
}

/**
 * Состояние зала арены для журнала печи и записи отказа ворот (`covers.jsonl`, поле `hall`; дефект 62, 03.12.2026: ворота отказывали кадру «сцена пуста», а собрался ли зал, печь не писала).
 * `built` — собрана ли сцена «внутри», `placements` — откуда расстановка (`game`, `overlay`; у зала из папки её даёт `ytyp`), `manifest` — деталей, размещений и пустышек в манифесте,
 * `stats` — что встало в сцену (`pieces`) и чего не нашлось (`missing`), `plan` — отчёт планировщика (`usable` — годных поз), `cover` — чем снята обложка (`hallCoverSource`),
 * `reasons` — первые причины отказов зала (все — в журнале печи). Экспозицию кадра и позу, которую окно выбрало из пула, окно в ответе не отдаёт — их здесь нет.
 */
export function arenaHallState({ server, hall = null, manifest = null, reasons = [], missingArchives = [] } = {}) {
  const stats = hall?.inside?.stats || null;
  return {
    server,
    built: Boolean(hall?.inside),
    ...(missingArchives.length ? { missingArchives: [...missingArchives] } : {}),
    facade: Boolean(hall?.outside),
    placements: manifest?.overlay?.placements ?? null,
    ...(manifest?.ytyp ? { ytyp: String(manifest.ytyp) } : {}),
    manifest: manifest
      ? { pieces: lengthOrNull(manifest.pieces), placements: lengthOrNull(manifest.placements), stubs: numberOrNull(manifest.stubs), stubPlacements: numberOrNull(manifest.stubPlacements) }
      : null,
    stats: stats
      ? {
          pieces: numberOrNull(stats.pieces),
          missing: numberOrNull(stats.missing),
          meshes: numberOrNull(stats.meshes),
          decalOnly: numberOrNull(stats.decalOnly),
          untextured: numberOrNull(stats.untextured),
          ownMissing: lengthOrNull(stats.ownMissing),
          skippedMaterials: numberOrNull(stats.skipped?.materials),
          skippedPieces: numberOrNull(stats.skipped?.pieces),
          /* Какие листы не нашлись и какие сетки без листа (TEIKO V2, 14.12.2026: «19 без текстур» без имён — причину не найти). */
          ...(stats.skipped?.names?.length ? { skippedNames: stats.skipped.names.slice(0, 40) } : {}),
          ...(stats.untexturedNames?.length ? { untexturedNames: stats.untexturedNames.slice(0, 40) } : {}),
        }
      : null,
    plan: hallPlanNote(hall?.report),
    cover: hallCoverSource(hall),
    coverPool: hall?.views?.coverPool?.length ?? 0,
    frames: hall?.views?.frames?.length ?? 0,
    errors: reasons.length,
    reasons: reasons.slice(0, HALL_REASONS_KEPT),
  };
}

/**
 * Зал арены для кадра обложки вместе с журналом: каждая причина отказа зала (`deps.onError` у `arenaHallCover`) пишется в журнал печи строкой «арена: <причина>», следом — состояние зала
 * одной строкой (`arenaHallState`). Раньше зал звали без `deps`, и причины не доходили никуда. Съёмку это не меняет: `deps` только слушают.
 * `hallCover` — подмена сборщика зала (тесты), `request` — запрос сборщику, `label` — слова перед причиной («арена:», у второго зала — «арена <сервер> второй зал:»).
 * Ответ — `{ hall, state }`.
 */
export async function arenaHallForCover({ name = "", hallCover = null, request, label = "арена:" }) {
  const reasons = [];
  const missing = new Set();
  let manifest = null;
  const deps = {
    onError: (error) => {
      const text = hallReasonText(error);
      reasons.push(text);
      /* Поставщик назвал архив игры, которого нет в папке (`arena-hall-model.js: missingArchives`): имя — из данных. */
      for (const archive of Array.isArray(error?.hallMissing) ? error.hallMissing : []) missing.add(String(archive));
      debug(name, label, text);
    },
    onManifest: (read, where) => {
      if (where?.inside) manifest = read;
    },
  };
  const hall = await (hallCover || hallModule.arenaHallCover)({ ...request, deps });
  const state = arenaHallState({ server: request.server, hall, manifest, reasons, missingArchives: [...missing] });
  /* Строка для станции — всегда, без `ASTRAL_COVER_DEBUG`: она сверяет журнал печи (`station-clean-game.mjs: gameArchiveLostFailures`) и останавливает заход, даже если архив в списке «только опрос»
     (опрос оглавления прощает отсутствие пака, чтение записи — нет). Формат — `GAME_ARCHIVE_LOST_MARK`. */
  if (missing.size) console.error(`${GAME_ARCHIVE_LOST_MARK} ${[...missing].join(", ")} · ${name || request.server}`);
  if (!state.built) debug(name, label, "зал не собран, кадр арены не снимается (кроме арены из одних листов); причин названо:", reasons.length);
  debug(name, label, "состояние зала", JSON.stringify(state));
  return { hall, state };
}

/**
 * Отказ арены словами, если зал не нашёл архив игры (`нет архива игры x64m.rpf`): кадр без архива — не «как получилось», а пустая или штатная сцена, которую ворота либо пропустят, либо
 * отклонят как «сцена пуста» (дефект 62, 03.12.2026: фасад арены лежит в `x64m.rpf`, которого не было в урезанной копии игры). Имена — из данных (`hallState.missingArchives`); `null` — архивы на месте.
 */
export function hallMissingArchiveWhy(hallState) {
  const names = Array.isArray(hallState?.missingArchives) ? hallState.missingArchives : [];
  if (!names.length) return null;
  return `${names.length === 1 ? "нет архива игры" : "нет архивов игры"} ${names.join(", ")}`;
}

/* Файлы мода, из которых собирается зал (`arena-hall-cover.js: OVERLAY_FILE`): без них зал не пытались собрать вовсе. */
const HALL_MODEL_FILE = /\.(ydr|yft|ytd|ytyp)$/i;
const HALL_WHY_CAP = 140;

/**
 * Отказ арены словами, если зал не собран (дефект 62, 03.12.2026: зал не собирался из-за ключей, а печь молча снимала штатный холл игры, ворота его пропускали и в журнал шло «rendered»):
 * «зал арены не собран: <первая причина>» либо «причин не названо». Штатный холл обложкой арены мода — никогда (решение лида 1). `null` — зал собран, либо зал и не пытались собирать:
 * в файлах мода нет моделей и листов зала, причин нет, зала нет (арена из одних листов — кадр штатной сцены мастерской с листами мода и есть её честный вид).
 */
export function arenaHallUnbuiltWhy(hallState, { hall = null, files = [] } = {}) {
  if (!hallState || hallState.built) return null;
  const reasons = Array.isArray(hallState.reasons) ? hallState.reasons : [];
  const tried = hall !== null || reasons.length > 0 || files.some((file) => HALL_MODEL_FILE.test(String(file?.name || "")) && file?.bytes?.length);
  if (!tried) return null;
  const first = String(reasons[0] || "").replace(/^Зал «[^»]*» не собран:\s*/u, "").trim().slice(0, HALL_WHY_CAP);
  return `зал арены не собран: ${first || "причин не названо"}`;
}

async function arenaCover(job, chosen) {
  const { name, render, sheets, hallCover, onGallery } = job;
  const say = (...parts) => {
    debug(name, ...parts);
    return null;
  };
  if (typeof render !== "function") return null;
  const source = sheets || sheetSourceFromEnv();
  if (!source) return null;
  const { inside, outside } = await readArenaScenes();
  const lists = [inside, outside].flatMap((table) => ARENA_SERVERS.map((server) => table[server]));
  const wanted = new Set(lists.flatMap((list) => (list || []).map(lowered)));
  if (!wanted.size) return say("арена: у сцен мастерской нет листов");
  const modFiles = await softFiles(chosen);
  const modNames = new Set(await sheetsThread("modNamesOf", { files: modFiles, wanted: [...wanted] }));
  const fingerprintNames = chosen.map((entry) => String(entry?.name || "").toLowerCase());
  const picked = pickArena(inside, modNames, fingerprintNames);
  if (!picked) return say("арена: ни одна арена мастерской не подошла (листов мода:", modNames.size, ")");
  const { server, textures } = picked;
  const near = await sheetsFor(textures, modFiles, source);
  if (near.missing.length) {
    return say("арена", server, "нет листов игры:", near.missing.length, near.missing.slice(0, 4).join(", "));
  }
  const farList = ARENA_COVER_OUTSIDE ? outside[server] : [];
  const far = farList.length ? await sheetsFor(farList, modFiles, source) : { sheets: [], missing: ["нет сцены"] };
  const lacking = far.missing.length > 0;
  const hidden = await sheetsThread("blankModelsOf", { files: arenaBlank.blankCandidates(modFiles) });
  const facade = hallModule.hasOwnFacade(modFiles, hidden);
  const { hall, state: hallState } = await arenaHallForCover({
    name,
    hallCover,
    request: { files: modFiles, server, source, hidden, venues: hallModule.ARENA_COVER_VENUE, parts: facade ? ["inside", "outside"] : ["inside"] },
  });
  /* Архива игры нет — кадр не снимается, причина словами идёт в запись части вместе с состоянием зала (`cover-stage.js: reportNoFrame`). */
  const archiveWhy = hallMissingArchiveWhy(hallState);
  if (archiveWhy) {
    say("арена", server, "отказ:", archiveWhy);
    return { png: null, why: archiveWhy, hallState };
  }
  /* Зал не собран (ключи, ошибка чтения модели) — тоже отказ, а не штатная сцена: иначе обложкой арены мода уходит штатный холл игры. */
  const unbuiltWhy = arenaHallUnbuiltWhy(hallState, { hall, files: modFiles });
  if (unbuiltWhy) {
    say("арена", server, "отказ:", unbuiltWhy);
    return { png: null, why: unbuiltWhy, hallState };
  }
  if (hall && !ARENA_COVER_OUTSIDE && !facade) hall.outside = null;
  if (hall?.report) debug(name, "арена: ракурсы зала", JSON.stringify(hall.report));
  const arena = Object.assign(
    { server, outside: ARENA_COVER_OUTSIDE && !lacking, hidden, hall: Boolean(hall?.inside), hallOutside: Boolean(hall?.outside) },
    hall?.star ? { star: hall.star } : null,
    hall?.cover ? { cover: hall.cover } : null,
    hall?.views,
  );
  const shot = await makeCamera(render, name).shoot("arenas", arenaFiles(arena, hall, near, far));
  const frame = frameOf(shot);
  if (!frame) return say("арена", server, "окно не вернуло кадр");
  const second = otherArenaServer(fingerprintNames, server);
  const extra = second && typeof onGallery === "function" ? await secondArenaFrame({ second, first: server, inside, modFiles, source, name, render, hallCover }) : null;
  if (extra) {
    /* Арена двух серверов: кадры первого — с подписью его сервера, следом зал второго из его файлов автора. */
    const own = (shot.gallery || []).map((bytes) => (bytes instanceof Uint8Array ? { bytes, caption: ARENA_SERVER_CAPTION[server] } : bytes));
    await onGallery([...own, extra]);
  } else if (shot.gallery?.length && typeof onGallery === "function") await onGallery(shot.gallery);
  /* Состояние зала едет с кадром: откажут ворота — оно ляжет в запись `covers.jsonl` (`cover-stage.js: judgeFrame`). Без `detail` ответ — прежние байты кадра (`shapeAnswer`). */
  return { png: frame, hallState };
}

/* Зал второго сервера из файлов автора, которые не принадлежат первому: один кадр в галерею (`null` — снять нечем, в журнал причина). */
async function secondArenaFrame({ second, first, inside, modFiles, source, name, render, hallCover }) {
  const files = modFiles.filter((file) => fingerprints.arenaFileOwner(file.name) !== first);
  const textures = inside[second] || [];
  if (!textures.length) return debug(name, "арена", second, "второй зал: у сцены нет листов");
  const near = await sheetsFor(textures, files, source);
  if (near.missing.length) return debug(name, "арена", second, "второй зал: нет листов игры:", near.missing.length);
  const hidden = await sheetsThread("blankModelsOf", { files: arenaBlank.blankCandidates(files) });
  const { hall, state: hallState } = await arenaHallForCover({
    name,
    hallCover,
    request: { files, server: second, source, hidden, venues: hallModule.ARENA_COVER_VENUE, parts: ["inside"] },
    label: `арена ${second} второй зал:`,
  });
  /* Второй зал не собран — штатный холл в галерею не идёт, как и в обложку. */
  const unbuiltWhy = arenaHallUnbuiltWhy(hallState, { hall, files });
  if (unbuiltWhy) return debug(name, "арена", second, "второй зал:", unbuiltWhy);
  const arena = Object.assign({ server: second, outside: false, hidden, hall: Boolean(hall?.inside), hallOutside: false }, hall?.star ? { star: hall.star } : null, hall?.cover ? { cover: hall.cover } : null, hall?.views);
  const shot = await makeCamera(render, name).shoot("arenas", arenaFiles(arena, hall, near, { sheets: [], missing: ["нет сцены"] }));
  const png = frameOf(shot);
  if (!png) return debug(name, "арена", second, "второй зал: окно не вернуло кадр");
  return { bytes: png, name: `arena-${second}`, caption: ARENA_SERVER_CAPTION[second] };
}

// ---------------------------------------------------------------- зоны и маппинг

const prefixless = (text) => text.replace(/^[a-z0-9]+_/, "");

// Облик зоны: среднее по каждому из четырёх каналов первой ступени первого листа модели мода.
function zoneLook(bytes) {
  try {
    const sheet = yptLib.readDrawableTextures(bytes)[0];
    const step = sheet.spans[0];
    if (!step) return null;
    const slice = sheet.payload.subarray(step.offset, step.offset + step.bytes);
    const rgba = ddsLib.decodeTexture(sheet.format, slice, sheet.width, sheet.height);
    const count = Math.max(rgba.length / 4, 1);
    const mean = [0, 1, 2, 3].map((channel) => {
      let sum = 0;
      for (let at = 0; at < rgba.length; at += 4) sum += rgba[at + channel];
      return Math.round(sum / count);
    });
    const hex = mean.slice(0, 3).map((value) => value.toString(16).padStart(2, "0"));
    return { colour: `#${hex.join("")}`, alpha: mean[3] };
  } catch {
    return null;
  }
}

function traceOf(zone, look) {
  const [px, py] = zone.position;
  const { axes, spans } = zone.frame;
  const [a0, a1] = spans.along;
  const [c0, c1] = spans.across;
  const corners = [[a0, c0], [a1, c0], [a1, c1], [a0, c1]];
  const coordinate = (base, axis) => (along, across) => base + axes.along[axis] * along + axes.across[axis] * across;
  const [xAt, yAt] = [coordinate(px, 0), coordinate(py, 1)];
  const points = corners.map(([along, across]) => [xAt(along, across), yAt(along, across)]);
  return { points, colour: look.colour, alpha: look.alpha, kind: zone.kind };
}

// Зоны без следов от соседа: облик берётся по первому загруженному файлу с тем же именем.
function zoneTraces(present, loaded) {
  const lookOf = ({ file }) => {
    const wanted = String(file?.name || "").toLowerCase();
    const model = loaded.find((entry) => String(entry.name || "").toLowerCase() === wanted);
    return model ? zoneLook(model.bytes) : null;
  };
  const shared = present.reduce((found, entry) => found || lookOf(entry), null);
  return present
    .filter(({ zone }) => zone.position && zone.frame)
    .flatMap((entry) => {
      const look = lookOf(entry) ?? shared;
      return look ? [traceOf(entry.zone, look)] : [];
    });
}

/* Зона автора — от этой стороны следа, м: плакат или значок (ppp, dark_prince — след в метр-два) зоной не считается и снимается моделью. */
const OWN_ZONE_SIDE = 20;

const ZONE_STEPS = [
  async (c) => {
    const { ZONES_INVENTORY } = await import("@modovik/climb-contract/recolor/zones");
    const nameOf = (file) => String(file?.name || "").toLowerCase();
    const byName = new Map(c.zoneFiles.map((file) => [nameOf(file), file]));
    const byTail = c.kind === "zones" ? new Map(c.zoneFiles.map((file) => [prefixless(nameOf(file)), file])) : null;
    c.matches = new Map();
    c.present = ZONES_INVENTORY.zones.filter((zone) => {
      const wanted = String(zone.file ?? "").toLowerCase();
      const file = byName.get(wanted) ?? byTail?.get(prefixless(wanted));
      if (file) c.matches.set(zone, file);
      return Boolean(file);
    });
    if (c.kind !== "mapping" || c.present.length >= MIN_ZONES) return undefined;
    /* Своих зон автора (СЖАТЫЙ · Mapping 2, 3, 5: плоские оболочки `vzhzone`, `porta`, `bizvar` по 350 м, на карте стоят по две) в описи игры нет, но у них есть след на земле: кадр — те же следы на карте,
       а не камера над тонкими линиями контура (ворота отклоняли такой кадр: «почти пусто»). */
    const wide = (zone) => {
      const [xs, ys] = [0, 1].map((axis) => zone.points.map((point) => point[axis]));
      return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) >= OWN_ZONE_SIDE;
    };
    const own = zoneShapes.zoneFootprints(await collectBytes(c.zoneFiles)).filter(wide);
    return own.length ? undefined : STOP;
  },
  async (c) => {
    c.loaded = await collectBytes(c.zoneFiles);
    const footprints = zoneShapes.zoneFootprints(c.loaded);
    const entries = c.present.map((zone) => ({ zone, file: c.matches.get(zone) }));
    c.zones = footprints.length ? footprints : zoneTraces(entries, c.loaded);
  },
  async (c) => {
    /* Маппинг со схемой зон: прежде чем рисовать план сверху, снимается кадр с земли у главного объекта части (03.12.2026, выбор владельца). Схема — только отказ с причиной. */
    if (c.kind !== "mapping" || !c.zones.length) return undefined;
    const ground = await mainObjectShot(c);
    if (ground.shot) {
      c.out = ground.shot;
      return STOP;
    }
    c.groundRefusal = ground.why;
    /* Главный объект — оболочка зоны (СЖАТЫЙ · Mapping 2, 3, 4: `vzhzone`, `porta`, `bizvar`): кадр с земли у неё — серая коробка, но это та же лента зоны,
       что у части «Зоны», и её карты ставят оболочки в мир. Кадр — оболочка с её листом на своём месте в игре (`worldMarksRoute`), схема — только если и он не снят. */
    if (ground.shell) {
      const marked = await shellWorldShot(c, ground.shell);
      if (marked) {
        c.out = marked;
        return STOP;
      }
    }
    return undefined;
  },
  async (c) => {
    /* `whole` — часть «Зоны»: кадр — весь остров в рамке-карточке со врезками к мелким зонам; у маппинга с зонами — охват самих зон, как прежде. */
    const request = [jsonFile("zones.json", { zones: c.zones, ...(c.kind === "zones" ? { whole: true } : {}) })];
    if (c.zones.length) c.out = await consult(c.render, "zones", request, c.name);
    else if (c.kind === "zones") c.out = await zoneOutlines.zoneOutlinesPng(c.loaded);
    /* Схема вместо кадра главного объекта — причина едет с ответом (в запись печи и в список «доработать» станции), кадр прежний. */
    if (c.out && c.groundRefusal) c.out = { ...c.out, mainObject: { shot: "scheme", why: c.groundRefusal } };
  },
];

const zonesCover = (job) => pipe({ ...job }, ZONE_STEPS);

// Листы игры для «серых» моделей: имя листа -> { key, bytes }.
const gameFill = (sheets) => async (wantedNames) => {
  const answer = await sheetsThread(
    "sceneSheetsOf",
    gameSheetRequest(wantedNames.map((texture) => ({ game: modelSceneApi.FILL_GAME, texture })), sheets),
  );
  const filled = new Map();
  for (const sheet of answer?.sheets || []) {
    if (!sheet?.bytes?.length) continue;
    filled.set(sheet.key.slice(modelSceneApi.fillKey("").length), { key: sheet.key, bytes: sheet.bytes });
  }
  return filled;
};

const stemOfFile = (file) => String(file?.name || "").toLowerCase().replace(/\.[a-z0-9]+$/, "");

/*
 * Модели, что карты самой части ставят в мир (по хешу имени сущности `.ymap`): полотно автора поверх штатного здания (мегамолл: `opium_moll.ydr` — четыре стены-полотна
 * вокруг `sc1_22_mall_04bb`) ставит только эта карта, а здание остаётся штатным, и без неё рисунок автора в кадр не попадает. Карта, что не читается, ничего не ставит.
 */
export async function placedPlaces(files, models) {
  const byHash = new Map(models.map((file) => [isolation.joaatName(stemOfFile(file)), stemOfFile(file)]));
  const placed = new Map();
  for (const map of await softFiles(named(files, YMAP_FILE))) {
    try {
      for (const entity of mapEntities.readMapEntityPlaces(map.bytes)) {
        const stem = byHash.get(entity.archetype >>> 0);
        if (stem && !placed.has(stem)) placed.set(stem, { position: entity.position, rotation: entity.rotation, scale: entity.scale });
      }
    } catch {
      /* карта не читается — её модели не считаются поставленными */
    }
  }
  return placed;
}

/** Имена моделей, что карты части ставят в мир (без мест). */
export async function placedStems(files, models) {
  return new Set((await placedPlaces(files, models)).keys());
}

/*
 * Листы игры для здания и квартала — пока они собираются (30.11.2026). Прежде нить листов ждала весь список: сборка квартала мегамолла шла 0–8,4 с, листы — после, 8,4–15,7 с,
 * строго подряд. Теперь записи уходят в сеанс нити листов (`part-sheets.js: sheetsOpen/sheetsAdd/sheetsClose`) пачками по мере появления (`onTexture` сборки квартала), и нить
 * читает и жмёт листы одновременно со сборкой. Итог `finish` — ровно ответ `sceneSheetsOf` с итоговым списком: сеанс досчитывает хвост, а при расхождении считает заново.
 */
const SHEET_BATCH = 32;

export function sheetsAlongside(request, call = sheetsThread) {
  const opened = call("sheetsOpen", request).catch(() => null);
  let pending = [];
  let timer = null;
  let chain = Promise.resolve();
  const flush = () => {
    clearTimeout(timer);
    timer = null;
    if (!pending.length) return;
    const textures = pending;
    pending = [];
    /* Пачки — строго по очереди: сеанс сверяет, что пришедшее — начало итогового списка. */
    chain = chain.then(async () => {
      const session = await opened;
      if (session) await call("sheetsAdd", { id: session.id, textures }).catch(() => null);
    });
  };
  const settle = async () => {
    clearTimeout(timer);
    timer = null;
    pending = [];
    await chain;
    return opened;
  };
  return {
    onTexture(entry) {
      pending.push(entry);
      if (pending.length >= SHEET_BATCH) flush();
      else timer ??= setTimeout(flush, 0);
    },
    async finish(textures) {
      const session = await settle();
      const full = { ...request, textures };
      return session ? call("sheetsClose", { id: session.id, ...full }) : call("sceneSheetsOf", full);
    },
    async drop() {
      const session = await settle();
      if (session) await call("sheetsDrop", { id: session.id }).catch(() => null);
    },
  };
}

/* Оглавление игры для кадра со зданием из игры: собирается один раз и лежит рядом с оглавлением имён. */
const STOCK_INDEX_FILE = path.join(os.tmpdir(), "astral-cover-world-index.json");

/** Полка каталога, у которой кадр здания — без окружения (05.12.2026, слово владельца: обложки «Мегамолла» в одном стиле, как у ALLIANCE V3). */
export const ALONE_SHELVES = Object.freeze(new Set(["mega-mall"]));
export const aloneShelf = (c) => ALONE_SHELVES.has(String(c?.shelf || ""));

/*
 * Полотно автора без здания (ENEMY V2, мегамолл): карта части ставит модель-оболочку, а здание, на которое она надета, в файлах части не лежит. Если под полотном нет модели самой части,
 * здание берётся из файлов игры (`stock-building.js`: модель, на стене которой полотно висит) вместе с землёй вокруг; нет игры, нет здания или полотно не оболочка — `null`, и
 * кадр строится как прежде, из одного полотна.
 */
async function stockCover(c) {
  const source = c.sheets || sheetSourceFromEnv();
  if (!source?.root || !source?.keys) return null;
  const { facts } = c.planned;
  const places = await placedPlaces(c.files, c.models);
  const stemOf = (fact) => String(fact.name).toLowerCase().replace(/\.[a-z0-9]+$/, "");
  const big = (fact) => usableModel(fact) && Math.max(fact.max[0] - fact.min[0], fact.max[1] - fact.min[1]) > PROP_EXTENT;
  /* Первая крупная модель, что не полотно, а здание или деталь здания игры (kifinmall): если полотна не найдётся, кадр — мир игры вокруг неё (`placedWorldCover`). */
  let building = null;
  for (const [stem, entity] of places) {
    const fact = facts.find((one) => stemOf(one) === stem && big(one));
    /* Здание «уже в части» — только если накрывающую модель карты части сами ставят; замена штатного файла игры (её ставят карты игры) пропуска не даёт. */
    if (!fact || stockBuilding.ownBuildingCovers(fact, facts, places, big)) continue;
    const [file] = await softFiles(c.models.filter((one) => one.name === fact.name));
    if (!file) continue;
    /* Файлы автора поверх игры: модели читаются из части, листы автора перекрывают игру по имени (замена штатных файлов — как в игре у автора). */
    const own = await softFiles(named(c.files, /\.(ytd|ydr|yft|ydd)$/i));
    const alongside = sheetsAlongside({ files: own, root: source.root, keysDirectory: source.keys, size: stockBuilding.STOCK_SHEET_SIZE });
    let answer;
    try {
      answer = await stockBuilding.stockBuildingCover({ overlay: { name: fact.name, bytes: file.bytes, entity }, files: c.models, source, indexFile: STOCK_INDEX_FILE, overrides: own, log: (line) => debug(c.name, "здание из игры:", line), onTexture: alongside.onTexture, alone: aloneShelf(c) });
    } catch (error) {
      await alongside.drop();
      throw error;
    }
    if (!answer?.bytes) {
      await alongside.drop();
      debug(c.name, "здание из игры не собрано:", answer?.reason || "нет ответа");
      if (answer?.reason === stockBuilding.NOT_SHELL_REASON && !building) building = { fact, entity, file, source, places };
      continue;
    }
    const game = await alongside.finish(answer.textures);
    const sheets = [...answer.sheets, ...(game?.sheets || []).filter((sheet) => sheet?.bytes?.length)];
    debug(c.name, "здание из игры:", answer.building.name, "опора", answer.building.support.toFixed(2), "листов игры", game?.sheets?.length || 0, "из них у автора", game?.fromMod || 0, "нет листов", game?.missing?.length || 0, "моделей автора вместо штатных", answer.ownModels?.length || 0);
    return { plan: answer.plan, built: { bytes: answer.bytes, sheets, textured: Math.max(1, answer.report?.triangles || 1), bare: 0, filled: 0 } };
  }
  return building ? placedWorldCover(c, building) : null;
}

/*
 * Главное здание части стоит в мире (kifinmall: `sc1_22_mall_04bb` заменяет корпус торгового центра, карта части ставит его на штатное место): кадр — мир игры вокруг него,
 * модели части вместо штатных, камера с земли у главного фасада, как у мегамолла (`stock-building.js: placedBuildingCover`). Мир не собрался (нет игры, вокруг пусто) — `null`, и кадр
 * строится как прежде, из одних моделей части; причина — в журнал печи.
 */
async function placedWorldCover(c, { fact, entity, file, source, places }) {
  const { facts } = c.planned;
  const stemOf = (one) => String(one.name).toLowerCase().replace(/\.[a-z0-9]+$/, "");
  const others = [];
  for (const [stem, place] of places) {
    const other = facts.find((one) => stemOf(one) === stem);
    if (other && other !== fact) others.push({ name: other.name, entity: place });
  }
  const own = await softFiles(named(c.files, /\.(ytd|ydr|yft|ydd)$/i));
  const alongside = sheetsAlongside({ files: own, root: source.root, keysDirectory: source.keys, size: stockBuilding.STOCK_SHEET_SIZE });
  let answer;
  try {
    answer = await stockBuilding.placedBuildingCover({ main: { name: fact.name, bytes: file.bytes, entity }, others, files: c.models, source, indexFile: STOCK_INDEX_FILE, overrides: own, log: (line) => debug(c.name, "мир вокруг главного здания:", line), onTexture: alongside.onTexture, alone: aloneShelf(c) });
  } catch (error) {
    await alongside.drop();
    throw error;
  }
  if (!answer?.bytes) {
    await alongside.drop();
    debug(c.name, "мир вокруг главного здания не собран:", answer?.reason || "нет ответа");
    return null;
  }
  const game = await alongside.finish(answer.textures);
  const sheets = [...answer.sheets, ...(game?.sheets || []).filter((sheet) => sheet?.bytes?.length)];
  debug(c.name, "мир вокруг главного здания:", fact.name, "вместо штатных", answer.replaced.length, "по месту карты", answer.placed.length, "листов игры", game?.sheets?.length || 0, "из них у автора", game?.fromMod || 0, "нет листов", game?.missing?.length || 0);
  return { plan: answer.plan, built: { bytes: answer.bytes, sheets, textured: Math.max(1, answer.report?.triangles || 1), bare: 0, filled: 0 }, world: { name: fact.name, replaced: answer.replaced, placed: answer.placed } };
}

/*
 * Маппинг, закрытый оболочкой (казино внутри глухого короба, UZI PURPLE V2 REDUX): снаружи виден только короб, и кадр был серым параллелепипедом. Оболочка узнаётся по геометрии
 * поставленных картами моделей (`enclosed-interior-cover.js`); тогда обложка и галерея — кадры изнутри с текстурами автора, как у интерьеров редукса. `null` — оболочки нет, часть снимается
 * как прежде; `{ png: null, why }` — оболочка есть, а снять изнутри не вышло: серый короб вместо интерьера не показывается, обложки нет (`drawMapping`), карта места не подставляется.
 */
async function enclosedShot(c) {
  const source = c.sheets || sheetSourceFromEnv();
  const { enclosedCover } = await import("./enclosed-interior-cover.js");
  const shot = await enclosedCover({
    files: c.files,
    name: c.name,
    render: c.render,
    source,
    fill: source?.root ? gameFill(source) : null,
    onGallery: c.onGallery,
    onStaged: c.onStaged,
    deps: { debug },
  });
  if (!shot) return null;
  if (!shot.png) {
    debug(c.name, "закрытая оболочка, изнутри не снято:", shot.why);
    return shot;
  }
  /* Подпись интерьера стоит у обложки и у кадров изнутри; кадр-карта места, что `drawMapping` кладёт в галерею, — без неё. */
  return { ...shot, galleryCaption: "" };
}

/*
 * Зал для предпросмотра мест (WP5, P4): интерьер редукса или закрытая оболочка — тот же ход печи (`interiorRoute` и `enclosedShot`: комната или зал, листы, ракурсы), только вместо окна-съёмщика
 * стоит перехват: он забирает запрос окну (настройки `arena.json`, сцена `hall.bin`, листы) и отвечает пустым кадром. Сцену и позы собирает ровно та же печь, второй сборки нет.
 * `variant`: "interior" (комната по `.ytyp` автора или штатным типам) либо "enclosed" (зал внутри глухой оболочки). Ответ: `{ request, why }` — `request` пуст, если зал не вышел, `why` — причина словами.
 */
export async function buildHallPlace(job, variant = "interior") {
  let request = null;
  const render = async (asked) => {
    request = asked;
    return { png: new Uint8Array([137, 80, 78, 71]) };
  };
  const c = { ...job, render, onGallery: null, onStaged: null };
  const shot = variant === "enclosed" ? await enclosedShot(c) : await interiorRoute(c);
  return { request, why: shot && typeof shot === "object" ? String(shot.why || "") : "" };
}

/*
 * Объекты в небе (северное сияние, Barbie · Mapping (auroraa)): все размещения высоко над миром, коллизий нет, материал прозрачный или светящийся (`sky-objects-cover.js`) — кадр «с земли»:
 * модели на своих местах и в своём масштабе под ночным небом, первый взгляд — обложка, остальные — галерея. Не сошлось — часть снимается как раньше.
 */
async function skyScene(c) {
  const maps = await softFiles(named(c.files, YMAP_FILE));
  const models = await softFiles(named(c.files, /.ydr$/i));
  if (!maps.length || !models.length) return null;
  const found = await skyObjects.skyObjectsOf({ maps, models, collision: named(c.files, /.ybn$/i).length > 0 });
  if (!found) return null;
  const files = await softFiles(named(c.files, /.(ydr|ytd)$/i));
  const fill = c.sheets?.root ? gameFill(c.sheets) : null;
  const built = await modelSceneApi.modelsScene({ files, plan: found.plan, fill });
  if (!built) return null;
  debug(c.name, "объекты в небе:", found.count, "размещений, центр", found.centre.map(Math.round).join(","));
  const [lead, ...more] = found.views;
  return { kind: "sky", head: { scene: "mod", frame: "sky", view: lead, views: [lead, ...more] }, built };
}

/* Сцена ARS1 и листы одним набором файлов: заголовок кадра, сцена, листы. */
const scenePack = ({ head, built }) => [jsonFile("scene.json", head), { name: "scene.bin", bytes: built.bytes }, ...sheetFiles(built.sheets)];

/* Кадр объектов в небе: первый взгляд — обложка, остальные — галерея. Не снялось — `null`, и часть снимается как раньше. */
async function skyShot(c, place) {
  const out = await consult(c.render, "scene", scenePack(place), c.name);
  if (!out?.png?.length) return null;
  c.onStaged?.("models");
  if (out.gallery?.length && typeof c.onGallery === "function") await c.onGallery(out.gallery);
  return { ...out, layout: "sky" };
}

/** Кадр моделей: здание с найденным фасадом (`views`) либо общий вид площадки объёмов-подсказок (`ghost`); `place.head` — как его снимает печь. */
async function modelsShot(c, place) {
  const { built } = place;
  c.out = await consult(c.render, "scene", scenePack(place), c.name);
  if (c.out?.png?.length) {
    if (c.out.eyeNote) debug(c.name, "кадр обложки:", c.out.eyeNote);
    c.onStaged?.(built.bare >= BARE_SHARE * (built.bare + built.textured + built.filled) ? "models-bare" : "models");
    if (c.out.gallery?.length && typeof c.onGallery === "function") await c.onGallery(c.out.gallery);
  }
  return c.out;
}

/*
 * Маппинг без карт: модели мода на нейтральной сцене. Шаги «до окна» — `buildModelPlace` (их же зовёт предпросмотр мест, `place-preview-models.js`); место, где печь снимает кадр, — шов `hooks`:
 * `show(place, c)` — `place.kind` `sky` | `models`, `place.head` и `place.built` (сцена ARS1 и листы), ответ вида `consult` либо `null` (не снято, идти дальше); `enclosed(c)` — закрытая оболочка.
 */
const MODEL_STEPS = (hooks) => [
  async (c) => {
    const sky = await skyScene(c)
      .then((place) => (place ? hooks.show(place, c) : null))
      .catch((failure) => {
        debug(c.name, "объекты в небе не сняты:", String(failure?.message || failure));
        return null;
      });
    if (!sky) return undefined;
    c.out = sky;
    return STOP;
  },
  async (c) => {
    c.models = named(c.files, /\.(ytd|ydr|yft)$/i);
    const inside = await hooks.enclosed(c);
    if (!inside) return undefined;
    c.out = inside;
    return STOP;
  },
  async (c) => {
    c.planned = await modelSceneApi.modelCoverPlan(c.models, { hint: `${c.hint} ${c.name}`, placed: await placedStems(c.files, c.models), mainObject: c.mainObject === true });
    /* Главный объект части (`mainObject`): нет плана — причина в `trace`, кадра нет. */
    if (c.mainObject && !c.planned?.plan) {
      Object.assign(c.trace, { refusal: c.planned?.why || "своих моделей нет" });
      return STOP;
    }
    if (!c.planned) return STOP;
    if (c.mainObject) Object.assign(c.trace, { main: c.planned.main, family: c.planned.family });
    /* Объёмы-подсказки автора (призрачные листы — прострелы): не здание и не полотно на стене — ни фасада, ни здания из игры им не нужно (ниже), только общий вид площадки. */
    c.volumes = await modelSceneApi.ghostShare({ files: c.models, plan: c.planned.plan }).catch(() => ({ ghost: 0, faint: 0 }));
    /* Главный объект — призрачные объёмы-подсказки или оболочка зоны: здания нет, кадр «у здания» был бы выдумкой (серая коробка, прозрачные плиты) — отказ с причиной. */
    if (c.mainObject) {
      const ghost = c.volumes.ghost >= modelSceneApi.GHOST_SHARE;
      const why = ghost ? "главный объект — объёмы-подсказки автора (призрачные листы)" : await shellRefusal(c);
      if (why) {
        /* `shell` — какая оболочка зоны главная: у неё есть свой кадр в мире (`shellWorldShot`). */
        Object.assign(c.trace, { refusal: why, ...(ghost ? {} : { shell: c.trace.main }) });
        return STOP;
      }
    }
    return undefined;
  },
  async (c) => {
    /* Штатное здание под объёмами прострелов показывало соседние дома игры, а сами объёмы (восьмая непрозрачности) на нём не видны: кадр был про чужие дома. */
    if (c.volumes.ghost >= modelSceneApi.GHOST_SHARE) return undefined;
    const stock = await stockCover(c).catch((failure) => {
      debug(c.name, "здание из игры не вышло:", String(failure?.message || failure));
      return null;
    });
    if (stock) {
      c.planned = { ...c.planned, plan: stock.plan };
      c.built = stock.built;
      return undefined;
    }
    /* Главный объект без мира вокруг — модель одна на тёмном поле, не «вид 3» (03.12.2026): отказ с причиной. */
    if (c.mainObject) {
      const stands = (await placedStems(c.files, c.models)).has(String(c.planned.main).toLowerCase().replace(/\.[a-z0-9]+$/, ""));
      Object.assign(c.trace, { refusal: stands ? "мир игры вокруг главного объекта не собран (нет игры или вокруг пусто)" : `главный объект (${c.planned.main}) не стоит в мире: карты части его не ставят` });
      return STOP;
    }
    return undefined;
  },
  async (c) => {
    if (c.built) return undefined;
    const fill = c.sheets?.root ? gameFill(c.sheets) : null;
    c.built = await modelSceneApi.modelsScene({ files: c.models, plan: c.planned.plan, fill });
    return c.built ? undefined : STOP;
  },
  async (c) => {
    const { built, planned } = c;
    /* Главный объект: сцена в основном без листов (серая заглушка цветом) — не кадр «один к одному», отказ с причиной. */
    const triangles = built.bare + built.textured + built.filled;
    if (c.mainObject && triangles > 0 && built.bare >= MAIN_BARE_MAX * triangles) {
      Object.assign(c.trace, { refusal: `у главного объекта нет листов (${Math.round((built.bare / triangles) * 100)} % без текстур)` });
      return undefined;
    }
    /* Здание с найденным фасадом (`building-facade.js`): первый ракурс — обложка, остальные стороны и вид сверху — галерея, одной сценой.
       Объёмы-подсказки автора (призрачные листы — прострелы) не здание: фасада у них нет, обложка — общий вид площадки (`mod-model-scene.js`, `GHOST_SHARE`), а если цвет объёма
       на тёмной студии сливается с полом (`faint`, RP) — на светлой. */
    const ghost = c.volumes.ghost >= modelSceneApi.GHOST_SHARE;
    const light = c.volumes.faint >= modelSceneApi.GHOST_SHARE ? { backdrop: "light" } : {};
    const views = !ghost && planned.plan.views?.length ? { views: planned.plan.views } : {};
    const head = { scene: "mod", frame: "models", view: ghost ? { ...overviewOf(planned.plan), ...light } : planned.plan.view, ...views };
    c.out = await hooks.show({ kind: "models", head, built, ghost, bare: built.bare, planned: planned.plan, volumes: c.volumes }, c);
  },
];

/**
 * Часть маппинга до окна: объекты в небе → закрытая оболочка → план моделей → объёмы-подсказки → здание из игры → сцена. `job`: `{ files, name, hint, sheets }`, `hooks.show(place)` и
 * `hooks.enclosed(c)` — см. `MODEL_STEPS`. Ответ — то, что вернул шов (`null`, если не собралось).
 */
export const buildModelPlace = (job, hooks) => pipe({ ...job }, MODEL_STEPS(hooks));

/* Печь: сцену снимает окно снимков; без окна снимать нечего. */
const kilnHooks = {
  show: (place, c) => (place.kind === "sky" ? skyShot(c, place) : modelsShot(c, place)),
  enclosed: enclosedShot,
};

const modelScene = (job) => (typeof job.render === "function" ? buildModelPlace(job, kilnHooks) : Promise.resolve(null));

/* Главный объект — оболочка зоны (плоская или шире здания, лист крошечный): её кадр «с земли» был бы серой коробкой; причина словами либо пусто. Решает тот же признак, что у схемы зон (`zone-footprints.js`). */
async function shellRefusal(c) {
  const main = c.trace.main;
  const [file] = await softFiles(c.models.filter((one) => one.name === main));
  return file && zoneShapes.isZoneShell(zoneShapes.modelShellOf(file.bytes)) ? `главный объект — оболочка зоны (${main})` : "";
}

/*
 * Кадр с земли у главного объекта части маппинга (03.12.2026, выбор владельца «вид 3»: так у мегамолла, теперь у всех частей). Главное здание не названо и не опознано по признакам
 * (название части, полотно на стене) — главный объект выбирается по её собственным файлам (`model-cover-plan.js: planMainObjectCover`) и ставится той же камерой, что мегамолл. Путь мегамолла
 * этим не меняется: сюда идёт только часть, что иначе стала бы схемой зон. Ответ: `{ shot }` — кадр с пометкой `mainObject` (какая модель главная) либо `{ why }` — причина отказа словами
 * (нет своих моделей, пустая рамка, оболочка зоны, сцена не собралась, окно не сняло): тогда остаётся схема, а причина идёт в запись печи. `deps.build` — шов для теста.
 */
export async function mainObjectShot(job, deps = {}) {
  const { build = (asked) => buildModelPlace(asked, kilnHooks) } = deps;
  const say = (...parts) => debug(job.name, "главный объект:", ...parts);
  const trace = {};
  let out = null;
  try {
    out = await build({ ...job, mainObject: true, trace });
  } catch (failure) {
    trace.refusal = `сбой: ${String(failure?.message || failure)}`;
  }
  if (out?.png?.length) {
    say("кадр с земли снят, главная модель", trace.main ?? "—", "моделей в группе", trace.family ?? "—");
    return { shot: { layout: "zones", ...out, mainObject: { shot: "ground", main: trace.main ?? null, family: trace.family ?? null } } };
  }
  const why = trace.refusal || String(out?.why || "") || "кадр не снят";
  /* Оболочка зоны: схемой ли станет обложка, решит кадр оболочки в мире (`shellWorldShot`), он и пишет строку. */
  if (trace.shell) return { why, shell: trace.shell };
  /* Строка для списка «доработать» станции (`station-needs-work.mjs`, причина `ground-fallback`). */
  say(`обложка схемой — ${why}`);
  return { why };
}

/*
 * Главный объект части маппинга — оболочка зоны (06.12.2026, решение лида 1 по пробному посту №2): кадр — сама оболочка с её листом на месте игры, куда её ставят
 * карты части, тем же маршрутом, что ленты части «Зоны» (`worldMarksRoute`), а не схема-заливка. Ответ — кадр с пометкой `mainObject: { shot: "world" }` либо `null`
 * (метки не сняты: остаётся схема, в журнал печи — та же строка «обложка схемой», что у отказа главного объекта). `deps.marks` — шов для теста.
 */
export async function shellWorldShot(job, main, deps = {}) {
  const { marks = worldMarksRoute } = deps;
  const say = (...parts) => debug(job.name, "главный объект:", ...parts);
  const asked = { ...job };
  let out = null;
  try {
    out = await marks(asked);
  } catch (failure) {
    say("оболочка зоны в мире: сбой —", String(failure?.message || failure));
  }
  if (out === NEXT || !out?.png?.length) {
    say(`обложка схемой — главный объект — оболочка зоны (${main}), в мире не снята`);
    return null;
  }
  say("кадр оболочки зоны в мире снят, главная модель", main);
  return { ...withMarksNote(out, asked.marksNote), mainObject: { shot: "world", main } };
}

// ---------------------------------------------------------------- места

async function drawGrass({ own, render, name }) {
  const { areas, removed, maps } = mapPlaces.grassAreas(own);
  if (!areas.length) return null;
  return consult(render, "grass", [jsonFile("places.json", { areas, removed, maps })], name);
}

async function drawPlain({ own, render, name }) {
  const places = mapPlaces.mappingPlaces(own);
  if (!places.objects.length && !places.lights.length) return null;
  return consult(render, "mapping", [jsonFile("places.json", places)], name);
}

/*
 * Часть маппинга из одних текстур (ENEMY V2 · graz: логотипы марок `majestic_veh_brand_*.ytd`, ни карт, ни моделей): здания и интерьера нет, обложка — сами листы автора сеткой
 * (`texture-sheet-cover.js`). Карты или модели в части есть — маршрут не нужен, и часть снимается как раньше.
 */
const MODEL_FILE_ANY = /\.(ydr|yft|ydd)$/i;

async function textureSheetShot(job, bare) {
  if (!bare || named(job.files, MODEL_FILE_ANY).length) return null;
  const dictionaries = await pickOwn(/\.ytd$/i, job.files);
  if (!dictionaries.length) return null;
  const cover = await textureSheet.textureSheetCover(dictionaries);
  debug(job.name, "часть из одних текстур:", cover ? cover.sheets.join("; ") : "листов, что стоит показать, нет");
  return cover ? { png: cover.png, caption: cover.caption } : null;
}

/* Модель автора пуста (ANTEIKU V2 · delete_backpack): снимать нечего, обложка — значок «предмета нет» с честной подписью (`empty-model-cover.js`). */
async function emptyModelShot(job) {
  const others = named(job.files, /\.(yft|ydd)$/i).length;
  const cover = others ? null : await emptyModelCover(await pickOwn(/\.ydr$/i, job.files));
  debug(job.name, "модель автора пуста:", cover ? cover.names.join(", ") : "нет (моделей нет либо не все пусты)");
  return cover ? { png: cover.png, caption: cover.caption } : null;
}

/*
 * Часть маппинга из одних опустошённых карт травы (СЖАТЫЙ · Mapping (musor): 394 карты `*_grass_N.ymap` по девяти районам, в каждой ни одной травинки): автор убирает траву, ставить
 * в мир нечего, а кадра игры, что это показывает, нет. Схема районов с подписью-оговоркой не рисуется (слово хозяина каталога 26.11.2026): обложки нет, причина — в журнал печи.
 * По смыслу это часть оптимизации (убирает траву): ей, как «Основе» и оптимизации, — картинка, с которой она стоит в программе (слово владельца 01.12.2026 в толковании
 * лида 1); пары «трава игры / без травы» печь не снимает.
 */
const GRASS_REMOVED_WHY = "часть оптимизации — картинка из программы (слово владельца 01.12): автор убрал траву";
const NO_MODELS_WHY = "маппинг: кадра моделей нет, карту с точками не рисуем";

/* Мир игры вокруг участка расстановки автора (`mapping-world-cover.js`): тот же ход, что у кадра меток. Ответ — кадр окна или `null` (причина — в журнал печи). */
async function mappingWorldShot(job) {
  if (typeof job.render !== "function") return null;
  const say = (...parts) => debug(job.name, "мир вокруг расстановки:", ...parts);
  const source = job.sheets || sheetSourceFromEnv();
  if (!source?.root || !source?.keys) {
    say("нет игры");
    return null;
  }
  const files = await softFiles(named(job.files, /\.(ytd|ydd|ymap|ytyp)$/i));
  const alongside = sheetsAlongside({ files: files.filter((file) => /\.(ytd|ydd)$/i.test(file.name)), root: source.root, keysDirectory: source.keys, size: stockBuilding.STOCK_SHEET_SIZE });
  let answer;
  try {
    answer = await mappingWorld.mappingWorldCover({ files, source, indexFile: STOCK_INDEX_FILE, log: (line) => say(line), onTexture: alongside.onTexture });
  } catch (failure) {
    await alongside.drop();
    say("сбой —", String(failure?.message || failure));
    return null;
  }
  if (!answer?.bytes) {
    await alongside.drop();
    say("не собран —", answer?.reason || "нет ответа");
    return null;
  }
  const game = await alongside.finish(answer.textures);
  const sheets = (game?.sheets || []).filter((sheet) => sheet?.bytes?.length);
  say("участок", answer.plot.origin.join(","), "сущностей", answer.plot.count, "листов игры", sheets.length, "нет листов", game?.missing?.length || 0);
  const head = { scene: "mod", frame: "models", view: answer.plan.view };
  const out = await consult(job.render, "scene", scenePack({ head, built: { bytes: answer.bytes, sheets } }), job.name).catch((failure) => ({ png: null, why: String(failure?.message || failure) }));
  if (!out?.png?.length) {
    say("окно не сняло —", out?.why || out?.reason || "нет кадра");
    return null;
  }
  job.onStaged?.("models");
  return out;
}

/* Комнаты автора в части без карт (`.ytyp` с MLO и его модели): `null` — комнат нет или снимать нечем, иначе ответ `authorRoomsCover`. */
async function authorRoomsShot(job) {
  const files = named(job.files, INTERIOR_ROOM_FILES);
  const source = job.sheets || sheetSourceFromEnv();
  if (typeof job.render !== "function" || !source?.root || !source?.keys || !named(files, /\.ytyp$/i).length || !named(files, /\.(ydr|yft|ydd)$/i).length) return null;
  const { authorRoomsCover } = await import("./redux-interior-cover.js");
  const { name, render, onGallery, onStaged } = job;
  const shot = await authorRoomsCover({ files, name, render, source, onGallery, onStaged, deps: { debug, borrow: job.borrow } });
  if (shot && !shot.png) debug(name, shot.why);
  return shot;
}

/*
 * Маппинг: обложка — кадр моделей автора, как он снят. Места на карте мира не показываются ни врезкой, ни кадром галереи, ни самой обложкой (слово хозяина каталога 26.11.2026):
 * нет кадра моделей — нет и обложки, `{ png: null, why }` (причина идёт в журнал печи). `deps` — шов для теста: чем читать места карт, как снимать кадр моделей и как считать
 * траву; печь его не передаёт.
 */
export async function drawMapping(job, deps = {}) {
  const { own, name } = job;
  const { places: placesOf = mapPlaces.mappingPlaces, scene = modelScene, grass: grassOf = mapPlaces.grassAreas, world: worldOf = mappingWorldShot, rooms: roomsOf = authorRoomsShot } = deps;
  const places = placesOf(own);
  const bare = !places.objects.length && !places.lights.length;
  const textures = await textureSheetShot(job, bare);
  if (textures) return textures;
  const empty = bare ? await emptyModelShot(job) : null;
  if (empty) return empty;
  const grass = bare ? grassOf(own) : null;
  if (grass?.removed && grass.areas.length) {
    debug(name, "траву убрали:", grass.areas.join(", "), "— схему не рисуем");
    return { png: null, why: GRASS_REMOVED_WHY };
  }
  /* Магазины и другие комнаты автора без карт: кадры изнутри, как у арены (слово владельца 16.12.2026). Комнаты есть, а не снялись — отказ, а не стены на чёрном. */
  const rooms = bare ? await roomsOf(job) : null;
  if (rooms) return rooms;
  /* Только карты расстановки, модели штатные (TEIKO forest_n/forest_s): мир игры вокруг самого плотного участка автора. Не вышло — прежний ход. */
  const world = !bare && mappingWorld.mapsOnly(job.files || []) ? await worldOf(job) : null;
  if (world?.png?.length) return world;
  const models = await scene(job);
  if (bare || models?.layout === "sky") return models;
  if (models?.png?.length) return models;
  debug(name, NO_MODELS_WHY);
  return { png: null, why: models?.why || NO_MODELS_WHY };
}

const PLACE_HANDLERS = new Map([
  ["grass", drawGrass],
  ["mapping", drawMapping],
  ["interiors", ({ own, ...rest }) => drawPlain({ ...rest, own: own.filter((file) => YMAP_FILE.test(String(file?.name || ""))) })],
  ["climbs", drawPlain],
  ["zones", drawPlain],
]);

// ---------------------------------------------------------------- маршруты вида

/* Свои модели автора (растительность без штатных имён игры, фонари): сами модели со своими листами на сцене мастерской; листы игры — тем, чего у автора нет (печь с `--game`). */
async function ownModelsRoute(job) {
  const source = job.sheets || sheetSourceFromEnv();
  const fill = source?.root ? gameFill(source) : null;
  const { kind, files, name, render, onGallery, onStaged } = job;
  const own = { kind, files, name, render, fill, onGallery, onStaged, stockLights: source?.root && source?.keys ? stockLampLights(source) : null };
  if (kind === "lanterns") return lanternsRoute(job, source, own);
  return ownModels.ownModelCover(own);
}

/*
 * «Фонари» редукса: обложка — столбы автора на ночной улице из игры, как вид «cover» мастерской фонарей (`lantern-street-cover.js`, лид 14.12.2026). Нет игры, столба или кадра улицы — ошибка
 * с причиной (строка «кадр улицы не снят: …» в журнале печи, станция: `street-failed` в «доработать»): на студию мастерской обложка не откатывается. Галерея — прежние кадры студии
 * (пара «из игры → из файла автора», голова с ореолом): это те же модели автора, и обложку они не подменяют; не снялись — галереи нет, причина в журнале.
 */
async function lanternsRoute(job, source, own) {
  const street = await lanternStreet.lanternStreetCover({ files: own.files, name: own.name, render: own.render, fill: own.fill, gameRoot: source?.root && source?.keys ? source.root : "" });
  debug(job.name, "фонари: кадр улицы снят, столб", street.pole, "огней в записи", street.lights, street.eyeNote ? `· ${street.eyeNote}` : "");
  const studio = await ownModels.ownModelCover(own).catch((failure) => {
    debug(job.name, "фонари: галерея студии не снята —", String(failure?.message || failure));
    return null;
  });
  if (!studio) job.onStaged?.("models");
  return { png: street.png, ...(studio?.gallery?.length ? { gallery: studio.gallery } : {}) };
}

/* Свет штатной модели фонаря из игры игрока (`x64h.rpf`, `v_traffic_lights.rpf`): сравнить свет автора с игровым, когда рядом нет штатного двойника `…_def`. Нет модели или игры — `null`. */
const STOCK_LAMP_FOLDER = "x64h.rpf:levels/gta5/props/roadside/v_traffic_lights.rpf";
function stockLampLights(source) {
  const read = gameBytesReader(source);
  return async (stockName) => {
    /* Нет `x64h.rpf` — это не «у штатной модели света нет», а нехватка игры: отказ с именем архива. */
    const bytes = await readFirstPlace(source.root, ["yft", "ydr"].map((extension) => `${STOCK_LAMP_FOLDER}/${stockName}.${extension}`), read, "штатных фонарей");
    return bytes?.length ? modelLights.readModelLights(new Uint8Array(bytes), { name: stockName }).lights : null;
  };
}

const staged = (cover) => async (job) => {
  const { onStaged } = job;
  const frame = await cover(job);
  if (!frame) return NEXT;
  onStaged?.();
  return frame;
};

/*
 * Штатные плитки радара из папки игры — те же `minimap_N_M.ydd`, что приходят из «Большой карты» автора (`radar-tiles.js`), без нового формата:
 * под рамкой мини-карты части без своей карты стоит то, что увидит игрок (`minimap-radar-source.js`). Читает поток чтения игры, не главный процесс.
 * Нет `x64e.rpf` — ошибка с его именем (печь не выпускает обложку без игры), архив на месте, а плиток нет — пустой список.
 */
const STOCK_RADAR_FOLDER = "x64e.rpf:levels/gta5/minimap.rpf";
export async function stockRadarTiles(source) {
  const gone = await missingArchiveLabel(source.root, STOCK_RADAR_FOLDER);
  if (gone) throw gameSourceMissing([gone], "штатного радара");
  return sheetsThread("gameRadarTiles", { root: source.root, keysDirectory: source.keys });
}

// Радар мини-карты добавляется последним файлом; любой сбой радара гасится.
function radarFile(radar) {
  try {
    const parsed = vectorMap.parsePackGeometry(radar, { readDrawable: drawableLib.readDrawable, inflateRaw: rpfNode.inflateRawNode });
    return parsed.triangles ? { name: MINIMAP_RADAR_FILE, bytes: vectorMap.encodePackGeometry(parsed) } : null;
  } catch {
    return null;
  }
}

// Кадр игры -> onFramed, иначе причина -> onFxNote (вызовы необязательные).
function announce(shot, onFramed, onFxNote) {
  if (shot?.framed) onFramed?.(shot.framed);
  else if (shot?.fxReason) onFxNote?.(shot.fxReason);
}

const SEA_KINDS = new Set(["timecycle", "water"]);

const WATER_XML = /^water\.xml$/i;
const WATER_YTD = /^water\.ytd$/i;

/*
 * Вода без `water.xml` — автор положил только словарь `water.ytd` (TEIKO V2, BUBLIK, VANILLA V2). В нём один лист, `waterclear`, и игра его не берёт: рябь, пену и туман воды она
 * читает из `graphics.ytd` (`waterbump`, `waterbump2`, `waternoise`, `waterfoam`, `waterfog` — их имена стоят в `GTA5.exe`, а `waterclear` там нет ни строкой, ни номером, нет его и в
 * шейдерах `water*.fxc`). Вода у игрока остаётся прежней: ни моря автора, ни листов текстур (приёмка 16.12.2026) обложка не показывает — отказ с причиной.
 */
export const WATER_SHEET_ONLY = "вода: у автора только water.ytd с листом waterclear, игра его не читает — вода в игре прежняя, показывать нечего";
const waterRoute = (job) => (!named(job.files, WATER_XML).length && named(job.files, WATER_YTD).length ? { png: null, why: WATER_SHEET_ONLY } : NEXT);

/* Штатная таблица цветов интерфейса из игры: обновление главнее базового архива; игры нет — `null`, и обложки не будет (сравнивать не с чем). */
async function stockHudColours(source) {
  if (!source?.root || !source?.keys) return null;
  const bytes = await readFirstPlace(source.root, hudColours.STOCK_HUDCOLOR_PLACES, gameBytesReader(source), "цветов интерфейса");
  return bytes ? new Uint8Array(bytes) : null;
}

/* Штатный фильм мини-карты из игры (`update.rpf`: его читает и мини-карта мастерской); игры нет — `null`. */
const STOCK_MINIMAP_FILM_PLACES = Object.freeze(["update/update.rpf:x64/patch/data/cdimages/scaleform_minimap.rpf/minimap.gfx"]);
async function stockMinimapFilm(source) {
  if (!source?.root || !source?.keys) return null;
  const bytes = await readFirstPlace(source.root, STOCK_MINIMAP_FILM_PLACES, gameBytesReader(source), "штатного фильма мини-карты");
  return bytes ? new Uint8Array(bytes) : null;
}

/*
 * Словарь текстур фильма мини-карты (`minimap.ytd`, рядом с `minimap.gfx`): в нём лежит `health_hit` — картинка вспышки урона, самого растра в фильме нет. Нужен только кадру
 * «в момент попадания»; файла нет — `null`.
 */
const STOCK_MINIMAP_TEXTURES_PLACES = Object.freeze(["update/update.rpf:x64/patch/data/cdimages/scaleform_minimap.rpf/minimap.ytd"]);
async function stockMinimapTextures(source) {
  if (!source?.root || !source?.keys) return null;
  const bytes = await readFirstPlace(source.root, STOCK_MINIMAP_TEXTURES_PLACES, gameBytesReader(source), "текстур мини-карты");
  return bytes ? new Uint8Array(bytes) : null;
}

const HUD_SAY = Object.freeze({
  noTexture: "цвета HUD: в игре нет словаря текстур мини-карты с картинкой вспышки урона (health_hit), кадр попадания не собрать",
  noGame: "цвета HUD: игры нет (--game и --keys), штатные таблица цветов, фильм и радар мини-карты не прочитать",
  noTable: "цвета HUD: штатной таблицы цветов в игре нет, сравнивать не с чем",
  noFilm: "цвета HUD: штатного minimap.gfx в игре нет, кадр мини-карты не собрать",
  noRadar: "цвета HUD: радар игры не собрался в пакет плиток, образец под рамку не ставится",
  /* Цвета не видны на мини-карте (метки, меню, чужие цвета): картинка, с которой часть стоит в программе, как у «Основы» и оптимизации (слово владельца 01.12.2026). */
  idle: "цвета HUD — картинка из программы (слово владельца 01.12): на мини-карте ничего не меняется",
});

/*
 * «Цвета HUD» редукса (слово хозяина каталога 26.11.2026: «не показывать квадратики — цвет полос виден на мини-карте»). Обложка — кадр мини-карты окна: штатный `minimap.gfx`
 * и штатный радар из игры (строгий путь печи, как у мини-карты без карты автора), полосы окрашены цветами из `hudcolor.dat` части. Часть, у которой цвета мини-карты те же,
 * что в игре (она правит метки, меню, чужие цвета), — без обложки, причина в журнале печи; плашек-пар нет.
 */
export async function drawHudColour(job, deps = {}) {
  const [table] = await pickOwn(PART_COVER_FILES.hudcolor, job.files);
  if (!table) return null;
  const source = (deps.source || (() => job.sheets || sheetSourceFromEnv()))();
  if (!source?.root || !source?.keys) return { png: null, why: HUD_SAY.noGame };
  /* Не нашёлся архив игры — ошибка с его именем (`game-source-missing.js`), а не молчаливое «обложки нет». */
  const stockTable = await (deps.stockTable || (() => stockHudColours(source)))();
  if (!stockTable?.length) return { png: null, why: HUD_SAY.noTable };
  if (typeof job.render !== "function") return null;
  const { palette, flash, changed } = hudColours.minimapHudChanges(table.bytes, stockTable);
  const hasBars = Object.keys(palette).length > 0;
  const hasFlash = Object.keys(flash).length > 0;
  if (!hasBars && !hasFlash) {
    const seen = [...hudColours.MINIMAP_HUD_NAMES, ...hudColours.MINIMAP_FLASH_NAMES].join(", ");
    return { png: null, why: `${HUD_SAY.idle}: ${changed.length ? `изменены ${changed.slice(0, 8).join(", ")}${changed.length > 8 ? ` и ещё ${changed.length - 8}` : ""}` : "таблица как в игре"} (кадр показывает ${seen})` };
  }
  const film = await (deps.stockFilm || (() => stockMinimapFilm(source)))();
  if (!film?.length) return { png: null, why: HUD_SAY.noFilm };
  /* Радар — тот же выбор, что у мини-карты части без карты автора: радар игры, а нет его — ошибка с причиной. */
  const { tiles } = await chooseMinimapRadar({ document: null, link: null, carrier: null, authorTiles: async () => [], stockTiles: () => (deps.stockRadar || (() => stockRadarTiles(source)))() });
  const radarPiece = (deps.radarFile || radarFile)(tiles);
  if (!radarPiece) return { png: null, why: HUD_SAY.noRadar };
  const fontPiece = await minimapFontPiece(() => (deps.stockFont || (() => stockFontBytes(source)))());
  const files = [{ name: "minimap.gfx", bytes: film }, radarPiece, ...(fontPiece ? [fontPiece] : [])];
  /* Полосы изменены — обложка с полосами. Менялась только вспышка — обложка сама кадр попадания. */
  /* `hudFilm`: цвета таблицы красят фильм (его исполняет проигрыватель, как слайд) только у этой части — её кадр и есть «цвета HUD». У мини-карты части цвета соседа слайд не получает, и кадр печи тоже. */
  const barsShot = hasBars ? await consult(job.render, "minimap", files, job.name, [["radarStrict", true, true], ["hudColours", true, palette], ["hudFilm", true, true]]) : null;
  if (barsShot) announce(barsShot, job.onFramed, job.onFxNote);
  if (hasBars) debug(job.name, "цвета HUD на мини-карте:", Object.keys(palette).join(", "), barsShot?.png?.length ? "кадр снят" : "кадра нет");
  if (!hasFlash) return barsShot;
  /* Кадр «в момент попадания»: те же фильм и радар, цвета полос части и цвет вспышки, картинка вспышки — из словаря текстур игры. */
  const textures = await (deps.stockTextures || (() => stockMinimapTextures(source)))();
  if (!textures?.length) {
    debug(job.name, "цвета HUD: кадр попадания не снят —", HUD_SAY.noTexture);
    return hasBars ? barsShot : { png: null, why: HUD_SAY.noTexture };
  }
  const hitFiles = [...files, { name: "minimap.ytd", bytes: textures }];
  const askHit = () => consult(job.render, "minimap", hitFiles, job.name, [["radarStrict", true, true], ["hudColours", true, { ...palette, ...flash }], ["hitFlash", true, true]]);
  if (!hasBars) {
    const hitShot = await askHit();
    announce(hitShot, job.onFramed, job.onFxNote);
    debug(job.name, "цвета HUD, вспышка урона:", Object.keys(flash).join(", "), hitShot?.png?.length ? "кадр снят" : "кадра нет");
    return hitShot;
  }
  /* Изменены и полосы, и вспышка: обложка — полосы, кадр попадания вторым в галерее; не снялся — остаётся обложка с полосами. */
  const hitShot = await askHit().catch((error) => {
    debug(job.name, "цвета HUD: кадр попадания не снят —", error?.message || error);
    return null;
  });
  if (barsShot?.png?.length && hitShot?.png?.length && typeof job.onGallery === "function") await job.onGallery([barsShot.png, hitShot.png]);
  return barsShot;
}

const hudColourRoute = (job) => drawHudColour(job);

/*
 * Интерьер редукса (sad redux (5rp): `v_int_<N>`): расстановка — MLO в `.ytyp` автора, модели — его и штатные из игры; кадр изнутри комнаты на весь кадр
 * (`redux-interior-cover.js`). Файлов комнаты нет — прежний вид по карте `.ymap`; комната не собралась — отказ с причиной (`why` идёт в журнал печи), а у части с картой — прежний вид.
 */
async function interiorRoute(job) {
  const rooms = named(job.files, INTERIOR_ROOM_FILES);
  if (!rooms.length) return NEXT;
  const mapped = named(job.files, YMAP_FILE).length > 0;
  if (typeof job.render !== "function") return mapped ? NEXT : null;
  const { interiorCover } = await import("./redux-interior-cover.js");
  const { name, render, onGallery, onStaged } = job;
  const shot = await interiorCover({ files: rooms, name, render, source: job.sheets || sheetSourceFromEnv(), onGallery, onStaged, deps: { debug, borrow: job.borrow } });
  if (shot.png) return shot;
  debug(name, "интерьер не снят:", shot.why);
  return mapped ? NEXT : shot;
}

/* Штатная библиотека шрифтов из игры: обновление главнее базового архива; игры нет — `null`, и обложка рисуется по одному файлу автора. */
async function stockFontBytes(source) {
  if (!source?.root || !source?.keys) return null;
  const bytes = await readFirstPlace(source.root, fontCovers.STOCK_FONT_PLACES, gameBytesReader(source), "шрифтов");
  return bytes ? new Uint8Array(bytes) : null;
}

/* Цифры мини-карты окно рисует контурами шрифта игры (`minimap-digit-glyphs.js`): библиотека шрифтов едет в заявке рядом с фильмом; игры нет — файла нет, цифры текстом окна. */
async function minimapFontPiece(read) {
  const stock = await read().catch(keepMissing);
  return stock?.length ? { name: "font_lib_efigs_pc.gfx", bytes: stock } : null;
}

/* «Шрифт» редукса: образцы, набранные глифами файла автора; изменённые шрифты — парами «из игры → у автора», такой же файл — с подписью «те же, что в игре». */
async function fontRoute(job) {
  const [library] = await pickOwn(PART_COVER_FILES.font, job.files);
  if (!library) return null;
  const stock = await stockFontBytes(job.sheets || sheetSourceFromEnv()).catch(keepMissing);
  const cover = await fontCovers.fontCover(library.bytes, { stock });
  debug(job.name, "шрифты:", cover ? `${cover.mode}: ${cover.fonts.join(", ")}` : "в библиотеке нет шрифта с латиницей", stock ? "(штатная библиотека прочитана)" : "(штатной библиотеки нет)");
  return cover ? { png: cover.png, caption: cover.caption } : null;
}

const CLOUD_SKY_PREFIX = "timecycle/";

/*
 * «Облака» редукса. Обложка — кадр неба с облаками автора под таймциклом того же редукса (владелец 13.11.2026: «желательно, чтобы ты фотографию туда ставил»): небо над крышами квартала,
 * как у таймцикла, шапки и листы — из файлов части (`author-clouds.js`). Листами текстур на чёрном обложка не бывает (приёмка 16.12.2026): нет окна или игры — обложки нет, причина в журнале.
 */
async function cloudsRoute(job) {
  const cloudFiles = await pickOwn(cloudCovers.HAT_FILE, job.files);
  if (!cloudFiles.length) return null;
  const source = job.sheets || sheetSourceFromEnv();
  if (!source?.root || !source?.keys) return { png: null, why: cloudCovers.CLOUD_SAY.noGame };
  /* Архива облаков в папке игры нет — отказ с его именем: шапки автора сверять и дополнять нечем. */
  const gone = await missingArchiveLabel(source.root, cloudCovers.STOCK_CLOUD_PLACE);
  if (gone) throw gameSourceMissing([gone], "облаков");
  if (typeof job.render !== "function") return { png: null, why: cloudCovers.CLOUD_SAY.noWindow };
  const sky = job.files.filter((file) => file.name.startsWith(CLOUD_SKY_PREFIX) && file.bytes?.length).map((file) => ({ name: file.name.slice(CLOUD_SKY_PREFIX.length), bytes: file.bytes }));
  const flags = [
    ["sea", true, { gameRoot: source.root }],
    ["cloudFiles", true, cloudFiles.map(({ name, bytes }) => ({ name, bytes }))],
  ];
  const shot = await consult(job.render, "clouds-sky", sky, job.name, flags).catch((failure) => ({ png: null, fxReason: String(failure?.message || failure) }));
  if (!shot?.png?.length) return { png: null, why: `${cloudCovers.CLOUD_SAY.noFrame}: ${shot?.fxReason || "окно не вернуло кадр"}` };
  const caption = cloudCovers.cloudCaption({ changed: shot.cloudsChanged > 0, ownSky: sky.some((file) => /^w_.*\.xml$/i.test(file.name)) });
  const frames = (shot.gallery || []).filter((frame) => frame?.length).map((bytes) => ({ bytes, caption }));
  if (frames.length && typeof job.onGallery === "function") await job.onGallery(frames);
  debug(job.name, "облака: у автора изменено моделей и листов", shot.cloudsChanged, "· файлов неба", sky.length, "·", shot.eyeNote || "");
  return { png: shot.png, gallery: shot.gallery, caption };
}

/* Таблица `hudcolor.dat` той же сборки (`job.hudColours`, её кладёт печь) для полос мини-карты; нет её — `null`, и окно красит штатными цветами игры. */
function minimapHudTable(job) {
  if (job.kind !== "minimap" || !job.hudColours || typeof job.hudColours !== "object") return null;
  return Object.keys(job.hudColours).length ? job.hudColours : null;
}

/* Вид для окна: правка крови с файлами кадра ядра автора (`core-merge.json`) снимается маршрутом ядра — попаданием, как его сыграет это ядро. */
export function windowKindOf(kind, own) {
  return kind === "blood-routing" && own.some((file) => String(file?.name || "").toLowerCase() === "core-merge.json") ? "core-effects" : kind;
}

/* Подписи второго кадра карточки ядра автора (переводы — `locales/ui-text/zone-redux-effects-1211.js`). */
export const TRACER_FRAME_CAPTIONS = Object.freeze({ own: "След пули автора", smoke: "Дым от пули автора, следа нет", off: "В ядре нет своего следа пули" });

/*
 * Что на втором кадре ядра на самом деле — по заметке окна, которое играет правило `bullet_tracer` ядра автора и мерит кадр (`fx-loop-cover.js: fxLoopAuthorTracerCover`):
 * «след пули автора» — `own`, «дым от пули автора» — `smoke`, «вспышка без следа» — `off`. Заметка без вида (прежняя) — как решила печь по листу (`state`).
 */
export function tracerFrameSeen(state, note) {
  const text = String(note || "");
  if (text.startsWith("след пули автора")) return "own";
  if (text.startsWith("дым от пули автора")) return "smoke";
  if (text.startsWith("вспышка без следа")) return "off";
  return state === "own" ? "own" : "off";
}

/*
 * Второй кадр карточки «Эффекты (ядро)» редукса: выстрел со следом пули автора (`ptfx_bullet_tracer` в его ядре), чтобы переключатель версий показывал разницу и по оси
 * «трейсеры» — на кадре попадания её не видно. Окно снимает его вслед за обложкой (`shooter-service.js: coreShot`, живая петля), а какой это кадр — след автора или вспышка без
 * следа, — печь знает по своим файлам (`cover-stage.js: authorTracerFrameFiles`). Кадр идёт в галерею карточки сразу после обложки; не лёг — причина в журнал, обложка цела.
 */
async function keepTracerFrame(job, shot) {
  const file = (job.own || []).find((item) => String(item?.name || "").toLowerCase() === "author-tracer.json");
  if (!file) return;
  let state = "";
  try {
    state = JSON.parse(new TextDecoder().decode(file.bytes))?.state;
  } catch {
    state = "";
  }
  if (!TRACER_FRAME_CAPTIONS[state]) return;
  const bytes = (shot?.gallery || []).find((frame) => frame?.length);
  if (!bytes) return debug(job.name, "кадр следа пули:", shot?.galleryNote || "окно кадра не вернуло", `(${state === "own" ? "след автора" : "следа у автора нет"})`);
  /* Лист следа в ядре есть, но картинка пустая — окно сняло вспышку без следа и сказало это первым словом заметки: подпись честная, как у «нет следа». */
  const seen = tracerFrameSeen(state, shot?.galleryNote);
  const caption = TRACER_FRAME_CAPTIONS[seen];
  debug(job.name, "кадр следа пули:", seen === "own" ? "след пули автора" : seen === "smoke" ? "дым без следа" : "след пули — у автора нет", "·", shot?.galleryNote || "");
  if (typeof job.onGallery === "function") await job.onGallery([{ bytes: bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), caption, name: "core-tracer" }]);
}

async function windowRoute(job) {
  const { kind, own, name, render, radar, radarStrict, radarZoom, radarMask, radarAuthor, palette, state, spot, keptLook, fxFrames, fxClip, fxLoop, onFramed, onFxNote } = job;
  const radarPiece = kind === "minimap" && radar.length ? radarFile(radar) : null;
  const hudTable = minimapHudTable(job);
  if (typeof render !== "function") return null;
  /* Цифры мини-карты окно рисует контурами шрифта игры (`minimap-digit-glyphs.js`): библиотека шрифтов из игры едет в заявке рядом с фильмом; игры нет — цифры текстом окна. */
  const fontPiece = kind === "minimap" ? await minimapFontPiece(() => stockFontBytes(job.sheets || sheetSourceFromEnv())) : null;
  if (kind === "minimap") debug(name, "цифры мини-карты:", fontPiece ? `шрифты игры прочитаны (${fontPiece.bytes.length} Б)` : "шрифтов игры нет — цифры текстом окна", "· состояние кадра:", state ? JSON.stringify(state) : "из демо");
  /* Таймцикл снимается на квартале из игры (`sky-quarter-cover.js`), вода — на море из игры: окну нужна папка игры. Без неё — прежний кадр. */
  const gameRoot = SEA_KINDS.has(kind) ? (job.sheets || sheetSourceFromEnv())?.root || "" : "";
  const flags = [
    ["palette", kind === "minimap" && palette === "author", "author"],
    /* Цвета HUD той же сборки (`hudcolor.dat`): полосы, чей код фильма просит цвет у игры, красятся ими; литералы фильма остаются литералами, нет таблицы — штатные цвета окна. */
    ["hudColours", hudTable !== null, hudTable],
    /* Состояние кадра мини-карты (здоровье и броня) из заявки: окно рисует его вместо демо-значений. */
    ["state", kind === "minimap" && state !== null && typeof state === "object", state],
    /* Место радара на карте мира из заявки: окно рисует радар автора на нём, а не на прежнем куске карты. */
    ["spot", kind === "minimap" && spot !== null && typeof spot === "object", spot],
    /* Вид живой карточки, которую перепекают ради дефекта (`minimap-request-fields.js`): окно рисует её прежним рисовальщиком. */
    ["keptLook", kind === "minimap" && minimapKeptLookOf(keptLook) !== null, keptLook],
    /* Строгий радар печи: под рамкой радар автора или игры, а серого образца окно не ставит — кадр без них отклоняется (`shooter-service.js: minimapLayer`). */
    ["radarStrict", kind === "minimap" && radarStrict === true, true],
    /* Число приближения радара автора: охват радара на строгом пути идёт по нему, без него — штатный. */
    ["radarZoom", kind === "minimap" && radarStrict === true && minimapRadarZoomOf(radarZoom) !== null, radarZoom],
    /* Яркость маски радара автора: насколько радар просвечивает; без неё — маска игры. */
    ["radarMask", kind === "minimap" && radarStrict === true && minimapRadarMaskOf(radarMask) !== null, radarMask],
    /* Под рамкой карта автора: окно выбирает место радара по её файлам (больше зон, подписи целы); у радара игры место прежнее. */
    ["radarAuthor", kind === "minimap" && radarStrict === true && radarAuthor === true, true],
    ["fx", fxFrames, true],
    /* Кадр из живой петли набора (`docs/fx-loops.md`): окно снимает тот же предпросмотр, что в карточке, а не сцену v1. */
    ["fxLoop", fxFrames && fxLoop, true],
    /* Кит ядра автора (`--fx-loops`, попадания): плитка играет правило автора, а не штатный шаблон. */
    ["hitKit", fxFrames && kind === "blood-routing" && Array.isArray(job.hitKit) && job.hitKit.length > 0, job.hitKit],
    ["fxClip", fxClip, true],
    ["sea", Boolean(gameRoot), { gameRoot }],
    ["still", kind === "minimap-position", true],
  ];
  const shot = await consult(render, windowKindOf(kind, own), [...own, ...(radarPiece ? [radarPiece] : []), ...(fontPiece ? [fontPiece] : [])], name, flags);
  announce(shot, onFramed, onFxNote);
  if (kind === "core-effects") await keepTracerFrame(job, shot);
  /* `frontend.xml`, который карту не двигает, снимается тоже (кадр экрана с картой на штатном месте); подпись под кадром говорит об этом прямо. */
  const caption = kind === "minimap-position" && shot?.png?.length ? positionCaption(own[0].bytes) : null;
  return caption ? { ...shot, caption } : shot;
}

// Файл для кадра трассеров: готовый код работы либо картинка трассера.
async function tracerFiles(own) {
  const work = own.find((entry) => entry.name === WORK_CODE_FILE);
  if (work) return [work];
  /* «Трейсеры» правилом автора (§1с, `cover-stage.js: ownTracerFiles`): окно играет правило целиком по описи ядра, листам и строкам кадров — файлы как есть. */
  if (own[0]?.name === TRACER_RULE_FILE) return own;
  const [texture] = await painters.tracerDds(own);
  return texture ? [{ name: "tracer.dds", bytes: texture }] : [];
}

async function tracerRoute(job) {
  const { own, name, render, fxFrames, fxClip, fxLoop, fxView, onFramed, onFxNote } = job;
  const sent = await tracerFiles(own);
  const flags = [["fx", fxFrames, true], ["fxLoop", fxFrames && fxLoop, true], ["fxClip", fxClip, true], ["fxView", fxView, fxView]];
  /* Сбой окна — причиной в отказе печи («живая петля не легла: …»), а не молчаливым `null`. */
  const shot = sent.length ? await consult(render, "tracers", sent, name, flags).catch((error) => ({ fxReason: `окно кадра: ${String(error?.message || error).slice(0, 200)}` })) : null;
  if (frameOf(shot)) {
    if (shot.framed) onFramed?.(shot.framed);
    return shot;
  }
  const reason = shot?.fxReason;
  if (reason) onFxNote?.(reason);
  return fxClip ? { png: null, fxReason: reason || CLIP_FAILED } : NEXT;
}

/* Быстрый вход редукса (владелец 12.11.2026: «сделать им превью»): что автор ускорил в `playerswitch.meta` — числами «штатно → у автора». Файл, который
   входа не ускоряет (числа как в игре или медленнее), обложки не получает: показывать нечего. */
async function fastEntryRoute({ own }) {
  const found = fastEntry.fastEntryOf(new TextDecoder().decode(own[0].bytes));
  const groups = found?.fast ? fastEntry.fastEntryCoverGroups(found.changes) : [];
  return groups.length ? optimizationCover.optimizationCoverPng(groups) : null;
}

/* Причина, если окно ответило без кадра и без причины: у печи на живых петлях молчаливого отката на матовый вид нет. */
const RETICLE_SILENT = "окно не отдало кадр прицела";

async function reticleRoute({ own, name, render, fxLoop, onFramed, onFxNote }) {
  /* Печь на живых петлях (`--fx-loops`, 14.12.2026): прицел автора крупно на чёрном, без кадра игры (`reticle-game-cover.js`, 16.12.2026). Он не лёг — отказ
     с причиной (`cover-stage.js`: «живая петля не легла: …», в станции `loop-failed`), а не матовый вид `reticleWorkshopCoverPng`. */
  if (fxLoop && typeof render === "function") {
    const shot = verdictOf(await render({ kind: "redux-part", partKind: "crosshair", files: own, name, fxLoop: true }));
    announce(shot, onFramed, onFxNote);
    return shot?.png?.length ? shot : { png: null, fxReason: shot?.fxReason || RETICLE_SILENT };
  }
  const request = { kind: "redux-part", partKind: "crosshair", files: own, name };
  const drawn = typeof render === "function" ? await render(request).catch(() => null) : null;
  return drawn?.png?.length ? drawn : reticleCover.reticleWorkshopCoverPng(own[0].bytes, { frame: reticleCover.AUTHOR_RETICLE_FRAME });
}

// Файл геометрии карты: готовый в списке либо собранный из частей; null, если собирать нечего.
function geometryFile(own) {
  const baked = own.find((entry) => String(entry.name ?? "").toLowerCase() === "geometry.apg1");
  if (baked) return { bytes: baked.bytes };
  const geometry = vectorMap.parsePackGeometry(own, { readDrawable: drawableLib.readDrawable, inflateRaw: rpfNode.inflateRawNode });
  return geometry.triangles ? { bytes: vectorMap.encodePackGeometry(geometry) } : null;
}

async function vectorRoute({ own, name, render, exact }) {
  if (typeof render !== "function") return null;
  const geometry = geometryFile(own);
  if (!geometry) return null;
  return consult(render, "large-map-vector", [{ name: "geometry.apg1", bytes: geometry.bytes }], name, [["exact", exact === true, true]]);
}

/* Прозрачная карта ложится на чёрное матовое поле обложек мастерской — как прицел и мини-карта (ТЗ 10.11.2026, Б5). */
export async function onWorkshopMatte(rgba, width, height) {
  const { workshopMatteRgba } = await import("@modovik/gfx/workshop-matte");
  const field = workshopMatteRgba(width, height);
  const out = new Uint8Array(rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    const own = rgba[at + 3] / 255;
    for (let channel = 0; channel < 3; channel += 1) out[at + channel] = Math.round(rgba[at + channel] * own + field[at + channel] * (1 - own));
    out[at + 3] = 255;
  }
  return out;
}

/* `exact` (часть редукса) — цвета плиток автора как есть: подъём тёмной карты (`mapCoverGamma`) показывал чёрную карту серой. */
async function tilesRoute({ own, exact, overlay = null }) {
  /* Часть редукса — всегда остров целиком, как карты в каталоге (слово владельца 06.12.2026: «Весь остров, как сейчас в каталоге… вкладка в одном стиле»).
     Кусок 1,5 км по подписям автора (01.12) или по плотности рисунка (03.12, `map-detail-cover.js: mapPackDetailCover`) обложкой больше не берётся:
     вкладка выходила вперемешку — у одних карт остров, у других кусок. */
  /* Часть редукса: остров вписан с запасом под рамку-карточку и обведён ею — окно страницы мода показывает тёмную карту автора целиком (`map-card-cover.js`). */
  const gap = exact === true ? mapCard.cardGapRatio(vectorMap.BIG_MAP_COVER) : undefined;
  const cover = vectorMap.mapPackCover(own, { inflateRaw: rpfNode.inflateRawNode, exact: exact === true, overlay, ...(gap === undefined ? {} : { gap }) });
  if (cover == null) return null;
  if (exact === true) return withMapWindow(await mapCard.cardMapPng(cover), { rule: "whole" });
  return gfx.encodePng(await onWorkshopMatte(cover.rgba, cover.width, cover.height), cover.width, cover.height, 4);
}

/*
 * Большая карта части с обоими слоями — как карта паузы в игре (путь А, 15.12.2026, слово лида 1): растр автора снизу, его вектор сверху со своей
 * непрозрачностью суши (`map-cover.js: mapOverlayVector`). Выбора «вектор или растр» больше нет: у VODITELPOGUBAM зоны залиты в растре, а тёмная
 * суша вектора их закрывает — игрок видит одни тонкие границы, и обложка теперь тоже. Вектор окно рисует на всю сетку плиток растра (`large-map-layer`,
 * `vector-map-cover.js: vectorMapLayerCanvas`); окно его не нарисовало — обложки нет: растр без вектора игре не равен.
 */
const LAYER_TILE_SIDE = 512;
const tileSpan = (tiles, key) => tiles.reduce((most, tile) => Math.max(most, tile[key] + 1), 0);

async function layeredRoute({ own, files, name, render, exact }) {
  const geometry = geometryFile(vectorLayerFiles(files));
  if (!geometry) return NEXT;
  const tiles = vectorMap.mapPackTiles(own);
  const land = tiles.filter((tile) => !tile.sea);
  const grid = land.length ? land : tiles;
  const [columns, rows] = [tileSpan(grid, "column"), tileSpan(grid, "row")];
  const atlas = vectorMap.DEFAULT_ATLAS;
  const layer = {
    view: { u: 0, v: 0, width: columns / atlas.columns, height: rows / atlas.rows },
    width: columns * LAYER_TILE_SIDE,
    height: rows * LAYER_TILE_SIDE,
  };
  const shot = await consult(render, "large-map-layer", [{ name: "geometry.apg1", bytes: geometry.bytes }, jsonFile("layer.json", layer)], name, []);
  if (!shot?.png?.length) return null;
  const { default: sharp } = await import("sharp");
  const { data, info } = await sharp(shot.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const overlay = { rgba: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height };
  return tilesRoute({ own, exact, overlay });
}

/* Плитки вектора части (`minimap_X_Y.ydd` или готовая `geometry.apg1`) среди её файлов вида large-map — их кладёт этап обложек (`cover-stage.js: gatherFiles`). */
const vectorLayerFiles = (files) => files.filter((file) => /^(minimap_\d+_\d+\.ydd|geometry\.apg1)$/i.test(String(file?.name || "")));

/* Каким правилом выбран кадр большой карты части редукса: теперь всегда «whole» — остров целиком. Идёт в журнал печи (`cover-stage.js`). */
const withMapWindow = (png, mapWindow) => (png ? { png, mapWindow } : null);

async function ownRoute(job) {
  const { kind, files } = job;
  /* «Трейсеры» правилом автора (§1с): файлы те же, что у второго кадра ядра (опись, правила, листы, строки кадров) — образец «Трейсеров» (core.ypt,
     tracer.dds) их не берёт, и обложка падала «живая петля не легла: причина не названа» (15.12.2026, mepheee). */
  const rule = kind === "tracers" && files?.[0]?.name === TRACER_RULE_FILE;
  const pattern = PART_COVER_FILES[rule ? "core-effects" : kind];
  job.own = await pickOwn(pattern, files);
  if (job.own.length) return NEXT;
  if (kind !== "mapping") return null;
  /* Маппинг без карт расстановки (одни текстуры, одни модели, комнаты автора) — тем же выбором, что и с картами (`drawMapping`): второй копии здесь нет,
     из-за неё магазины SMOG KILLA снимались моделями на чёрном. */
  const shot = await drawMapping(job);
  return shot?.png?.length ? { ...shot, layout: "zones" } : shot;
}

async function zoneRoute(job) {
  job.zoneFiles = named(job.files, PART_COVER_FILES.zones);
  if (typeof job.render !== "function") return NEXT;
  const shot = await zonesCover(job);
  /* Кадр зон — объёмы автора россыпью по своим местам и врезка карты: предмета «в середине кадра» у него нет, и проверка середины (`cover-gate.js`,
     вид-объект компонента редукса) к нему не относится — прострелы GODMODE (дома и заборы по краям кадра) она отклоняла как «камера смотрит мимо». */
  if (shot?.png?.length) return { layout: "zones", ...shot };
  return shot || NEXT;
}

/*
 * Метки редукса в мире (02.12.2026): у зон и залазов в ролике автора ленты и таблички стоят на своих местах в игре — обложка снимает место игры с моделями автора
 * там, куда их ставят карты части (`world-marks-cover.js`). Нет игры, место не собралось, метку не видно или окно не сняло — причина в журнал печи и прежний ход
 * (схема зон на острове, значки залазов): ничего не дорисовывается.
 */
/* «: water ×2, hidden ×1» — сколько мест с каким исходом (коды `world-marks-cover.js: PLACE_OUTCOMES`); пусто, если мест не пробовали. */
function triedCodes(tried) {
  const count = new Map();
  for (const place of tried) count.set(place.outcome, (count.get(place.outcome) || 0) + 1);
  return count.size ? `: ${[...count].map(([code, times]) => `${code} ×${times}`).join(", ")}` : "";
}

async function worldMarksRoute(job) {
  if (typeof job.render !== "function") return NEXT;
  const source = job.sheets || sheetSourceFromEnv();
  const say = (...parts) => debug(job.name, "метки в мире:", ...parts);
  /* Что вышло с метками — в ответ части (`draw` приложит к нему `marks`), чтобы запись печи не выдавала уход в прежний вид за удачный кадр меток (дефект 77, 03.12.2026). */
  const fallback = (answer = null) => {
    job.marksNote = { shot: "fallback", chosen: answer?.mark?.name ?? null, tried: answer?.tried || [], fallback: true };
    /* Строка для списка «доработать» станции (`station-needs-work.mjs`, причина `marks-fallback`): слова и счёт по кодам исходов. */
    say(`обложка схемой — мест испробовано ${job.marksNote.tried.length}${triedCodes(job.marksNote.tried)}`);
    return NEXT;
  };
  if (!source?.root || !source?.keys) {
    say("нет игры, прежняя обложка");
    return fallback();
  }
  const files = await softFiles(named(job.files, /\.(ytd|ydr|yft|ydd|ymap)$/i));
  const alongside = sheetsAlongside({ files: files.filter((file) => !/\.ymap$/i.test(file.name)), root: source.root, keysDirectory: source.keys, size: stockBuilding.STOCK_SHEET_SIZE });
  let answer;
  try {
    /* Без потоковой подачи листов: лента перебирает до шести мест, и листы отвергнутых шли бы в поток зря; листы читаются по итоговому списку (`finish`). */
    /* Небо игры за кадром (`sky`): окно кладёт его под снимок (`marks-sky.js`), и проверка фона пропускает лучи над горизонтом. */
    answer = await worldMarks.worldMarksCover({ files, source, indexFile: STOCK_INDEX_FILE, log: (line) => say(line), sky: true });
  } catch (failure) {
    await alongside.drop();
    say("сбой, прежняя обложка —", String(failure?.message || failure));
    return fallback();
  }
  if (!answer?.bytes) {
    await alongside.drop();
    say("не сняты, прежняя обложка —", answer?.reason || "нет ответа");
    return fallback(answer);
  }
  const game = await alongside.finish(answer.textures);
  const sheets = [...answer.sheets, ...(game?.sheets || []).filter((sheet) => sheet?.bytes?.length)];
  say("листов игры", game?.sheets?.length || 0, "нет листов", game?.missing?.length || 0);
  /* Какие листы не нашлись: имена в журнал (по ним ищут, где их ждёт сцена и есть ли они в игре). */
  if (game?.missing?.length) say("нет листов:", game.missing.slice(0, 12).join(", "));
  const head = { scene: "mod", frame: "models", view: answer.plan.view };
  /* Окну — папка игры: небо под снимком читается из неё (тот же флаг, что у кадра облаков, `cloudSkyRoute`). */
  const out = await consult(job.render, "scene", scenePack({ head, built: { bytes: answer.bytes, sheets } }), job.name, [["sea", true, { gameRoot: source.root }]]).catch((failure) => ({
    png: null,
    fxReason: String(failure?.message || failure),
  }));
  if (!out?.png?.length) {
    say("окно не сняло, прежняя обложка —", out?.fxReason || out?.reason || "нет кадра");
    return fallback(answer);
  }
  job.marksNote = { shot: "world", chosen: answer.mark?.name ?? null, tried: answer.tried || [], fallback: false, share: answer.mark?.share, ownShare: answer.mark?.ownShare };
  say("кадр меток снят, мест испробовано", job.marksNote.tried.length);
  /* Где стояла камера кадра и что решил глаз игры (экспозиция) — в журнал печи. */
  if (out.eyeNote) say("кадр компоновщика:", out.eyeNote);
  job.onStaged?.("models");
  return out;
}

/*
 * Банкоматы и остановки автора рядом, как у плитки мастерской (`workshop-row-cover.js`): одна съёмка для обложки части «Банкоматы и остановки» и для
 * слайдов семейств (`familyGallery`). Нет листов у модели (больше половины треугольников без текстуры) — кадра нет, причина в журнал: серая заглушка вместо
 * листа не показывается и не подменяется. Ответ — `[{ family, caption, count, png }]`; `only` — снять столько первых рядов.
 */
async function workshopRowShots(job, { say, only = Infinity, deps = {} }) {
  const { facts = modelSceneApi.modelFacts, scene = modelSceneApi.modelsScene } = deps;
  const models = named(job.files, /\.(ytd|ydr|yft)$/i);
  const source = job.sheets || sheetSourceFromEnv();
  const rows = await workshopRows({ files: models, facts: await facts(models), scene, fill: source?.root ? gameFill(source) : null });
  const shots = [];
  for (const { family, caption, count, models: used, view, built } of rows.slice(0, only)) {
    const triangles = built ? built.bare + built.textured + built.filled : 0;
    if (!(triangles > 0)) {
      say(family, "сцена не собралась —", used.join(", "));
      continue;
    }
    if (built.bare >= MAIN_BARE_MAX * triangles) {
      say(family, `без кадра: у моделей нет листов (${Math.round((built.bare / triangles) * 100)} % без текстур) —`, used.join(", "));
      continue;
    }
    const out = await consult(job.render, "scene", scenePack({ head: { scene: "mod", frame: "models", view }, built }), job.name);
    if (!out?.png?.length) {
      say(family, "окно не сняло кадр");
      continue;
    }
    say(family, "кадр снят, моделей", used.length, "—", used.join(", "));
    shots.push({ family, caption, count, png: out.png });
  }
  return shots;
}

/* Часть маппинга из одних банкоматов и остановок: своей карты у неё нет, обложка — ряд мастерской первого семейства. */
async function workshopRowRoute(job) {
  const models = named(job.files, /\.(ydr|yft|ydd)$/i);
  if (typeof job.render !== "function" || !models.length || models.some((file) => !familyOfModelName(file.name)) || named(job.files, YMAP_FILE).length) return NEXT;
  const reasons = [];
  const say = (...parts) => {
    reasons.push(parts.join(" "));
    debug(job.name, "ряд мастерской:", ...parts);
  };
  const [shot] = await workshopRowShots(job, { say, only: 1 });
  if (!shot) return { png: null, why: `банкоматы и остановки не сняты: ${reasons.join("; ") || "моделей автора в части нет"}` };
  job.onStaged?.("models");
  return { layout: "zones", png: shot.png };
}

async function placesRoute(job) {
  if (typeof job.render !== "function") return null;
  const shot = await PLACE_HANDLERS.get(job.kind)(job);
  /* Маппинг по местам мира — россыпь объёмов с врезкой карты, как кадр зон (`zoneRoute`): проверке кадра нужен режим россыпи, а не «предмет в середине». */
  /* Объекты в небе (`skyShot`) называют раскладку сами — «зоны» им не ставится. */
  return job.kind === "mapping" && shot?.png?.length ? { layout: "zones", ...shot } : shot;
}

// Порядок значим: первая сработавшая запись определяет ответ, NEXT передаёт вид дальше.
const ROUTES = [
  { applies: (job) => !PART_COVER_FILES[job.kind], handle: () => null },
  {
    applies: (job) => job.kind === "schedule",
    handle: async (job) => scheduleCover.scheduleCoverPng(await pickOwn(PART_COVER_FILES.schedule, job.files)),
  },
  { applies: (job) => job.kind === "zones" || job.kind === "climbs", handle: worldMarksRoute },
  { applies: (job) => job.kind === "mapping", handle: workshopRowRoute },
  { applies: (job) => job.kind === "mapping" || job.kind === "zones", handle: zoneRoute },
  { applies: (job) => job.kind === "hangar", handle: staged(hangarCover) },
  { applies: (job) => SCENE_COVERS[job.kind] && typeof job.render === "function", handle: staged(sceneCover) },
  /* Штатных сцен растительность автора не нашла (имена не игры) — его собственные модели; у фонарей сцены нет вовсе. */
  { applies: (job) => ownModels.OWN_MODEL_KINDS.includes(job.kind) && typeof job.render === "function", handle: ownModelsRoute },
  { applies: (job) => SCENE_KINDS.has(job.kind) && job.kind !== "mapping", handle: () => null },
  {
    applies: (job) => job.kind === "arenas",
    handle: (job) => arenaCover(job, named(job.files, PART_COVER_FILES.arenas)),
  },
  { applies: (job) => job.kind === "water", handle: waterRoute },
  { applies: (job) => job.kind === "hudcolor", handle: hudColourRoute },
  { applies: (job) => job.kind === "font", handle: fontRoute },
  { applies: (job) => job.kind === "clouds", handle: cloudsRoute },
  { applies: (job) => job.kind === "interiors", handle: interiorRoute },
  { applies: () => true, handle: ownRoute },
  { applies: (job) => job.kind === "fast-entry", handle: fastEntryRoute },
  { applies: (job) => job.kind === "tracers" && job.fxFrames && typeof job.render === "function", handle: tracerRoute },
  { applies: (job) => painters.PAINTED_KINDS[job.kind], handle: (job) => painters.paintPartCover(job.kind, job.own) },
  { applies: (job) => WINDOW_KINDS.has(job.kind), handle: windowRoute },
  { applies: (job) => job.kind === "climbs", handle: async (job) => (await climbCover.climbCoverPng(job.own)) || NEXT },
  { applies: (job) => PLACE_HANDLERS.has(job.kind), handle: placesRoute },
  { applies: (job) => job.kind === "large-map-vector", handle: vectorRoute },
  /* Растр карты паузы пуст (NICK REDUX V4): игрок видит вектор — его плитки положил этап обложек (`big-map-blank-tiles.js`), кадр векторный. */
  {
    applies: (job) => job.kind === "large-map" && blankRasterTiles(job.own || []) && vectorTileFiles(job.files).length > 0,
    handle: (job) => vectorRoute({ ...job, own: vectorTileFiles(job.files) }),
  },
  { applies: (job) => job.kind === "reticle", handle: reticleRoute },
  /* Растр и вектор у части оба — кадр как карта паузы в игре: вектор поверх растра (`layeredRoute`). */
  { applies: (job) => job.kind === "large-map" && vectorLayerFiles(job.files || []).length > 0, handle: layeredRoute },
  { applies: () => true, handle: tilesRoute },
];

/*
 * Доп. кадры семейств (05.12.2026): у части (любой вид из `FAMILY_PART_KINDS`: маппинг, оптимизация, места, арена, ангар…; зовёт её проход семейств печи, `cover-stage.js: familyPass`) с авторскими банкоматами или остановками — по кадру на семейство, модели автора рядом, как у плитки мастерской
 * (`workshop-row-cover.js`). Кадр ложится в галерею части с подписью «Банкоматы» / «Остановки» (`saveRenderedGallery`, подпись у кадра своя), обложка части не меняется.
 * Ответ — `[{ bytes, caption, name }]`.
 */
export async function familyGallery(job, deps = {}) {
  const { render, files = [], name = "" } = job;
  if (!wantsFamilyPass(job.kind) || typeof render !== "function" || !hasFamilyModelFile(files)) return [];
  const say = (...parts) => debug(name, "доп. кадры семейств:", ...parts);
  const shots = await workshopRowShots({ ...job, files }, { say, deps });
  return shots.map(({ family, caption, count, png }) => ({ bytes: png, caption, name: familyFrameName(family, count) }));
}

async function draw({
  kind,
  render,
  files = [],
  name = "",
  sheets = null,
  hallCover,
  hint = "",
  onGallery = null,
  onStaged = null,
  fxFrames = false,
  fxClip = false,
  fxLoop = false,
  hitKit = null,
  fxView = "",
  onFramed = null,
  onFxNote = null,
  radar = [],
  radarStrict = false,
  radarZoom = null,
  radarMask = null,
  radarAuthor = false,
  palette = "game",
  hudColours: sheetColours = null,
  state = null,
  spot = null,
  keptLook = null,
  exact = false,
  shelf = "",
  borrow = null,
}) {
  const job = { kind, render, files, name, sheets, hallCover, hint, onGallery, onStaged, ...(borrow ? { borrow } : {}) };
  Object.assign(job, { fxFrames, fxClip, fxLoop, hitKit, fxView, onFramed, onFxNote, radar, radarStrict, radarZoom, radarMask, radarAuthor, palette, hudColours: sheetColours, state, spot, keptLook, exact });
  if (shelf) job.shelf = String(shelf);
  for (const route of ROUTES) {
    const outcome = route.applies(job) ? await route.handle(job) : NEXT;
    if (outcome !== NEXT) return withMarksNote(outcome, job.marksNote);
  }
  return null;
}

/* Запись о метках (`worldMarksRoute`) едет с ответом части: у кадра меток — рядом с кадром, у прежнего вида (схема зон, значки залазов) — с пометкой `fallback`. Байты кадра те же. */
export function withMarksNote(outcome, note) {
  if (!note || !outcome) return outcome;
  if (outcome instanceof Uint8Array) return { png: outcome, marks: note };
  return { ...outcome, marks: note };
}

export async function renderPartCover(options) {
  return shapeAnswer(await draw(options), options?.detail);
}
