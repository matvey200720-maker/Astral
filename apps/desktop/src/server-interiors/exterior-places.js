/*
 * «Снаружи» интерьеров серверов (27.11.2026): где в мире стоит здание и какие модели игры в нём «свои» (выбираются по одной).
 *
 * Здание Diamond Casino у казино Majestic (`mj_casino_addition`) и GTA 5 RP (`gta5rp_casino`) — штатное, из игры человека: вход у Vinewood Park Dr, около
 * 925; 47; 81. Точку (`exterior.anchor`) и модели здания (`exterior.models`) называет реестр (`recolor/server-interiors/registry.js`, поля int-data
 * `exterior.kind` = `game` или `pack+game`). Круг настоящего мира вокруг и чёрный купол собирает сборщик места (`world-place-scene.js`), а модели здания идут в
 * сцену не склеенными по клеткам, а отдельными частями с номерами (`own`): каждая — вещь, листы — части вещи. Всё прочее вокруг — фон круга, не выбирается.
 * Окно называет место ключом `<проект>:<пак>`; координаты и список моделей берёт сам главный процесс из реестра.
 */

import { SERVER_INTERIOR_PROJECTS } from "@modovik/climb-contract/recolor/server-interiors/registry";
import {
  EXTERIOR_ALIASES,
  EXTERIOR_GAME_KINDS,
  hasExteriorPlace,
  isGameExterior,
} from "@modovik/climb-contract/recolor/server-interiors/exterior";

/** Сколько мира вокруг здания, м (круг и чёрный купол за ним). */
export const EXTERIOR_REACH = 150;

/**
 * Интерьеры, у которых снаружи то же штатное здание, что описано у другой записи (слово владельца 27.11.2026: новое казино Majestic снаружи — Diamond):
 * ключ места интерьера -> ключ записи, чьё здание показывается. Окно называет ключ самого интерьера (`server-interiors-exterior.js`).
 */
export { EXTERIOR_ALIASES };

/* Запись реестра с точкой здания по ключу места `<проект>:<пак>` (любого вида, кроме `shells`: у корпусов-оболочек места в мире нет) или `null`. */
function worldEntryOf(placeKey) {
  const key = EXTERIOR_ALIASES[placeKey] || placeKey;
  const [project, pack] = String(key || "").split(":");
  for (const item of SERVER_INTERIOR_PROJECTS) {
    if (item.id !== project) continue;
    for (const interior of item.interiors)
      if (interior.pack === pack && hasExteriorPlace(interior)) return interior;
  }
  return null;
}

/*
 * Виды здания, у которых «Снаружи» есть, и здание игры — одно правило с окном и стендом (`climb-contract/recolor/server-interiors/exterior.js`, ТЗ владельца
 * 03.12.2026, п. Д). `pack` и `unknown` — круг мира у точки с подменами файлов сервера и вещами из карт пака, только для вида: установка корпусов пака не знает.
 */
const GAME_KINDS = new Set(EXTERIOR_GAME_KINDS);

/** Запись реестра по ключу места `<проект>:<пак>` со зданием игры (есть точка и список моделей) или `null`: его модели — свои части «Снаружи». */
function entryOfPlace(placeKey) {
  const interior = worldEntryOf(placeKey);
  return isGameExterior(interior) ? interior : null;
}

/** Здание снаружи — штатное игры: его модели выбираются и красятся, установка кладёт копии их файлов. Иначе «Снаружи» только для вида. */
export const isGameExteriorKey = (key) => entryOfPlace(key) !== null;

/**
 * Место здания: `{ origin: [x, y, z], reach, noFacadeCopies }` по ключу `<проект>:<пак>` или `null`. `noFacadeCopies` — здание без копий фасада для офисов
 * Import/Export (`world-place-scene.js`).
 */
export function exteriorPlaceOf(key) {
  const found = worldEntryOf(key)?.exterior;
  const anchor = found?.anchor;
  return anchor
    ? Object.freeze({
        origin: Object.freeze([anchor.x, anchor.y, anchor.z]),
        /* Свой круг записи (`exterior.reach`): здание с двором без соседних кварталов — меньше листов и быстрее вход. */
        reach: found.reach || EXTERIOR_REACH,
        noFacadeCopies: true,
      })
    : null;
}

