import { isRpModeAuto } from "./rp-mode-channel.js";
import { bushUnitsOf, bushesPlanTerms, withOwnBushes } from "./vegetation-bushes-carrier.js";
import { VEGETATION_GRASS_MAP_FILES } from "@modovik/install-engine/vegetation-grass-map-files.js";
import { GRASS_ZONE_IDS, areaOfMapName, bushStyleOf, createVegetationProject, grassZoneSettings, isBushFile, normalizeVegetationProject, varietyActive, vegetationSpeciesOf } from "@modovik/climb-contract/recolor/vegetation";
import inventory from "@modovik/climb-contract/recolor/inventory/vegetation";
import {
  VEGETATION_CONTAINER_MAX_BYTES,
  VEGETATION_UPDATE_CONTAINERS,
  selectVegetationSpecies,
  vegetationBudgetBytes,
  vegetationContainerOf,
  vegetationCostBytes,
  vegetationPacksStanding,
  vegetationRefusalLine,
  vegetationUpdateRouteEnabled,
} from "@modovik/install-engine/vegetation-update-route.js";
import fs from "node:fs/promises";
import { subpackLaneUsable } from "./subpack-lane-check.js";
import { forbiddenReserveBytes } from "@modovik/install-engine/forbidden-reserve.js";
import roadsInventory from "@modovik/climb-contract/recolor/inventory/roads";
import { CARRIERS, enabledCarrierIds } from "@modovik/install-engine/carrier-targets.js";
import { ownReclaimBytes } from "./carrier-reclaim.js";
import { carrierLengthBytes, foreignSubpackNote } from "./carrier-length.js";
import { VEGETATION_UPDATE_TARGET } from "@modovik/install-engine/vegetation-update-route.js";
import { placeStagesAcrossCarriers } from "@modovik/install-engine/carrier-spill.js";
import { PLAN_HEADROOM } from "@modovik/install-engine/carrier-budget.js";
import { isVegetationGrassMapName } from "@modovik/install-engine/vegetation-carrier-manifest-trust.js";
import {
  vegetationSpillCarriers,
  VEGETATION_CARRIER_CONTAINERS,
  VEGETATION_CARRIER_TARGET,
  vegetationCarrierContainerOf,
  selectVegetationCarrier,
  vegetationCarrierBudgetBytes,
  vegetationCarrierLine,
  vegetationCarrierRouteEnabled,
  vegetationCarrierSwitchesAligned,
  vegetationFlowersCarrierEnabled,
  keepsVegetationOrder,
  VEGETATION_KEEP_ORDER,
} from "@modovik/install-engine/vegetation-carrier-route.js";

/*
 * Растительность через контейнер в `update.rpf` со стороны приложения (GTA 5 RP, 20.11.2026): выключатель `ASTRAL_VEGETATION_VIA_UPDATE=container`, план пород до сборки и
 * проверка собранного до первой записи в игру. Выключатель пуст — `vegetationContainerRequest` отдаёт `null`, сборка идёт прежним путём (пакеты `astral_vegetation*`),
 * поведение прежнее байт в байт. Видимых человеку строк здесь нет: что не влезло, уходит строкой в журнал; отказ — ошибкой `VegetationContainerRefusal` с кодом.
 *
 * В контейнер едет цвет ПОРОД (`trees.species`): листва, модели и дальние планы выбранной породы. Общий цвет и густота листвы касаются всех пород сразу — отказ
 * `global-trees`. Улучшенные деревья, трава, цветы, лес, густота и «В разнобой» в контейнер не помещаются: снимаются в «как в игре» и называются в журнале.
 */

const MiB = 1024 * 1024;
const miB = (bytes) => Math.ceil(bytes / MiB);

/** Отказ режима: код (`VEGETATION_REFUSAL_CODES`) и строка журнала в сообщении. */
export class VegetationContainerRefusal extends Error {
  constructor(code, params = {}) {
    super(String(code).startsWith("carrier-") ? vegetationCarrierLine(code, params) : vegetationRefusalLine(code, params));
    this.name = "VegetationContainerRefusal";
    this.code = code;
    this.params = params;
  }
}

const CONTAINER_ENTRY = /^x64\/astral\/astral_rp_vegetation(?:_b)?\.rpf\//i;

/** Строка журнала: режим включился сам, отказывать нечему — ставим прежним путём. */
const vegetationAutoLine = (refusal) => `Растительность: режим RP включён сам, ${refusal} Ставим прежним путём (пакеты astral_vegetation).`;

/** Отказ режима растительности: по имени ошибки или по строке (через поток сборки имя может потеряться, текст остаётся). */
export const isVegetationContainerRefusal = (error) => error?.name === "VegetationContainerRefusal" || /^Растительность через update2?\.rpf, отказ /.test(String(error?.message || ""));

/**
 * Запрос режима для сборки растительности: `{ updateLength, reclaimBytes, standingPacks }` или `null` (выключатель пуст). Длина — живого `update.rpf` (в ней уже все
 * поставленные контейнеры: бюджет общий с дорогами получается сам). `reclaimBytes` — стоящие контейнерные работы (записи размеров не хранят — пока ноль, бюджет консервативный).
 */
