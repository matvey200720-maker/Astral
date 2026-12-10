/*
 * «Интерьеры серверов» — корпус здания снаружи (27.11.2026): перекраска штатного здания из игры человека (Diamond Casino у казино Majestic и GTA 5 RP).
 *
 * Работа корпуса — `exterior: { entities, sheets }` в работе интерьера (та же форма, что внутри). Здание в мире — штатные модели игры (`hei_ch3_12_*`),
 * и их листы лежат в файлах игры, а не сервера. Установка кладёт ИЗМЕНЁННЫЕ копии этих файлов под теми же именами в тот же контейнер слоя Astral,
 * что и интерьер (`astral_srv_<номер>.rpf`): оба проекта видят контейнер в update.rpf (собственные dlcpack `astral_*` на GTA 5 RP не грузятся).
 * Основа — файл игры; если файл с таким именем есть у самого сервера (подмена здания: у GTA 5 RP двери и земля Diamond) — основой берётся файл сервера.
 *
 * Какие листы у какой части — из той же сборки мира, что рисует кадр «Снаружи» (`world-place-scene.js`, правило «своей» модели —
 * `exterior-places.js`): часть `e<N>` — своя модель, её листы — адреса файлов игры, где сборка нашла лист. Номер вещи корпуса в работе — этот `N`.
 * Тяжёлое (читает карты мира) — только у `defaultExteriorScene`; тесты и проба подменяют.
 */

import path from "node:path";
import { openGameIndex } from "../game-file-index.js";
import {
  joaat,
  mloEntities,
  readMapData,
  readMapTypes,
} from "../project-interiors/meta.js";
import { PROJECT_FILE } from "../project-interiors/scene.js";
import { buildWorldPlaceMeshes, worldReader } from "../world-place-scene.js";
import {
  exteriorMatcher,
  exteriorPlaceOf as exteriorPlaceByKey,
} from "./exterior-places.js";

const base = (address) =>
  String(address)
    .slice(String(address).lastIndexOf("/") + 1)
    .toLowerCase();

/** Место корпуса по записи реестра или `null`: здание не штатное из мира (пак ставит его сам) либо место не описано. */
export function exteriorPlaceOf(entry) {
  if (entry?.exterior?.kind !== "game" && entry?.exterior?.kind !== "pack+game")
    return null;
  const key = `${entry.project}:${entry.pack}`;
  const place = exteriorPlaceByKey(key);
  return place ? { key, origin: place.origin, reach: place.reach } : null;
}

/**
 * Подменённые паком файлы здания: имя файла → `{ at: "p:<файл пака>", bytes }`. `list` — отбор файлов установки (`installList`): кадр берёт ровно то,
 * что возьмёт она; чего в паке нет, берётся из игры. Адрес `p:` читает тот же читатель листов, что свои листы интерьера.
 */
export async function readPackOverrides({ names, list, read }) {
  const found = new Map();
  for (const name of names) {
    const file = list.get(name);
    if (!file) continue;
    const bytes = await read(file);
    if (bytes)
      found.set(name, {
        at: `${PROJECT_FILE}${file}`,
        bytes: new Uint8Array(bytes),
      });
  }
  return found;
}

/**
 * Карты пака у здания «Снаружи» (`exterior.maps` записей `pack` и `unknown`, ТЗ владельца 03.12.2026, п. Д): сами карты, все файлы типов пака и модели со
 * словарями вещей этих карт у точки `origin` (круг `reach`) — то, чего в игре нет, кадр берёт из пака. Вещь-помещение (MLO) из карт снаружи не ставится, её
 * файлы не нужны. Кроме помещений самого интерьера (`interiors`: `[{ hash, position }]` — его MLO по месту из карт пака): у здания, что подменил сервер, в них
 * окна, рамы, двери и заглушки проёмов (штаб армянской мафии: `mjst_arm_mansion_int`), без них снаружи на месте окон и дверей дыры (слово владельца
 * 06.12.2026) — их модели и словари тоже читаются. Ответ — `{ files: Map(имя → { at, bytes }), maps, types, interiors, capped }`: `files` идут в подмены
 * сборки места, `maps`, `types` и `interiors` (помещения, чей тип нашёлся в паке) — её `packMaps`, `packTypes` и `packInteriors`. Чтение ограничено
 * `packBudget` (обзор 04.12: у тяжёлого пака без потолка — сотни файлов и минуты): дошли до потолка — дальше не читается, `capped: true`, чего не прочли,
 * кадр берёт из игры.
 */
