import fs from "node:fs/promises";
import path from "node:path";
import { createVegetationProject, normalizeVegetationProject } from "@modovik/climb-contract/recolor/vegetation";
import { buildVegetationContainerManifest, isLocalVegetationContainerManifest } from "@modovik/install-engine/vegetation-container-manifest-trust.js";
import { buildVegetationCarrierManifest, describeVegetationCarrierProblem, isLocalVegetationCarrierManifest, isVegetationGrassMapName } from "@modovik/install-engine/vegetation-carrier-manifest-trust.js";
import { VEGETATION_KEEP_ORDER, keepsVegetationOrder, vegetationSpillCarriers } from "@modovik/install-engine/vegetation-carrier-route.js";
import { placeStagesAcrossCarriers } from "@modovik/install-engine/carrier-spill.js";
import { vegetationCostBytes } from "@modovik/install-engine/vegetation-update-route.js";
import { BUSHES_AS_FOLIAGE, FAR_TREES_UNIT, TREE_UNIT, VegetationContainerRefusal, assertCarrierBuilt, assertVegetationBuilt, carrierUnitsOf, flowerMapFiles, globalColourCarried, globalColourProject, planVegetationContainer, sandyOnlyZones } from "./vegetation-update-install.js";
import { bushesOnlyProject, ownBushesColour } from "./vegetation-bushes-carrier.js";

/*
 * Сборка растительности под контейнеры `update.rpf` (GTA 5 RP, 20.11.2026; `vegetation-update-install.js`). Шаги: подсчёт плана по просимой работе (штатные размеры файлов из
 * оглавлений игры — `countVegetationPlan`), выбор пород под бюджет, сборка работы только с выбранными породами (`buildVegetationPackage`, без правок в нём), проверка собранного
 * по настоящим размерам и манифест контейнерной формы вместо манифеста пакетов. До первой записи в игру ничего не пишется: отказ — `VegetationContainerRefusal`.
 *
 * С носителем (21.11.2026, `container.carrier`): трава по зонам и живые изгороди считаются отдельными подсчётами (набор единицы = файлы её одной), берутся в `update2.rpf` целиком или никак,
 * собранные файлы делятся по месту (имя из набора носителя и не из набора деревьев — в носитель), манифест — форма носителя (`vegetation-carrier-manifest-trust.js`), если в нём есть хоть один файл.
 *
 * Дальняя листва общего цвета (09.12.2026, вариант В1 записки `docs/handoff/helpers-0912/trees-room-1031.md`): с носителем и раскладкой по файлам файлы дальних моделей деревьев и пальм (в подсчёте с дальними листами,
 * но не в подсчёте без них) отделяются от набора общего цвета в единицу `tree-far` (`FAR_TREES_UNIT`) и раскладываются по носителям, как породы; ближний набор остаётся одним целым в update.rpf. Единица
 * не легла (по плану или по настоящим размерам) — прежняя запасная ветка: общий цвет без дальних листов и строка игроку.
 *
 * Подсчёт и сборку подают вызывающий (поток сборки подаёт настоящие, тесты — подмены), поэтому здесь ни игры, ни потоков.
 */
const lowerFiles = (counted) => (counted?.estimated || []).map((item) => ({ name: String(item.name).toLowerCase(), size: item.size }));