export async function vegetationContainerRequest({ env = process.env, statUpdate, statCarrier, readOverlap, readSubpackHost, layerSize, readState, targetId = "", stateDir = "", note = (line) => console.warn(`[astral] ${line}`) } = {}) {
  /* Слово `carrier` (21.11.2026): деревья — как у `container`, плюс трава и живые изгороди в носитель `update2.rpf` (`vegetation-carrier-route.js`). */
  const viaCarrier = vegetationCarrierRouteEnabled(env);
  if (!vegetationUpdateRouteEnabled(env) && !viaCarrier) return null;
  /* Режим включился сам (`rp-mode-channel.js`), а не явным значением: на стоящих пакетах растительности он не отказывает, а ставит прежним путём со строкой в журнале. */
  const auto = isRpModeAuto("ASTRAL_VEGETATION_VIA_UPDATE", env);
  if (viaCarrier && !vegetationCarrierSwitchesAligned(env)) {
    const refusal = new VegetationContainerRefusal("carrier-switch-off");
    if (!auto) throw refusal;
    note(vegetationAutoLine(refusal.message));
    return null;
  }
  let updateLength;
  try {
    updateLength = Number(await statUpdate());
  } catch (error) {
    throw new Error(`Не прочитана длина update.rpf: ${error?.message || error}. Растительность через update.rpf без неё не планируется.`);
  }
  const state = await readState({ stateDir });
  const target = state?.targets?.[targetId] || {};
  const installed = target.installed || [];
  /* Место своих стоящих контейнеров в update.rpf возвращается в бюджет и без размера в записи (ревью Н-10): файл верхнего слоя в хранилище. */
  const reclaimBytes = await ownReclaimBytes({ installed, target, ownId: OWN_VEGETATION_ID, carrierTarget: VEGETATION_UPDATE_TARGET, entryPattern: CONTAINER_ENTRY, layerSize: layerSize ?? statLayerSize });
  const standingPacks = vegetationPacksStanding({ installed, registrations: target.directDlcRegistrations || {} });
  if (auto && standingPacks) {
    note(vegetationAutoLine(new VegetationContainerRefusal("packs-standing").message));
    return null;
  }
  const carrier = viaCarrier ? await vegetationCarrierBudgetRequest({ env, statCarrier, readOverlap, readSubpackHost, layerSize, installed, target, updateLengthLive: updateLength, updateReclaimBytes: reclaimBytes, note }) : null;
  return { updateLength, reclaimBytes, standingPacks, ...(carrier ? { carrier } : {}), ...(auto ? { auto } : {}) };
}

const OWN_VEGETATION_ID = /^local-legacy-vegetation-[a-f0-9]{12}$/;
/* Имена файлов дорог (опись): отличают их от файлов растительности в запасе под запретные (`forbidden-reserve.js`). */
const ROAD_INVENTORY_NAMES = new Set([...roadsInventory.files, ...(roadsInventory.models || [])].map((file) => file.name.toLowerCase()));
/* Свои контейнеры растительности в update2 (`x64/astral/…`) и в штатном пакете (форма М, `x64/levels/gta5/…`). */
const CARRIER_ENTRY = /^x64\/astral\/astral_rp_vegetation_u2(?:_[bc])?\.rpf\//i;
const statLayerSize = async (file) => (await fs.stat(file)).size;

/**
 * Носитель для растительности: `{ updateLength, reclaimBytes }`; `updateLength` — длина НАСТОЯЩЕГО `update2.rpf` (в ней уже стоящие дороги: бюджет общий). Свои стоящие контейнеры растительности
 * в носителе уйдут при повторном применении, их место возвращается в бюджет (запись с размером или файл верхнего слоя в хранилище; не нашёлся — ноль, бюджет консервативный). Чужие слои — занятое место.
 */
async function vegetationCarrierBudgetRequest({ env = process.env, statCarrier, readOverlap, readSubpackHost, layerSize = statLayerSize, installed, target, updateLengthLive, updateReclaimBytes = 0, note = () => {} }) {
  if (typeof statCarrier !== "function") throw new Error("Длина update2.rpf не читается: растительность через носитель без неё не планируется.");
  let length;
  try {
    length = Number(await statCarrier());
  } catch (error) {
    throw new Error(`Не прочитана длина update2.rpf: ${error?.message || error}. Растительность через update2.rpf без неё не планируется.`);
  }
  const reclaimBytes = await ownReclaimBytes({ installed, target, ownId: OWN_VEGETATION_ID, carrierTarget: VEGETATION_CARRIER_TARGET, entryPattern: CARRIER_ENTRY, layerSize });
  const request = { updateLength: length, reclaimBytes, spill: { updateLength: updateLengthLive, updateReclaimBytes } };
  /* Штатные пакеты-носители (форма М; `ASTRAL_CARRIERS` называет их, по умолчанию выкл): живая длина каждого файла и место своих стоящих в нём контейнеров; файл не читается — пакет из очереди выходит молча. */
  const enabled = ["update2"];
  const lengths = { update2: length };
  const reclaim = { update2: reclaimBytes };
  for (const id of enabledCarrierIds(env).filter((word) => word !== "update2")) {
    const carrier = CARRIERS.find((item) => item.id === id);
    if (!carrier) continue;
    /* Подпакет штатного пакета без файла: длина 0, если файл хозяина читается (`carrier-length.js`); прочие носители — настоящая длина. */
    const packLength = await carrierLengthBytes({ carrier, statCarrier, owned: Boolean(target?.resources?.[carrier.target]), onForeign: foreignSubpackNote(note) });
    if (packLength === null) continue;
    /* Подпакет, который установка потом отвергнет (чужой файл на месте цели, штатный `dlc1.rpf` у хозяина), в очередь не входит: отказ до долгой сборки (ревью подпакета). */
    if (!(await subpackLaneUsable({ carrier, target, packLength, readSubpackHost }))) continue;
    enabled.push(id);
    lengths[id] = packLength;
    reclaim[id] = await ownReclaimBytes({ installed, target, ownId: OWN_VEGETATION_ID, carrierTarget: carrier.target, entryPattern: new RegExp(`^x64/levels/gta5/astral_rp_vegetation_${id}(?:_[bc])?\\.rpf/`, "i"), layerSize });
  }
  /* Старшинство паков (`carrier-seniority.js`): имена с одноимённым файлом в штатных паках; не прочитаны — правило не действует. */
  const overlap = enabled.length > 1 && typeof readOverlap === "function" ? await readOverlap().catch(() => null) : null;
  /* Запас под запретные файлы ДОРОГ (старшинство во всех полосах-паках → только update2/update.rpf): растительность оставляет им место, пока дороги не стоят (`forbidden-reserve.js`). */
  const roadsStand = (installed || []).some((item) => /^local-legacy-roads-[a-f0-9]{12}$/.test(String(item?.modId || "")));
  const reserveOther = forbiddenReserveBytes({ overlap, laneIds: enabled.filter((id) => id !== "update2"), include: (name) => ROAD_INVENTORY_NAMES.has(name), standing: roadsStand });
  return enabled.length > 1 ? { ...request, carrierPlan: { enabled, lengths, reclaim, ...(overlap ? { overlap } : {}), ...(reserveOther > 0 ? { reserveOther } : {}) } } : request;
}

