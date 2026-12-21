/*
 * Носитель сетевой карты Majestic (05.12.2026, слово владельца «весь маппинг, который у нас не отображается на маджестике, его весь зафикси»; только альфа).
 *
 * На Majestic места мастерской едут контейнером `update.rpf` ЧАСТЬЮ (`places-rp-parts.js`): контейнер грузится на старте, а перекрытия карт и типов района, вещи по одной, вид издали и файлы
 * сетевой карты (`hei_`, `lr_`, `m24_`) игра на Majestic берёт из пакетов, что включаются ПОСЛЕ старта — наборами `GROUP_MAP` (вход в сетевую карту). Пакеты `astral_*` Majestic не монтирует
 * (белый список клиента), поэтому свой набор `GROUP_MAP` у нас только в чужом пакете из белого списка. Ангар 12.10.2026: `hei_`-файлы, зарегистрированные на старте, убрали коллизию —
 * игрок падал сквозь пол; лекарство тогда — набор `GROUP_MAP` своего пакета (стенд, `entermp`). Здесь — тот же набор, но в пакете, который Majestic монтирует.
 *
 * Пакет-носитель — `mpairraces` (проверено чтением файлов 05.12.2026, игру не запускали):
 *  • в белом списке Majestic (журнал клиента `client_2026-11-21_08-46-38.log`: пакет смонтирован; `mp2024_02` и новее — «not whitelisted»);
 *  • `order` 27 — старше mpheist (10), mplowrider (14), mpapartment (16), mpbiker (23), mpimportexport (24), mpspecialraces (25), mpgunrunning (26), владельцев наших файлов в сетевой карте;
 *    младше mp2024_01 (48, один файл интерьеров `m24_…`) и mpvinewood (33, файл билбордов) — их файлы остаются за ними;
 *  • набор `MPAIRRACES_INTERIOR_ADDITIONS` из `GROUP_MAP` (`associatedMap` `MO_JIM_L11`, как у mpheist) с ПУСТЫМ `filesToEnable` — готовое место; правок `dlc_patch/mpairraces/*` в `update.rpf` нет.
 *
 * Архивы набора лежат в пакете по пути `x64/levels/gta5/_astral_map/astral_<набор>_mp(_metadata).rpf` (папка `_astral_map` — только наша; имя не совпадает с формой М носителей
 * `x64/levels/gta5/astral_….rpf`, и реестр носителей их не трогает): модели и словари — потоковым архивом `overlay`, карты и типы — архивом данных карты (`CONTENTS_DLC_MAP_DATA`,
 * `loadCompletely`), постоянные типы копий — запросом `DLC_ITYP_REQUEST`, как в пакете мест (`apps/desktop/src/places-dlc-host.js`). Манифестов (`.ymf`) носитель не везёт.
 * Регистрация — строки в `content.xml` самого пакета (`dataFiles` и `filesToEnable` набора), слой движка, как `pack-overlay.js`: пересобирается перед каждой сборкой архива и живёт,
 * пока в архивах носителя что-то стоит. Сняли последнее — слоя нет, пакет возвращается к основе байт в байт.
 *
 * Карта или типы района без префикса (`cs4_02_strm_7.ymap`), у которых есть двойник сетевой карты (`hei_…`, `lr_…`), в носитель не идут: на сетевой карте игра отключает архив района
 * и включает двойника, и наша копия под базовым именем добавила бы вторую копию вещей (`placesMapCarrierCarries`).
 *
 * Выключатель `ASTRAL_PLACES_MAP_CARRIER=mpairraces` ставит режим RP на всех каналах режима — alpha, beta, release (с 1.0.45; на GTA 5 RP им едет один ангар) (`apps/desktop/src/rp-mode-channel.js`); без слова — поведение прежнее.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { MAP_CARRIER_PACK, MAP_CARRIER_ROOT, MAP_CARRIER_TARGET, isMapCarrierEntry } from "./astral-paths.js";
import { exists } from "./storage-state.js";
import { ownRecordValue, setRecordValue } from "./state-record.js";

export { MAP_CARRIER_PACK, MAP_CARRIER_ROOT, MAP_CARRIER_TARGET };
export const PLACES_MAP_CARRIER_ENV = "ASTRAL_PLACES_MAP_CARRIER";
export const PLACES_MAP_CARRIER_WORD = MAP_CARRIER_PACK;
/** Список наборов через запятую, которым носитель разрешён (режим ставит его в бете и релизе, `rp-mode-channel.js`); пусто — все наборы носителя (альфа). Имя равно имени в режиме RP, равенство держит `tests/places-map-carrier.test.js`. */
export const PLACES_MAP_CARRIER_SETS_ENV = "ASTRAL_PLACES_MAP_CARRIER_SETS";
/** Право манифеста мест класть файлы в носитель сетевой карты (`manifest.js`); строгую форму держит `places-container-manifest-trust.js`. */
export const PLACES_MAP_CARRIER_CAPABILITY = "places-map-carrier-v1";
export const MAP_CARRIER_LAYER = "@astral-map-carrier-registry";
export const MAP_CARRIER_CHANGESET = "MPAIRRACES_INTERIOR_ADDITIONS";
/* Устройство — как пишет его сам `content.xml` пакета (`setup2.xml` называет его `dlc_mpAirRaces`; регистр игра не различает). */
const DEVICE = "dlc_mpAirraces";
const MOUNT_ROOT = `${DEVICE}:/%PLATFORM%/${MAP_CARRIER_ROOT.slice("x64/".length)}`;
const CONTENT_ENTRY = "content.xml";