/* Файлы единиц носителя по подсчёту сборки: трава зоны — подсчёт работы из одной этой зоны; изгороди — разница подсчётов того же облика листвы с изгородями и без. */
export async function countCarrierGroups({ project, countPlan, speciesFiles = null, farFiles = null }) {
  const normal = normalizeVegetationProject(project);
  const groups = {};
  const blank = createVegetationProject();
  for (const unit of carrierUnitsOf(normal, process.env, { trees: Boolean(speciesFiles?.size), farTrees: Boolean(farFiles?.length) })) {
    if (unit === FAR_TREES_UNIT) {
      /* Файлы дальних моделей общего цвета: разница подсчётов набора с дальними листами и без них (`planContainerWork`). */
      groups[unit] = farFiles;
    } else if (unit.startsWith(TREE_UNIT)) {
      /* Файлы породы — подсчёт сборки работы из одной этой породы (уже сделан для выбора пород). */
      groups[unit] = speciesFiles.get(unit.slice(TREE_UNIT.length)) || [];
    } else if (unit.startsWith("grass-")) {
      const zone = unit.slice("grass-".length);
      groups[unit] = lowerFiles(await countPlan(normalizeVegetationProject({ ...blank, name: normal.name, sandy: sandyOnlyZones(normal.sandy, [zone]) })));
    } else if (unit === "flowers") {
      /* Карты травы районов цветов — по описи карт игры (без подсчёта сборки: у `.ymap` в оценке плана размера нет). */
      groups[unit] = flowerMapFiles(normal);
    } else if (unit === "bushes") {
      /* Кусты своим цветом (21.11.2026): подсчёт работы из одних кустов, без деревьев и без изгородей — файлы, общие с деревьями, вычтет план (они едут с деревьями). */
      groups[unit] = lowerFiles(await countPlan(bushesOnlyProject(normal, false)));
    } else if (unit === "hedges" && ownBushesColour(normal)) {
      /* Изгороди своего цвета: разница подсчётов тех же кустов с изгородями и без (в «с изгородями» сборка красит и кусты). */
      const without = new Set(lowerFiles(await countPlan(bushesOnlyProject(normal, false))).map((file) => file.name));
      groups[unit] = lowerFiles(await countPlan(bushesOnlyProject(normal, true))).filter((file) => !without.has(file.name));
    } else if (unit === "hedges") {
      const base = globalColourCarried(normal) ? globalColourProject(normal) : normal;
      const without = new Set(lowerFiles(await countPlan(normalizeVegetationProject({ ...base, bushes: { ...base.bushes, mode: BUSHES_AS_FOLIAGE, hedges: false } }))).map((file) => file.name));
      const withHedges = lowerFiles(await countPlan(normalizeVegetationProject({ ...base, bushes: { ...base.bushes, mode: BUSHES_AS_FOLIAGE, hedges: true } })));
      groups[unit] = withHedges.filter((file) => !without.has(file.name));
    }
  }
  return groups;
}

/** Сборка показала, что единицы носителя не влезли по настоящим размерам: `units` — какие отказать и пересобрать без них, `params` — числа для строки с МиБ. */
class CarrierOverflow extends Error {
  constructor(units, params) {
    super("Единицы носителя не влезли по настоящим размерам.");
    this.units = units;
    this.params = params;
  }
}

/**
 * Сборка растительности для контейнеров. Единица носителя, что не влезла по НАСТОЯЩИМ размерам собранного (карты травы, которых оценка плана не видит, или файлы вне плана), — честный отказ ЭТОЙ единицы
 * со строкой МиБ и пересборка работы без неё (до трёх раундов), а не тихий откат всей работы на пакеты `astral_vegetation` (ревью Н-14).
 */
export async function buildVegetationForContainer(args) {
  const forced = {};
  /* Дальние листья общего цвета сняты после сборки (по настоящим размерам): следующий круг идёт без них, с этой причиной в журнале. */
  let farDropNote = null;
  for (let round = 0; ; round += 1) {
    try {
      return await buildVegetationOnce({ ...args, forcedRefused: forced, ...(farDropNote ? { farTreeCards: false, farDropNote } : {}) });
    } catch (error) {
      if (error instanceof FarCardsOverflow && !farDropNote) {
        const params = error.refusal.params || {};
        farDropNote = `с ними собранное не влезло по настоящим размерам (${params.needMiB ?? "?"} МиБ при ${params.budgetMiB ?? "?"} МиБ)`;
        continue;
      }
      /* Дальняя листва общего цвета не легла по настоящим размерам: следующий круг идёт без неё (как запасная ветка 1.0.30), ближний набор и остальные единицы остаются. */
      if (error instanceof CarrierOverflow && error.units.includes(FAR_TREES_UNIT) && !farDropNote) {
        const params = error.params || {};
        farDropNote = `дальняя листва по настоящим размерам не легла ни в один носитель (${params.needMiB ?? "?"} МиБ при ${params.budgetMiB ?? "?"} МиБ)`;
        continue;
      }
      /* Раундов — по числу единиц (деревья по породам, трава, изгороди, цветы): каждый отказывает по одной, не влезшая остаётся «как в игре» словом; раньше потолок в три раунда ронял работу целиком. */
      if (!(error instanceof CarrierOverflow) || round >= 24 || !error.units.length) throw error;
      for (const id of error.units) forced[id] = error.params;
    }
  }
}