export async function readPackMapFiles({
  maps,
  interiors = [],
  list,
  read,
  origin,
  reach,
  budget = packBudget(),
  readTypes = readMapTypes,
  readMap = readMapData,
}) {
  const files = new Map();
  const grab = async (name) => {
    if (files.has(name)) return files.get(name);
    const file = list.get(name);
    if (!file || !budget.open()) return null;
    const raw = await read(file).catch(() => null);
    const bytes =
      raw && budget.take(raw.byteLength ?? raw.length ?? 0) ? raw : null;
    const found = bytes
      ? { at: `${PROJECT_FILE}${file}`, bytes: new Uint8Array(bytes) }
      : null;
    if (found) files.set(name, found);
    return found;
  };
  /* Имя файла пака по хешу имени: модель архетипа (`assetName`) и словарь (`textureDictionary`) названы хешами. */
  const byHash = new Map();
  for (const name of list.keys()) {
    const match = /^(.+)\.(ydr|yft|ytd)$/.exec(name);
    if (match) byHash.set(`${joaat(match[1]) >>> 0}.${match[2]}`, match[1]);
  }
  const archetypes = new Map();
  const types = [];
  for (const name of [...list.keys()]
    .filter((item) => item.endsWith(".ytyp"))
    .sort()) {
    const found = await grab(name);
    if (!found) continue;
    try {
      for (const archetype of readTypes(found.bytes).archetypes)
        archetypes.set(archetype.name >>> 0, archetype);
      types.push(name);
    } catch {
      files.delete(name);
    }
  }
  const placed = [];
  const near = (position) =>
    Math.hypot(position[0] - origin[0], position[1] - origin[1]) <=
    reach + REACH_SLACK;
  /* Модель вещи и её словари из пака по хешу архетипа; чего в паке нет — из игры. */
  const grabThing = async (hash, archetype) => {
    const model = (archetype?.assetName || hash) >>> 0;
    for (const ext of ["ydr", "yft"]) {
      const base = byHash.get(`${model}.${ext}`);
      if (!base) continue;
      await grab(`${base}.${ext}`);
      for (const suffix of ["+hidr", "+hifr"])
        await grab(`${base}${suffix}.ytd`);
    }
    const txd = byHash.get(`${(archetype?.textureDictionary || 0) >>> 0}.ytd`);
    if (txd)
      for (const file of [`${txd}.ytd`, `${txd}+hi.ytd`]) await grab(file);
  };
  /* Помещения самого интерьера — первыми: окна и двери здания важнее дальних вещей карт, если потолок чтения близко. */
  const rooms = [];
  for (const place of interiors || []) {
    const hash = Number(place?.hash) >>> 0;
    const archetype = archetypes.get(hash);
    if (
      !archetype?.mlo ||
      !Array.isArray(place.position) ||
      !near(place.position)
    )
      continue;
    rooms.push(place);
    for (const child of mloEntities(archetype))
      await grabThing(
        child.archetype >>> 0,
        archetypes.get(child.archetype >>> 0) || null,
      );
  }
  for (const map of maps) {
    const found = await grab(map);
    if (!found) continue;
    let data = null;
    try {
      data = readMap(found.bytes);
    } catch {
      files.delete(map);
      continue;
    }
    placed.push(map);
    for (const entity of data.entities) {
      if (!near(entity.position)) continue;
      const archetype = archetypes.get(entity.archetype >>> 0) || null;
      if (archetype?.mlo) continue;
      await grabThing(entity.archetype >>> 0, archetype);
    }
  }
  return {
    files,
    maps: placed,
    types,
    interiors: rooms,
    capped: budget.capped,
  };
}

/* Запас круга для вещей карт пака, м: дальнюю вещь отрежет сам сборщик места по её дальности прорисовки. */
const REACH_SLACK = 100;