/** Включён ли носитель: слово `mpairraces` (любой регистр). */
export const placesMapCarrierEnabled = (env = {}) => String(env?.[PLACES_MAP_CARRIER_ENV] ?? "").trim().toLowerCase() === PLACES_MAP_CARRIER_WORD;

const MAP_DATA = /\.(?:ymap|ytyp)$/i;
const NETWORK_PREFIX = /^(?:hei_|lr_|m\d{2}_|astral_)/i;
export const mapCarrierStreamOf = (setId) => `astral_${setId}_mp.rpf`;
export const mapCarrierMetadataOf = (setId) => `astral_${setId}_mp_metadata.rpf`;
export const mapCarrierLocalTypesOf = (setId) => `astral_${setId}_local`;
/** Архив носителя для файла: карты и типы — архив данных карты, остальное — потоковый. */
export const mapCarrierArchiveOf = (setId, name) => (MAP_DATA.test(String(name)) ? mapCarrierMetadataOf(setId) : mapCarrierStreamOf(setId));
/** Запись файла набора в пакете-носителе. */
export const mapCarrierEntry = (setId, name) => `${MAP_CARRIER_ROOT}/${mapCarrierArchiveOf(setId, name)}/${String(name)}`;
/** Форма записи носителя: архив набора и имя файла (одна папка, без вложенных путей). */
export const MAP_CARRIER_ENTRY_PATTERN = /^x64\/levels\/gta5\/_astral_map\/astral_[a-z]+_mp(?:_metadata)?\.rpf\/[a-z0-9_+.-]{1,120}$/i;

/** Наборы, что едут носителем (здания и интерьеры; арена и билборды — своими модулями, носителем не едут). */
export const PLACES_MAP_CARRIER_SETS = Object.freeze(["factory", "hangar", "mapping", "megamall", "youtool", "shops"]);
export const placesMapCarrierSet = (setId) => PLACES_MAP_CARRIER_SETS.includes(setId);
/*
 * На GTA 5 RP носителем едет только ангар (19.12.2026): контейнером от него не едет ничего (`map-set`), у остальных наборов часть в контейнере есть.
 * Изменённый штатный пакет RAGE MP берёт (заходы 21–22.11: `mpbiker`, `mpairraces`), а включит ли он на сервере набор `GROUP_MAP` — ещё не проверено.
 */
