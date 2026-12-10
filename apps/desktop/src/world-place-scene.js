/*
 * Место мира по координатам — сцена 3D-кадра из игры игрока (ТЗ владельца 01.11.2026: «чтобы там рисовалось это здание, этот ландшафт, и человек мог
 * пролетать… один в один, без размазанных и дырявых текстур»).
 *
 * Прежде кусок местности собирал скрипт подготовки в поставку (`prepare-zones-territory.mjs`, по мегабайту на место) и ужимал сетки: здания рассыпались на
 * осколки с чёрными дырами. Здесь — как у «Интерьеров» (`recolor-shops-scene.js`): сцену собирает Astral Desktop на машине игрока, из его файлов и целиком,
 * без ужатия, и держит в своём кэше; в поставке Rockstar нет ни сетки, ни листа. Ответ — тот же файл `ARS1`, что читает общий кадр.
 *
 *   1. Какие карты задевают круг — оглавление `world-place-table.js` (имя и рамка; читать все десять тысяч карт — минуты).
 *   2. Карты и типы читаются действующей копией по имени (`game-file-index.js`: правка дополнения → дополнение → update → база) — так, как их видит игра.
 *   3. Сущности — HD и ORPHANHD (`world-place-rules.js`), крупные плиты земли ищутся дальше круга; экземпляры интерьеров у середины — с их вещами.
 *   4. Сетки — высший уровень детализации, материал — как его рисует игра (`shopMaterialClass`, земля — четыре слоя с маской), лист — где его ищет игра:
 *      зашитый в модель, её `+hidr`, словарь архетипа и выше по `gtxd`, у каждого — `+hi` раньше обычного.
 *   5. Сетки одного материала клеятся по клеткам плана: кадр не рисует то, что вне взгляда, и не платит вызовом за каждую сущность.
 *   6. Вода — плоскости `water.xml`: у моря в игре моделей нет, и подпись кадра говорит, что поверхность показана плоскостью.
 *   7. Обвод бизвара, ВЗХ или порта (`outline`) — обе линии целиком, из файлов набора рядом с приложением: в сцене зон поставки лежит только его угол.
 *   8. План (`plan`, `top`; ТЗ владельца 02.11.2026: «в двух метрах от зелёной зоны уже можешь делать черноту») — только сущности и треугольники, что задевают многоугольник
 *      и не выше потолка: у зелёной зоны это десятки моделей вместо тысяч сущностей круга. Дальше режет кадр.
 *
 * Дыры в кварталах (02.11.2026): их давало прежнее ужатие сцены — высокие сетки у края круга выбрасывались, треугольник судился по середине. Покрытие сверху на круге магазина: пусто 12,8 % клеток
 * до, 0,0 % после. Ни сеток, ни треугольников, что задевают сцену, сборка больше не выбрасывает.
 *
 * Начало сцены — точка `origin`, что дала просьба: так кадр знает, куда положить зоны, не читая ответ.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { keysFromDirectory, openRpfFile } from "@modovik/rpf7/node";
import { decodeTextureRef, joaat, readDrawable, readDrawableAt, readTextureDictionary } from "@modovik/rage-drawable";
import { openResourceWith, pointerAt, readPointerList } from "@modovik/ypt/resource-core";
import { TERRAIN_WEIGHTS, terrainWeights } from "@modovik/rage-drawable/terrain-weights";
import { inflateResource } from "@modovik/native-rs";
import { isShadowProxy, mloInstanceTransform, placementRotation, placementTransform } from "@modovik/climb-contract/recolor/placement";
import { ZONES } from "@modovik/climb-contract/recolor/zones";
import { archiveKeysDirectory, provisionArchiveSupport } from "./loader-provisioner.js";
import { openGameIndex } from "./game-file-index.js";
import { mloEntities, readMapData, readMapTypes } from "./project-interiors/meta.js";
import { diffuseOf, drawableRootAt, encodeShopScene, entityDrawnInView, shaderFileName, shaderVectors, shopMaterialClass } from "./recolor-shops-scene.js";
import { BIG_LOD_DIST, entityInReach, entityKey, entityTouchesPlan, mapsForPlace, modelInFrame, nearLevel, parseTxdParents, parseWorldMaps, planDistance, planPoints, planShape, triangleTouchesPlan } from "./world-place-rules.js";
import { WORLD_MAPS, WORLD_TXD_PARENTS, WORLD_TYPES } from "./world-place-table.js";
import { exteriorBuildingMatcher, exteriorCompact, exteriorFacadeNames, exteriorView, exteriorFingerprint, exteriorMatcher, exteriorPropsOf, isExteriorPlaceKey } from "./server-interiors/exterior-places.js";
import { facadeOf } from "./building-facade.js";
import { facadeViews } from "./model-cover-plan.js";
import { GRASS_TYPES, bladeColours, bladeNormals, bladePose, bothSides, boxGap, gatherGrass } from "./world-place-grass.js";

/* Меняется, когда меняется сборка места: кэш у игроков собирается заново. */
export const WORLD_PLACE_BUILDER = 16; /* 16: здание «Снаружи» мест `pack` и `unknown` — и штатные вещи кварталов подменённых моделей на участке, круг участка в части места (`reach`, край кадра); 15: «Снаружи» интерьеров серверов — здание у мест `pack` и `unknown` (подмены сервера, карты пака) и круг участка (`lot`, баг владельца 05.12); 14: с картами и типами пака «Снаружи» (packMaps, packTypes, ветка интерьеров 04.12); 13: сводная альфы 134 — сборщик main 10 (палитра деревьев, маски отрисовки, трава) вместе с сетками интерьеров (11–12) и картами пака у «Снаружи». 12: сводная альфы — трава пачек карт (main, 9) и сетки интерьеров (11) вместе. 11: треугольники сеток с вершинами не по порядку обращения больше не собираются из чужих вершин. */
/* Версия сцены «Снаружи» интерьеров серверов (запрос с `own`) сверх `WORLD_PLACE_BUILDER`: ключ кэша меняется только у неё, прочие места мира собираются
   заново не из-за неё. 1: ткани фрагментов — купола зонтов, навесы, флаги (`withFragmentCloths`, 06.12.2026). */
export const EXTERIOR_SCENE = 1;

const inflateRaw = inflateResource;
/* Круг места: предел запроса, м (самая большая зона — 770 м в длину; у зоны с планом круг — только рамка плана). */
export const PLACE_REACH = Object.freeze([3, 720]);
/* Карта игры с запасом: дальше просить нечего. */
const WORLD_LIMIT = 9000;
/* Треугольник берётся, если его рамка задевает круг на столько шире (м): край круга кадр гасит сам. */
const TRIM = 16;
/* План: метро и подвалы на столько ниже зоны (м) с земли не видны, а вершин в них, как в квартале. */
const PLAN_BELOW = 30;
/* Клетка склейки сеток (м) и предел вершин одной сетки кадра. */
const CELL = 96;
const MESH_VERTICES = 60_000;
/* Предел вершин сцены: дальше — вещи мельче и дальше от середины уступают (плиты земли, дома и дороги — никогда). */
const VERTEX_BUDGET = 4_500_000;
/* Интерьеры: вещи внутри — только у экземпляров не дальше стольких метров от середины и не больше стольких экземпляров: сквозь стёкла и двери. */
const INTERIOR_REACH = 180;
const INTERIOR_LIMIT = 12;
const INTERIOR_HEIGHT = 30;
/* Участок «Снаружи» (`lot`): столько мира за дальним углом здания, м — двор, тротуар и улица у входа. */
const LOT_MARGIN = 35;
/* Реквизит: модель повторяется столько раз и стоит дальше стольких метров от середины — дальним уровнем игры. */
const REPEATED_MODEL = 6;
const PROP_NEAR = 110;
/*
 * Потолок кэша мест по размеру (07.12, слово владельца: «сразу, а не через 10 секунд… и это для всего»). Прежде кэш помнил 14 сцен, а мест у одних зон
 * 188 (зелёные 164, запретные 21, обводы 3), и «Снаружи» интерьеров кладёт свои туда же: пятнадцатое место вытесняло первое, и возврат к зоне собирал её
 * заново (14–22 с в окне на ПК владельца, замер 07.12). Сцена — от мегабайта до 50 МБ; давно не открытые уходят, когда все вместе больше потолка.
 * `ASTRAL_PLACE_CACHE_MB` — свой потолок в мегабайтах (замер A/B).
 */
export const CACHE_BYTES = 1536 * 1024 * 1024;
export function cacheLimitBytes(env = process.env) {
  const mb = Number(env?.ASTRAL_PLACE_CACHE_MB);
  return Number.isFinite(mb) && mb > 0 ? Math.round(mb * 1024 * 1024) : CACHE_BYTES;
}
/*
 * Фоновая сборка (`input.background`: места соседних зон заранее, `zones-world.js`) — только когда ПК есть чем: свободной памяти не меньше, чем возьмёт
 * сборка этого места, и ещё `AHEAD_SPARE_MB` сверху (`aheadNeedMb`), места на диске не меньше `AHEAD_DISK_MB`, а кэш не у потолка — фон кэш не вытесняет.
 * Иначе ответ `{ skipped: true, low: true }`: окно идёт к следующему месту. Пик памяти сборки потоком (замер 07.12, процесс целиком): 1,2 ГБ при радиусе
 * 31 м, 2,2 ГБ при 152 м, 2,5 ГБ при 194 м — около 950 МБ + 8 МБ на метр радиуса. Запас — порог сторожа памяти ПК (ПК владельца вставал при 1,7 ГБ доступной).
 */
export const AHEAD_SPARE_MB = 1200;
export const AHEAD_DISK_MB = 4096;
export const aheadNeedMb = (request) => AHEAD_SPARE_MB + 950 + 8 * Math.max(0, Number(request?.reach) || 0);

/* Самплеры слоёв земли и маски смешения (`TextureSampler_layer1…3`, `lookupSampler`). */
const LAYER_SAMPLERS = Object.freeze([606121937, 831736502, 2025281789]);
const MASK_SAMPLER = 2295086480;
const PALETTE_SAMPLER = joaat("TintPaletteSampler") >>> 0;
const UV0 = joaat("globalAnimUV0") >>> 0;
const UV1 = joaat("globalAnimUV1") >>> 0;
/* «Изолента» Rockstar прячет свет в щелях, ночные наклейки днём не видны. */
const HIDDEN_TEXTURE = /ducttape/;
const NIGHT_ONLY = /^(decal_emissive_only|decal_emissivenight_only|emissive_additive_alpha|emissive_additive_uv_alpha)$/;
/* Шейдеры, что кадр не рисует (трава-мех, биллборды, персонажи). Хеши незнакомых шейдеров сюда не попадают: их решает корзина. */
const NOT_SHADER = /(grass|fur|billboard|ped_)/i;
/* У травы пачек (`world-place-grass.js`) шейдер травы — её собственный (`grass_batch`), мех и биллборды по-прежнему не рисуются. */
const NOT_SHADER_GRASS = /(fur|billboard|ped_)/i;
/* Класс материала травинки: вырез по альфе. Трава узнаётся по тому, что модель пришла из пачки карты, а не по общему списку шейдеров сборщика магазинов (его сверяет с Rust `shop-material-parity`). */
const GRASS_CLASS = Object.freeze({ alpha: "cutout", decal: false, dirt: false, mirror: false, glass: false, emission: 0, vertexAlpha: false, tint: false });
/*
 * Деревья и кусты с палитрой (`trees_*_tnt`): столбец палитры — синий канал ВТОРОГО цвета вершины, а не первого, как у вещей (`normal_spec_tnt`, `default_tnt`).
 * Доказано разбором вершинных шейдеров игры 03.12.2026: у всех пяти `trees_*_tnt`, что лежат в игре откомпилированными, выборка палитры берёт столбец из входа
 * «второй цвет», синий канал (у `normal_spec_tnt` и `default_tnt` — из первого); строка — `tintValue` сущности у тех и других. Первый цвет у листвы занят ветром и
 * затенением, его синий канал близок к нулю: по нему крона красилась левым, самым тёмным краем палитры (кусты у воды — в 1,2–5 раз темнее игры), а у палитр с
 * заливкой справа часть вершин попадала в заливку (бордовые кусты). `trees_normal_diffspec_tnt` в списке нет: откомпилированного шейдера у него в игре нет.
 * Таблица своя, по хешу имени шейдера и имени его файла `.sps`: общий список шейдеров сборщика магазинов (`recolor-shops-scene.js`) сверяется с Rust, его не трогаем.
 */