/** Режим RP включился сам, а запрос пуст — пакеты растительности стоят, и работа идёт прежним путём (отказ `packs-standing`, окну об этом говорят). */
export const vegetationFellBackToPacks = (container, env = process.env) =>
  !container && (vegetationUpdateRouteEnabled(env) || vegetationCarrierRouteEnabled(env)) && isRpModeAuto("ASTRAL_VEGETATION_VIA_UPDATE", env);

/** Файлы описи по породам: листва (словари), модели, дальние планы. Порода — как у описи и установщика (`vegetationSpeciesOf`). */
export function vegetationSpeciesFiles(source = inventory) {
  const by = new Map();
  const put = (species, name) => {
    if (!by.has(species)) by.set(species, new Set());
    by.get(species).add(name);
  };
  for (const item of source.trees || []) put(item.species || vegetationSpeciesOf(item.name), item.name);
  for (const name of source.models || []) put(vegetationSpeciesOf(name), name);
  for (const item of source.treeLods || []) put(vegetationSpeciesOf(item.textures?.[0] || item.name), item.name);
  return by;
}

/* Части работы, что в контейнер не едут (и снимаются в «как в игре»). */
function unsupportedParts(project) {
  const parts = [];
  if (project.improved.enabled) parts.push("improved");
  if (project.sandy.enabled) parts.push("sandy");
  if (project.flowers.mode !== "game") parts.push("flowers");
  if (project.forest.enabled) parts.push("forest");
  if (project.density.value) parts.push("density");
  if (varietyActive(project.variety)) parts.push("variety");
  if (project.bushes.mode === "colour") parts.push("bushes");
  return parts;
}

/**
 * План растительности под `update.rpf` до сборки. `sizeOf(имя)` — штатный размер файла (нет — файла в игре нет, в расчёт не входит). Ответ: `{ project, chosen, refused,
 * droppedParts, wanted, bytes, cost, budget, fits, lines }`: `project` — работа без того, что не влезло (порода — целиком «как в игре»), `wanted` — имена файлов
 * выбранных пород, `lines` — строки журнала о снятом. Отказ — `VegetationContainerRefusal` до любой сборки и записи.
 */
export function planVegetationContainer(options = {}) {
  /* Без носителя (`carrier` и подсчёт единиц не поданы) — прежний план деревьев байт в байт. */
  if (!options.carrier || !options.carrierGroups) return planTreesContainer(options);
  return planWithCarrier(options);
}

/** Единицы, что просятся в носитель: трава по зонам (`grass-country`, `grass-city`) и живые изгороди кустов «как листва». Порядок — порядок выбора (`VEGETATION_CARRIER_GROUPS`). */
/** Приставка единицы «порода дерева». */
export const TREE_UNIT = "tree-";
/**
 * Единица «дальняя листва общего цвета» (09.12.2026, вариант В1 записки `docs/handoff/helpers-0912/trees-room-1031.md`): дальние модели со встроенными листами деревьев и пальм (`treeLods`, `.ydd`/`.ydr`,
 * 36–38 файлов, ≈ 33 МиБ) отделены от набора общего цвета и едут общим раскладчиком по файлам, как породы: update2.rpf → update.rpf → штатные пакеты и полосы (`VEGETATION_KEEP_ORDER`). Ближняя листва остаётся
 * одним набором в update.rpf, всё или ничего: набор больше не растёт на дальние файлы, и окно между «влезает с ними» и «влезает без них» (33,8 МиБ) перестаёт быть краем. Не легла ни в один носитель — дальние
 * деревья остаются штатными (прежняя запасная ветка `farTreeCards: false`). Имя начинается с `tree-`, как у пород (очередь носителей общая), но породой не является: `isSpeciesUnit`.
 */
export const FAR_TREES_UNIT = "tree-far";
/** Единица — порода дерева (`tree-<порода>`), а не дальняя листва общего цвета. */
export const isSpeciesUnit = (id) => String(id).startsWith(TREE_UNIT) && id !== FAR_TREES_UNIT;
export function carrierUnitsOf(project, env = process.env, { trees = false, farTrees = false } = {}) {
  const normal = normalizeVegetationProject(project);
  const units = [];
  /* Порядок по решению лида 1 (21.11.2026): деревья по породам (`tree-<порода>`) → кусты своим цветом (`bushes`) → трава города → изгороди (`hedges`: «как листва» или своим цветом, `vegetation-bushes-carrier.js`) →
     трава за городом → цветы; единица берётся, если влезла целиком, иначе слово и дальше по списку (меньшее и всегда видимое раньше большого: трава города 1606 МиБ, изгороди 811–1005, страна 4724). */
  const zones = normal.sandy.enabled ? GRASS_ZONE_IDS.filter((id) => grassZoneSettings(normal.sandy, id).enabled) : [];
  const bushUnits = bushUnitsOf(normal);
  /* Деревья по породам (ступень 2, 21.11.2026): каждая порода — своя единица `tree-<порода>`, раскладывается по файлам по носителям (update2 → update.rpf → штатные паки); общий цвет листвы остаётся одним набором в update.rpf. */
  if (trees && !(normal.trees.tint || normal.trees.foliage < 100)) for (const id of Object.keys(normal.trees.species)) units.push(`${TREE_UNIT}${id}`);
  /* Дальняя листва общего цвета — первой среди единиц (маленькая и всегда видимая раньше большой травы), если у набора есть что отделять (`farTrees`) и цвет общий. */
  if (farTrees && globalColourCarried(normal)) units.push(FAR_TREES_UNIT);
  if (bushUnits.includes("bushes")) units.push("bushes");
  if (zones.includes("city")) units.push("grass-city");
  if (bushUnits.includes("hedges")) units.push("hedges");
  for (const id of zones) if (id !== "city") units.push(`grass-${id}`);
  /* Цветы и «без цветов» правят карты травы районов (`.ymap`); игра берёт их из контейнера в носителе (кадр сюжета 21.11). */
  /* Только за своим выключателем (`ASTRAL_VEGETATION_FLOWERS=carrier`, по умолчанию выкл): кадр цветов не доказан. */
  if (vegetationFlowersCarrierEnabled(env) && normal.flowers.mode !== "game" && flowerMapFiles(normal).length) units.push("flowers");
  return units;
}

