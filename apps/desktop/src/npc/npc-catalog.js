/*
 * Каталог педов игры для редактора NPC (17.12.2026): какие люди-NPC лежат в файлах игры и откуда игра их читает. Раньше редактор
 * знал двух педов по имени (парковщик и полицейская, `npc-models.js`); теперь любого из ~560.
 *
 * Как устроено в игре (опись 17.12.2026 по файлам игры владельца):
 *   • ped «из компонентов» — четыре файла `<id>.ydd/.yft/.ytd/.ymt` в одном вложенном архиве: базовый лежит в `x64e.rpf` и
 *     `x64v.rpf` (`models/cdimages/componentpeds_<группа>.rpf`), дополнения Rockstar (`update/x64/dlcpacks/<пак>/dlc.rpf` →
 *     `x64/models/cdimages/<архив>.rpf`) кладут свои копии, и игра берёт ту, что смонтирована позже (порядок —
 *     `common/data/dlclist.xml`). Поэтому слой педа — последний, где он есть (`effectiveLayer`);
 *   • у ~10 педов последний слой — не полный: дополнение заменило только `.yft` и `.ymt`, а `.ydd` и `.ytd` остались в базе
 *     (`a_m_m_tourist_01`, `ig_orleans`…). Такой пед пишется в два архива сразу; пока их не берём — в списке их нет;
 *   • животные (`a_c_*`), «слоды», сюжетные игроки и модели для сцен-вставок (`cs_*`, `hc_*`) — другой путь, их в каталоге нет;
 *   • архивы одежды онлайна (`*_female.rpf`, `*_male.rpf`, `*_p.rpf`), текстуры лиц, оружие и «потоковые» педы (`streamedpeds_*`) —
 *     не компонентные педы, пропускаются по имени.
 *
 * Только чтение: через читатель игры (`has/read/list/sizeOf`). Опись по именам занимает ~1,3 с, поэтому поток держит её в
 * памяти на несколько минут (`catalogFor`): список открывает окно, а тело педа и «Применить» берут уже готовую.
 */

import { dlcOrder } from "../game-clothing-order.js";
import {
  NPC_FILE_EXTENSIONS,
  NPC_MODELS,
  genderOfPed,
  npcModelById,
} from "./npc-models.js";

const BASE_LABELS = Object.freeze(["x64e.rpf", "x64v.rpf"]);
const BASE_DIR = "models/cdimages";
const BASE_ARCHIVE = /^componentpeds_(?!slod|comp_peds)[a-z0-9_]+\.rpf$/;
const DLC_DIR = "x64/models/cdimages";
const DLC_ARCHIVE = /^[a-z0-9_]+\.rpf$/;
/* Архивы одежды онлайна, листы лиц, оружие, потоковые и сценные педы. */
const DLC_SKIP =
  /_(?:female|male)(?:_p)?\.rpf$|_p\.rpf$|overlay_txds|weapons|streamedpeds|cutspeds|outfits|_streamed\.rpf$/;
const DLC_LIST = "update:common/data/dlclist.xml";
const ENTRY = /(?:^|\/)([a-z0-9_]+)\.(ydd|yft|ytd|ymt)$/;
/* Не люди и не «компонентные»: животные, детализация-заглушки, игроки, сценки, сборные модели онлайна. */
const NOT_A_PERSON = /^(?:a_c_|slod_|hc_|cs_|player_|mp_headtargets$)|freemode/;

const lower = (value) => String(value || "").toLowerCase();
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map();

const archiveName = (at) => String(at).split("/").pop().toLowerCase();