/* Потолок чтения карт пака у здания «Снаружи»: файлов и байт. Карты и файлы типов читаются первыми, модели у точки — после. */
export const PACK_FILES_MAX = 1200;
export const PACK_BYTES_MAX = 256 * 1024 * 1024;

/** Счёт прочитанного: `open()` — можно ли читать ещё, `take(bytes)` — учесть файл (сверх потолка — `false`, файл не берётся), `capped` — упёрлись. */
export function packBudget({
  files = PACK_FILES_MAX,
  bytes = PACK_BYTES_MAX,
} = {}) {
  let count = 0;
  let total = 0;
  const budget = {
    capped: false,
    open() {
      if (!budget.capped && count < files && total < bytes) return true;
      budget.capped = true;
      return false;
    },
    take(size) {
      if (count + 1 > files || total + size > bytes) {
        budget.capped = true;
        return false;
      }
      count += 1;
      total += size;
      return true;
    },
  };
  return budget;
}

/**
 * Свои части корпуса и их листы: `[{ entity, model, at, sheets: [{ at: адрес файла игры, texture }] }]`. Сборка мира читает карты вокруг места — это
 * минуты и сотни МБ памяти; результат одной сборки годится всему набору.
 */
export async function defaultExteriorScene({ place, index, overrides }) {
  const world = worldReader(index);
  const built = await buildWorldPlaceMeshes(
    {
      origin: [...place.origin],
      reach: place.reach,
      own: exteriorMatcher(place.key),
      ...(overrides?.size ? { overrides } : {}),
    },
    world,
  );
  const zones = built.parts.filter(
    (part) => part.id !== "world-place" && !/^e\d+$/.test(part.id),
  ).length;
  const first = 1 + zones;
  return (built.report.own || []).map((own) => {
    const used = new Set();
    for (const mesh of built.meshes) {
      if (mesh.part !== first + own.entity) continue;
      const slot = built.materials[mesh.material]?.texture;
      if (slot !== null && slot !== undefined && built.textures[slot])
        used.add(slot);
    }
    return {
      entity: own.entity,
      model: own.model,
      at: own.at,
      sheets: [...used].map((slot) => ({
        at: built.textures[slot].game,
        texture: built.textures[slot].texture,
      })),
    };
  });
}

/** Оглавление игры для корпуса (читается только чтение): рядом с кэшем мест. */
export const defaultOpenIndex = (gameRoot, { keys, directory }) =>
  openGameIndex(gameRoot, {
    keys,
    cacheFile: path.join(directory, "game-index.json"),
  });

/**
 * Общие листы здания (`exterior.sharedSheets`): установка переписала бы файл, где лежит лист, и перекрасила бы всё, что его берёт. У такого листа
 * остаётся только блеск (это материал своей модели); прочие правки снимаются, а лист называется в отчёте.
 */
export function withoutSharedSheets(edits, shared) {
  const skipped = [];
  if (!shared) return { edits, skipped };
  const sheets = {};
  for (const [name, value] of Object.entries(edits.sheets || {})) {
    const { gloss, ...rest } = value;
    if (
      !Object.hasOwn(shared, name.toLowerCase()) ||
      !Object.keys(rest).length
    ) {
      sheets[name] = value;
      continue;
    }
    skipped.push({ kind: "sharedSheet", entity: `лист ${name}`, name });
    if (gloss !== undefined) sheets[name] = { gloss };
  }
  return { edits: { ...edits, sheets }, skipped };
}

/**
 * План правок корпуса. `edits` — работа корпуса (`{ entities, sheets }`), `parts` — свои части. Возвращает:
 *   `sheetEdits` — `Map` лист → правка (листы работы и цвет вещей), `modelGloss` — `Map` файл модели → `Map` лист → блеск,
 *   `files` — `Map` имя файла строчными → адрес файла игры (все файлы, где лежат листы частей, и их HD-копии), `skipped` — что не поставилось и почему.
 */