/** Оценка веса одной карты травы после правки цветов: настоящая сборка вида Лето — 421 карта, 400 МиБ (0,95 МиБ на карту); оценка с запасом в полтора раза, настоящий размер проверяет `assertCarrierBuilt`. */
export const FLOWER_MAP_ESTIMATE_BYTES = 1.5 * 1024 * 1024;

/** Карты травы, что правят цветы: из описи карт игры, районы работы (`flowers.areas`). */
export function flowerMapFiles(project) {
  const normal = normalizeVegetationProject(project);
  if (normal.flowers.mode === "game") return [];
  const areas = new Set(normal.flowers.areas);
  return VEGETATION_GRASS_MAP_FILES.filter((name) => areas.has(areaOfMapName(name))).map((name) => ({ name, size: FLOWER_MAP_ESTIMATE_BYTES }));
}

/** Часть «Травы по миру» только с выбранными зонами: настройки зоны берутся такие, какими их видит старый путь (`grassZoneSettings`: «Обе сразу» — на обе зоны). */
export function sandyOnlyZones(sandy, zones) {
  const effective = Object.fromEntries(GRASS_ZONE_IDS.map((id) => [id, grassZoneSettings(sandy, id)]));
  return {
    ...sandy,
    both: { ...sandy.both, enabled: false },
    zones: Object.fromEntries(GRASS_ZONE_IDS.map((id) => [id, zones.includes(id) ? { ...effective[id], enabled: true } : { ...sandy.zones[id], enabled: false }])),
  };
}

/**
 * План с носителем (21.11.2026): деревья — как `planTreesContainer` (в `update.rpf`), трава по зонам и живые изгороди — в носитель `update2.rpf` целиком или никак, в порядке «трава, потом изгороди».
 * `carrier` — `{ updateLength, reclaimBytes }` (живая длина `update2.rpf`: в ней уже стоящие дороги), `carrierGroups` — `{ единица: [{ name, size }] }` из подсчёта сборки. Что не влезло — «как в игре»
 * со строкой с МиБ, не отказ вида; отказ — только когда не едет ничего (ни деревья, ни единицы носителя).
 */
