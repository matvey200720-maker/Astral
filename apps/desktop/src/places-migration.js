/*
 * Перенос поставленных мест, растительности и дорог на нынешнюю раскладку и проверки поставленных работ — без сборщика наборов.
 *
 * Подготовка игры (`installer-ipc.js`) зовёт перенос на каждом запуске у каждого, у кого стоят места или наборы перекраски. Он жил в
 * `recolor-customizer.js`, а тот тянет описи всех наборов: первый вызов грузил на главном потоке 301 файл и 10,4 МБ исходников сверх
 * старта, с sharp (счёт 03.12.2026) — в отчётах игроков главный процесс в подготовке игры не отвечал секундами. Самому переносу описи
 * не нужны: набор он узнаёт по id пакета, файлы берёт из хранилища движка, маршруты — из правил доверия движка. Код перенесён сюда без
 * правок; `recolor-customizer.js` берёт отсюда общее с установкой (основа набора, параметры движка, инструменты) и реэкспортирует
 * прежние имена.
 *
 * Тяжёлое грузится только по делу: опись «Арены» (имя файла-пробы папки набора) и сторож строения моделей
 * (`arena-shell-guard.js`) — когда у человека стоит работа «Арена» с моделями (`rebuiltServerModels`).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isHeavyShell, modelPagesFromHead, readFileHead } from "./model-pages.js";
import { inspectProfile } from "@modovik/install-engine";
import { fingerprintSha256 } from "@modovik/install-engine/file-fingerprint.js";
import { installLocalRecolorPackage, installLocalRoadsPackage, installLocalVegetationPackage } from "@modovik/install-engine/local-packages.js";
import { buildRoadsManifest, isLocalRoadsManifest, isRoadsModId } from "@modovik/install-engine/roads-manifest-trust.js";
import { ROADS_DLC_PACKS, roadsArchiveOf, roadsPackOf } from "@modovik/install-engine/roads-dlc.js";
import { buildRecolorManifest, isLocalRecolorManifest, isPlacesContainerRecord, isRecolorModId, RECOLOR_SETS, recolorRouteOf } from "@modovik/install-engine/recolor-manifest-trust.js";
import { composeRpfArchive, probeRpfArchive, provideLegacyDlcList, provideUpdateContentXml } from "./rpf-composer.js";
import { readGameMapNames } from "./game-map-names-host.js";
import { buildVegetationManifest, isLocalVegetationManifest, isVegetationModId } from "@modovik/install-engine/vegetation-manifest-trust.js";
import { VEGETATION_DLC_ALL_PACKS, VEGETATION_DLC_PACK_C, VEGETATION_LAYOUT_THREE_PACKS, VEGETATION_LAYOUT_TWO_PACKS, vegetationArchiveOf, vegetationPackOf } from "@modovik/install-engine/vegetation-dlc.js";
import { prepareVegetationDlcHosts, vegetationNeedsThirdPack, vegetationNeedsVarietyHost } from "./vegetation-dlc-host.js";
import { ownDlcVerifier } from "./dlc-archive-check.js";
import { prepareRoadsDlcHosts } from "./roads-dlc-host.js";
import { preparePlacesDlcHost } from "./places-dlc-host.js";
import { isMajesticFillerDictionary, PLACES_DLC_TARGET, PLACES_MAP_SETS, placesMirrorEntryOf, refreshPlacesDlcBase } from "@modovik/install-engine/places-dlc.js";
import { readLayerWork, rememberLayerWork } from "./layer-works.js";
/* Подмена по умолчанию для установщика («одна запись вместо двух», выключатель `ASTRAL_ENGINE_INSTALL_OPS`). */
import "./ops-install.js";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function atomicWrite(file, bytes) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, bytes, { flag: "wx" });
  try {
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

/*
 * Наборы мест — те же id, что у описей `SETS` в `recolor-customizer.js` (сверяет `tests/lazy-channel-graphs.test.js`). Здесь от набора
 * нужен только id: по нему узнаётся пакет (`isRecolorModId`), а правила доверия движка дают маршрут и манифест.
 */
const PLACE_SETS = RECOLOR_SETS;

/*
 * Наборы на своих пакетах дополнения: чей id пакета, каким инструментом ставится, какая основа пакетов и нужна ли самопроверка. Сборка
 * набора — в `recolor-customizer.js` (`GAME_SETS` берёт эти поля отсюда).
 */
export const GAME_SET_HOSTING = Object.freeze({
  vegetation: Object.freeze({
    host: "vegetationHost",
    /* Игра должна открыть собранные пакеты: строгая самопроверка до записи в игру (26.10.2026). */
    verifyOwnDlc: true,
    /* «В разнобой»: работа с постоянными типами копий ставится на свою основу (запросы типов). */
    hostOptions: (built) => ({ variety: vegetationNeedsVarietyHost(built?.manifest), thirdPack: vegetationNeedsThirdPack(built?.manifest) }),
    isModId: isVegetationModId,
    install: "installVegetation",
  }),
  roads: Object.freeze({
    host: "roadsHost",
    /* Игра должна открыть собранные пакеты дорог: строгая самопроверка до записи в игру (26.10.2026). */
    verifyOwnDlc: true,
    isModId: isRoadsModId,
    install: "installRoads",
  }),
});

/* Архив сетевой карты места (`astral_<место>_mp.rpf`, `…_mp_metadata.rpf`): туда идут файлы, что игра включает наборами `GROUP_MAP`. */
export const onPlacesMapStream = (entry) => /^astral_[a-z0-9]+_mp(?:_metadata)?\.rpf$/.test(String(entry?.entry || "").toLowerCase().split("/")[0]);

/*
 * Новая раскладка фасада у этих мест — только с новым «Применить»: поставленное раньше подготовка игры не переставляет (слово ведущей 26.11.2026: первым на
 * Majestic подмену моделей увидит человек, поэтому по его нажатию). Автоперенос — после захода на Majestic: убрать место из списка и добирать в переносе
 * недостающие файлы фасада из игры.
 */
export const MAJESTIC_APPLY_ONLY_SETS = Object.freeze(["megamall"]);

/*
 * Инструменты, общие у переноса поставленного и установки набора (`defaultTools` в `recolor-customizer.js` дополняет их своими):
 * состояние движка, установщики мест, растительности и дорог, основы их пакетов, сборка архива.
 */
export const placesMigrationTools = () => ({
  /* Имена, что игра включает только наборами `GROUP_MAP` (`game-map-names.js`, 26.10.2026), — для переноса поставленного дорог и растительности. */
  mapNames: readGameMapNames,
  /* Нативный хост (плашка эмблемы завода) — его даёт мост окна. */
  compile: null,
  readState: inspectProfile,
  install: installLocalRecolorPackage,
  installVegetation: installLocalVegetationPackage,
  installRoads: installLocalRoadsPackage,
  vegetationHost: prepareVegetationDlcHosts,
  /* Самопроверка своих пакетов до подмены файлов в игре (`dlc-archive-check.js`): набор подключает её флагом `verifyOwnDlc`. */
  verifyOwnDlc: ownDlcVerifier(),
  roadsHost: prepareRoadsDlcHosts,
  placesHost: preparePlacesDlcHost,
  refreshPlacesBase: refreshPlacesDlcBase,
  composeRpf: composeRpfArchive,
  probeRpf: probeRpfArchive,
  provideContentXml: provideUpdateContentXml,
  provideDlcList: provideLegacyDlcList,
});

/* `hosts` — основы своих пакетов дополнения набора: `{ <опция движка>: путь }`. */
export function engineOptions(built, gameRoot, targetId, stateDir, tools, hosts = null) {
  return {
    manifest: built.manifest,
    packageRoot: built.packageRoot,
    gameRoot,
    targetId,
    edition: "Legacy",
    stateDir,
    allowGameRootWrites: true,
    requireSignature: false,
    ...(typeof tools.probeRpf === "function" ? { rpfProbe: tools.probeRpf } : {}),
    ...(hosts || {}),
  };
}

/* Основы пакетов дополнения набора: растительность и дороги — по два своих
   пакета (задача 4 ТЗ 06.10.2026, задача 6 ТЗ 07.10.2026), места — пакет
   мест (фикс 1 ТЗ 06.10.2026). */
export async function setHost(setId, { gameRoot, stateDir, tools, built = null }) {
  /* Дороги в контейнерах update.rpf пакетов не имеют: основы пакетов не готовятся. */
  if (built?.viaUpdate) return null;
  if (PLACE_SETS[setId]) return { placesDlcHost: await tools.placesHost({ stateDir, gameRoot, edition: "Legacy", compile: tools.compile }) };
  if (!GAME_SET_HOSTING[setId]?.host) return null;
  const extra = GAME_SET_HOSTING[setId].hostOptions?.(built) || {};
  return tools[GAME_SET_HOSTING[setId].host]({ stateDir, gameRoot, edition: "Legacy", ...(Object.keys(extra).length ? { ...extra, compile: tools.compile } : {}) });
}

/*
 * Места, поставленные до 06.10.2026, лежат в контейнерах update.rpf
 * (`x64/astral/astral_<набор>.rpf`), и пакеты Rockstar перекрывают в игре их
 * типы и карты района: копия словаря дальних моделей не подключалась, и
 * вдали было видно штатное здание (фикс 1). Перенос — те же файлы работы из
 * хранилища движка, без пересборки и без окна: пакет места схемы 2 в пакете
 * мест, прежний уходит заменой. Ответ — `{ migrated: [{ set, from, to }] }`:
 * окно по нему переписывает свою запись установки на новый id.
 */
/*
 * Растительность и дороги (12.10.2026): их `hei_` файлы — районы mpheist,
 * которые игра включает только в сетевой карте, — теперь в архиве
 * `GROUP_MAP` своего пакета (`vegetationArchiveOf`, `roadsArchiveOf`).
 * Поставленное раньше лежит в частях на старте и переезжает тем же
 * переносом: те же файлы из хранилища движка, новый id. Переносится только
 * работа, что уже стоит в своих пакетах, — прежние раскладки уходят
 * заменой со следующей установкой, как раньше.
 *
 * С 26.10.2026 в архив сетевой карты идут и файлы без `hei_`, что игра включает только наборами `GROUP_MAP` (`apa_*`, `lr_*`, `xm_*`…): их список —
 * `mapNames` из игры игрока (`game-map-names.js`). Игру прочитать не вышло (`mapNames` — `null`) — прежнее правило `hei_`, и файлы, уже лежащие в архиве
 * сетевой карты, на месте и остаются: перенос не гоняет их туда и обратно из-за недоступных ключей.
 */
const onMapStream = (entry) => String(entry?.entry || "").toLowerCase().split("/")[0].endsWith("_mp.rpf");
/* Раскладка поставленной растительности: работа на три пакета — схема 5 (версия `5.…`) либо хоть один файл в третьем пакете. Перенос
   её не меняет: работа, что не поместилась в два пакета, в два и не вернётся. */
const vegetationLayoutOfInstalled = (item) =>
  /^5\./.test(String(item?.version || "")) || (item?.archiveEntries || []).some((entry) => String(entry?.target || "").toLowerCase() === VEGETATION_DLC_PACK_C.target)
    ? VEGETATION_LAYOUT_THREE_PACKS
    : VEGETATION_LAYOUT_TWO_PACKS;
const MOVING_GAME_SETS = Object.freeze({
  vegetation: Object.freeze({
    targets: VEGETATION_DLC_ALL_PACKS.map((pack) => pack.target),
    layoutOf: vegetationLayoutOfInstalled,
    route: (name, mapNames = null, layout = VEGETATION_LAYOUT_TWO_PACKS) => ({ target: vegetationPackOf(name, layout).target, entry: `${vegetationArchiveOf(name, mapNames, layout)}/${name}` }),
    build: (described, mapNames = null, layout = VEGETATION_LAYOUT_TWO_PACKS) => buildVegetationManifest(described, { mapNames, layout }),
    trusted: isLocalVegetationManifest,
    onMapStream,
  }),
  roads: Object.freeze({
    targets: ROADS_DLC_PACKS.map((pack) => pack.target),
    route: (name, mapNames = null) => ({ target: roadsPackOf(name).target, entry: `${roadsArchiveOf(name, mapNames)}/${name}` }),
    build: (described, mapNames = null) => buildRoadsManifest(described, { mapNames }),
    trusted: isLocalRoadsManifest,
    onMapStream,
  }),
});

/* Файл работы из хранилища движка — в пакет переноса жёсткой ссылкой: у
   растительности это гигабайты, и движок кладёт пакет из своей папки в
   хранилище тоже ссылкой. Другой том — копия. Размер — для манифеста. */
async function stageStoredFile(file, destination) {
  if ((await fingerprintSha256(file.cachePath)) !== file.sha256) throw new Error(`Файл ${file.name} в хранилище движка изменился.`);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.link(file.cachePath, destination).catch(() => fs.copyFile(file.cachePath, destination));
  return (await fs.stat(destination)).size;
}

/* Перенос идёт один за раз: подготовку игры окно зовёт и при запуске, и по
   кнопкам — второй вызов ждёт первый и видит уже перенесённое. */
let migrationRunning = null;
export function migrateInstalledPlaces(input) {
  const run = (migrationRunning || Promise.resolve()).catch(() => {}).then(() => migratePlacesOnce(input));
  migrationRunning = run;
  return run;
}

async function migratePlacesOnce({ gameRoot, targetId, stateDir, tools: overrides = {}, onProgress = null, assertRuntimeSafety = null }) {
  const tools = { ...placesMigrationTools(), ...overrides };
  const state = await tools.readState({ stateDir });
  const target = state?.targets?.[targetId];
  const migrated = [];
  const failed = [];
  if (!target) return { status: "no-target", migrated, failed };
  const nameOf = (entry) => String(entry?.entry || "").split("/").pop().toLowerCase();
  /* Имена `GROUP_MAP` игры — один раз на набор за вызов, и только если набор уже стоит (читает свой поток, кэш по отпечатку игры). */
  const mapNamesBySet = new Map();
  const mapNamesOf = async (setId) => {
    if (!mapNamesBySet.has(setId)) mapNamesBySet.set(setId, (await Promise.resolve(tools.mapNames?.({ setId, gameRoot, stateDir })).catch(() => null)) || null);
    return mapNamesBySet.get(setId);
  };
  for (const item of target.installed || []) {
    const gameSet = Object.keys(MOVING_GAME_SETS).find((id) => GAME_SET_HOSTING[id].isModId(item?.modId)) || null;
    const moving = gameSet ? MOVING_GAME_SETS[gameSet] : null;
    const setId = gameSet || Object.keys(PLACE_SETS).find((id) => isRecolorModId(item?.modId, id));
    if (!setId) continue;
    /* Контейнерная форма режима RP (версия 5) — нынешний маршрут Majestic и GTA 5 RP, в astral_places её не уносим (тикет 6). */
    if (!moving && isPlacesContainerRecord(item)) continue;
    /* Переносится место, чьи файлы лежат не там, где их кладёт нынешняя
       схема: в контейнере update.rpf (до 06.10) или одним архивом пакета
       мест (схема 2 того же дня — она роняла игру на загрузке). */
    const entries = item.archiveEntries || [];
    /* Места с архивами сетевой карты (`PLACES_MAP_SETS`) читают список так же, как дороги и растительность: один список на все места (`placesMapCandidates`). */
    const mapped = moving ? moving.onMapStream : PLACES_MAP_SETS.includes(setId) ? onPlacesMapStream : null;
    const mapNames = mapped && entries.length ? await mapNamesOf(moving ? gameSet : "places") : null;
    /* Раскладка работы (у растительности — два пакета или три): место файла считается в ней же. */
    const layout = moving?.layoutOf ? moving.layoutOf(item) : undefined;
    const present = new Set(entries.map(nameOf));
    const mirrorOfEntry = (entry) => {
      const mirror = moving ? null : placesMirrorEntryOf(setId, nameOf(entry), present);
      return Boolean(mirror) && String(entry?.target).toLowerCase() === PLACES_DLC_TARGET && String(entry?.entry || "").toLowerCase() === mirror;
    };
    /* Мегамолл без фасада в сетевой карте (поставлен до 26.11.2026) в новую раскладку не переносится: она — только с новым «Применить». */
    const facade = !MAJESTIC_APPLY_ONLY_SETS.includes(setId) || entries.some(mirrorOfEntry);
    const current = (entry) => {
      /* Зеркало и наполнитель фасада Majestic на своём месте. */
      if (facade && mirrorOfEntry(entry)) return true;
      const route = moving ? moving.route(nameOf(entry), mapNames, layout) : recolorRouteOf(setId, nameOf(entry), mapNames, { facade });
      if (String(entry?.target).toLowerCase() === route.target && String(entry?.entry || "").toLowerCase() === route.entry.toLowerCase()) return true;
      /* Список из игры не прочитан: файл, уже лежащий в архиве сетевой карты своего пакета, остаётся там. */
      return Boolean(mapped && !mapNames && String(entry?.target).toLowerCase() === route.target && mapped(entry));
    };
    /* Файл фасада только в сетевой карте и не наполнитель — стена арены с 21.11 по 26.11: на старте её нет, и сюжет показывает штатную. Переносится. */
    const startNames = new Set(entries.filter((entry) => !mirrorOfEntry(entry)).map(nameOf));
    const mapOnlyFacade = facade && entries.some((entry) => mirrorOfEntry(entry) && !startNames.has(nameOf(entry)) && !isMajesticFillerDictionary(setId, nameOf(entry)));
    if (!entries.length || (entries.every(current) && !mapOnlyFacade)) continue;
    if (moving && !entries.every((entry) => moving.targets.includes(String(entry?.target).toLowerCase()))) continue;
    /* Место могли уже перенести или снять, пока шли предыдущие. */
    const now = await tools.readState({ stateDir });
    if (!(now?.targets?.[targetId]?.installed || []).some((current) => current?.modId === item.modId)) continue;
    let packageRoot = null;
    try {
      const files = [];
      const taken = new Set();
      for (const entry of entries) {
        const name = nameOf(entry);
        /* Зеркало — вторая запись того же файла: в пакет он идёт один раз. */
        if (taken.has(name)) continue;
        taken.add(name);
        const layer = (target.archives?.[entry.target]?.entries?.[entry.entry]?.layers || []).find((candidate) => candidate.modId === item.modId);
        if (!layer?.cachePath || !layer?.sha256) throw new Error(`Файла ${name} нет в хранилище движка.`);
        files.push({ name, cachePath: layer.cachePath, sha256: layer.sha256 });
      }
      packageRoot = path.join(stateDir, "recolor", setId, "packages", `migrate-${item.modId.slice(-12)}-${randomUUID().slice(0, 8)}`);
      const described = [];
      for (const file of files) {
        if (moving) {
          const size = await stageStoredFile(file, path.join(packageRoot, "payload", file.name));
          described.push({ name: file.name, size, sha256: file.sha256 });
          continue;
        }
        const bytes = await fs.readFile(file.cachePath);
        if (sha256(bytes) !== file.sha256) throw new Error(`Файл ${file.name} в хранилище движка изменился.`);
        await atomicWrite(path.join(packageRoot, "payload", file.name), bytes);
        /* Словарь-наполнитель фасада стоял только в сетевой карте — там и остаётся. */
        const mapOnly = facade && isMajesticFillerDictionary(setId, file.name) && entries.filter((entry) => nameOf(entry) === file.name).every(mirrorOfEntry);
        described.push({ name: file.name, size: bytes.length, sha256: file.sha256, ...(mapOnly ? { mapOnly } : {}) });
      }
      const manifest = moving ? moving.build(described, mapNames, layout) : buildRecolorManifest(setId, described, { mapNames, facade });
      if (!(moving ? moving.trusted(manifest, "Legacy") : isLocalRecolorManifest(manifest, "Legacy")))
        throw new Error("Перенесённый набор не прошёл строгую проверку доверия.");
      const built = { setId, manifest, packageRoot };
      /* Работе на три пакета нужна и основа третьего; у остальных перенос берёт основу как раньше. */
      const host = await setHost(setId, { gameRoot, stateDir, tools, built: layout === VEGETATION_LAYOUT_THREE_PACKS ? built : null });
      await (moving ? tools[GAME_SET_HOSTING[setId].install] : tools.install)({
        ...engineOptions(built, gameRoot, targetId, stateDir, tools, host),
        replaceModIds: [item.modId],
        rpfComposer: tools.composeRpf,
        contentXmlProvider: tools.provideContentXml,
        dlcListProvider: tools.provideDlcList,
        assertRuntimeSafety: () => assertRuntimeSafety?.(gameRoot),
        onProgress,
        /* Перенесённое читается тем же читателем игры до подмены, что и обычная установка. */
        ...(moving && GAME_SET_HOSTING[setId].verifyOwnDlc && typeof tools.verifyOwnDlc === "function" ? { dlcVerifier: tools.verifyOwnDlc } : {}),
      });
      /* Запомненная работа пакета (пересборка поверх других наборов) — на новый id. */
      if (moving) {
        const work = await readLayerWork({ stateDir, targetId, set: setId });
        if (work?.modId === item.modId) await rememberLayerWork({ ...work, stateDir, targetId, set: setId, modId: manifest.id });
      }
      migrated.push({ set: setId, from: item.modId, to: manifest.id });
    } catch (error) {
      failed.push({ set: setId, modId: item.modId, reason: String(error?.message || error) });
    } finally {
      /* Пакет переноса нужен только движку на время установки. */
      if (packageRoot) await fs.rm(packageRoot, { recursive: true, force: true }).catch(() => {});
    }
  }
  /* Основа пакета мест сменилась (схема хоста) — те же места поверх новой
     основы. Так уходят и пустые «постоянные типы» первой основы 06.10.2026,
     ронявшие игру на загрузке. */
  let base = { status: "current" };
  const placed = (await tools.readState({ stateDir }))?.targets?.[targetId]?.resources?.[PLACES_DLC_TARGET];
  if (placed?.layers?.length) {
    try {
      const host = await tools.placesHost({ stateDir, gameRoot, edition: "Legacy", compile: tools.compile });
      base = await tools.refreshPlacesBase({ targetId, stateDir, host, rpfComposer: tools.composeRpf, assertRuntimeSafety: () => assertRuntimeSafety?.(gameRoot), onProgress });
    } catch (error) {
      base = { status: "failed", reason: String(error?.message || error) };
    }
  }
  const current = (await tools.readState({ stateDir }))?.targets?.[targetId];
  return {
    status: migrated.length ? "migrated" : failed.length ? "failed" : "current",
    migrated,
    failed,
    base,
    sharedFarPlates: sharedFarPlates(current?.installed),
    heavyShells: await heavyShells(current).catch(() => []),
    rebuiltShells: await rebuiltServerModels(current).catch(() => []),
  };
}

/*
 * Поставленные работы, где дальняя копия плашки зовёт модель самой плашки: так
 * собирали до 30.10.2026, и клиент Majestic на них зависает или падает в меню.
 * Вылечить может только новая сборка из работы («Применить»): картинок здесь нет.
 * `[{ set, modId }]` — окно скажет человеку, какие работы применить заново.
 */
export function sharedFarPlates(installed) {
  const stale = [];
  for (const item of installed || []) {
    const set = Object.keys(PLACE_SETS).find((id) => isRecolorModId(item?.modId, id));
    if (!set) continue;
    const names = (item.archiveEntries || []).map((entry) => String(entry?.entry || "").split("/").pop().toLowerCase());
    if (names.some((name) => /^astral_.*_marks_map_lod\.ymap$/.test(name)) && !names.some((name) => name.endsWith("_far.ydr"))) stale.push({ set, modId: item.modId });
  }
  return stale;
}

/*
 * Поставленные работы, где оболочка зала раздута нулевым хвостом страниц: так собирали до 10.11.2026
 * (43 МБ графики и страница 16 МБ при 24 МБ данных; клиент Majestic писал «Invalid asset
 * mj_ma_int3_shell.ydr» и падал, разбор — `docs/beta/incident-2026-11-10-majestic-arena-shell.md`).
 * Файл работы лежит в хранилище движка (`layers[].cachePath`), о размере говорят первые 16 байт его заголовка.
 * Вылечить может только новая сборка из работы («Применить»). `[{ set, modId, name, graphicsMb }]`.
 */
export async function heavyShells(target, { readHead = readFileHead } = {}) {
  const heavy = [];
  for (const item of target?.installed || []) {
    const set = Object.keys(PLACE_SETS).find((id) => isRecolorModId(item?.modId, id));
    if (!set) continue;
    for (const entry of item.archiveEntries || []) {
      const name = String(entry?.entry || "").split("/").pop().toLowerCase();
      if (!/_shell\.ydr$/.test(name)) continue;
      const layer = (target.archives?.[entry.target]?.entries?.[entry.entry]?.layers || []).find((candidate) => candidate.modId === item.modId);
      const pages = layer?.cachePath ? modelPagesFromHead(await readHead(layer.cachePath)) : null;
      if (!isHeavyShell(pages)) continue;
      heavy.push({ set, modId: item.modId, name, graphicsMb: Math.round(pages.graphics.total / 1048576) });
      break;
    }
  }
  return heavy;
}

const exists = (target) =>
  fs
    .access(target)
    .then(() => true)
    .catch(() => false);

/**
 * Где лежат файлы наборов: в собранном приложении — рядом с ресурсами, в
 * разработке — в репозитории. Переменная окружения — для тестов. `probe` — имя первого файла описи набора: по нему папка
 * узнаётся (`recolorResourceRoot` в `recolor-customizer.js` берёт его из описи).
 */
export async function recolorResourceRootBy(setId, probe) {
  const candidates = [
    process.env.ASTRAL_RECOLOR_RESOURCES && path.join(process.env.ASTRAL_RECOLOR_RESOURCES, setId),
    process.resourcesPath && path.join(process.resourcesPath, "recolor", setId),
    path.resolve(dirname, "../../../resources/recolor", setId),
  ].filter(Boolean);
  for (const candidate of candidates) if (await exists(path.join(candidate, probe))) return candidate;
  throw new Error("Файлы набора не найдены рядом с приложением — переустановите Astral.");
}

/* Опись «Арены» и сторож строения моделей грузятся, только когда у человека стоит работа «Арена» с моделями: опись — ради имени
   файла-пробы папки набора (та же опись, что у набора в `recolor-customizer.js`), сторож — когда в наборе есть штатный образец модели. */
const arenaResourceRoot = async () => recolorResourceRootBy("arenas", (await import("@modovik/climb-contract/recolor/arenas")).ARENAS_INVENTORY.files[0].name);
const arenaShellGuard = () => import("./arena-shell-guard.js");

/*
 * Поставленные работы «Арена», где модель с именем сервера Majestic собрана не со штатным строением: так собирали до 20.11.2026
 * (отдельные листы под поверхности, вшитые полотна и картинки, пересобранная оболочка), и клиент Majestic отвечает
 * «Invalid asset <модель>.ydr» и `abort()` (разбор — `docs/beta/incident-2026-11-20-majestic-arena-shell-rebuilt.md`). Файл работы лежит в
 * хранилище движка (`layers[].cachePath`), штатный образец — в наборе (`resources/recolor/arenas/majestic`). Вылечить может только
 * «Пересобрать безопасно» (новая сборка из работы) или «Снять». `[{ set, modId, names }]`; без набора или файла — пусто.
 */
export async function rebuiltServerModels(target, { readBytes = (file) => fs.readFile(file).then((bytes) => new Uint8Array(bytes)).catch(() => null), stockOf = null } = {}) {
  const stock = stockOf || (async (name) => (await readBytes(path.join(await arenaResourceRoot(), "majestic", name))) || null);
  const found = [];
  for (const item of target?.installed || []) {
    if (!isRecolorModId(item?.modId, "arenas")) continue;
    const names = [];
    for (const entry of item.archiveEntries || []) {
      const name = String(entry?.entry || "").split("/").pop().toLowerCase();
      if (!/.(ydr|ydd|yft)$/.test(name)) continue;
      const base = await stock(name);
      if (!base) continue;
      const layer = (target.archives?.[entry.target]?.entries?.[entry.entry]?.layers || []).find((candidate) => candidate.modId === item.modId);
      const bytes = layer?.cachePath ? await readBytes(layer.cachePath) : null;
      if (bytes && !(await arenaShellGuard()).hasStockStructure(bytes, base, name)) names.push(name);
    }
    if (names.length) found.push({ set: "arenas", modId: item.modId, names });
  }
  return found;
}