const TREE_PALETTE_SHADERS = new Set(
  ["trees_tnt", "trees_lod_tnt", "trees_normal_spec_tnt", "trees_normal_spec_camera_aligned_tnt", "trees_normal_spec_camera_facing_tnt"].flatMap((name) => [joaat(name) >>> 0, joaat(`${name}.sps`) >>> 0]),
);
/** Материал дерева с палитрой: столбец палитры берётся из второго цвета вершины. */
export const treePaletteMaterial = (material) => TREE_PALETTE_SHADERS.has(material?.shaderFileHash >>> 0) || TREE_PALETTE_SHADERS.has(material?.shaderHash >>> 0);

/*
 * Маска отрисовки модели внутри файла (`.ydr`, `.yft`): в каком проходе игра рисует эту часть. Файл дерева на высшем уровне держит ДВЕ модели: настоящую
 * (ствол, ветки, крона) и теневую копию (упрощённая крона без нормалей, копия ствола, копии веток) — и делит между ними проходы маской: у настоящей `0xFD`
 * (все, кроме второго бита), у копии `0xE2` (только второй бит). Кадр рисовал обе: копия кроны без нормалей и без палитры ложилась поверх настоящей
 * (пятая часть вершин листвы у меток).
 *
 * Чем доказано (чистая копия игры, 03.12.2026: 12 344 файла `.ydr`, 15,7 тысячи моделей): старшие три бита стоят у всех моделей до одной и ничего не выбирают;
 * у 95 % моделей маска `0xFF`; первого бита (`0x01`) нет у 151 модели, и все они — копии не для кадра: теневые (`0xE2`, `0xFE`: шейдеры теневых копий и копии
 * веток в деревьях, тень стакана, файлы `…_shdw`) и для отражений (`0xE4`, `0xE8`, `0xF0`…`0xFC`: файлы `…refprox…`, `…reflectproxy…`, `…_refl`,
 * `…emissive_proxy`, вторая модель здания с листом `…_superlod`). Куст без теневой копии с маской `0xFD` (`prop_bush_med_06`) в кадре игры виден — значит,
 * второй бит не кадр, а тень. По имени шейдера копию узнавать нельзя: шейдер теневой копии ствола без листа рисуется и в кадре (маска `0xE1` у крыш остановок),
 * а копии веток в теневой модели идут обычным шейдером выреза с листом.
 *
 * Нулевая маска — «не записана» (так у моделей образцов и своих): модель рисуется. В файлах игры нуля нет.
 */
const LEVEL_MODELS = Object.freeze({ high: 0x50, medium: 0x58, low: 0x60, veryLow: 0x68 });
const MODEL_MASK = 0x2c;
const MASK_IN_VIEW = 0x01;

/** Маски отрисовки моделей уровня детализации (`drawable.lod`) — по порядку `mesh.model` читателя моделей. Нет уровня — пусто. */
export function modelRenderMasks(resource, drawableAt, level) {
  const offset = LEVEL_MODELS[level];
  if (!(drawableAt >= 0) || offset === undefined) return [];
  const listAt = pointerAt(resource, drawableAt + offset);
  if (listAt < 0) return [];
  const { entries, count } = readPointerList(resource, listAt);
  const arrayAt = resource.at(entries);
  if (arrayAt < 0) return [];
  const masks = [];
  for (let slot = 0; slot < count; slot += 1) {
    const partAt = pointerAt(resource, arrayAt + slot * 8);
    if (partAt < 0) continue;
    masks.push(partAt + MODEL_MASK < resource.data.length ? resource.view.getUint8(partAt + MODEL_MASK) : 0);
  }
  return masks;
}

/** Рисует ли игра модель с такой маской в кадре: нужен первый бит; ноль и «маски нет» — рисует. */
export const modelInView = (mask) => !mask || (mask & MASK_IN_VIEW) !== 0;

/*
 * Ткани фрагмента (`.yft`, environment cloth): купол зонта, навес, флаг — не часть тела модели, а свой рисунок рядом с ним. Список тканей — у корня фрагмента
 * (+0x60: указатель и число), рисунок ткани — +0x18 у ткани (тот же, что у фрагмента +0xF8). Игра рисует ткань вместе с телом; сцена брала одно тело, и у
 * зонтов террасы штаба армянской мафии был только каркас (слово владельца 06.12.2026: «зонтики дырявые»). Ткань в файле — одна сторона граней (купол
 * `prop_parasol_05`: все 16 м² смотрят вверх), а игра её видит с обеих: в сцену она идёт двумя сторонами.
 */
const FRAGMENT_CLOTHS = 0x60;
const CLOTH_DRAWABLE = 0x18;
const CLOTH_LIMIT = 8;

/** Адреса рисунков тканей фрагмента в файле, по порядку списка. Не фрагмент или тканей нет — пусто. */
export function fragmentClothRoots(resource) {
  const rootAt = resource.at(resource.root);
  if (!(rootAt >= 0) || rootAt + FRAGMENT_CLOTHS + 12 > resource.data.length) return [];
  const { entries, count } = readPointerList(resource, rootAt + FRAGMENT_CLOTHS);
  const arrayAt = resource.at(entries);
  if (!(arrayAt >= 0)) return [];
  const roots = [];
  for (let slot = 0; slot < Math.min(count, CLOTH_LIMIT); slot += 1) {
    const clothAt = pointerAt(resource, arrayAt + slot * 8);
    const drawableAt = clothAt < 0 ? -1 : pointerAt(resource, clothAt + CLOTH_DRAWABLE);
    if (drawableAt >= 0) roots.push(drawableAt);
  }
  return roots;
}

const nextIndex = (values, of) => values.reduce((most, value) => Math.max(most, of(value) + 1), 0);

/**
 * Тело фрагмента вместе с тканями. `levels` — уровни тела `[{ drawable, masks }]` (ближний и дальний), `vectors` — параметры шейдеров тела по номеру.
 * Сетки ткани идут следом за сетками каждого уровня (`cloth: true`): номера шейдеров — после шейдеров тела, номера моделей — после моделей уровня, их маски и
 * параметры — на этих номерах. Ответ — `{ levels, vectors, embedded }` (`embedded` — вшитые листы тканей); тканей нет — те же уровни и параметры.
 */
export function withFragmentCloths(resource, levels, vectors, roots = fragmentClothRoots(resource)) {
  const cloths = [];
  for (const at of roots) {
    try {
      const drawable = readDrawableAt(resource, at);
      if (drawable.meshes.some((mesh) => mesh.indices?.length)) cloths.push({ drawable, masks: modelRenderMasks(resource, at, drawable.lod), vectors: shaderVectors(resource, at) });
    } catch {
      /* ткань не прочиталась — тело без неё, как раньше */
    }
  }
  return mergeFragmentCloths(levels, vectors, cloths);
}

/** Слияние тела и прочитанных тканей (`[{ drawable, masks, vectors }]`) — см. `withFragmentCloths`. */
export function mergeFragmentCloths(levels, vectors, cloths) {
  if (!cloths.length) return { levels, vectors, embedded: [] };
  const allVectors = [...vectors];
  let shaders = Math.max(vectors.length, ...levels.map(({ drawable }) => Math.max(drawable.materials?.length || 0, nextIndex(drawable.meshes, (mesh) => mesh.shaderIndex))));
  const shaderBase = cloths.map((cloth) => {
    const base = shaders;
    cloth.vectors.forEach((params, index) => {
      allVectors[base + index] = params;
    });
    shaders = base + Math.max(cloth.vectors.length, cloth.drawable.materials?.length || 0, nextIndex(cloth.drawable.meshes, (mesh) => mesh.shaderIndex));
    return base;
  });
  const merged = levels.map(({ drawable, masks }) => {
    const meshes = [...drawable.meshes];
    const allMasks = [...masks];
    let models = Math.max(masks.length, nextIndex(drawable.meshes, (mesh) => mesh.model));
    cloths.forEach((cloth, index) => {
      cloth.masks.forEach((mask, model) => {
        allMasks[models + model] = mask;
      });
      for (const mesh of cloth.drawable.meshes) meshes.push({ ...mesh, shaderIndex: shaderBase[index] + mesh.shaderIndex, model: models + mesh.model, cloth: true });
      models += Math.max(cloth.masks.length, nextIndex(cloth.drawable.meshes, (mesh) => mesh.model));
    });
    return { drawable: { ...drawable, meshes }, masks: allMasks };
  });
  return { levels: merged, vectors: allVectors, embedded: cloths.flatMap((cloth) => cloth.drawable.embeddedTextures || []) };
}

const WATER_ARCHIVE = "common.rpf";
const WATER_FILE = "data/levels/gta5/water.xml";
const WATER_COLOUR = "#2f6f95";
const WATER_OPACITY = 0.6;

const round = (value, digits = 2) => Number(Number(value).toFixed(digits));

function meanColour(rgba) {
  let r = 0;
  let g = 0;
  let b = 0;
  const count = Math.max(1, rgba.length / 4);
  for (let at = 0; at < rgba.length; at += 4) {
    r += rgba[at];
    g += rgba[at + 1];
    b += rgba[at + 2];
  }
  return `#${[r, g, b].map((value) => Math.round(value / count).toString(16).padStart(2, "0")).join("")}`;
}