function planWithCarrier(options) {
  const { project, carrier, carrierGroups, updateLength, reclaimBytes = 0 } = options;
  const normal = normalizeVegetationProject(project);
  if (options.standingPacks) throw new VegetationContainerRefusal("packs-standing");
  /* Деревья по породам идут единицами через общий раскладчик (ступень 2, 21.11.2026), когда есть раскладка по файлам (`carrier.spill`), листва не общим цветом, породы названы и подсчёт сборки дал их файлы. */
  const treesAsUnits = Boolean(carrier.spill) && Object.keys(normal.trees.species).length > 0 && !(normal.trees.tint || normal.trees.foliage < 100) && Object.keys(normal.trees.species).every((id) => carrierGroups?.[`${TREE_UNIT}${id}`]);
  /* Дальняя листва общего цвета (В1): отдельная единица, когда сборка дала файлы дальних моделей отдельно от набора (`countCarrierGroups`) и есть раскладка по файлам. */
  const farTreesWanted = Boolean(carrier.spill) && globalColourCarried(normal) && (carrierGroups?.[FAR_TREES_UNIT]?.length ?? 0) > 0;
  const allUnits = carrierUnitsOf(normal, process.env, { trees: treesAsUnits, farTrees: farTreesWanted });
  /* Единицы, отказанные ПОСЛЕ сборки (ревью Н-14: карты травы или файлы, которых план не видел, не влезли): они не раскладываются, остаются в отказанных со своими числами. */
  /* Кусты своим цветом: изгороди без кустов не едут (`vegetation-bushes-carrier.js`). */
  const { own: ownBushes, forced, needs } = bushesPlanTerms({ normal, allUnits, forcedRefused: options.forcedRefused });
  const unitsBase = allUnits.filter((id) => !forced[id]);
  /* Единицы без дальней листвы: «есть ли что везти кроме деревьев» и список без неё, когда ближняя листва не легла (дальняя без ближней не ставится). */
  const otherUnits = unitsBase.filter((id) => id !== FAR_TREES_UNIT);
  let trees = null;
  /* Деревья не легли (ни одна порода не влезла в update.rpf, общий цвет не едет): вид НЕ уходит на прежний путь пакетов (на GTA 5 RP это «не видно ничего», красное с тестового ПК 21.11.2026) — трава и
     изгороди всё равно едут в носители, а деревья названы словами и остаются как в игре. */
  let treesRefused = null;
  try {
    if (!treesAsUnits) trees = planTreesContainer(options);
  } catch (error) {
    /* Деревьев нет вовсе (только трава): носитель всё равно считается; не влезли — то же, со строкой в слова; прочие отказы деревьев — как раньше. */
    /* Все единицы отказаны сборкой по настоящим размерам, ничего не везём: отказ называет причину (носитель), а не «частей нет». */
    if (error instanceof VegetationContainerRefusal && !otherUnits.length && Object.keys(forced).length) {
      const [firstId, firstParams] = Object.entries(forced)[0];
      throw new VegetationContainerRefusal(firstParams.code || "carrier-over-budget", { group: firstId, needMiB: firstParams.needMiB, budgetMiB: firstParams.budgetMiB });
    }
    if (!(error instanceof VegetationContainerRefusal) || !otherUnits.length || !["part-unavailable", "nothing-fits", "over-budget", "global-trees"].includes(error.code)) throw error;
    if (error.code !== "part-unavailable") treesRefused = error;
  }
  const units = trees || treesAsUnits ? unitsBase : otherUnits;
  const treeNames = new Set((trees?.wanted || []).map((name) => String(name).toLowerCase()));
  const budget = vegetationCarrierBudgetBytes({ carrierLength: carrier.updateLength, reclaimBytes: carrier.reclaimBytes });
  const unitFiles = (id) => (carrierGroups[id] || []).filter((file) => !treeNames.has(String(file.name).toLowerCase()));
  /* Раскладка по файлам (21.11.2026, общий раскладчик с дорогами `carrier-spill.js`): единица едет, если влезла вся по файлам через `update2.rpf` и сам `update.rpf`; без `carrier.spill` — прежний один носитель. */
  /* Запас на рост собранного (`PLAN_HEADROOM` 3 %, как у дорог): раскладка идёт по `planBudget`; не легла ни одна единица — запас снимается (лучше впритык, чем «как в игре» при свободном месте). */
  const placeWith = (headroom) => placeUnits({ units, unitFiles, needs, carriers: vegetationSpillCarriers({ carrierLength: carrier.updateLength, reclaimBytes: carrier.reclaimBytes, spill: carrier.spill, treesCost: trees?.cost ?? 0, carrierPlan: carrier.carrierPlan ?? null, headroom }) });
  let spilled = null;
  if (carrier.spill) {
    spilled = placeWith(PLAN_HEADROOM);
    if (units.length && !spilled.chosen.length) spilled = placeWith(0);
  }
  const answer = carrier.spill ? spilled : selectVegetationCarrier({ groups: units.map((id) => ({ id, files: unitFiles(id) })), budget, needs });
  for (const [id, params] of Object.entries(forced)) if (allUnits.includes(id)) answer.refused.push({ id, code: params.code, needMiB: params.needMiB, budgetMiB: params.budgetMiB });
  if (!trees && !answer.chosen.length) {
    const first = answer.refused[0];
    throw new VegetationContainerRefusal(first?.code || "carrier-over-budget", { group: first?.id, needMiB: first?.needMiB, budgetMiB: first?.budgetMiB });
  }
  const treesBudget = trees?.budget ?? vegetationBudgetBytes({ updateLength, reclaimBytes });
  const dropped = trees ? [...trees.droppedParts] : droppedWithoutTrees(normal);
  const grassZones = answer.chosen.filter((id) => id.startsWith("grass-")).map((id) => id.slice("grass-".length));
  const wantedZones = units.filter((id) => id.startsWith("grass-")).length;
  const left = (part) => {
    const at = dropped.indexOf(part);
    if (at >= 0) dropped.splice(at, 1);
  };
  let adjusted = trees ? trees.project : normalizeVegetationProject({ ...createVegetationProject(), name: normal.name });
  if (grassZones.length) {
    adjusted = normalizeVegetationProject({ ...adjusted, sandy: sandyOnlyZones(normal.sandy, grassZones) });
    if (grassZones.length === wantedZones) left("sandy");
  }
  /* Породы, что легли (единицы `tree-<порода>`): работа остаётся с ними, остальные — как в игре (слова ниже). */
  const treeIds = answer.chosen.filter(isSpeciesUnit).map((id) => id.slice(TREE_UNIT.length));
  if (treesAsUnits && treeIds.length) {
    adjusted = normalizeVegetationProject({ ...adjusted, trees: { ...adjusted.trees, species: Object.fromEntries(treeIds.map((id) => [id, normal.trees.species[id]])) } });
    left("trees");
  }
  if (ownBushes && answer.chosen.includes("bushes")) {
    adjusted = withOwnBushes(adjusted, normal, answer.chosen);
    left("bushes");
  } else if (answer.chosen.includes("hedges")) {
    adjusted = normalizeVegetationProject({ ...adjusted, bushes: { ...adjusted.bushes, mode: BUSHES_AS_FOLIAGE, hedges: true } });
    left("hedges");
  }
  /* Кусты своим цветом, что не легли, названы в отказах единицы со строкой МиБ; второй раз «часть не едет» про них не говорится (в «Не видно» они стояли бы дважды). */
  if (ownBushes && answer.refused.some((item) => item.id === "bushes")) left("bushes");
  if (answer.chosen.includes("flowers")) {
    adjusted = normalizeVegetationProject({ ...adjusted, flowers: normal.flowers });
    left("flowers");
  }
  const lines = (trees?.lines || []).filter((line) => !/отказ part-unavailable/.test(line));
  /* Деревья не легли: слова про породы («ни одна из выбранных пород … не влезает … в игру ничего не пишется» про деревья ложно для вида целиком) и «как в игре» для деревьев. */
  if (treesRefused) {
    /* Слово говорит только то, что сделано (ложная строка «трава и изгороди ставятся», когда изгороди не встали, — красное с тестового ПК 21.11.2026): ставится ровно то, что легло по раскладке. */
    const RIDE_WORDS = { "grass-country": "трава за городом", "grass-city": "трава города", hedges: "живые изгороди", bushes: "кусты своим цветом", flowers: "цветы" };
    const ridesWords = answer.chosen.map((id) => RIDE_WORDS[id]).filter(Boolean).join(", ");
    const budgetMiB = treesRefused.params?.budgetMiB;
    const groups = treesRefused.params?.groups;
    lines.push(
      treesRefused.code === "global-trees"
        ? vegetationRefusalLine("global-trees")
        : `Растительность через update.rpf, отказ ${treesRefused.code}: деревья (породы ${Array.isArray(groups) && groups.length ? groups.join(", ") : "—"}) не влезают в update.rpf (свободно ${budgetMiB ?? "?"} МиБ) и остаются как в игре${ridesWords ? `; ставится: ${ridesWords}` : ""}.`,
    );
  }
  for (const item of answer.refused) lines.push(vegetationCarrierLine(item.code, { group: item.id, needMiB: item.needMiB, budgetMiB: item.budgetMiB }));
  if (dropped.length) lines.push(vegetationRefusalLine("part-unavailable", { parts: dropped }));
  return {
    project: adjusted,
    chosen: [...(trees?.chosen || []), ...answer.chosen],
    refused: [...(trees?.refused || []), ...answer.refused.map(({ id, code }) => ({ id, code }))],
    droppedParts: dropped,
    wanted: trees?.wanted || [],
    bytes: trees?.bytes ?? 0,
    cost: trees?.cost ?? 0,
    budget: treesBudget,
    fits: true,
    lines,
    carrier: { chosen: answer.chosen, bytes: answer.bytes, cost: answer.cost, budget, names: [...answer.files.keys()], ...(answer.spillFiles ? { spillNames: [...answer.spillFiles.keys()] } : {}), ...(answer.packFiles ? { packNames: Object.fromEntries(Object.entries(answer.packFiles).map(([id, map]) => [id, [...map.keys()]])) } : {}) },
  };
}