/** Слои-архивы с педами в порядке монтирования: сначала база, потом дополнения по `dlclist.xml`. */
async function pedLayers(reader) {
  const layers = [];
  for (const label of BASE_LABELS) {
    const listed = await reader.list(`${label}:${BASE_DIR}`).catch(() => []);
    for (const at of listed) {
      const name = archiveName(at);
      if (BASE_ARCHIVE.test(name))
        layers.push({ kind: "base", label, nested: `${BASE_DIR}/${name}` });
    }
  }
  const xml = await reader.read(DLC_LIST).catch(() => null);
  for (const pack of xml ? dlcOrder(Buffer.from(xml).toString("utf8")) : []) {
    const label = `update/x64/dlcpacks/${pack}/dlc.rpf`;
    const listed = await reader.list(`${label}:${DLC_DIR}`).catch(() => null);
    for (const at of listed || []) {
      const name = archiveName(at);
      if (DLC_ARCHIVE.test(name) && !DLC_SKIP.test(name))
        layers.push({ kind: "dlc", pack, label, nested: `${DLC_DIR}/${name}` });
    }
  }
  return layers;
}

/**
 * Каталог по файлам игры: `{ models: Map<id, { id, gender, layers }>, partial: [id…], layers }`. `models` — те, чей последний
 * слой держит все четыре файла (их можно править и ставить); `partial` — у кого последний слой неполный (в каталог не входят).
 */
export async function discoverCatalog(reader) {
  const layers = await pedLayers(reader);
  const seen = new Map();
  for (const layer of layers) {
    const listed = await reader
      .list(`${layer.label}:${layer.nested}`)
      .catch(() => []);
    const byStem = new Map();
    for (const at of listed) {
      const match = ENTRY.exec(lower(at));
      if (!match) continue;
      byStem.set(match[1], [...(byStem.get(match[1]) || []), match[2]]);
    }
    for (const [stem, extensions] of byStem) {
      if (NOT_A_PERSON.test(stem)) continue;
      const row = seen.get(stem) || [];
      row.push({ layer, extensions });
      seen.set(stem, row);
    }
  }
  const models = new Map();
  const partial = [];
  for (const [id, row] of seen) {
    const last = row[row.length - 1];
    if (!NPC_FILE_EXTENSIONS.every((name) => last.extensions.includes(name))) {
      partial.push(id);
      continue;
    }
    const gender = genderOfPed(id);
    if (!gender) continue;
    const curated = npcModelById(id);
    models.set(id, {
      id,
      gender,
      ...(curated?.idle ? { idle: curated.idle } : {}),
      layers: Object.freeze(
        row.map((item) => Object.freeze({ ...item.layer })),
      ),
    });
  }
  return { models, partial: partial.sort(), layers };
}

/**
 * Каталог игры `gameRoot`: свежий (`fresh` — окно открыло список) или тот, что поток прочитал недавно. `cacheable: false`
 * — читатель подставной (проверки): ничего не запоминается.
 */
export function catalogFor(
  reader,
  gameRoot,
  { fresh = false, cacheable = true, now = Date.now } = {},
) {
  if (!cacheable) return discoverCatalog(reader);
  const key = lower(gameRoot);
  const known = cache.get(key);
  if (!fresh && known && now() - known.at < CACHE_MS) return known.promise;
  const promise = discoverCatalog(reader);
  cache.set(key, { at: now(), promise });
  promise.catch(() => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
  });
  return promise;
}

/** Забыть запомненные каталоги (проверки). */
export const forgetCatalogs = () => cache.clear();

/**
 * Пед по id для чтения и сборки: из каталога игры, а если в игре его не нашли — из короткого списка проверенных
 * (список проверенных педов в `npc-models.js`: парковщик и полицейская), чтобы они читались и там, где опись ничего не отдала. Нет нигде — `null`.
 */
export async function modelOf(reader, id, options = {}) {
  const stem = lower(id);
  const catalog = await catalogFor(reader, options.gameRoot || "", {
    cacheable: options.cacheable,
  });
  return catalog.models.get(stem) || npcModelById(stem);
}

/** Все педы для списка: каталог игры плюс проверенные, которых в описи не оказалось. */
export function listedModels(catalog) {
  const all = [...catalog.models.values()];
  for (const curated of NPC_MODELS)
    if (!catalog.models.has(curated.id)) all.push(curated);
  return all;
}