/** Ключ места принят: за ним есть место здания в реестре (здание игры или круг мира у точки пака). */
export const isExteriorPlaceKey = (key) => worldEntryOf(key) !== null;

/**
 * Файлы сервера у здания, что не из игры (`pack` и `unknown`): подмены файлов игры (`exterior.serverOverrides`: модели, словари, карты) — кадр берёт их
 * вместо игры, как увидит человек на сервере. У зданий игры — пусто (там подмены называет `exteriorPackNames`).
 */
export function exteriorWorldPackNames(key) {
  const exterior = worldEntryOf(key)?.exterior;
  if (!exterior || GAME_KINDS.has(exterior.kind)) return [];
  const over = exterior.serverOverrides || {};
  return [
    ...(over.models || []),
    ...(over.sheets || []),
    ...(over.maps || []),
  ].map((name) => String(name).toLowerCase());
}

/** Карты самого пака у здания (`exterior.maps`, вид `pack` и `unknown`): их вещи ставятся в круг мира вместе с моделями и словарями пака. */
export function exteriorPackMaps(key) {
  const exterior = worldEntryOf(key)?.exterior;
  if (!exterior || GAME_KINDS.has(exterior.kind)) return [];
  return (exterior.maps || [])
    .map((name) => String(name).toLowerCase())
    .filter((name) => name.endsWith(".ymap"));
}

/**
 * Правило «своей» модели для `buildWorldPlaceMeshes({ own })`: имя модели из списка здания реестра. Нет такого места — `null`. Список целиком совпадает
 * с именами моделей (без расширения); верхний и нижний регистр не различаются.
 */
export function exteriorMatcher(key) {
  const entry = entryOfPlace(key);
  if (!entry) return null;
  const names = new Set(
    entry.exterior.models.map((name) => String(name).toLowerCase()),
  );
  return (name) => names.has(String(name).toLowerCase());
}

/* Квартал карты игры в имени модели: `sc1_08_hosp` → `sc1_08_`, `hei_vb_43_door` → `vb_43_`. Дороги (`sc1_rd_…`), пропсы (`prop_…`) и хеши кварталом не считаются. */
const MAP_BLOCK = /^[a-z]{2,4}\d?_\d{2}_/;
const blockName = (name) =>
  MAP_BLOCK.exec(String(name).toLowerCase().replace(/^hei_/, ""))?.[0] || "";

/**
 * Здание в кадре «Снаружи» у места любого вида (баг владельца 05.12.2026: «красится полгорода», у больницы GTA 5 RP — вид `pack`). У здания игры — его
 * модели (`exteriorMatcher`). У `pack` и `unknown` своих моделей реестр не называл, и в кадре не было ни одной части здания: замок окружения окна
 * (`buildingSheetsOf`) не ставился, и «Покраска» брала все листы круга — соседние дома, дороги с бордюрами, деревья. Здание здесь — модели, что сервер
 * подменяет (`exterior.serverOverrides.models`: корпус, парковка), и модели записи (`exterior.models`: имена или хеши `0x…`); вещи карт пака свои
 * сами (`world-place-scene.js`). Правило `(имя модели, тип, точка, хеш) → true | "block" | false` или `null`, если здание не названо ничем.
 *
 * `"block"` — квартал карты этих моделей (`sc1_08_hosp` → `sc1_08_…`, ведущая 05.12): сервер подменяет корпус, а земля участка, навесы, перила,
 * лестницы и рамы окон того же квартала остаются штатными и без этого были бы окружением (у больницы 21 модель квартала `sc1_08_` и 13 квартала
 * парковки `sc1_06_`). Сборщик места делает их своими, только если они стоят на участке своих вещей: дома того же квартала за участком — окружение.
 * Дороги (`sc1_rd_…`), соседние кварталы и пропсы кварталом здания не считаются.
 */