/**
 * Подсчёт и план одного облика набора. `farTreeCards: false` — подсчёт и сборка без листов деревьев и пальм в дальних моделях (`recolor-vegetation.js`): столько же файлов, что в 1.0.29, без дальних
 * `.ydd`/`.ydr` с листами деревьев; кусты (hedge-lod) остаются. Без выключателя вызовы идут как раньше, без второго аргумента.
 */
async function planContainerWork({ project, container, countPlan, forcedRefused, farTreeCards }) {
  const far = farTreeCards ? [] : [{ farTreeCards: false }];
  const count = (work) => countPlan(work, ...far);
  /* Точный набор породы — подсчёт сборки работы из одной этой породы: общие файлы (дальние планы, словари с листами нескольких пород) попадают в каждую, где они нужны. */
  const perSpecies = new Map();
  /* Общий облик листвы (21.11.2026) — один набор: подсчёт сборки по проекту, который уйдёт в сборку (те же деревья, изгородей нет), а не по породам. */
  let globalFiles = null;
  /* Файлы дальних моделей отдельно от набора (В1): только с носителем и раскладкой по файлам и только с дальними листами в работе. */
  let farFiles = null;
  const normal = normalizeVegetationProject(project);
  if (globalColourCarried(project)) {
    const counted = await count(globalColourProject(project));
    globalFiles = lowerFiles(counted);
    if (farTreeCards && container.carrier?.spill) {
      /* Что есть в подсчёте с дальними листами и нет в подсчёте без них — файлы только дальних деревьев и пальм; модель с листами кустов лежит в обоих и остаётся в наборе (с размером «с дальними»: бюджет набора не занижен). */
      const without = new Set(lowerFiles(await countPlan(globalColourProject(project), { farTreeCards: false })).map((file) => file.name));
      const only = globalFiles.filter((file) => !without.has(file.name));
      if (only.length) {
        farFiles = only;
        globalFiles = globalFiles.filter((file) => without.has(file.name));
      }
    }
  } else
    for (const id of Object.keys(normal.trees.species)) {
      /* ТОЛЬКО деревья породы (21.11.2026, красное с тестового ПК «nothing-fits … свободно 1368 МиБ»): раньше подсчёт брал весь проект — с травой обеих зон (6164 МиБ), кустами и изгородями, и каждая порода
         «весила» траву; трава и изгороди — отдельные единицы носителя. Настоящая цена 15 пород — 534 МиБ. */
      const counted = await count(normalizeVegetationProject({ ...createVegetationProject(), name: normal.name, trees: { ...project.trees, tint: false, foliage: 100, species: { [id]: project.trees.species[id] } } }));
      perSpecies.set(id, lowerFiles(counted));
    }
  /* Набор общего цвета запоминается и когда план откажет: по нему считается строка журнала о снятых дальних листах. */
  const treeFiles = globalFiles ? [...globalFiles, ...(farFiles || [])] : [...new Map([...perSpecies.values()].flat().map((file) => [file.name, file])).values()];
  const planned = { globalFiles, treeFiles };
  const carrierGroups = container.carrier ? await countCarrierGroups({ project, countPlan: count, speciesFiles: perSpecies, farFiles }) : null;
  try {
    planned.plan = planVegetationContainer({
      project,
      groupsOf: (id) => perSpecies.get(id),
      globalFiles,
      updateLength: container.updateLength,
      reclaimBytes: container.reclaimBytes,
      standingPacks: container.standingPacks,
      ...(container.carrier ? { carrier: container.carrier, carrierGroups, forcedRefused } : {}),
    });
  } catch (error) {
    if (error && typeof error === "object") error.plannedTreeFiles = treeFiles;
    throw error;
  }
  planned.carrierGroups = carrierGroups;
  return planned;
}