/**
 * Единицы носителя через общий раскладчик по файлам: стадии по порядку «трава, изгороди, цветы», каждая целиком или никак. Ответ — той же формы, что у `selectVegetationCarrier`, плюс `spillFiles`
 * (файлы, что легли в сам `update.rpf`): `{ chosen, refused: [{ id, code, needMiB, budgetMiB }], files (update2), spillFiles (update), bytes, cost }`.
 */
function placeUnits({ units, unitFiles, carriers, needs = {} }) {
  const lane2 = carriers.find((carrier) => carrier.id === "update2");
  const sumOf = (list) => list.reduce((sum, file) => sum + file.size, 0);
  const miB = (bytes) => Math.ceil(bytes / MiB);
  /* Карты травы (`.ymap`) подтверждены только в update2.rpf: они резервируют место там ДО раскладки остальных файлов единицы; словари и модели идут куда влезут (update2, update.rpf, штатные пакеты). Не влезли карты — единица не едет. */
  const accepted = [];
  const refused = [];
  let mapsCost = 0;
  let mapsAccepted = [];
  /* Карты травы лежат в update2.rpf: они занимают бюджет И предел контейнера (три контейнера по 1 ГиБ), поэтому ложатся в носитель предзагрузкой, а не вычетом из бюджета: иначе словари заполняют контейнеры
     до предела, карты не влезают, и проверка собранного отказывает единицу (обратный порядок, трава первой: «нужно 3477 МиБ, свободно 1024 МиБ»). */
  const reduced = (mapFiles) => carriers.map((carrier) => (carrier.id === "update2" ? { ...carrier, preload: [...(carrier.preload || []), ...mapFiles] } : carrier));
  /* Деревья и цветы — прежней очередью update2 → update.rpf → паки, даже когда остальным update.rpf стоит последним (06.12.2026, `VEGETATION_KEEP_ORDER`). */
  const keepOrder = new Set(units.filter(keepsVegetationOrder).flatMap((id) => unitFiles(id).map((file) => String(file.name).toLowerCase())));
  const orderFor = (name) => (keepOrder.has(name) ? VEGETATION_KEEP_ORDER : null);
  for (const id of units) {
    /* Единица, чья нужная не принята (изгороди своего цвета без кустов), не едет: отказ с теми же кодом и числами. */
    const needed = needs[id];
    if (needed && units.includes(needed) && !accepted.some((item) => item.id === needed)) {
      const why = refused.find((item) => item.id === needed);
      refused.push({ id, code: why?.code ?? "carrier-over-budget", needMiB: why?.needMiB, budgetMiB: why?.budgetMiB });
      continue;
    }
    const all = unitFiles(id).map((file) => ({ name: String(file.name).toLowerCase(), size: file.size }));
    const maps = all.filter((file) => isVegetationGrassMapName(file.name));
    const rest = all.filter((file) => !isVegetationGrassMapName(file.name));
    const mapsOwn = maps.length ? vegetationCostBytes(maps.length, sumOf(maps)) : 0;
    const reserved = mapsCost + mapsOwn;
    const stages = [...accepted.map((item) => ({ id: item.id, files: item.rest })), { id, files: rest }];
    const placed = placeStagesAcrossCarriers({ stages, carriers: reduced([...mapsAccepted, ...maps]), orderFor });
    const mine = placed.stages.at(-1);
    const mapsFit = !maps.length || (lane2 && reserved <= (lane2.planBudget ?? lane2.budget));
    if (mapsFit && mine.fits && placed.stages.slice(0, -1).every((stage) => stage.fits)) {
      accepted.push({ id, rest, maps });
      mapsCost = reserved;
      mapsAccepted = [...mapsAccepted, ...maps];
    } else if (!mapsFit) refused.push({ id, code: "carrier-over-budget", needMiB: miB(mapsOwn), budgetMiB: miB(Math.max(0, (lane2?.budget ?? 0) - mapsCost)) });
    else refused.push({ id, code: mine.refusal.code, needMiB: mine.refusal.params.needMiB, budgetMiB: mine.refusal.params.budgetMiB });
  }
  const placed = placeStagesAcrossCarriers({ stages: accepted.map((item) => ({ id: item.id, files: item.rest })), carriers: reduced(mapsAccepted), orderFor });
  const sizeOf = new Map();
  for (const item of accepted) for (const file of [...item.rest, ...item.maps]) sizeOf.set(file.name, file.size);
  const files = new Map();
  const spillFiles = new Map();
  const packFiles = {};
  const hasPacks = carriers.some((carrier) => carrier.id !== "update2" && carrier.id !== "update");
  for (const [name, lane] of placed.assignment) {
    if (lane === "update2") files.set(name, sizeOf.get(name) ?? 0);
    else if (lane === "update") spillFiles.set(name, sizeOf.get(name) ?? 0);
    else (packFiles[lane] ||= new Map()).set(name, sizeOf.get(name) ?? 0);
  }
  for (const item of accepted) for (const file of item.maps) files.set(file.name, file.size);
  const all = [files, spillFiles, ...Object.values(packFiles)];
  const bytes = all.reduce((sum, map) => sum + [...map.values()].reduce((a, b) => a + b, 0), 0);
  const cost = Object.values(placed.perCarrier).reduce((sum, item) => sum + item.cost, 0);
  return { chosen: accepted.map((item) => item.id), refused, files, spillFiles, ...(hasPacks ? { packFiles } : {}), bytes, cost, budget: lane2?.budget ?? 0 };
}