export function planExterior({ edits, parts, lookup, shared = null }) {
  const sheetEdits = new Map(
    Object.entries(edits.sheets || {}).map(([name, edit]) => [
      name.toLowerCase(),
      edit,
    ]),
  );
  const modelGloss = new Map();
  const skipped = [];
  const wanted = new Set();
  for (const [key, edit] of Object.entries(edits.entities || {})) {
    const part = parts.find((item) => String(item.entity) === String(key));
    if (!part) {
      skipped.push({
        kind: "noPart",
        entity: `снаружи ${key}`,
        name: key,
      });
      continue;
    }
    if (edit.hidden)
      skipped.push({
        kind: "mapEntry",
        entity: `снаружи ${key}`,
        name: key,
      });
    for (const sheet of part.sheets) {
      /* Цвет вещи на общий лист не ложится; лист называется один раз. */
      const common = shared && Object.hasOwn(shared, sheet.texture);
      if (
        edit.colour !== undefined &&
        common &&
        !skipped.some(
          (one) => one.kind === "sharedSheet" && one.name === sheet.texture,
        )
      )
        skipped.push({
          kind: "sharedSheet",
          entity: `лист ${sheet.texture}`,
          name: sheet.texture,
        });
      if (edit.colour !== undefined && !common) {
        const known = sheetEdits.get(sheet.texture);
        if (!known) sheetEdits.set(sheet.texture, { colour: edit.colour });
        else if (known.colour === undefined && known.picture === undefined)
          sheetEdits.set(sheet.texture, { ...known, colour: edit.colour });
      }
      if (edit.gloss !== undefined) {
        const file = lookup(`${part.model}.ydr`) || lookup(`${part.model}.yft`);
        if (file) {
          const levels = modelGloss.get(base(file)) || new Map();
          levels.set(sheet.texture, edit.gloss);
          modelGloss.set(base(file), levels);
        }
      }
    }
    if (
      edit.gloss !== undefined &&
      !(lookup(`${part.model}.ydr`) || lookup(`${part.model}.yft`))
    )
      skipped.push({
        kind: "noPartModel",
        entity: `снаружи ${key}`,
        name: key,
      });
  }
  /* Блеск листа здания (`exterior.sheets[лист].gloss`): материалам частей с этим листом, точнее блеска вещи. */
  const glossLost = new Set();
  for (const part of parts) {
    for (const sheet of part.sheets) {
      const gloss = sheetEdits.get(sheet.texture)?.gloss;
      if (gloss === undefined) continue;
      const file = lookup(`${part.model}.ydr`) || lookup(`${part.model}.yft`);
      if (!file) {
        if (!glossLost.has(sheet.texture))
          skipped.push({
            kind: "noPartModel",
            entity: `лист ${sheet.texture}`,
            name: sheet.texture,
          });
        glossLost.add(sheet.texture);
        continue;
      }
      const levels = modelGloss.get(base(file)) || new Map();
      levels.set(sheet.texture, gloss);
      modelGloss.set(base(file), levels);
    }
  }
  /* Файлы: где лежат листы, которые правит работа (по имени листа и по частям с правкой), и их HD-копии. */
  const files = new Map();
  const addFile = (address) => {
    const name = base(address);
    if (!files.has(name)) files.set(name, address);
    const stem = name.replace(/\.[^.]+$/, "").replace(/\+(hidr|hifr|hi)$/, "");
    const ext = name.slice(name.lastIndexOf("."));
    for (const variant of [
      `${stem}${ext}`,
      `${stem}+hi${ext}`,
      `${stem}+hidr${ext}`,
      `${stem}+hifr${ext}`,
    ]) {
      const found = lookup(variant);
      if (found && !files.has(variant)) files.set(variant, found);
    }
  };
  for (const part of parts)
    for (const sheet of part.sheets)
      if (sheetEdits.has(sheet.texture)) {
        wanted.add(sheet.texture);
        addFile(sheet.at);
      }
  for (const name of modelGloss.keys()) {
    const address = lookup(name);
    if (address) addFile(address);
  }
  for (const name of sheetEdits.keys())
    if (!wanted.has(name))
      skipped.push({
        kind: "noPartSheet",
        entity: `лист ${name}`,
        name,
      });
  return { sheetEdits, modelGloss, files, skipped };
}