/** Отказы по месту, после которых общий цвет пробуют без дальних листов деревьев (отказы по составу работы — `global-trees`, `packs-standing` и другие — дальними листами не лечатся). */
const FAR_SPACE_CODES = new Set(["nothing-fits", "over-budget", "carrier-over-budget", "carrier-container-full"]);

/** Собранное с дальними листами не влезло по настоящим размерам: внешний круг пересобирает общий цвет без них. */
class FarCardsOverflow extends Error {
  constructor(refusal) {
    super("Общий цвет с дальними листами не влез по настоящим размерам.");
    this.refusal = refusal;
  }
}

/** План отказал единице дальней листвы общего цвета (`tree-far`). */
const farUnitRefused = (plan) => (plan.refused || []).some((item) => item.id === FAR_TREES_UNIT);
/** Единица, что отдаёт место первой, когда собранное не влезло по настоящим размерам: дальняя листва (самая дешёвая и «сверх» ближней), иначе последняя из легших (кроме набора общего цвета). */
const unitToGiveUp = (plan) => {
  const chosen = (plan.carrier?.chosen || []).filter((id) => id !== "global-colour");
  return chosen.includes(FAR_TREES_UNIT) ? FAR_TREES_UNIT : chosen.at(-1);
};
const miBOf = (bytes) => Math.round(bytes / (1024 * 1024));
const sumOf = (files) => (files || []).reduce((sum, file) => sum + (Number(file.size) || 0), 0);