export function exteriorBuildingMatcher(key) {
  const game = exteriorMatcher(key);
  if (game) return game;
  const exterior = worldEntryOf(key)?.exterior;
  if (!exterior) return null;
  const names = new Set();
  const hashes = new Set();
  const blocks = new Set();
  for (const raw of [
    ...(exterior.serverOverrides?.models || []),
    ...(exterior.models || []),
  ]) {
    const text = String(raw)
      .toLowerCase()
      .replace(/\.(ydr|yft|ydd)$/, "");
    if (/^0x[0-9a-f]{1,8}$/.test(text))
      hashes.add(Number.parseInt(text, 16) >>> 0);
    else if (text) {
      names.add(text);
      if (blockName(text)) blocks.add(blockName(text));
    }
  }
  if (!names.size && !hashes.size) return null;
  return (name, archetype, _point, hash) =>
    names.has(String(name).toLowerCase()) ||
    (Number.isInteger(hash) && hashes.has(hash >>> 0)) ||
    (Number.isInteger(archetype?.name) && hashes.has(archetype.name >>> 0)) ||
    (blocks.has(blockName(name)) ? "block" : false);
}

/** Пропсы сервера у здания (`exterior.serverProps` реестра): `[{ name, position, rotation, scale }]` — они стоят в карте пака, а не игры. Нет — пустой список. */
export function exteriorPropsOf(key) {
  const list = entryOfPlace(key)?.exterior.serverProps;
  return Array.isArray(list) ? list : [];
}

/**
 * Файлы здания, что подменяет пак (`exterior.serverOverrides.models` и `.sheets`), — только у зданий с `exterior.packModels`: кадр и установка берут
 * их из пака. Прочим местам — пусто.
 */
export function exteriorPackNames(key) {
  const exterior = entryOfPlace(key)?.exterior;
  if (!exterior?.packModels) return [];
  const over = exterior.serverOverrides || {};
  return [...(over.models || []), ...(over.sheets || [])].map((name) =>
    String(name).toLowerCase(),
  );
}

/**
 * Модели, по стенам которых встаёт камера «Снаружи» (`exterior.facadeModels`): декали и земля у здания тянутся на квартал и уводят фасад. Пусто — по
 * всем своим моделям, как раньше.
 */
export function exteriorFacadeNames(key) {
  const list = entryOfPlace(key)?.exterior.facadeModels;
  return Array.isArray(list)
    ? list.map((name) => String(name).toLowerCase())
    : [];
}

/** Свой угол камеры «Снаружи» (`exterior.view`: `{ yaw, pitch }`) там, где найденный фасад заслонён; нет — `null`. */
export const exteriorView = (key) => entryOfPlace(key)?.exterior.view || null;

/** Без лишних листов (`compactScene`) — у записей со своим кругом (`exterior.reach`); прочие сцены прежние. */
export const exteriorCompact = (key) =>
  Boolean(entryOfPlace(key)?.exterior.reach);

/**
 * Отпечаток здания для ключа кэша сцены места: модели, пропсы сервера и точка из реестра. Реестр поправил список моделей (g_hayes 28.11: 18 → 11) — сцена
 * собирается заново сама, без подъёма `WORLD_PLACE_BUILDER`. Нет такого места — пустая строка.
 */
export function exteriorFingerprint(key) {
  const exterior = worldEntryOf(key)?.exterior;
  if (!exterior) return "";
  /* Круг мира у точки пака: вид, подмены и карты пака — свои части сцены (отпечаток зданий игры прежний). */
  if (!entryOfPlace(key))
    return JSON.stringify([
      "world",
      exterior.kind,
      [exterior.anchor.x, exterior.anchor.y, exterior.anchor.z],
      exterior.reach || 0,
      exteriorWorldPackNames(key).sort(),
      exteriorPackMaps(key).sort(),
    ]);
  return JSON.stringify([
    exterior.models.map((name) => String(name).toLowerCase()).sort(),
    exteriorPropsOf(key),
    [exterior.anchor.x, exterior.anchor.y, exterior.anchor.z],
    ...(exteriorFacadeNames(key).length ? [exteriorFacadeNames(key)] : []),
    ...(exteriorCompact(key) ? ["compact", exterior.reach] : []),
    ...(exterior.view ? [exterior.view] : []),
  ]);
}