/* Части, что в контейнер не едут, когда деревьев в работе нет: как у `unsupportedParts`, плюс изгороди кустов «как листва». */
function droppedWithoutTrees(normal) {
  const parts = unsupportedParts(normal);
  if (bushStyleOf(normal)?.follow === true && normal.bushes.hedges) parts.push("hedges");
  return parts;
}

function planTreesContainer({ project, sizeOf, groupsOf = null, globalFiles = null, updateLength, reclaimBytes = 0, standingPacks = false, source = inventory } = {}) {
  if (standingPacks) throw new VegetationContainerRefusal("packs-standing");
  const normal = normalizeVegetationProject(project);
  if (normal.trees.tint || normal.trees.foliage < 100) {
    /* Ровный общий цвет листвы (21.11.2026) едет одним набором; градиент, радуга, густота < 100, кусты «как листва» и «в разнобой» — прежний отказ. */
    if (!globalColourCarried(normal)) throw new VegetationContainerRefusal("global-trees");
    return planGlobalColour({ normal, sizeOf, globalFiles, updateLength, reclaimBytes, source });
  }
  const droppedParts = unsupportedParts(normal);
  const requested = Object.keys(normal.trees.species);
  if (!requested.length) throw new VegetationContainerRefusal("part-unavailable", { parts: droppedParts.length ? droppedParts : ["trees"] });

  /* Файлы породы: из подсчёта сборки одной этой породы (`groupsOf(id)` — точный набор, что она соберёт, с размерами) или, без него, по описи пород и `sizeOf`. */
  const known = (name) => Number.isFinite(sizeOf?.(name));
  const speciesFiles = vegetationSpeciesFiles(source);
  const forSpecies = (id) =>
    groupsOf ? (groupsOf(id) || []).filter((file) => Number.isFinite(file?.size)).map((file) => ({ name: file.name, size: file.size })) : [...(speciesFiles.get(id) || [])].filter(known).map((name) => ({ name, size: sizeOf(name) }));
  const budget = vegetationBudgetBytes({ updateLength, reclaimBytes });
  const answer = selectVegetationSpecies({ groups: requested.map((id) => ({ id, files: forSpecies(id) })), budget });
  if (!answer.chosen.length) throw new VegetationContainerRefusal("nothing-fits", { groups: requested, budgetMiB: miB(budget) });

  /* Работа остаётся с выбранными породами; всё остальное — как в игре. */
  const base = createVegetationProject();
  const adjusted = normalizeVegetationProject({ ...base, name: normal.name, trees: { ...base.trees, species: Object.fromEntries(answer.chosen.map((id) => [id, normal.trees.species[id]])) } });

  const lines = [];
  for (const { id, code } of answer.refused) {
    const union = new Map(answer.files);
    for (const file of forSpecies(id)) union.set(file.name.toLowerCase(), file.size);
    lines.push(
      vegetationRefusalLine(code, {
        groups: [id],
        needMiB: miB(vegetationCostBytes(union.size, [...union.values()].reduce((sum, size) => sum + size, 0))),
        budgetMiB: miB(budget),
      }),
    );
  }
  if (droppedParts.length) lines.push(vegetationRefusalLine("part-unavailable", { parts: droppedParts }));
  const wanted = answer.chosen.flatMap((id) => forSpecies(id).map((file) => file.name));
  return { project: adjusted, chosen: answer.chosen, refused: answer.refused, droppedParts, wanted: [...new Set(wanted)], bytes: answer.bytes, cost: answer.cost, budget, fits: true, lines };
}

/**
 * Общий облик листвы деревьев (общий цвет `trees.tint` и/или густота `trees.foliage < 100`), который контейнер несёт ТОЧНО так, как собирает старый путь (21.11.2026): любой вид цвета (ровный, градиент, радуга),
 * любая густота; кусты «как листва» едут с деревьями (51 файл, +27 МиБ), их живые изгороди (+1005 МиБ по подсчёту на настоящей игре) — нет, свой цвет кустов — как в игре. Отказ `global-trees` остался только у «в разнобой»
 * (копии моделей и словарей по палитре: набор другой и большой).
 * Цвет не разворачивается в цвета 15 пород: старый путь красит общим цветом и листы породы «bush» в файлах деревьев (по описи 3 файла, 5 листов), цвет этой породы задать нельзя.
 */
export function globalColourCarried(project) {
  const normal = normalizeVegetationProject(project);
  const { trees } = normal;
  return !varietyActive(normal.variety) && (trees.tint === true || trees.foliage < 100);
}

/* Вид кустов «как в игре» (`BUSH_MODES` в `recolor/vegetation.js`). Не режим помощника RPF: именованная константа, чтобы проверка режимов помощника (`rpf-helper-capabilities.test.js`) не принимала литерал за обращение к нему. */
const BUSHES_AS_IN_GAME = "game";
/** Кусты «как листва» (`BUSH_MODES`): тоже именованная константа по той же причине. */
export const BUSHES_AS_FOLIAGE = "foliage";