/* Матрица места сущности: точка модели → мир (3×4), `turn` — поворот нормали (3×3). Точка на вершину через функцию здесь стоила бы миллионов массивов. */
function matrixOf(place) {
  const o = place([0, 0, 0]);
  const x = place([1, 0, 0]);
  const y = place([0, 1, 0]);
  const z = place([0, 0, 1]);
  return [x[0] - o[0], y[0] - o[0], z[0] - o[0], o[0], x[1] - o[1], y[1] - o[1], z[1] - o[1], o[1], x[2] - o[2], y[2] - o[2], z[2] - o[2], o[2]];
}
function turnOf(turn) {
  const x = turn([1, 0, 0]);
  const y = turn([0, 1, 0]);
  const z = turn([0, 0, 1]);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/**
 * Сетка модели на месте сущности, в осях сцены (Y-вверх `rage-drawable` → Z-вверх игры, минус начало сцены). Вершины вне места отсекаются по треугольникам:
 * `area` — радиус круга или план (`planShape`), `floor` и `top` — ниже и выше этих высот треугольник не берётся.
 * Ответ — `{ positions, normals, uvs, uvs1, colours, colours1, indices, centre }` или `null`, если на месте ничего нет.
 */
export function placeMesh(mesh, matrix, turn, origin, area, floor = -Infinity, top = Infinity) {
  const count = mesh.positions.length / 3;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const source = mesh.positions;
  const sourceNormals = mesh.normals;
  for (let at = 0; at < count; at += 1) {
    const mx = source[at * 3];
    const my = -source[at * 3 + 2];
    const mz = source[at * 3 + 1];
    positions[at * 3] = matrix[0] * mx + matrix[1] * my + matrix[2] * mz + matrix[3] - origin[0];
    positions[at * 3 + 1] = matrix[4] * mx + matrix[5] * my + matrix[6] * mz + matrix[7] - origin[1];
    positions[at * 3 + 2] = matrix[8] * mx + matrix[9] * my + matrix[10] * mz + matrix[11] - origin[2];
    /* У листвы игры нормалей часто нет (её свет — свой шейдер): без нормали вершина смотрит вверх, а не чернеет. */
    normals[at * 3 + 2] = 1;
    if (sourceNormals) {
      const nx = sourceNormals[at * 3];
      const ny = -sourceNormals[at * 3 + 2];
      const nz = sourceNormals[at * 3 + 1];
      const wx = turn[0] * nx + turn[1] * ny + turn[2] * nz;
      const wy = turn[3] * nx + turn[4] * ny + turn[5] * nz;
      const wz = turn[6] * nx + turn[7] * ny + turn[8] * nz;
      const size = Math.hypot(wx, wy, wz);
      if (size > 1e-4) {
        normals[at * 3] = wx / size;
        normals[at * 3 + 1] = wy / size;
        normals[at * 3 + 2] = wz / size;
      }
    }
  }
  /* Отсечение — по всему треугольнику, не по середине: большой треугольник земли или стены с серединой снаружи оставлял дыру внутри. Лишнее гасит кадр. */
  const indices = mesh.indices;
  const plan = typeof area === "number" ? null : area;
  const limit = plan ? 0 : area * area;
  const kept = [];
  const used = new Int32Array(count).fill(-1);
  let vertices = 0;
  let sumX = 0;
  let sumY = 0;
  for (let at = 0; at + 2 < indices.length; at += 3) {
    const a = indices[at];
    const b = indices[at + 1];
    const c = indices[at + 2];
    const ax = positions[a * 3];
    const ay = positions[a * 3 + 1];
    const bx = positions[b * 3];
    const by = positions[b * 3 + 1];
    const cx = positions[c * 3];
    const cy = positions[c * 3 + 1];
    if (positions[a * 3 + 2] < floor && positions[b * 3 + 2] < floor && positions[c * 3 + 2] < floor) continue;
    if (positions[a * 3 + 2] > top && positions[b * 3 + 2] > top && positions[c * 3 + 2] > top) continue;
    if (plan) {
      if (!triangleTouchesPlan(plan, ax, ay, bx, by, cx, cy)) continue;
    } else {
      const dx = Math.max(Math.min(ax, bx, cx), 0, -Math.max(ax, bx, cx));
      const dy = Math.max(Math.min(ay, by, cy), 0, -Math.max(ay, by, cy));
      if (dx * dx + dy * dy > limit) continue;
    }
    for (const index of [a, b, c]) {
      if (used[index] < 0) {
        used[index] = vertices;
        vertices += 1;
        sumX += positions[index * 3];
        sumY += positions[index * 3 + 1];
      }
      kept.push(used[index]);
    }
  }
  if (!kept.length) return null;
  /* Вершины остаются на местах, только когда ни одна не отрезана и номера уже идут по порядку первого обращения. Иначе массивы переставляются под
     новые номера: у моделей, где вершины идут в другом порядке (так пишут модели серверов), треугольники собирались из чужих вершин — осколками. */
  const whole = vertices === count && used.every((slot, index) => slot === index);
  const pick = (array, size) => {
    if (!array) return null;
    const type = array instanceof Float32Array ? Float32Array : array.constructor;
    if (whole) return new type(array);
    const out = new type(vertices * size);
    for (let index = 0; index < count; index += 1) {
      const slot = used[index];
      if (slot < 0) continue;
      for (let part = 0; part < size; part += 1) out[slot * size + part] = array[index * size + part];
    }
    return out;
  };
  return {
    positions: whole ? positions : pick(positions, 3),
    normals: whole ? normals : pick(normals, 3),
    uvs: pick(mesh.uvs, 2),
    uvs1: pick(mesh.uvs1, 2),
    colours: pick(mesh.colours, 4),
    colours1: pick(mesh.colours1, 4),
    indices: Uint32Array.from(kept),
    centre: [sumX / vertices, sumY / vertices],
  };
}

/* Сетки одной клетки — одной: индексы со сдвигом, недостающие развёртки и цвета — нули и белый. */
export function joinMeshes(list) {
  if (list.length === 1) return list[0];
  const vertices = list.reduce((sum, mesh) => sum + mesh.positions.length / 3, 0);
  const indexCount = list.reduce((sum, mesh) => sum + mesh.indices.length, 0);
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uvs = list.some((mesh) => mesh.uvs) ? new Float32Array(vertices * 2) : null;
  const uvs1 = list.some((mesh) => mesh.uvs1) ? new Float32Array(vertices * 2) : null;
  const colours = list.some((mesh) => mesh.colours) ? new Float32Array(vertices * 4).fill(1) : null;
  const indices = new Uint32Array(indexCount);
  let vertex = 0;
  let index = 0;
  for (const mesh of list) {
    positions.set(mesh.positions, vertex * 3);
    normals.set(mesh.normals, vertex * 3);
    if (uvs && mesh.uvs) uvs.set(mesh.uvs, vertex * 2);
    if (uvs1 && mesh.uvs1) uvs1.set(mesh.uvs1, vertex * 2);
    if (colours && mesh.colours) colours.set(mesh.colours, vertex * 4);
    for (let at = 0; at < mesh.indices.length; at += 1) indices[index + at] = mesh.indices[at] + vertex;
    vertex += mesh.positions.length / 3;
    index += mesh.indices.length;
  }
  return { positions, normals, uvs, uvs1, colours, indices };
}

function boundsOf(meshes) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes)
    for (let at = 0; at < mesh.positions.length; at += 1) {
      const axis = at % 3;
      if (mesh.positions[at] < min[axis]) min[axis] = mesh.positions[at];
      if (mesh.positions[at] > max[axis]) max[axis] = mesh.positions[at];
    }
  return Number.isFinite(min[0]) ? { min, max } : { min: [0, 0, 0], max: [0, 0, 0] };
}

/** Квады воды `water.xml`: `[{ minX, maxX, minY, maxY, z }]`. */
export function parseWaterQuads(text) {
  const quads = [];
  for (const block of String(text || "").match(/<Item>[\s\S]*?<\/Item>/g) || []) {
    const value = (name) => Number(new RegExp(`<${name} value="([^"]+)"`).exec(block)?.[1]);
    const quad = { minX: value("minX"), maxX: value("maxX"), minY: value("minY"), maxY: value("maxY"), z: value("z") };
    if (Object.values(quad).every(Number.isFinite) && !/<IsInvisible value="true"/.test(block)) quads.push(quad);
  }
  return quads;
}