async function buildVegetationOnce({ project, container, countPlan, build, statSize = async (file) => (await fs.stat(file)).size, forcedRefused = {}, farTreeCards = true, farDropNote = null }) {
  /*
   * Дальние листья деревьев и пальм (09.12.2026, `treeLods` с `.ydd`/`.ydr`): общий цвет едет в update.rpf одним набором, всё или ничего, цвет по породам — единицами `tree-<порода>`, и с дальними листьями они
   * тяжелее (общий цвет на 32,8 МиБ, пальмы на 23,2). Игрок, у которого вчера (1.0.29) всё встало «впритык», не получает отказ и не теряет породу: работа без дальних листов встаёт, дальние деревья и пальмы остаются штатными,
   * игрок видит одну строку на всю работу, в журнал идёт одна строка. Не влезает и без них — прежний отказ или прежнее «Не видно». Кусты (hedge-lod) не трогаются.
   */
  const globalColour = globalColourCarried(project);
  const speciesIds = globalColour ? [] : Object.keys(normalizeVegetationProject(project).trees.species);
  /* Дальние листья решают только когда в работе есть цвет деревьев: общий или по породам. */
  const farMatters = globalColour || speciesIds.length > 0;
  /* Деревья не легли целиком: общий цвет не выбран, или хоть одна порода из просимых названа отказанной (в носителе — единицей `tree-<порода>`). */
  const treesLeft = (plan) => (globalColour ? !plan.chosen.includes("global-colour") : plan.refused.some((item) => speciesIds.some((id) => item.id === id || item.id === `${TREE_UNIT}${id}`)));
  const space = { project, container, countPlan, forcedRefused };
  let far = farTreeCards !== false && !farDropNote;
  let prepared = null;
  let dropNote = farDropNote;
  if (far) {
    try {
      prepared = await planContainerWork({ ...space, farTreeCards: true });
    } catch (error) {
      if (!farMatters || !(error instanceof VegetationContainerRefusal) || !FAR_SPACE_CODES.has(error.code)) throw error;
      /* Второй отказ — отказ работы без дальних листов, то есть прежний (1.0.29): его и показываем. */
      prepared = await planContainerWork({ ...space, farTreeCards: false });
      far = false;
      dropNote = `с ними работа не влезает (деревья по плану ${miBOf(sumOf(error.plannedTreeFiles))} МиБ, свободно ${error.params?.budgetMiB ?? "?"} МиБ), без них влезает (${miBOf(sumOf(prepared.treeFiles))} МиБ)`;
    }
    /* Дальняя листва общего цвета (В1) не легла ни в один носитель по плану: ближний набор и остальные единицы встают как есть, дальние деревья остаются штатными (запасная ветка 1.0.30, одна строка игроку). */
    if (far && farUnitRefused(prepared.plan)) {
      const said = (prepared.plan.lines || []).find((line) => /дальние деревья/.test(line));
      prepared = await planContainerWork({ ...space, farTreeCards: false });
      far = false;
      dropNote = `дальняя листва не легла ни в один носитель${said ? ` (${said.replace(/^[^:]*:\s*/, "").replace(/\.$/, "")})` : ""}`;
    }
    /* Часть деревьев не легла (порода «Не видно»; с носителем `update2.rpf` и общий цвет, что не влез, не бросает отказ — деревья «как в игре», остальное едет): пробуем без дальних листов и берём этот план, если в нём
       встало то, что с дальними не встало (как в 1.0.29). Иначе остаётся план с дальними, прежние слова «Не видно». */
    if (far && farMatters && treesLeft(prepared.plan)) {
      const retry = await planContainerWork({ ...space, farTreeCards: false }).catch(() => null);
      if (retry && retry.plan.chosen.some((id) => !prepared.plan.chosen.includes(id))) {
        dropNote = `с ними влезает ${prepared.plan.chosen.length} из ${prepared.plan.chosen.length + prepared.plan.refused.length} единиц (деревья по плану ${miBOf(sumOf(prepared.treeFiles))} МиБ, свободно ${miBOf(prepared.plan.budget)} МиБ), без них ${retry.plan.chosen.length} (${miBOf(sumOf(retry.treeFiles))} МиБ)`;
        prepared = retry;
        far = false;
      }
    }
  } else prepared = await planContainerWork({ ...space, farTreeCards: false });
  const { carrierGroups } = prepared;
  const farDropped = farMatters && !far && Boolean(dropNote);
  /* Одна строка в журнал приложения: дальние листья сняты из-за места. */
  const plan = farDropped
    ? { ...prepared.plan, lines: [...(prepared.plan.lines || []), `Растительность через update.rpf: дальние листья деревьев и пальм сняты ${globalColour ? "из набора «общий цвет»" : "из цвета по породам"}: ${dropNote}. Дальние деревья и пальмы остаются штатными, остальное ставится.`] }
    : prepared.plan;
  const built = await (far ? build(plan.project) : build(plan.project, { farTreeCards: false }));
  const payload = path.join(built.packageRoot, "payload");
  /* Место файла: имя из набора носителя — в носитель (набор деревьев в `update.rpf` сильнее, он уже вычтен при выборе); всё остальное — в `update.rpf`, где его проверит бюджет. */
  /* Носитель каждого файла: раскладка плана (update2 — `names`, update.rpf — `spillNames`, штатные пакеты — `packNames`); карты травы всегда в update2; остальное неучтённое — в update.rpf (там его проверит бюджет). */
  const laneOf = new Map();
  for (const name of plan.carrier?.names || []) laneOf.set(name, "update2");
  for (const name of plan.carrier?.spillNames || []) laneOf.set(name, "update");
  for (const [id, names] of Object.entries(plan.carrier?.packNames || {})) for (const name of names) laneOf.set(name, id);
  const files = [];
  for (const file of built.payloadFiles || []) {
    const name = String(file.name);
    const lane = isVegetationGrassMapName(name) ? "update2" : laneOf.get(name.toLowerCase()) || "update";
    files.push({ name: file.name, sha256: file.sha256, size: await statSize(path.join(payload, file.name)), lane });
  }
  if (!files.length) throw new Error("Растительность через update.rpf: сборка не дала ни одного файла.");
  /*
   * Раскладка по НАСТОЯЩИМ размерам (с вторым носителем update.rpf): деревья вида остаются в update.rpf (предзагрузка: бюджет и предел контейнера уже заняты ими, ревью М-5), карты травы — в update2.rpf
   * (резервируют место там), остальное (словари и модели единиц, включая то, чего оценка плана не видела) раскладывается раскладчиком по очереди update2, update.rpf, пакеты. Не влезло — единица отказана и работа
   * пересобирается без неё (`CarrierOverflow`).
   */
  if (container.carrier?.spill) {
    const planned = new Set((plan.wanted || []).map((name) => String(name).toLowerCase()));
    const lower = (list) => list.map((file) => ({ name: String(file.name).toLowerCase(), size: file.size }));
    const maps = files.filter((file) => isVegetationGrassMapName(file.name));
    const trees = files.filter((file) => !isVegetationGrassMapName(file.name) && planned.has(String(file.name).toLowerCase()));
    const rest = files.filter((file) => !isVegetationGrassMapName(file.name) && !planned.has(String(file.name).toLowerCase()));
    const mapUnits = (plan.carrier?.chosen || []).filter((id) => id.startsWith("grass-") || id === "flowers");
    const lanes = vegetationSpillCarriers({ carrierLength: container.carrier.updateLength, reclaimBytes: container.carrier.reclaimBytes, spill: container.carrier.spill, carrierPlan: container.carrier.carrierPlan ?? null, treesCost: 0, headroom: 0 });
    const lane2 = lanes.find((lane) => lane.id === "update2");
    const mapsCost = maps.length ? vegetationCostBytes(maps.length, maps.reduce((sum, file) => sum + file.size, 0)) : 0;
    const miB = (bytes) => Math.ceil(bytes / (1024 * 1024));
    if (mapsCost > (lane2?.budget ?? 0)) throw new CarrierOverflow(mapUnits, { code: "carrier-over-budget", needMiB: miB(mapsCost), budgetMiB: miB(lane2?.budget ?? 0) });
    const carriers = lanes.map((lane) => (lane.id === "update2" ? { ...lane, preload: lower(maps) } : lane.id === "update" ? { ...lane, preload: lower(trees) } : lane));
    /* Деревья и цветы — прежней очередью update2 → update.rpf → паки (06.12.2026, `VEGETATION_KEEP_ORDER`): их файлы по подсчёту сборки единиц. */
    const keepOrder = new Set((plan.carrier?.chosen || []).filter(keepsVegetationOrder).flatMap((id) => (carrierGroups?.[id] || []).map((file) => String(file.name).toLowerCase())));
    const placed = placeStagesAcrossCarriers({ stages: [{ id: "built", files: lower(rest) }], carriers, orderFor: (name) => (keepOrder.has(name) ? VEGETATION_KEEP_ORDER : null) });
    if (!placed.stages[0].fits) {
      const last = unitToGiveUp(plan);
      const refusal = placed.stages[0].refusal;
      if (!last) throw new VegetationContainerRefusal(refusal.code, { group: "собранное", ...refusal.params });
      throw new CarrierOverflow([last], { code: refusal.code, needMiB: refusal.params.needMiB, budgetMiB: refusal.params.budgetMiB });
    }
    for (const file of files) {
      if (isVegetationGrassMapName(file.name)) file.lane = "update2";
      else if (planned.has(String(file.name).toLowerCase())) file.lane = "update";
      else file.lane = placed.assignment.get(String(file.name).toLowerCase()) || "update";
    }
  }
  try {
    assertVegetationBuilt({ files: files.filter((file) => file.lane === "update"), budget: plan.budget });
  } catch (error) {
    /* Разбор для журнала: что легло в update.rpf — деревья по плану или файлы, которых план не видел (и сколько они весят). */
    const planned = new Set((plan.wanted || []).map((name) => String(name).toLowerCase()));
    const inUpdate = files.filter((file) => file.lane === "update");
    const offPlan = inUpdate.filter((file) => !planned.has(String(file.name).toLowerCase()));
    const mib = (list) => Math.round(list.reduce((sum, file) => sum + file.size, 0) / (1024 * 1024));
    console.warn(
      `[astral] Растительность через update.rpf: в update.rpf по сборке ${inUpdate.length} файлов ${mib(inUpdate)} МиБ, из них по плану деревьев ${inUpdate.length - offPlan.length} (${mib(inUpdate.filter((file) => planned.has(String(file.name).toLowerCase())))} МиБ), вне плана ${offPlan.length} (${mib(offPlan)} МиБ): ${offPlan.slice(0, 6).map((file) => `${file.name} ${Math.round(file.size / 1048576)}`).join(", ")}`,
    );
    /* Общий цвет с дальними листьями вышел больше плана и не влез по настоящим размерам: внешний круг пересоберёт его без них. */
    if (far && farMatters && error instanceof VegetationContainerRefusal && FAR_SPACE_CODES.has(error.code)) throw new FarCardsOverflow(error);
    throw error;
  }
  /* Вне update.rpf: цена собранного по настоящим размерам в бюджете своего носителя и ни один его контейнер не выше предела. */
  if (container.carrier) {
    const budgets = Object.fromEntries(
      vegetationSpillCarriers({ carrierLength: container.carrier.updateLength, reclaimBytes: container.carrier.reclaimBytes, carrierPlan: container.carrier.carrierPlan ?? null }).map((lane) => [lane.id, lane.budget]),
    );
    for (const id of Object.keys(budgets)) {
      const inLane = files.filter((file) => file.lane === id);
      if (!inLane.length) continue;
      try {
        assertCarrierBuilt({ files: inLane, budget: budgets[id] });
      } catch (error) {
        /* Собранное не влезло в полосу по итоговой проверке (21.11.2026, находка Б): вид НЕ уходит на пакеты — последняя единица носителя остаётся «как в игре» со словом, работа пересобирается без неё. */
        const last = unitToGiveUp(plan);
        if (!(error instanceof VegetationContainerRefusal) || !last) throw error;
        throw new CarrierOverflow([last], { code: error.code, needMiB: error.params?.needMiB, budgetMiB: error.params?.budgetMiB });
      }
    }
  }
  const withCarrier = files.some((file) => file.lane !== "update");
  const manifest = withCarrier ? buildVegetationCarrierManifest(files) : buildVegetationContainerManifest(files.map(({ name, sha256, size }) => ({ name, sha256, size })));
  const trusted = withCarrier ? isLocalVegetationCarrierManifest(manifest, "Legacy") : isLocalVegetationContainerManifest(manifest, "Legacy");
  if (!trusted) throw new Error(`Собранная растительность не прошла строгую проверку доверия (форма контейнера).${withCarrier ? ` ${describeVegetationCarrierProblem(manifest)}` : ""}`);
  return {
    ...built,
    manifest,
    project: plan.project,
    summary: {
      ...(built.summary || {}),
      viaUpdate: {
        chosen: plan.chosen,
        refused: plan.refused,
        droppedParts: plan.droppedParts,
        bytes: plan.bytes,
        budget: plan.budget,
        lines: plan.lines,
        /* Дальние листья деревьев и пальм сняты из-за места (09.12.2026): окно говорит об этом одной строкой на шести языках (`rp-update-notes.js`). */
        ...(farDropped ? { farCardsDropped: true } : {}),
        /* Режим носителя включён (даже если в нём ничего не легло): повторное применение идёт двумя записями (`applyViaCarrier`). */
        ...(container.carrier ? { carrier: true, carrierChosen: plan.carrier?.chosen || [] } : {}),
      },
    },
  };
}

export { VegetationContainerRefusal };