/** Проект, который уходит в сборку и подсчёт: те же деревья (общий цвет, цвета пород поверх), кустов нет («как в игре»), остальное как в игре. */
export function globalColourProject(project) {
  const normal = normalizeVegetationProject(project);
  return normalizeVegetationProject({
    ...createVegetationProject(),
    name: normal.name,
    trees: { tint: normal.trees.tint, look: normal.trees.look, foliage: normal.trees.foliage, species: normal.trees.species },
    /* Кусты «как листва» едут с деревьями (51 файл, +27 МиБ по подсчёту), без живых изгородей (+1005 МиБ); свой цвет кустов — как в игре. */
    bushes: bushStyleOf(normal)?.follow === true ? { mode: BUSHES_AS_FOLIAGE, hedges: false } : { mode: BUSHES_AS_IN_GAME },
  });
}

/* Файлы общего цвета по описи (оценка, когда подсчёта сборки нет): файлы деревьев всех пород, кроме кустов. Настоящий набор даёт подсчёт сборки (`countVegetationPlan`). */
function globalFilesByInventory(sizeOf, source, withBushes = false) {
  const out = [];
  const seen = new Set();
  for (const names of vegetationSpeciesFiles(source).values())
    for (const name of names) {
      const lower = String(name).toLowerCase();
      if (seen.has(lower) || (!withBushes && isBushFile(lower)) || !Number.isFinite(sizeOf?.(name))) continue;
      seen.add(lower);
      out.push({ name: lower, size: sizeOf(name) });
    }
  return out;
}

/** Бюджет для набора файлов: цена в бюджете и ни один контейнер не выше предела (то же, что у пород и у проверки собранного). */
function fitsBudget(files, budget) {
  const sides = new Map(VEGETATION_UPDATE_CONTAINERS.map((container) => [container, { count: 0, bytes: 0 }]));
  let bytes = 0;
  for (const file of files) {
    const side = sides.get(vegetationContainerOf(file.name));
    side.count += 1;
    side.bytes += file.size;
    bytes += file.size;
  }
  const cost = vegetationCostBytes(files.length, bytes);
  const heaviest = Math.max(...[...sides.values()].map((side) => vegetationCostBytes(side.count, side.bytes)));
  return { fits: files.length > 0 && cost <= budget && heaviest <= VEGETATION_CONTAINER_MAX_BYTES, bytes, cost };
}

/** План общего цвета: один набор, всё или ничего (половина листвы — дыры); не влез — `nothing-fits`. */
function planGlobalColour({ normal, sizeOf, globalFiles, updateLength, reclaimBytes, source }) {
  const budget = vegetationBudgetBytes({ updateLength, reclaimBytes });
  const files = (globalFiles ?? globalFilesByInventory(sizeOf, source, bushStyleOf(normal)?.follow === true)).filter((file) => Number.isFinite(file?.size)).map((file) => ({ name: String(file.name).toLowerCase(), size: file.size }));
  const answer = fitsBudget(files, budget);
  if (!answer.fits) throw new VegetationContainerRefusal("nothing-fits", { groups: ["общий цвет"], budgetMiB: miB(budget) });
  const droppedParts = unsupportedParts(normal);
  /* Живые изгороди кустов «как листва» (+1005 МиБ по подсчёту на настоящей игре) в контейнер не едут. */
  if (bushStyleOf(normal)?.follow === true && normal.bushes.hedges) droppedParts.push("hedges");
  const lines = droppedParts.length ? [vegetationRefusalLine("part-unavailable", { parts: droppedParts })] : [];
  return { project: globalColourProject(normal), chosen: ["global-colour"], refused: [], droppedParts, wanted: [...new Set(files.map((file) => file.name))], bytes: answer.bytes, cost: answer.cost, budget, fits: true, lines };
}

/** Проверка собранного по настоящим файлам до первой записи в игру: цена в бюджете и ни один контейнер не выше предела. `files` — `[{ name, size }]`. */
export function assertVegetationBuilt({ files, budget }) {
  const sides = new Map(VEGETATION_UPDATE_CONTAINERS.map((container) => [container, { count: 0, bytes: 0 }]));
  let bytes = 0;
  for (const file of files) {
    const side = sides.get(vegetationContainerOf(file.name));
    side.count += 1;
    side.bytes += file.size;
    bytes += file.size;
  }
  const cost = vegetationCostBytes(files.length, bytes);
  const heaviest = Math.max(...[...sides.values()].map((side) => vegetationCostBytes(side.count, side.bytes)));
  if (cost > budget || heaviest > VEGETATION_CONTAINER_MAX_BYTES)
    throw new VegetationContainerRefusal("over-budget", { groups: ["собранное"], needMiB: miB(Math.max(cost, heaviest)), budgetMiB: miB(budget) });
}

/** То же для файлов, что легли в носитель (`update2.rpf`): цена в бюджете носителя и ни один из его трёх контейнеров не выше предела. */
export function assertCarrierBuilt({ files, budget }) {
  const sides = new Map(VEGETATION_CARRIER_CONTAINERS.map((container) => [container, { count: 0, bytes: 0 }]));
  let bytes = 0;
  for (const file of files) {
    const side = sides.get(vegetationCarrierContainerOf(file.name));
    side.count += 1;
    side.bytes += file.size;
    bytes += file.size;
  }
  const cost = vegetationCostBytes(files.length, bytes);
  const heaviest = Math.max(...[...sides.values()].map((side) => vegetationCostBytes(side.count, side.bytes)));
  if (cost > budget || heaviest > VEGETATION_CONTAINER_MAX_BYTES)
    throw new VegetationContainerRefusal("carrier-over-budget", { group: "собранное", needMiB: miB(Math.max(cost, heaviest)), budgetMiB: miB(cost > budget ? budget : VEGETATION_CONTAINER_MAX_BYTES) });
}