/* Плоскости воды в круге: квад обрезается по рамке круга. Вершины — углы квадов и сетка в 24 м, чтобы круг кадра обрезал край плавно. */
export function waterMesh(quads, origin, reach) {
  const positions = [];
  const indices = [];
  for (const quad of quads) {
    const x0 = Math.max(quad.minX - origin[0], -reach);
    const x1 = Math.min(quad.maxX - origin[0], reach);
    const y0 = Math.max(quad.minY - origin[1], -reach);
    const y1 = Math.min(quad.maxY - origin[1], reach);
    if (x1 <= x0 || y1 <= y0) continue;
    const z = quad.z - origin[2];
    const base = positions.length / 3;
    positions.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  if (!positions.length) return null;
  const normals = new Float32Array(positions.length);
  for (let at = 2; at < normals.length; at += 3) normals[at] = 1;
  return { positions: Float32Array.from(positions), normals, uvs: null, indices: Uint32Array.from(indices) };
}

/**
 * Чтение мира для сборки: оглавление и таблица один раз на поток. `read(адрес)` — байты файла игры.
 * `names` — имена файлов игры (для поиска модели по хешу имени).
 */
export function worldReader(index) {
  const fileNames = new Map();
  for (const name of index.names()) {
    const match = /^(.+)\.(ydr|yft|ydd|ytd|ytyp|ymap)$/.exec(name);
    if (!match) continue;
    const hash = joaat(match[1]) >>> 0;
    const known = fileNames.get(hash) || {};
    known[match[2]] = match[1];
    fileNames.set(hash, known);
  }
  const typeNames = WORLD_TYPES.split("|");
  const maps = parseWorldMaps(WORLD_MAPS);
  const parents = parseTxdParents(WORLD_TXD_PARENTS);
  const parentNames = new Map();
  for (const [child, parent] of parents) {
    parentNames.set(joaat(child) >>> 0, child);
    parentNames.set(joaat(parent) >>> 0, parent);
  }
  return {
    index,
    typeNames,
    maps,
    parents,
    nameOf: (hash, ext) => fileNames.get(hash >>> 0)?.[ext] || null,
    txdNameOf: (hash) => fileNames.get(hash >>> 0)?.ytd || parentNames.get(hash >>> 0) || null,
  };
}

/**
 * Сцена места: `{ origin: [x, y, z], reach, plan?, top? }` в осях игры; с `plan` — только то, что задевает этот многоугольник (`world-place-rules.js`) и лежит не выше `top` м над началом сцены. Ответ — `{ bounds, parts, materials, textures, meshes, report }` как у `recolor-shops-scene.js`.
 * `onTexture(entry)` — необязательный крюк: зовётся с каждой новой записью `textures` в миг, когда она появилась (в том же порядке, что в ответе). По нему нить листов начинает читать
 * листы, пока сборка ещё идёт (`stock-building.js`, сеанс `part-sheets.js: sheetsOpen`); на сборку он не влияет.
 * `grass` — `{ eye: [x, y, z], only? }` в осях игры: добавить траву пачек карт (`world-place-grass.js`) не дальше дальности пачки от глаза `eye`; с `only` — собрать одну траву, без сущностей
 * (кадр меток выбирает ракурс по сцене без травы и докладывает траву по найденному глазу). Без `grass` сцена прежняя.
 * `keep` (05.12.2026, слово владельца: обложки полки «Мегамолл» — здание без окружения, как у ALLIANCE V3) — отбор сущностей: `({ name, archetype, place })` → `true`, если модель
 * идёт в сцену. С ним интерьеры и вода в сцену не идут — только то, что отбор пропустил. Без `keep` — мир места целиком, как прежде.
 */
/** Дальний край вещи от середины круга по земле, м: углы рамки типа (`bbMin`, `bbMax`) на месте вещи; рамки нет — сама точка вещи. */
export function farCorner(archetype, place, point, centre) {
  const low = archetype?.bbMin;
  const high = archetype?.bbMax;
  let far = Math.hypot(point[0] - centre[0], point[1] - centre[1]);
  if (!low || !high || low.every((value, axis) => value === high[axis])) return far;
  for (let corner = 0; corner < 8; corner += 1) {
    const at = place([corner & 1 ? high[0] : low[0], corner & 2 ? high[1] : low[1], corner & 4 ? high[2] : low[2]]);
    far = Math.max(far, Math.hypot(at[0] - centre[0], at[1] - centre[1]));
  }
  return far;
}

export async function buildWorldPlaceMeshes({ origin, reach, plan = null, top = Infinity, outline = "", zonesRoot = "", own = null, props = [], noFacadeCopies = false, overrides = null, packMaps = [], packTypes = [], packInteriors = [], facadeModels = [], compact = false, view = null, grass = null, keep = null, packOwn = false, lot = false, cloths = false }, world, { log = () => {}, onTexture = null } = {}) {
  const { index, parents, typeNames } = world;
  /* `overrides` — файлы, что подменяет пак («Снаружи» интерьера сервера): имя файла → `{ at, bytes }`. Модель, словарь, карта и типы берутся оттуда вместо игры. */
  const sourceOf = async (file) => {
    const mine = overrides?.get(file);
    if (mine) return mine;
    const at = index.lookup(file);
    return at ? { at, bytes: await index.read(at) } : null;
  };
  /* Файлы пака, которых в игре нет (модели и словари вещей из карт пака, `packMaps`): имя по хешу — после имён игры. */
  const packFiles = new Map();
  for (const file of overrides?.keys() || []) {
    const match = /^(.+)\.(ydr|yft|ydd|ytd)$/.exec(file);
    if (!match) continue;
    const hash = joaat(match[1]) >>> 0;
    packFiles.set(hash, { ...(packFiles.get(hash) || {}), [match[2]]: match[1] });
  }
  const nameOf = (hash, ext) => world.nameOf(hash, ext) || packFiles.get(hash >>> 0)?.[ext] || null;
  const txdNameOf = (hash) => world.txdNameOf(hash) || packFiles.get(hash >>> 0)?.ytd || null;
  const started = Date.now();
  const lap = (label, since) => log(`${label}: ${Date.now() - since} мс`);
  const centre = [origin[0], origin[1]];
  const shape = plan ? planShape(plan) : null;
  let area = shape || reach + TRIM;
  const floor = shape ? -PLAN_BELOW : -Infinity;
  const report = { maps: 0, types: 0, entities: 0, interiors: 0, models: 0, missingModels: 0, noColour: 0, notInView: 0, cloths: 0, sheets: 0, missingSheets: 0, dropped: 0, vertices: 0, triangles: 0, meshes: 0, water: false, grassMaps: 0, grassBlades: 0, grassFar: 0, grassCut: 0, grassDropped: 0, grassNoModel: 0, grassTriangles: 0, ms: {} };

  /* Карты и типы — действующими копиями. */
  let since = Date.now();
  const wanted = grass?.only ? [] : mapsForPlace(world.maps, centre, reach);
  const types = new Map();
  const typeFiles = new Set();
  /* Типы пака — первыми: архетип, что сервер переопределил, берётся его. */
  for (const file of packTypes) typeFiles.add(String(file).replace(/\.ytyp$/i, ""));
  for (const map of wanted) for (const id of map.types) typeFiles.add(typeNames[id]);
  if (grass) typeFiles.add(GRASS_TYPES);
  for (const name of typeFiles) {
    try {
      const bytes = (await sourceOf(`${name}.ytyp`))?.bytes;
      if (!bytes) continue;
      for (const archetype of readMapTypes(bytes).archetypes) {
        const key = archetype.name >>> 0;
        if (!types.has(key)) types.set(key, archetype);
      }
      report.types += 1;
    } catch {
      /* чужой файл типов — без него */
    }
  }
  report.ms.types = Date.now() - since;
  lap("типы", since);

  since = Date.now();
  const picked = new Map();
  /* Свои вещи (`own`): сетки по одной вещи, номера — по порядку; части и сетки собираются после обвода. */
  const ownPlaced = [];
  const interiors = [];
  /* Дальний угол своих вещей от середины, м: по нему — круг участка (`lot`). */
  let ownFar = -1;
  const take = (entity, archetype, place, turn, tint, forceOwn = false) => {
    const hash = entity.archetype >>> 0;
    const name = nameOf(archetype?.assetName || hash, "ydr") || nameOf(archetype?.assetName || hash, "yft") || nameOf(hash, "ydr") || nameOf(hash, "yft");
    if (!name || !modelInFrame(name)) return;
    if (noFacadeCopies && FACADE_COPY.test(name)) return;
    if (!entityDrawnInView(entity.flags)) return;
    if (isShadowProxy(archetype)) return;
    if (keep && !keep({ name, archetype, place })) return;
    const worldPoint = place([0, 0, 0]);
    if (shape && !entityTouchesPlan(shape, origin, archetype, place, worldPoint)) return;
    const key = entityKey(name, worldPoint);
    const previous = picked.get(key);
    if (previous && !(name.startsWith("hei_") && !previous.name.startsWith("hei_"))) return;
    /* `own(имя модели, тип, точка в мире, хеш)` — вещь «своя» (`true`): она не клеится по клеткам, а идёт отдельной частью с номером (выбирается по одной, как вещь интерьера).
       `"block"` — штатная вещь квартала здания: своя, только если стоит на участке своих вещей (ниже, после круга участка). */
    const verdict = forceOwn || (typeof own === "function" ? own(name, archetype, worldPoint, hash) : false);
    const mine = verdict === true;
    if (mine) ownFar = Math.max(ownFar, farCorner(archetype, place, worldPoint, centre));
    picked.set(key, { name, archetype, matrix: matrixOf(place), turn: turnOf(turn), tint, lodDist: archetype?.lodDist || 0, distance: Math.hypot(worldPoint[0] - centre[0], worldPoint[1] - centre[1]), own: mine, ...(verdict === "block" ? { block: true } : {}), at: worldPoint });
  };
  /* Карты игры у места (подменённую сервером — его копией) и карты самого пака (`packMaps`: вещи здания, которых в игре нет). */
  const packOnly = packMaps.map((file) => ({ name: String(file).replace(/\.ymap$/i, ""), pack: true })).filter((map) => !wanted.some((one) => one.name === map.name));
  for (const map of [...wanted, ...packOnly]) {
    let data = null;
    try {
      const bytes = (await sourceOf(`${map.name}.ymap`))?.bytes;
      if (!bytes) continue;
      data = readMapData(bytes);
    } catch {
      continue;
    }
    report.maps += 1;
    for (const entity of data.entities) {
      if (!nearLevel(entity.lodLevel)) continue;
      const archetype = types.get(entity.archetype >>> 0) || null;
      if (!entityInReach(entity.position, archetype?.lodDist || 0, centre, reach)) continue;
      if (archetype?.mlo) {
        if (keep) continue;
        if (shape && !entityTouchesPlan(shape, origin, archetype, mloInstanceTransform(entity), entity.position)) continue;
        interiors.push({ entity, archetype, distance: Math.hypot(entity.position[0] - centre[0], entity.position[1] - centre[1]) });
        continue;
      }
      /* Вещи карт самого пака (`packOwn`, «Снаружи» здания не из игры) — часть здания: их ставит сервер у своего корпуса. */
      take(entity, archetype, placementTransform(entity), placementRotation(entity), entity.tintValue, packOwn && map.pack === true);
    }
  }
  /* Пропсы сервера (`props`, реестр): стоят в карте пака, не игры; модели — штатные игры. Каждый — своя вещь с номером, как детали здания. */
  for (const prop of props) {
    const entity = { archetype: joaat(String(prop.name)) >>> 0, flags: 0, position: prop.position, rotation: prop.rotation, scaleXY: prop.scale || 1, scaleZ: prop.scale || 1 };
    if (!entityInReach(entity.position, 0, centre, reach)) continue;
    take(entity, types.get(entity.archetype) || null, placementTransform(entity), placementRotation(entity), 0, true);
  }
  const placeRooms = (instance, archetype) => {
    report.interiors += 1;
    const outer = mloInstanceTransform(instance);
    const turnOuter = placementRotation({ ...instance, rotation: instance.rotation[3] === 1 && !instance.rotation[0] && !instance.rotation[1] && !instance.rotation[2] ? [0, 0, 0, 1] : [-instance.rotation[0], -instance.rotation[1], -instance.rotation[2], instance.rotation[3]] });
    for (const child of mloEntities(archetype)) {
      const childType = types.get(child.archetype >>> 0) || null;
      const inner = placementTransform(child);
      const turnInner = placementRotation(child);
      take(child, childType, (point) => outer(inner(point)), (vector) => turnOuter(turnInner(vector)), child.tintValue);
    }
  };
  /*
   * Помещения самого интерьера сервера (`packInteriors`: его MLO по месту из карт пака, тип — из `packTypes`) — всегда и первыми, без предела соседних: у
   * здания, что подменил сервер, окна, рамы, двери и заглушки проёмов живут в MLO, без него снаружи на их месте дыры (штаб армянской мафии, 06.12.2026).
   */
  const ownRooms = new Set();
  if (!keep)
    for (const place of packInteriors) {
      const hash = Number(place?.hash) >>> 0;
      const archetype = types.get(hash) || null;
      if (!archetype?.mlo || !Array.isArray(place.position) || !Array.isArray(place.rotation)) continue;
      ownRooms.add(`${hash}:${place.position.map((value) => Math.round(value)).join(",")}`);
      placeRooms({ archetype: hash, flags: 0, position: place.position, rotation: place.rotation, scaleXY: 1, scaleZ: 1 }, archetype);
    }
  /* Интерьеры у середины: сквозь витрины и двери видно, что внутри (без них — чёрная пустота за стеклом). */
  interiors.sort((a, b) => a.distance - b.distance);
  for (const { entity: instance, archetype, distance } of interiors.slice(0, INTERIOR_LIMIT)) {
    if (distance > INTERIOR_REACH) break;
    /* Подземные и подвешенные интерьеры дополнений (склады и бункеры под портом на глубине −39 м) с улицы не видны. */
    if (Math.abs(instance.position[2] - origin[2]) > INTERIOR_HEIGHT) continue;
    if (ownRooms.has(`${instance.archetype >>> 0}:${instance.position.map((value) => Math.round(value)).join(",")}`)) continue;
    placeRooms(instance, archetype);
  }
  /*
   * Участок (`lot`, «Снаружи» интерьеров серверов; слово владельца 05.12.2026: «достаточно вот этого участка, вокруг него круг»): круг — до дальнего угла
   * своих вещей и `LOT_MARGIN` за ним, но не шире прежнего. Чужие вещи дальше выпадают до чтения моделей и словарей: соседние кварталы, дороги и деревья
   * кадр не читает. Нет своих вещей — круг прежний.
   */
  if (lot && ownFar >= 0 && !shape) {
    const lotReach = Math.min(reach, Math.ceil(ownFar + LOT_MARGIN));
    let cut = 0;
    if (lotReach < reach) {
      for (const [key, item] of picked) {
        if (item.own || entityInReach(item.at, item.lodDist, centre, lotReach)) continue;
        picked.delete(key);
        cut += 1;
      }
      report.lot = { from: Math.round(reach), reach: lotReach, cut };
      log(`участок: круг ${Math.round(reach)} → ${lotReach} м, чужих вещей убрано ${cut}`);
      reach = lotReach;
      area = reach + TRIM;
      /* Обрезанные кругом куски оставляли бы лишние листы: окно читает все листы сцены. */
      compact = true;
    }
  }
  /*
   * Квартал здания (`own` → `"block"`, `exteriorBuildingMatcher`): штатные вещи квартала карты подменённых сервером моделей — земля участка, навесы, перила,
   * лестницы — свои, если стоят на участке своих вещей (в круге после `lot`), и красятся со зданием (ведущая 05.12.2026). Дома того же квартала дальше —
   * окружение. Участок считается только по своим вещам: квартал его не раздвигает.
   */
  if (ownFar >= 0) for (const item of picked.values()) if (item.block && !item.own && item.distance <= reach) item.own = true;
  /* Трава пачек карт: не дальше дальности пачки от глаза кадра, ближние первыми (`world-place-grass.js`). Каждая модель травинки — своя запись `grassByModel`: у неё свои шейдер и цвет. */
  const grassByModel = new Map();
  if (grass) {
    const eye = Array.isArray(grass.eye) ? grass.eye : [origin[0], origin[1], origin[2]];
    const radius = reach + TRIM;
    const inside = shape ? (x, y) => planDistance(shape, x - origin[0], y - origin[1]) <= 1 : (x, y) => Math.hypot(x - centre[0], y - centre[1]) <= radius;
    const touches = shape
      ? (min, max) => max[0] >= shape.box[0] + origin[0] - 1 && min[0] <= shape.box[2] + origin[0] + 1 && max[1] >= shape.box[1] + origin[1] - 1 && min[1] <= shape.box[3] + origin[1] + 1
      : (min, max) => boxGap(min, max, centre[0], centre[1]) <= radius;
    const found = await gatherGrass(index, { eye, inside, touches });
    report.grassMaps = found.maps;
    report.grassFar = found.far;
    report.grassCut = found.cut;
    for (const blade of found.blades) {
      const archetype = types.get(blade.archetype >>> 0) || null;
      const name = nameOf(archetype?.assetName || blade.archetype, "ydr") || nameOf(archetype?.assetName || blade.archetype, "yft") || nameOf(blade.archetype, "ydr") || nameOf(blade.archetype, "yft");
      if (!name) {
        report.grassNoModel += 1;
        continue;
      }
      if (!grassByModel.has(name)) grassByModel.set(name, []);
      grassByModel.get(name).push({ name, archetype, blade, grass: true, tint: 0, lodDist: blade.lodDist, distance: Math.hypot(blade.x - centre[0], blade.y - centre[1]) });
    }
    lap(`трава: карт ${found.maps}, в месте ${found.blades.length + found.cut}, дальше дальности ${found.far}, отброшено потолком ${found.cut}`, since);
  }
  report.entities = picked.size;
  report.ms.maps = Date.now() - since;
  lap(`карты ${report.maps}, сущностей ${picked.size}, интерьеров ${report.interiors}`, since);

  /* Модели: все места одной модели подряд — модель читается один раз и сразу отпускается. */
  since = Date.now();
  const byModel = new Map();
  for (const item of picked.values()) {
    if (!byModel.has(item.name)) byModel.set(item.name, []);
    byModel.get(item.name).push(item);
  }
  /* Словари: кэш на сборку. */
  const dictionaries = new Map();
  const dictionary = async (file) => {
    if (dictionaries.has(file)) return dictionaries.get(file);
    let found = null;
    try {
      const source = await sourceOf(file);
      if (source) {
        const refs = readTextureDictionary(openResourceWith(new Uint8Array(source.bytes), inflateRaw));
        found = { at: source.at, refs: new Map(refs.map((ref) => [ref.name.toLowerCase(), ref])) };
      }
    } catch {
      found = null;
    }
    dictionaries.set(file, found);
    return found;
  };
  /* Лист — где его ищет игра; у каждого словаря сперва его `+hi`: без него лист в разы мельче, и кадр «мылит». */
  const locateCache = new Map();
  const locate = async (texture, model) => {
    const key = `${model.name}|${model.txd}|${texture}`;
    if (locateCache.has(key)) return locateCache.get(key);
    let result = null;
    for (const suffix of ["+hidr", "+hifr"]) {
      const hi = await dictionary(`${model.name}${suffix}.ytd`);
      const ref = hi?.refs.get(texture);
      if (ref) {
        result = { at: hi.at, ref };
        break;
      }
    }
    if (!result) {
      const embedded = model.embedded?.get(texture);
      if (embedded) result = { at: model.at, ref: embedded };
    }
    if (!result) {
      let txd = model.txd ? txdNameOf(model.txd) : null;
      const seen = new Set();
      while (txd && !seen.has(txd) && !result) {
        seen.add(txd);
        for (const file of [`${txd}+hi.ytd`, `${txd}.ytd`]) {
          const found = await dictionary(file);
          const ref = found?.refs.get(texture);
          if (ref) {
            result = { at: found.at, ref };
            break;
          }
        }
        txd = parents.get(txd) || null;
      }
    }
    locateCache.set(key, result);
    return result;
  };
  const textures = [];
  const textureIndex = new Map();
  const colours = new Map();
  const colourOf = (where) => {
    const key = `${where.at}|${where.ref.name}`;
    if (!colours.has(key)) {
      let value = "#8b7d61";
      try {
        value = meanColour(decodeTextureRef(where.ref, { maxSize: 32 }).rgba);
      } catch {
        /* лист не прочитался: кадр покажет средний цвет земли */
      }
      colours.set(key, value);
    }
    return colours.get(key);
  };
  const textureOf = (where, name) => {
    const key = `${where.at}|${name}`;
    if (!textureIndex.has(key)) {
      textureIndex.set(key, textures.length);
      const entry = { name: `g:${where.at.split("/").pop()}:${name}`, game: where.at, texture: name };
      textures.push(entry);
      onTexture?.(entry);
    }
    return textureIndex.get(key);
  };

  const materials = [];
  const materialIndex = new Map();
  /* Материал → клетка → сетки. */
  const cells = new Map();
  let spent = 0;

  /* Сначала плиты земли, дома и дороги, потом реквизит от середины наружу: предел вершин, если и случится, заберёт дальнюю мелочь, а не землю. */
  const order = [...byModel.entries()].sort((a, b) => {
    const big = (list) => Math.max(...list.map((item) => item.lodDist));
    const near = (list) => Math.min(...list.map((item) => item.distance));
    return big(b[1]) >= BIG_LOD_DIST === big(a[1]) >= BIG_LOD_DIST ? near(a[1]) - near(b[1]) : big(b[1]) - big(a[1]);
  });
  /* Трава — после всего остального: предел вершин заберёт её, а не землю. */
  order.push(...grassByModel.entries());

  const palettes = new Map();
  const paletteOf = async (where) => {
    const key = `${where.at}|${where.ref.name}`;
    if (!palettes.has(key)) {
      let pixels = null;
      try {
        pixels = decodeTextureRef(where.ref, { level: 0 });
      } catch {
        pixels = null;
      }
      palettes.set(key, pixels);
    }
    return palettes.get(key);
  };

  for (const [name, list] of order) {
    const grassModel = Boolean(list[0].grass);
    let model = null;
    for (const ext of ["ydr", "yft"]) {
      try {
        const source = await sourceOf(`${name}.${ext}`);
        if (!source?.bytes) continue;
        const { at, bytes } = source;
        const resource = openResourceWith(new Uint8Array(bytes), inflateRaw);
        const drawable = readDrawable(resource, { inflateRaw, kind: ext }).drawables[0];
        if (drawable) {
          /* Реквизит, что стоит сотнями (контейнеры порта: 2,8 млн вершин у одной модели), вдали — его дальним уровнем игры: это модель художника, а не ужатие, и дыр в ней нет. */
          const repeated = list.length >= REPEATED_MODEL || /^(prop_|p_|v_)/.test(name);
          const far = !grassModel && repeated && list.some((item) => item.distance > PROP_NEAR) ? readDrawable(resource, { inflateRaw, kind: ext, lod: "low" }).drawables[0] : null;
          const rootAt = drawableRootAt(resource, ext);
          /* Модели не для кадра (теневые копии, копии для отражений) — по маске отрисовки модели в файле. Травинки пачек не проверяются: их рисует пачка, не сущность. */
          const bodyMasks = grassModel ? [] : modelRenderMasks(resource, rootAt, drawable.lod);
          report.notInView += drawable.meshes.filter((mesh) => mesh.indices?.length && !modelInView(bodyMasks[mesh.model])).length;
          /* Ткани фрагмента (купол зонта, навес, флаг) — к обоим уровням тела, у «Снаружи» интерьеров серверов (`cloths`). Обложки мира (зоны, залазы, маппинг) собираются без них, как прежде: там ткань — подъём версий их вида. */
          const levels = [{ drawable, masks: bodyMasks }, ...(far ? [{ drawable: far, masks: modelRenderMasks(resource, rootAt, far.lod) }] : [])];
          const whole = cloths && ext === "yft" && !grassModel ? withFragmentCloths(resource, levels, shaderVectors(resource, rootAt)) : { levels, vectors: shaderVectors(resource, rootAt), embedded: [] };
          report.cloths += whole.levels[0].drawable.meshes.length - drawable.meshes.length;
          model = {
            name,
            at,
            drawable: whole.levels[0].drawable,
            far: far ? whole.levels[1].drawable : null,
            masks: whole.levels[0].masks,
            farMasks: far ? whole.levels[1].masks : [],
            txd: list[0].archetype?.textureDictionary >>> 0 || 0,
            embedded: new Map([...whole.embedded, ...(drawable.embeddedTextures || [])].map((ref) => [ref.name.toLowerCase(), ref])),
            vectors: whole.vectors,
          };
          break;
        }
      } catch {
        /* модель не прочиталась — в кадре её не будет */
      }
    }
    if (!model) {
      report.missingModels += 1;
      continue;
    }
    report.models += 1;
    /* Материалы модели — один раз на все её места. */
    const looks = new Map();
    const lookOf = async (mesh) => {
      if (looks.has(mesh.shaderIndex)) return looks.get(mesh.shaderIndex);
      const material = mesh.material;
      const vectors = model.vectors[mesh.shaderIndex] || {};
      const shader = shaderFileName(material);
      const named = `${material?.shader || ""} ${material?.shaderFile || ""}`;
      let look = null;
      const kind = NIGHT_ONLY.test(shader) || (grassModel ? NOT_SHADER_GRASS : NOT_SHADER).test(named) ? null : grassModel ? GRASS_CLASS : shopMaterialClass(material, vectors);
      const samplers = new Map((material?.samplers || []).filter((sampler) => sampler.texture).map((sampler) => [sampler.sampler >>> 0, sampler.texture.toLowerCase()]));
      const diffuse = diffuseOf(material);
      if (kind && !HIDDEN_TEXTURE.test(diffuse) && diffuse) {
        const layerNames = LAYER_SAMPLERS.map((hash) => samplers.get(hash) || null);
        const maskName = samplers.get(MASK_SAMPLER) || null;
        const terrain = layerNames.some(Boolean);
        const sheet = async (texture) => {
          if (!texture) return null;
          const where = await locate(texture, model);
          if (!where) {
            report.missingSheets += 1;
            return null;
          }
          return { where, slot: textureOf(where, texture) };
        };
        const base = await sheet(diffuse);
        const paletteName = kind.tint ? samplers.get(PALETTE_SAMPLER) : null;
        const paletteAt = paletteName ? await locate(paletteName, model) : null;
        const pixels = paletteAt ? await paletteOf(paletteAt) : null;
        if (terrain) {
          const layers = [base?.slot ?? null];
          for (const layer of layerNames) layers.push((await sheet(layer))?.slot ?? null);
          const mask = await sheet(maskName);
          const key = `t|${layers.join(",")}|${mask?.slot ?? ""}`;
          if (!materialIndex.has(key)) {
            materialIndex.set(key, materials.length);
            materials.push({ id: key, name: diffuse, alpha: "opaque", group: "terrain", doubleSided: false, colour: base ? colourOf(base.where) : "#8b7d61", texture: base?.slot ?? null, terrain: { layers, mask: mask?.slot ?? null, weights: TERRAIN_WEIGHTS } });
          }
          look = { slot: materialIndex.get(key), terrain: true, mask: Boolean(mask), vectors };
        } else {
          /* Ночное свечение днём не горит: окна — обычным листом. */
          const emission = /night/.test(shader) ? 0 : kind.emission;
          /* Трава: цвет вершины — цвет экземпляра пачки с весом вершины модели (`bladeColours`), лист на него умножается; листья двусторонние. */
          const vertex = Boolean(pixels) || kind.vertexAlpha || grassModel;
          const key = [base?.slot ?? `c:${diffuse}`, kind.alpha, kind.decal ? 1 : 0, kind.dirt ? 1 : 0, kind.mirror ? 1 : 0, emission, vertex ? 1 : 0, ...(grassModel ? ["g"] : [])].join("|");
          if (!materialIndex.has(key)) {
            materialIndex.set(key, materials.length);
            materials.push({
              id: key,
              name: diffuse,
              alpha: kind.alpha,
              ...(kind.decal ? { decal: true } : {}),
              ...(kind.dirt ? { dirt: true } : {}),
              ...(kind.mirror ? { mirror: true } : {}),
              ...(emission ? { emissive: true, emission } : {}),
              ...(vertex ? { vertex: true } : {}),
              ...(kind.decal || kind.dirt || kind.glass ? { through: true } : {}),
              /* Трава — односторонний материал: обе стороны листа уже в сетке (`bothSides`) с нормалью земли. Тень трава принимает, но не бросает: в кадре
                 игры (сверка vzh 03.12.2026) поле освещено сплошь, тень лежит только от деревьев и кустов; со своей тенью густая трава гасила себя на треть. */
              doubleSided: !grassModel && kind.alpha === "blend" && !kind.decal,
              ...(grassModel ? { noCast: true } : {}),
              colour: base ? colourOf(base.where) : "#9a958c",
              texture: base && !kind.mirror ? base.slot : null,
            });
          }
          look = { slot: materialIndex.get(key), vertex, tinted: Boolean(pixels), pixels, second: Boolean(pixels) && treePaletteMaterial(material), vertexAlpha: kind.vertexAlpha, vectors };
        }
      } else report.noColour += 1;
      looks.set(mesh.shaderIndex, look);
      return look;
    };
    for (const item of list) {
      if (grassModel ? spent > VERTEX_BUDGET : spent > VERTEX_BUDGET && item.lodDist < BIG_LOD_DIST && !nearLarge(item)) {
        if (grassModel) report.grassDropped += 1;
        else report.dropped += 1;
        continue;
      }
      const level = model.far && item.distance > PROP_NEAR ? model.far : model.drawable;
      const pose = item.blade ? bladePose(item.blade) : item;
      const masks = level === model.far ? model.farMasks : model.masks;
      let taken = false;
      for (const mesh of level.meshes) {
        if (!mesh.indices?.length) continue;
        /* Теневая копия кроны и ствола, копия для отражений: игра в кадре её не рисует (`modelRenderMasks`). До материала дело не доходит: лист копии в сцену не едет. */
        if (!modelInView(masks[mesh.model])) continue;
        const look = await lookOf(mesh);
        if (!look) continue;
        const placed = placeMesh(mesh, pose.matrix, pose.turn, origin, area, floor, top);
        if (!placed) continue;
        /* Ткань фрагмента в файле — одна сторона граней, игра видит её с обеих (`withFragmentCloths`). */
        if (mesh.cloth) placed.indices = bothSides(placed.indices);
        if (grassModel) {
          taken = true;
          placed.normals = bladeNormals(item.blade, placed.positions.length / 3);
          placed.indices = bothSides(placed.indices);
          report.grassTriangles += placed.indices.length / 3;
        }
        materials[look.slot].area = (materials[look.slot].area || 0) + surfaceOf(mesh);
        applyGlobalUv(placed, look.vectors);
        if (look.terrain) {
          if (!look.mask) placed.uvs1 = null;
          /* Веса слоёв — из второго цвета вершины (ТЗ 10.11.2026, земля как в игре): в сцену они идут в цветах вершин (`terrainWeights`). */
          placed.colours = terrainWeights(placed);
        } else {
          placed.uvs1 = null;
          /* Столбец палитры: у деревьев — из второго цвета вершины (`TREE_PALETTE_SHADERS`), у вещей — из первого. */
          placed.colours = grassModel ? bladeColours(item.blade.colour, placed.positions.length / 3, placed.colours1) : look.vertex ? vertexColours(placed.colours, look, item.tint, placed.positions.length / 3, look.second ? placed.colours1 : placed.colours) : null;
        }
        spent += placed.positions.length / 3;
        if (item.own) {
          ownPlaced.push({ item, placed, slot: look.slot });
          continue;
        }
        const cell =`${Math.floor(placed.centre[0] / CELL)},${Math.floor(placed.centre[1] / CELL)}`;
        let byCell = cells.get(look.slot);
        if (!byCell) {
          byCell = new Map();
          cells.set(look.slot, byCell);
        }
        if (!byCell.has(cell)) byCell.set(cell, []);
        byCell.get(cell).push(placed);
      }
      if (taken) report.grassBlades += 1;
    }
  }
  if (grass) log(`трава: травинок в кадре ${report.grassBlades}, без модели ${report.grassNoModel}, не влезло в предел вершин ${report.grassDropped}, треугольников ${report.grassTriangles}`);
  report.ms.models = Date.now() - since;
  lap(`модели ${report.models}, вершин ${spent}`, since);

  since = Date.now();
  const meshes = [];
  for (const [slot, byCell] of cells) {
    for (const list of byCell.values()) {
      let group = [];
      let count = 0;
      const flush = () => {
        if (!group.length) return;
        const joined = joinMeshes(group);
        meshes.push({ positions: joined.positions, normals: joined.normals, uvs: joined.uvs, ...(joined.uvs1 ? { uvs1: joined.uvs1 } : {}), ...(joined.colours ? { colours: joined.colours } : {}), indices: joined.indices, material: slot, part: 0 });
        group = [];
        count = 0;
      };
      for (const mesh of list) {
        const size = mesh.positions.length / 3;
        if (count + size > MESH_VERTICES) flush();
        group.push(mesh);
        count += size;
      }
      flush();
    }
    byCell.clear();
  }
  cells.clear();

  /* Вода — плоскостями квадов, если они в круге: у моря в игре моделей нет. */
  let water = false;
  try {
    const text = grass?.only || keep ? null : await world.readWater?.();
    const mesh = text ? waterMesh(parseWaterQuads(text), origin, reach) : null;
    if (mesh) {
      water = true;
      materials.push({ id: "water", name: "water", alpha: "blend", colour: WATER_COLOUR, opacity: WATER_OPACITY, doubleSided: true });
      meshes.push({ ...mesh, material: materials.length - 1, part: 0 });
    }
  } catch {
    /* файла воды нет — кадр без неё */
  }
  report.water = water;
  /* Обвод: линии — материалы зон, как у сцены зон: кадр красит их так же. */
  const zoneParts = [];
  if (outline && zonesRoot) {
    for (const { zone, meshes: lines } of await outlineMeshes(outline, origin, zonesRoot)) {
      let part = zoneParts.findIndex((item) => item.id === zone.part);
      if (part < 0) {
        part = zoneParts.length;
        zoneParts.push({ id: zone.part });
      }
      materials.push({ id: zone.id, name: zone.id, alpha: "blend", colour: zone.modColour, opacity: zone.modAlpha / 255, shader: "default", texture: null });
      for (const line of lines) meshes.push({ ...line, material: materials.length - 1, part: part + 1 });
    }
  }
  /* Свои вещи — каждая своей частью с номером (`entity`): кадр выбирает их по одной, части — по листам. Группа `furniture`, как вещи интерьера. */
  const ownParts = [];
  let facadeView = null;
  if (ownPlaced.length) {
    const byItem = new Map();
    for (const entry of ownPlaced) {
      if (!byItem.has(entry.item)) byItem.set(entry.item, []);
      byItem.get(entry.item).push(entry);
    }
    const base = 1 + zoneParts.length;
    for (const [item, list] of byItem) {
      const part = base + ownParts.length;
      const own = [];
      for (const { placed, slot } of list) {
        const mesh = { positions: placed.positions, normals: placed.normals, uvs: placed.uvs, ...(placed.uvs1 ? { uvs1: placed.uvs1 } : {}), ...(placed.colours ? { colours: placed.colours } : {}), indices: placed.indices, material: slot, part };
        meshes.push(mesh);
        own.push(mesh);
      }
      const box = boundsOf(own);
      ownParts.push({ id: `e${ownParts.length}`, entity: ownParts.length, group: "furniture", model: item.name, own: false, bounds: { min: box.min.map((value) => round(value)), max: box.max.map((value) => round(value)) }, at: item.at.map((value) => round(value)) });
    }
    report.own = ownParts.map((one) => ({ entity: one.entity, model: one.model, at: one.at }));
    /* Главный фасад своих моделей (`building-facade.js`): кадр «Снаружи» встаёт на него, здание — на весь кадр, как в редакторе Мегамолла. Нет фасада (мало стен) — общий вид. */
    try {
      const walls = facadeWalls(ownPlaced, facadeModels).map(({ placed }) => placed);
      const found = view ? null : facadeOf(walls.map(({ positions, indices }) => ({ positions, indices })));
      const plan = view ? { view: givenView(view, boundsOf(walls)) } : found ? facadeViews(found, 0) : null;
      if (plan?.view) facadeView = JSON.parse(JSON.stringify(plan.view, (_key, value) => (typeof value === "number" ? Math.round(value * 100) / 100 : value)));
    } catch {
      facadeView = null;
    }
  }
  /* `compact` — без материалов и листов, которых не берёт ни одна сетка: окно их иначе читает все. */
  const kept = compact ? compactScene(meshes, materials, textures) : { materials, textures };
  report.sheets = kept.textures.length;
  report.meshes = meshes.length;
  for (const mesh of meshes) {
    report.vertices += mesh.positions.length / 3;
    report.triangles += mesh.indices.length / 3;
  }
  const bounds = boundsOf(meshes);
  const roundedBox = (box) => ({ min: box.min.map((value) => round(value)), max: box.max.map((value) => round(value)) });
  report.ms.total = Date.now() - started;
  return {
    bounds,
    parts: [
      { id: WORLD_PLACE_PART, bounds: roundedBox(bounds), ...(water ? { water: true } : {}), ...(facadeView ? { facade: facadeView } : {}), ...(report.lot ? { reach: report.lot.reach } : {}) },
      ...zoneParts.map((part, index) => ({ id: part.id, bounds: roundedBox(boundsOf(meshes.filter((mesh) => mesh.part === index + 1))) })),
      ...ownParts,
    ],
    materials: kept.materials,
    textures: kept.textures,
    meshes,
    report,
  };

  function nearLarge(item) {
    return item.distance <= reach * 0.45;
  }
}

/**
 * Только то, что берут сетки: материалы и листы заводятся до обрезки кругом, и у обрезанных кусков они остаются лишними. Номера у сеток
 * переписываются на месте. Ответ — `{ materials, textures }`.
 */
export function compactScene(meshes, materials, textures) {
  const keptMaterials = [];
  const keptTextures = [];
  const materialAt = new Map();
  const textureAt = new Map();
  const slot = (value) => {
    if (value === null || value === undefined) return value;
    if (!textureAt.has(value)) {
      textureAt.set(value, keptTextures.length);
      keptTextures.push(textures[value]);
    }
    return textureAt.get(value);
  };
  for (const mesh of meshes) {
    if (!materialAt.has(mesh.material)) {
      const material = materials[mesh.material];
      materialAt.set(mesh.material, keptMaterials.length);
      keptMaterials.push({
        ...material,
        ...(material.texture === undefined ? {} : { texture: slot(material.texture) }),
        ...(material.terrain ? { terrain: { ...material.terrain, layers: material.terrain.layers.map(slot), mask: slot(material.terrain.mask) } } : {}),
      });
    }
    mesh.material = materialAt.get(mesh.material);
  }
  return { materials: keptMaterials, textures: keptTextures };
}

/* Y-вверх `rage-drawable` → Z-вверх игры. */
const toGameInto = (source, target, at, shift) => {
  target[at] = source[at] + shift[0];
  target[at + 1] = -source[at + 2] + shift[1];
  target[at + 2] = source[at + 1] + shift[2];
};

/**
 * Обе линии обвода целиком (`outline` — часть сцены зон: `bizvar`, `vzhzone`, `porta`) в осях сцены: `[{ zone, meshes }]`. Файлы — модели набора Astral; нет файла — линии
 * нет, а кадр покажет её угол из сцены зон.
 */
export async function outlineMeshes(outline, origin, zonesRoot, read = fs.readFile) {
  const out = [];
  for (const zone of ZONES.filter((item) => item.part === outline && item.line)) {
    const meshes = [];
    for (const target of zone.targets) {
      const bytes = await read(path.join(zonesRoot, target.file)).catch(() => null);
      if (!bytes) continue;
      const shift = [0, 1, 2].map((axis) => zone.position[axis] + target.origin[axis] - origin[axis]);
      const drawable = readDrawable(openResourceWith(new Uint8Array(bytes), inflateRaw), { inflateRaw, kind: "ydr" }).drawables[0];
      for (const mesh of drawable?.meshes || []) {
        const names = (mesh.material?.samplers || []).map((sampler) => String(sampler.texture || "").toLowerCase());
        if (!names.includes(String(target.texture).toLowerCase())) continue;
        const positions = new Float32Array(mesh.positions.length);
        const normals = new Float32Array(mesh.positions.length);
        for (let at = 0; at + 2 < positions.length; at += 3) {
          toGameInto(mesh.positions, positions, at, shift);
          normals[at + 2] = 1;
        }
        meshes.push({ positions, normals, uvs: mesh.uvs ? new Float32Array(mesh.uvs) : null, indices: Uint32Array.from(mesh.indices) });
      }
    }
    if (meshes.length) out.push({ zone, meshes });
  }
  return out;
}

/* Часть сцены места: по ней кадр отличает её от сцены зон. */
export const WORLD_PLACE_PART = "world-place";

/* Поверхность сетки модели, м²: материал по ней просит лист нужного размера. Считается один раз на сетку модели, масштаб сущности не считается. */
const surfaces = new WeakMap();
function surfaceOf(mesh) {
  if (surfaces.has(mesh)) return surfaces.get(mesh);
  const { positions, indices } = mesh;
  let area = 0;
  for (let at = 0; at + 2 < indices.length; at += 3) {
    const a = indices[at] * 3;
    const b = indices[at + 1] * 3;
    const c = indices[at + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  surfaces.set(mesh, area);
  return area;
}

function applyGlobalUv(mesh, vectors) {
  const a = vectors?.[UV0];
  const b = vectors?.[UV1];
  const uvs = mesh.uvs;
  if (!uvs || !a || !b || (a[0] === 1 && a[1] === 0 && a[2] === 0 && b[0] === 0 && b[1] === 1 && b[2] === 0)) return;
  for (let at = 0; at < uvs.length; at += 2) {
    const u = uvs[at];
    const v = uvs[at + 1];
    uvs[at] = a[0] * u + a[1] * v + a[2];
    uvs[at + 1] = b[0] * u + b[1] * v + b[2];
  }
}

/**
 * Цвета вершин материала: палитра тинта (столбец — синий канал цвета вершины, строка — `tintValue` сущности) и альфа вершины. `source` — первый цвет вершин
 * (альфа — из него), `columns` — цвет, чей синий канал выбирает столбец палитры: у вещей — первый, у деревьев с палитрой — второй (`treePaletteMaterial`).
 * Нет нужного цвета у модели — палитра не красит: вершины белые.
 */
export function vertexColours(source, look, tint, count, columns = source) {
  const colours = new Float32Array(count * 4).fill(1);
  const pixels = look.pixels;
  const row = pixels ? Math.max(0, Math.min(pixels.height - 1, Number(tint) || 0)) : 0;
  for (let at = 0; at < count; at += 1) {
    if (pixels && columns) {
      const column = Math.max(0, Math.min(pixels.width - 1, Math.round(columns[at * 4 + 2] * 255)));
      const pixel = (row * pixels.width + column) * 4;
      colours[at * 4] = pixels.rgba[pixel] / 255;
      colours[at * 4 + 1] = pixels.rgba[pixel + 1] / 255;
      colours[at * 4 + 2] = pixels.rgba[pixel + 2] / 255;
    }
    if (look.vertexAlpha && source) colours[at * 4 + 3] = source[at * 4 + 3];
  }
  return colours;
}

/* Части обводов, чьи линии может попросить кадр. */
const OUTLINES = new Set(ZONES.filter((zone) => zone.line).map((zone) => zone.part));

/*
 * Копии фасада для офисов Import/Export (`…_impexpproxy_<часть>`, `…_impexpemproxy_<часть>`): игра показывает их из самого офиса, а в кадре здания они лежат
 * поверх корпуса с зазором в миллиметры и дерутся с ним по глубине белыми разводами. Убираются только по просьбе с `noFacadeCopies` (места серверных
 * интерьеров): остальные кадры мира и их кэш не меняются, правило отбора (`world-place-rules.js`) и его копия в движке — тоже.
 */
const FACADE_COPY = /_impexp(?:em)?proxy/;

/** Просьба окна — проверенная: `{ origin, reach, outline, plan?, top?, noFacadeCopies? }` или `null`. */
export function placeRequest(input) {
  const origin = Array.isArray(input?.origin) ? input.origin.map(Number) : [];
  const reach = Number(input?.reach);
  if (origin.length !== 3 || !origin.every((value) => Number.isFinite(value) && Math.abs(value) <= WORLD_LIMIT)) return null;
  if (!Number.isFinite(reach) || reach < PLACE_REACH[0] || reach > PLACE_REACH[1]) return null;
  const outline = OUTLINES.has(String(input?.outline || "")) ? String(input.outline) : "";
  const plan = input?.plan === undefined || input?.plan === null ? null : planPoints(input.plan, PLACE_REACH[1] * 2);
  if (input?.plan && !plan) return null;
  const top = Number(input?.top);
  const own = isExteriorPlaceKey(input?.own) ? String(input.own) : "";
  return { origin: origin.map((value) => round(value, 1)), reach: Math.round(reach), outline, ...(own ? { own } : {}), ...(plan ? { plan } : {}), ...(plan && Number.isFinite(top) && Math.abs(top) <= WORLD_LIMIT ? { top: round(top, 1) } : {}), ...(input?.noFacadeCopies === true ? { noFacadeCopies: true } : {}), ...packFilesOf(input?.packMaps, "ymap", "packMaps"), ...packFilesOf(input?.packTypes, "ytyp", "packTypes"), ...packRoomsOf(input?.packInteriors) };
}

/* Помещения интерьера сервера у «Снаружи» (`packInteriors`: `[{ hash, position, rotation }]`, MLO по месту из карт пака) — часть ключа кэша сцены. */
const PACK_ROOMS = 8;
function packRoomsOf(list) {
  if (!Array.isArray(list)) return {};
  const rooms = [];
  for (const item of list) {
    const hash = Number(item?.hash);
    const position = Array.isArray(item?.position) ? item.position.slice(0, 3).map(Number) : [];
    const rotation = Array.isArray(item?.rotation) ? item.rotation.slice(0, 4).map(Number) : [];
    if (!Number.isInteger(hash) || position.length !== 3 || rotation.length !== 4) continue;
    if (!position.every((value) => Number.isFinite(value) && Math.abs(value) <= WORLD_LIMIT) || !rotation.every((value) => Number.isFinite(value) && Math.abs(value) <= 1.01)) continue;
    rooms.push({ hash: hash >>> 0, position: position.map((value) => round(value, 2)), rotation: rotation.map((value) => round(value, 5)) });
    if (rooms.length >= PACK_ROOMS) break;
  }
  return rooms.length ? { packInteriors: rooms } : {};
}

/* Карты и типы пака у «Снаружи» интерьера сервера (`packMaps`, `packTypes`): имена файлов без путей, по порядку — часть ключа кэша сцены. */
const PACK_FILE = /^[a-z0-9_\-+.@]{1,96}$/;
function packFilesOf(list, ext, field) {
  if (!Array.isArray(list)) return {};
  const names = [...new Set(list.map((name) => String(name).toLowerCase()).filter((name) => PACK_FILE.test(name) && name.endsWith(`.${ext}`)))].sort().slice(0, 256);
  return names.length ? { [field]: names } : {};
}

const sha = (text) => createHash("sha256").update(text).digest("hex");

/* Отпечаток игры: все архивы, что читает оглавление. Другая версия игры — другая сцена. */
async function gameStamp(gameRoot) {
  const parts = [];
  const top = await fs.readdir(gameRoot).catch(() => []);
  for (const name of top.filter((item) => /^x64[a-z]?\.rpf$/i.test(item)).sort()) {
    const stat = await fs.stat(path.join(gameRoot, name)).catch(() => null);
    if (stat) parts.push(`${name}:${stat.size}:${Math.round(stat.mtimeMs)}`);
  }
  const update = await fs.stat(path.join(gameRoot, "update", "update.rpf")).catch(() => null);
  if (update) parts.push(`update:${update.size}:${Math.round(update.mtimeMs)}`);
  const packs = path.join(gameRoot, "update", "x64", "dlcpacks");
  for (const pack of (await fs.readdir(packs).catch(() => [])).filter((item) => !/^astral_/i.test(item)).sort()) {
    const stat = await fs.stat(path.join(packs, pack, "dlc.rpf")).catch(() => null);
    if (stat) parts.push(`${pack}:${stat.size}:${Math.round(stat.mtimeMs)}`);
  }
  return parts.join("|");
}

/** Море места: `world.readWater` читает `water.xml` игры (`rpfKeys` — разобранные ключи архивов). Зовут сборка мастерской и печь обложек. */
export function attachGameWater(world, gameRoot, rpfKeys) {
  world.readWater = async () => {
    const rpf = await openRpfFile(path.join(gameRoot, WATER_ARCHIVE), { keys: rpfKeys });
    try {
      return Buffer.from(await rpf.read(WATER_FILE)).toString("utf8");
    } finally {
      await rpf.close?.();
    }
  };
  return world;
}

/**
 * Сборка из файлов игры — то, что тяжело. Её зовёт поток (`world-place-worker.js`) и, в песочнице и тестах, сам `readWorldPlaceScene`.
 * `task = { origin, reach, plan?, gameRoot, keys, indexFile }`. Ответ — `{ bytes, report }` или `{ reason }`.
 */
/** Здание и участок «Снаружи» (`lot`, 05.12): `ASTRAL_EXTERIOR_LOT=0` — как до правки (здание только у мест игры, круг прежний), для замера A/B из одной сборки. */
export const exteriorLotOn = (env = process.env) => String(env?.ASTRAL_EXTERIOR_LOT ?? "").trim() !== "0";

export async function buildWorldPlaceBytes({ origin, reach, plan = null, top = Infinity, outline = "", zonesRoot = "", own = "", noFacadeCopies = false, overrides = null, packMaps = [], packTypes = [], packInteriors = [], gameRoot, keys, indexFile }, { log = () => {} } = {}) {
  const started = Date.now();
  const rpfKeys = await keysFromDirectory(keys || "");
  const index = await openGameIndex(gameRoot, { keys: rpfKeys, cacheFile: indexFile || null, log });
  const indexMs = Date.now() - started;
  log(`оглавление: ${indexMs} мс`);
  try {
    const world = worldReader(index);
    attachGameWater(world, gameRoot, rpfKeys);
    const lotOn = exteriorLotOn();
    const built = await buildWorldPlaceMeshes({ origin, reach, plan, top, outline, zonesRoot, own: lotOn ? exteriorBuildingMatcher(own) : exteriorMatcher(own), packOwn: lotOn && Boolean(own), lot: lotOn && Boolean(own), props: own ? exteriorPropsOf(own) : [], noFacadeCopies, overrides, packMaps, packTypes, packInteriors, facadeModels: own ? exteriorFacadeNames(own) : [], compact: own ? exteriorCompact(own) : false, view: own ? exteriorView(own) : null, cloths: Boolean(own) }, world, { log });
    if (!built.meshes.length) return { reason: WORLD_PLACE_EMPTY };
    const since = Date.now();
    const bytes = encodeShopScene(built, { level: 4, entities: Boolean(own) });
    built.report.ms.encode = Date.now() - since;
    built.report.ms.index = indexMs;
    built.report.bytes = bytes.length;
    return { bytes, report: built.report };
  } finally {
    await index.close?.().catch(() => {});
  }
}

/**
 * Обновить файл оглавления игры (`openGameIndex` пишет его сам, если архивы изменились) и закрыть оглавление. Это делает поток перед сборкой движком (`world-place-engine.js`):
 * движок читает файл, но сам его не строит. `task = { gameRoot, keys, indexFile }`.
 */
export async function indexWorldPlaceGame({ gameRoot, keys, indexFile }) {
  const index = await openGameIndex(gameRoot, { keys: await keysFromDirectory(keys || ""), cacheFile: indexFile || null });
  await index.close?.().catch(() => {});
}

/*
 * План зоны в потоке (`plan`, `top`; ТЗ 02.11.2026). Поток его не получал с 02.11: зелёные и запретные собираются кругом вокруг плана — сущностей в 10 раз
 * больше, листов в 2,5–4 раза (проба 07.12), а кадр лишнее всё равно срезает по плану. С планом листы кадра другие: большинство тех же или крупнее, но у
 * больших зон часть дальних мельче (у «Стройки» 9 листов 1024 → 128) — картинка не та, что сейчас. Поэтому поток (`world-place-host.js`) берёт план только за выключателем `ASTRAL_PLACE_PLAN=1`
 * (замер A/B), по умолчанию — как было. Решение включать — за ведущей.
 */
export const placePlanOn = (env = process.env) => String(env?.ASTRAL_PLACE_PLAN ?? "").trim() === "1";

export const WORLD_PLACE_EMPTY = "В этом месте файлов игры не нашлось — проверьте GTA V.";

export const WORLD_PLACE_OUT_OF_MEMORY ="Место не собралось из файлов вашей игры: не хватило памяти. Astral попробует снова, когда файлы игры изменятся.";

const building = new Map();

async function defaultZonesRoot() {
  const { recolorResourceRoot } = await import("./recolor-customizer.js");
  return recolorResourceRoot("zones");
}

/** Заданный угол камеры (`view: { yaw, pitch }`) на коробку стен — в том же виде, что найденный фасад. */
export const givenView = (view, box) => ({
  yaw: view.yaw,
  pitch: view.pitch,
  crop: true,
  zoom: 1,
  centre: box.min.map((value, axis) => (value + box.max[axis]) / 2),
  bounds: { min: [...box.min], max: [...box.max] },
});

/** Свои вещи, по стенам которых ищется фасад: названные в `facadeModels` (стены самого здания), а не названо ни одной из стоящих — все. */
export function facadeWalls(ownPlaced, facadeModels = []) {
  const named = ownPlaced.filter(({ item }) => facadeModels.includes(item.name));
  return named.length ? named : ownPlaced;
}

/* Отпечаток подмен пака для ключа кэша: имена, адреса и содержимое. */
const overridesStamp = (overrides) =>
  sha(JSON.stringify([...overrides].map(([name, one]) => [name, one.at, createHash("sha256").update(one.bytes).digest("hex")]).sort()));

/**
 * Сцена места для 3D-кадра: `input = { origin: [x, y, z], reach, plan?, gameRoot, keys? }` в осях игры. Ответ — `{ scene: ArrayBuffer, report?, cached? }` или
 * `{ scene: null, reason }`. Сцена держится в кэше Astral по месту, версии сборки и отпечатку игры: второе открытие — без сборки. `cachedOnly: true` — только
 * собранное: нет в кэше — `{ scene: null, notCached: true }` без сборки.
 */
export async function readWorldPlaceScene(input, stateDir, tools = {}) {
  const request = placeRequest(input);
  if (!request) return { scene: null, reason: "Такого места нет на карте игры." };
  const gameRoot = String(input?.gameRoot || "").trim();
  if (!gameRoot || !path.isAbsolute(gameRoot)) return { scene: null, reason: "Подключите GTA V: кадр собирается из файлов вашей игры." };
  const root = path.join(stateDir || os.tmpdir(), "world-place-scenes");
  const stamp = await gameStamp(gameRoot);
  if (!stamp) return { scene: null, reason: "Архивов игры нет в её папке — проверьте GTA V." };
  /* Подмены пака даёт только главный процесс (`tools.overrides`), не окно: файлы читает он сам. */
  const overrides = tools.overrides?.size ? tools.overrides : null;
  /* У здания интерьера сервера (`own`) в ключ идёт и отпечаток его записи реестра: правка списка моделей не отдаёт старую сцену. Остальные места — ключ прежний. */
  const key = sha(JSON.stringify([WORLD_PLACE_BUILDER, request, gameRoot.toLowerCase(), stamp, ...(request.own ? [exteriorFingerprint(request.own), EXTERIOR_SCENE] : []), ...(overrides ? [overridesStamp(overrides)] : []), ...(request.own && !exteriorLotOn() ? ["no-lot"] : []), ...(request.plan && placePlanOn() ? ["plan"] : [])])).slice(0, 32);
  const cacheFile = path.join(root, `${key}.bin`);
  const failedFile = path.join(root, `${key}.oom`);
  /*
   * Фон (`background`, 07.12): место заранее, пока человек смотрит другое. Готовое ложится в кэш, окну байты нужны, только чтобы прочитать листы заранее
   * (`withScene`); без них ответ — `{ scene: null, ready: true }`. Фон не освежает место в кэше (давность — по открытиям человеком) и не вытесняет кэш.
   */
  const background = input?.background === true;
  const answerOf = (result) => (background && !input?.withScene && result?.scene ? { scene: null, ready: true, ...(result.cached ? { cached: true } : {}) } : background && result?.scene ? { ...result, ready: true } : result);
  if (background && !input?.withScene && (await fs.stat(cacheFile).catch(() => null))) return { scene: null, ready: true, cached: true };
  const cached = await fs.readFile(cacheFile).catch(() => null);
  if (cached) {
    /* Свежая сцена уходит из кэша последней. */
    if (!background) {
      const now = new Date();
      await fs.utimes(cacheFile, now, now).catch(() => {});
    }
    return answerOf({ scene: cached.buffer.slice(cached.byteOffset, cached.byteOffset + cached.byteLength), cached: true });
  }
  /* Только из кэша (`cachedOnly`, 07.12): окно листает зоны и спрашивает, собрано ли место. Собранное уже отдано выше, несобранное здесь не собирается и к
     идущей сборке не присоединяется — его сборку окно попросит обычной просьбой, когда человек остановится (`zones-world.js`, `SETTLE_MS`). */
  if (input?.cachedOnly === true && !background) return { scene: null, notCached: true };
  if (await fs.stat(failedFile).catch(() => null)) return { scene: null, reason: WORLD_PLACE_OUT_OF_MEMORY };
  const running = building.get(cacheFile);
  if (running) {
    /* Человек ждёт то, что собиралось в фоне: сборка больше не фоновая (её не прервёт следующая просьба человека) и идёт первой. Очередь знает
       `build.promote` (`world-place-host.js`); `tools.promote` — подмена в тестах. */
    const wasAhead = running.task.background === true;
    if (!background) (tools.promote || tools.build?.promote)?.(running.task);
    const result = await running.job;
    /* Фон прервали раньше, чем человек к нему присоединился: место собирается заново, уже по его просьбе. */
    if (!background && wasAhead && result?.skipped) return readWorldPlaceScene(input, stateDir, tools);
    return answerOf(result);
  }
  if (background) {
    await fs.mkdir(root, { recursive: true }).catch(() => {});
    if (!(await roomForAhead(root, request, tools))) return { scene: null, skipped: true, low: true };
  }
  /* Задача сборки заводится сразу: человек, что придёт к этому же месту, пока ключи и папки готовятся, присоединяется к ней (`promote`). */
  const task = { ...request, gameRoot, indexFile: path.join(root, "game-index.json"), cacheFile, ...(overrides ? { overrides } : {}), ...(background ? { background: true } : {}) };
  const job = (async () => {
    const began = Date.now();
    task.keys = await archiveKeysDirectory({ keys: input?.keys, stateDir, provision: tools.archiveSupport || provisionArchiveSupport });
    /* Файлы набора зон рядом с приложением: путь знает главный процесс, поток его только читает. */
    task.zonesRoot = request.outline ? await (tools.zonesRoot || defaultZonesRoot)().catch(() => "") : "";
    /* `cacheFile` — куда движок кладёт сцену сам (`world-place-engine.js`, `ASTRAL_RUST_PLACE_SCENE=1`); сборка потоком JS его не читает. */
    await fs.mkdir(root, { recursive: true }).catch(() => {});
    const asked = Date.now();
    const built = tools.build ? await tools.build(task) : await buildWorldPlaceBytes(task);
    /* Замер по частям (07.12, `report.ms`): ключи и папки до сборки, весь вызов сборки (очередь и поток — внутри), запись в кэш; `sentAt` — когда ответ ушёл
       окну (передачу считает окно, `zones-world.js`). */
    const noteMs = (values) => built.report?.ms && Object.assign(built.report.ms, values);
    noteMs({ keys: asked - began, call: Date.now() - asked });
    if (built.outOfMemory) {
      await fs.writeFile(failedFile, "").catch(() => {});
      return { scene: null, reason: WORLD_PLACE_OUT_OF_MEMORY };
    }
    if (built.skipped) return { scene: null, reason: "", skipped: true };
    if (built.empty) return { scene: null, reason: WORLD_PLACE_EMPTY };
    if (built.file) {
      /* Сцену собрал и записал движок: файл уже в кэше. */
      const written = await fs.readFile(cacheFile).catch(() => null);
      if (written) {
        await trimCache(root, cacheFile);
        return { scene: written.buffer.slice(written.byteOffset, written.byteOffset + written.byteLength), report: built.report, engine: built.timings ?? null };
      }
      return { scene: null, reason: WORLD_PLACE_EMPTY };
    }
    if (!built.bytes) return { scene: null, reason: built.reason || WORLD_PLACE_EMPTY };
    const writing = Date.now();
    await fs.writeFile(cacheFile, built.bytes).catch(() => {});
    await trimCache(root, cacheFile);
    noteMs({ write: Date.now() - writing, sentAt: Date.now() });
    const bytes = built.bytes;
    /* Поток отдаёт сцену целым буфером (`world-place-host.js`): лишняя копия в десятки мегабайт не нужна. */
    const whole = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength;
    return { scene: whole ? bytes.buffer : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), report: built.report };
  })();
  building.set(cacheFile, { job, task });
  try {
    return answerOf(await job);
  } finally {
    building.delete(cacheFile);
  }
}

/* Сцены кэша мест: файл, когда открывали (mtime: попадание его обновляет) и размер. */
async function cacheEntries(root) {
  const names = (await fs.readdir(root).catch(() => [])).filter((name) => name.endsWith(".bin"));
  return Promise.all(
    names.map(async (name) => {
      const stat = await fs.stat(path.join(root, name)).catch(() => null);
      return { file: path.join(root, name), time: stat?.mtimeMs || 0, size: stat?.size || 0 };
    }),
  );
}

/* Кэш мест — с потолком по размеру (`cacheLimitBytes`): давно не открытые уходят первыми, только что положенная (`keep`) остаётся. */
export async function trimCache(root, keep, limit = cacheLimitBytes()) {
  const entries = await cacheEntries(root);
  let total = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (total <= limit) return;
  entries.sort((a, b) => a.time - b.time);
  for (const entry of entries) {
    if (total <= limit) break;
    if (entry.file === keep) continue;
    await fs.rm(entry.file, { force: true }).catch(() => {});
    total -= entry.size;
  }
}

/* Есть ли чем собирать в фоне (`aheadNeedMb`, `AHEAD_DISK_MB`, кэш не у потолка). `tools.freeMb` / `tools.diskMb` — подмена в тестах. */
async function roomForAhead(root, request, tools) {
  const need = aheadNeedMb(request);
  const freeMb = tools.freeMb ? await tools.freeMb() : os.freemem() / 1048576;
  if (freeMb < need) return false;
  const diskMb = tools.diskMb
    ? await tools.diskMb(root)
    : await fs
        .statfs(root)
        .then((stat) => (stat.bavail * stat.bsize) / 1048576)
        .catch(() => Infinity);
  if (diskMb < AHEAD_DISK_MB) return false;
  const total = (await cacheEntries(root)).reduce((sum, entry) => sum + entry.size, 0);
  return total < cacheLimitBytes() * 0.9;
}