export const PLACES_MAP_CARRIER_RP_SETS = Object.freeze(["hangar"]);
/** Наборы из слова `PLACES_MAP_CARRIER_SETS_ENV` («hangar, factory» → [hangar, factory]); пустое слово — пустой список, то есть без сужения. */
export const placesMapCarrierOnly = (word = "") =>
  String(word ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
/**
 * Едет ли набор носителем: на Majestic — все наборы носителя, на GTA 5 RP — только `PLACES_MAP_CARRIER_RP_SETS`. `only` — слово `PLACES_MAP_CARRIER_SETS_ENV`: непустое сужает до
 * перечисленных наборов (в релизе 1.0.45 — один ангар, пока владелец не увидит на Majestic и остальное).
 */
export const placesMapCarrierFor = (setId, { majestic = false, only = "" } = {}) => {
  const narrow = placesMapCarrierOnly(only);
  return placesMapCarrierSet(setId) && (majestic || PLACES_MAP_CARRIER_RP_SETS.includes(setId)) && (!narrow.length || narrow.includes(setId));
};

/*
 * Типы района под базовым именем, у которых двойник сетевой карты есть только в игре (не в наборе): опись игры 05.12.2026 (`game-index.json`, архивы mpheist и mplowrider). На сетевой карте
 * их архив отключён, а двойник определяет те же архетипы — копия под базовым именем определила бы их второй раз. Строка набора с таким именем носителем не едет.
 */
export const MAP_CARRIER_GAME_TWINS = Object.freeze([
  "airport_metadata_001.ytyp",
  "airport_metadata_001_strm.ytyp",
  "country_04_metadata_001.ytyp",
  "country_04_metadata_001_strm.ytyp",
  "downtown_01_metadata_001_strm.ytyp",
]);

/*
 * Файлы пакетов из белого списка Majestic, что СТАРШЕ носителя по `order`: mp2023_01 (44), mp2023_02 (46), mp2024_01 (48) — имена `m23_…`, `m24_…`. Их файл в сетевой карте
 * перебивает наш (опись 05.12.2026: у интерьеров один такой — `m24_1_mp2024_01_additions_davis.ydr`), носитель их не везёт, и в словах окна их группа остаётся «не видно».
 */
export const MAP_CARRIER_OUTRANKED = /^m2[34]_/i;

/**
 * Едет ли снятый с контейнера файл носителем. Манифесты — нет (носитель их не везёт). Карта или типы района под базовым именем — нет, если у них есть двойник сетевой карты
 * (`hei_<имя>` или `lr_<имя>` в наборе либо в игре, `MAP_CARRIER_GAME_TWINS`): на сетевой карте архив района отключён, двойник включён, и копия под базовым именем удвоила бы вещи
 * (карта) или архетипы (типы). Файлы пакетов старше носителя (`MAP_CARRIER_OUTRANKED`) — нет: их перебьёт пакет Rockstar. `names` — имена файлов набора.
 */
export function placesMapCarrierCarries(name, names) {
  const lower = String(name).toLowerCase();
  if (/\.ymf$/i.test(lower) || MAP_CARRIER_OUTRANKED.test(lower)) return false;
  if (!MAP_DATA.test(lower) || NETWORK_PREFIX.test(lower)) return true;
  if (MAP_CARRIER_GAME_TWINS.includes(lower)) return false;
  const own = names instanceof Set ? names : new Set([...(names || [])].map((item) => String(item).toLowerCase()));
  return !own.has(`hei_${lower}`) && !own.has(`lr_${lower}`);
}

/* ---------- регистрация в content.xml пакета ---------- */

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ROOT_PATTERN = escapeRegExp(MOUNT_ROOT);
const OWN_DATA_ITEM = new RegExp(`[ \\t]*<Item>\\s*<filename>\\s*${ROOT_PATTERN}/[^<]*</filename>[\\s\\S]*?</Item>[ \\t]*\\r?\\n`, "gi");
const OWN_ENABLE_ITEM = new RegExp(`[ \\t]*<Item>\\s*${ROOT_PATTERN}/[^<]*</Item>[ \\t]*\\r?\\n`, "gi");
const CHANGESET_ENABLE = new RegExp(
  `(<changeSetName>\\s*${MAP_CARRIER_CHANGESET}\\s*</changeSetName>\\s*<mapChangeSetData>\\s*<Item>(?:(?!</Item>)[\\s\\S])*?<filesToEnable>[\\s\\S]*?\\r?\\n)([ \\t]*)</filesToEnable>`,
  "i",
);

/** `content.xml` пакета без наших строк: снимает ровно то, что вставляет `mergeMapCarrierContentXml`. */
export const stripMapCarrierContentXml = (xml) => String(xml || "").replace(OWN_DATA_ITEM, "").replace(OWN_ENABLE_ITEM, "");

const archiveItem = (mount, newline, metadata) =>
  [
    "\t<Item>",
    `      <filename>${mount}</filename>`,
    "      <fileType>RPF_FILE</fileType>",
    '      <overlay value="true" />',
    '      <disabled value="true" />',
    '      <persistent value="true" />',
    ...(metadata ? ['      <loadCompletely value="true" />', "      <contents>CONTENTS_DLC_MAP_DATA</contents>"] : []),
    "    </Item>",
    "",
  ].join(newline);
const typesItem = (mount, newline) =>
  [
    "\t<Item>",
    `      <filename>${mount}</filename>`,
    "      <fileType>DLC_ITYP_REQUEST</fileType>",
    '      <overlay value="false" />',
    '      <disabled value="true" />',
    '      <persistent value="false" />',
    "      <contents>CONTENTS_PROPS</contents>",
    "    </Item>",
    "",
  ].join(newline);

/* Порядок по кодам символов: от языка системы не зависит. */
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Что регистрировать по записям пакета: `{ archives, types }` — архивы носителя (имена строчными, по алфавиту) и наборы с постоянными типами копий. `entries` — пути записей пакета.
 */
export function mapCarrierRegistrations(entries) {
  const archives = new Set();
  const types = new Set();
  for (const entry of entries || []) {
    const lower = String(entry).toLowerCase();
    if (!lower.startsWith(`${MAP_CARRIER_ROOT}/`)) continue;
    const [archive, name] = lower.slice(MAP_CARRIER_ROOT.length + 1).split("/");
    if (!/^astral_[a-z]+_mp(?:_metadata)?\.rpf$/.test(archive || "") || !name) continue;
    archives.add(archive);
    const set = /^astral_([a-z]+)_mp_metadata\.rpf$/.exec(archive)?.[1];
    if (set && name === `${mapCarrierLocalTypesOf(set)}.ytyp`) types.add(set);
  }
  return { archives: [...archives].sort(byCode), types: [...types].sort(byCode) };
}

/**
 * `content.xml` пакета с регистрацией архивов носителя: записи в конце `dataFiles`, включение — в `filesToEnable` набора `MPAIRRACES_INTERIOR_ADDITIONS` (`GROUP_MAP`). По набору: потоковый архив,
 * архив данных карты, запрос постоянных типов — как у пакетов Rockstar. Чужие строки и их порядок не меняются ни на байт; повторный вызов ничего не добавит.
 */
export function mergeMapCarrierContentXml(xml, { archives = [], types = [] } = {}) {
  const source = stripMapCarrierContentXml(xml);
  if (/<!DOCTYPE\b|<!ENTITY\b/i.test(source)) throw new Error("content.xml пакета содержит запрещённые объявления DTD.");
  if (!/<CDataFileMgr__ContentsOfDataFileXml\b[^>]*>/i.test(source) || !/<dataFiles\b[^>]*>[\s\S]*\r?\n[ \t]*<\/dataFiles>/i.test(source))
    throw new Error(`content.xml пакета ${MAP_CARRIER_PACK} не похож на файл игры: нет раздела dataFiles.`);
  if (!CHANGESET_ENABLE.test(source)) throw new Error(`В content.xml пакета ${MAP_CARRIER_PACK} нет набора сетевой карты ${MAP_CARRIER_CHANGESET}: включить архивы негде.`);
  if (!archives.length) return source;
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const sets = [...new Set(archives.map((archive) => /^astral_([a-z]+)_mp/.exec(archive)?.[1]).filter(Boolean))].sort(byCode);
  const data = [];
  const enable = [];
  for (const set of sets) {
    for (const [archive, metadata] of [
      [mapCarrierStreamOf(set), false],
      [mapCarrierMetadataOf(set), true],
    ]) {
      if (!archives.includes(archive)) continue;
      data.push(archiveItem(`${MOUNT_ROOT}/${archive}`, newline, metadata));
      enable.push(`${MOUNT_ROOT}/${archive}`);
    }
    if (types.includes(set) && archives.includes(mapCarrierMetadataOf(set))) {
      const request = `${MOUNT_ROOT}/${mapCarrierLocalTypesOf(set)}.ityp`;
      data.push(typesItem(request, newline));
      enable.push(request);
    }
  }
  return source
    .replace(/(\r?\n)([ \t]*)<\/dataFiles>/i, (_, before, indent) => `${before}${data.join("")}${indent}</dataFiles>`)
    .replace(CHANGESET_ENABLE, (_, head, indent) => `${head}${enable.map((item) => `\t\t\t\t<Item>${item}</Item>${newline}`).join("")}${indent}</filesToEnable>`);
}

/** Записи носителя, что стоят в архиве пакета (верхний слой не «удалить»). */
export function mapCarrierEntriesInUse(archive) {
  return Object.entries(archive?.entries || {})
    .filter(([entry, record]) => {
      const top = record?.layers?.at(-1);
      return top && top.action !== "delete" && isMapCarrierEntry(MAP_CARRIER_TARGET, entry);
    })
    .map(([entry]) => entry);
}

/**
 * Держит слой `content.xml` пакета-носителя в согласии с его архивами. Зовётся перед каждой сборкой архива (`composeArchiveResource`), как `pack-overlay.js`: установка, снятие,
 * возврат снятых и перебазирование ничего об этом знать не обязаны. Основа очищается от наших строк; архивов нет и строк в основе нет — слоя нет, снятие байт в байт.
 * `reader({ baseArchive, archiveTarget, gameRoot, edition, output, signal })` кладёт `content.xml` основы в `output` (`packContentMaterializer`).
 */
export async function composeMapCarrierRegistry({ target, archiveTarget, targetKey, gameRoot, edition, paths, compositionBase, reader, signal = null }) {
  if (String(archiveTarget || "").toLowerCase() !== MAP_CARRIER_TARGET) return false;
  const archive = target?.archives?.[archiveTarget];
  if (!archive?.entries) return false;
  const existing = ownRecordValue(archive.entries, CONTENT_ENTRY);
  if (existing) {
    existing.layers = (existing.layers || []).filter((layer) => layer?.modId !== MAP_CARRIER_LAYER);
    if (!existing.layers.length) delete archive.entries[CONTENT_ENTRY];
  }
  const registrations = mapCarrierRegistrations(mapCarrierEntriesInUse(archive));
  const inUse = registrations.archives.length > 0;
  if (typeof reader !== "function") {
    if (!inUse) return false;
    throw new Error("Компонент чтения content.xml пакета не установлен. Обновите Astral или выполните Setup Doctor.");
  }
  /* Чужой слой на `content.xml` (мод каталога, реестр подпакетов) — основа для наших строк: снимется он, снимется и его текст. */
  const under = existing?.layers?.at(-1);
  const underFile = under?.cachePath && under.action !== "delete" ? under.cachePath : null;
  const directory = path.join(paths.payloads, "_map-carrier-content", targetKey);
  await fs.mkdir(directory, { recursive: true });
  const stage = path.join(directory, `${randomUUID()}.stage`);
  let output;
  let sha256;
  try {
    try {
      if (underFile) await fs.copyFile(underFile, stage);
      else await reader({ baseArchive: compositionBase.path, archiveTarget, gameRoot, edition, output: stage, signal });
    } catch (error) {
      /* Снятие не держится за чтение: архивов нет, и наших строк в основе почти наверняка нет. */
      if (!inUse) return false;
      throw error;
    }
    const source = await fs.readFile(stage, "utf8");
    const text = inUse ? mergeMapCarrierContentXml(source, registrations) : stripMapCarrierContentXml(source);
    if (text === source) return false;
    sha256 = createHash("sha256").update(text, "utf8").digest("hex");
    output = path.join(directory, `${sha256}.xml`);
    if (!(await exists(output))) {
      await fs.writeFile(stage, text, "utf8");
      await fs.rename(stage, output);
    }
  } finally {
    await fs.rm(stage, { force: true }).catch(() => {});
  }
  const record = ownRecordValue(archive.entries, CONTENT_ENTRY) || setRecordValue(archive.entries, CONTENT_ENTRY, { layers: [] });
  record.layers.push({ modId: MAP_CARRIER_LAYER, version: sha256.slice(0, 12), action: "replace", cachePath: output, sha256 });
  return true;
}
