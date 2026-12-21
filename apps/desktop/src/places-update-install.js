import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { annotateRpFallback, rpFallbackInfo } from "./rp-fallback.js";
import { isMajesticRoute, majesticSkipTail } from "./majestic-skipped-packs.js";
import { ownReclaimBytes } from "./carrier-reclaim.js";
import path from "node:path";
import {
  PLACES_RP_MANIFEST,
  PLACES_RP_MANIFEST_PAYLOAD,
  placesRpHallEnabled,
  placesRpTypesEnabled,
  placesRpLine,
  placesRpManifestDependencies,
  placesRpSplit,
} from "@modovik/install-engine/places-rp-parts.js";
import { buildPlacesContainerManifest, isLocalPlacesContainerManifest } from "@modovik/install-engine/places-container-manifest-trust.js";
import { RECOLOR_SETS } from "@modovik/install-engine/recolor-manifest-trust.js";
import { PLACES_DLC_SETS } from "@modovik/install-engine/places-dlc.js";
import { MAP_CARRIER_PACK, PLACES_MAP_CARRIER_SETS_ENV, placesMapCarrierEnabled, placesMapCarrierFor } from "@modovik/install-engine/places-map-carrier.js";
import {
  PLACES_UPDATE_TARGET,
  PLACES_VIA_UPDATE_ENV,
  placesBudgetBytes,
  placesEligibility,
  placesPacksStanding,
  placesPartialSet,
  placesRefusalLine,
  placesRouteAuto,
  placesUpdateRouteEnabled,
  selectPlacesSet,
} from "@modovik/install-engine/places-update-route.js";

/*
 * Места мастерской через контейнер в `update.rpf` со стороны приложения (GTA 5 RP, 20.11.2026, `places-update-route.js`): выключатель `ASTRAL_PLACES_VIA_UPDATE=container`, проверка набора до сборки и
 * проверка собранного по настоящим размерам до первой записи в игру. Выключатель пуст — `placesContainerRequest` отдаёт `null`, сборка и установка идут прежним путём (пакет `astral_places`),
 * поведение прежнее байт в байт (для Majestic ничего не меняется). Набор едет целиком или отказ с кодом (`PlacesContainerRefusal`).
 * Если режим включён САМ (метка `ASTRAL_RP_MODE_AUTO`), отказ не доходит до человека: набор ставится прежним путём, а в журнал уходит строка с кодом (`placesViaUpdate`).
 * Арена (21.11.2026) едет ЧАСТЬЮ: четыре перекрытия типов игры и всё, что едет только с ними, на RP не кладутся (`arena-rp-parts.js`), остальное — контейнером; ответ плана несёт `chosen` / `refused` для слов окна.
 * Носитель сетевой карты Majestic (05.12.2026, в релизе с 1.0.45, выключатель `ASTRAL_PLACES_MAP_CARRIER=mpairraces` ставит режим RP на Majestic, `places-map-carrier.js`): здания и интерьеры кладут СНЯТОЕ с контейнера
 * в свои архивы пакета mpairraces, которые игра включает набором `GROUP_MAP`; ангар с ним едет частью (без него — отказ, как раньше). Слова окна считают группы носителя видимыми.
 */

const MiB = 1024 * 1024;
const miB = (bytes) => Math.ceil(bytes / MiB);

/** Отказ режима: код (`PLACES_REFUSAL_CODES`) и строка журнала в сообщении. */
export class PlacesContainerRefusal extends Error {
  constructor(code, params = {}) {
    super(placesRefusalLine(code, params));
    this.name = "PlacesContainerRefusal";
    this.code = code;
    this.params = params;
  }
}

/** Сколько update.rpf освободится до записи набора: его же стоящий контейнер (замена) и дороги с растительностью, что уйдут в полосы. Не прочиталось — ноль (бюджет строже, не мягче). */
async function placesReclaimBytes({
  env,
  setId,
  state,
  installed,
  targetId,
  stateDir,
  readState,
}) {
  try {
    const container = RECOLOR_SETS[setId]?.container;
    const own = container
      ? await ownReclaimBytes({
          installed,
          target: state?.targets?.[targetId] || null,
          ownId: new RegExp(`^local-legacy-${setId}-[a-f0-9]{12}$`),
          carrierTarget: PLACES_UPDATE_TARGET,
          entryPattern: {
            test: (entry) =>
              String(entry)
                .toLowerCase()
                .startsWith(`x64/astral/${String(container).toLowerCase()}/`),
          },
        })
      : 0;
    const { movableUpdateBytes } = await import("./update-room.js");
    return (
      own + (await movableUpdateBytes({ stateDir, targetId, env, readState }))
    );
  } catch {
    return 0;
  }
}

/**
 * Запрос режима для сборки набора мест: `{ setId, updateLength, auto }` или `null` (выключатель пуст или это не набор мест). Отказывает до сборки: набор с перекрытием карт и типов игры,
 * набор в архивах сетевой карты, набор уже стоит в пакете `astral_places`. Длину `update.rpf` не прочитать — ошибка: режим не гадает про бюджет.
 * Majestic (18.12.2026, журнал игрока 1.0.40): набор, уже стоящий в `astral_places`, не отказ, а переезд (`moved`): клиент этот пакет пропускает, и отказ запирал работу в месте, где её не видно. Прежняя запись
 * набора уходит той же транзакцией (`replaceModIds` в `recolor-customizer.js`), соседи в пакете остаются (`supersede-empty-direct-dlc.test.js`). Так же переезжает набор, который
 * везёт носитель на GTA 5 RP (ангар, 19.12.2026): этот пакет не подключает и RAGE MP. С 21.12.2026 так же при режиме, включённом сам (`placesRouteAuto`); включённому человеком — отказ прежний.
 */
export async function placesContainerRequest({ env = process.env, setId, statUpdate, readState, targetId = "", stateDir = "" } = {}) {
  if (!placesUpdateRouteEnabled(env) || !PLACES_DLC_SETS.includes(setId)) return null;
  const answer = placesEligibility(setId);
  /* Набор с частичным маршрутом (арена, здания): `overrides` и `map-set` для него не отказ, а «часть едет, часть нет» (`finishPlacesContainer`). С носителем сетевой карты частью едет и ангар. */
  const mapCarrier = placesMapCarrierEnabled(env) && placesMapCarrierFor(setId, { majestic: isMajesticRoute(env), only: env?.[PLACES_MAP_CARRIER_SETS_ENV] });
  const partial = !answer.ok && (answer.code === "overrides" || answer.code === "map-set") && (placesPartialSet(setId) || mapCarrier);
  if (!answer.ok && !partial) throw new PlacesContainerRefusal(answer.code, { setId, count: answer.count });
  const state = await readState({ stateDir });
  const installed = state?.targets?.[targetId]?.installed || [];
  const moved = placesPacksStanding({ setId, installed });
  /* Режим включён сам (метка RP) — переезд на любом сервере, астрал-пакет не подключают ни Majestic, ни RAGE MP (тикет 6). Включённому человеком — отказ. */
  if (moved && !isMajesticRoute(env) && !mapCarrier && !placesRouteAuto(env)) throw new PlacesContainerRefusal("packs-standing", { setId });
  let updateLength;
  try {
    updateLength = Number(await statUpdate());
  } catch (error) {
    throw new Error(`Не прочитана длина update.rpf: ${error?.message || error}. Места через update.rpf без неё не планируются.`);
  }
  /* Место, что освободится перед записью (`update-room.js`): стоящий этот же набор в update.rpf уходит заменой, дороги и растительность — в полосы. Без этого набор,
     влезавший вчера, сегодня «не влезает» сам в себя и едет пакетом `astral_places` (или отказывает) при пустых полосах. */
  const reclaimBytes = await placesReclaimBytes({
    env,
    setId,
    state,
    installed,
    targetId,
    stateDir,
    readState,
  });
  return {
    setId,
    updateLength,
    ...(reclaimBytes > 0 ? { reclaimBytes } : {}),
    auto: placesRouteAuto(env),
    ...(moved ? { moved: true } : {}),
    ...(partial ? { partial: true, code: answer.code, hall: placesRpHallEnabled(setId, env), types: placesRpTypesEnabled(setId, env), ...(mapCarrier ? { mapCarrier: true } : {}) } : {}),
  };
}

/**
 * Манифест контейнера частичной арены, собранный заново по едущим файлам (`compile-manifest` без основы): в нём только связи «карта → типы», обе стороны которых лежат в контейнере. Манифест полной
 * сборки называет и снятые типы (плашки зала, копии вещей) — такого имени в контейнере нет, а список с отсутствующим именем — тот класс поломок, от которого падал сюжет. Связей нет — манифест не нужен (`null`).
 * Файл ложится в пакет сборки под именем `_manifest.rp.ymf`: полный `_manifest.ymf` пакета остаётся как был.
 */
async function partialPlacesManifest({ setId, built, kept, compile }) {
  const dependencies = placesRpManifestDependencies(setId, kept);
  if (!dependencies.length) return null;
  if (typeof compile !== "function") throw new Error("Манифест арены для GTA 5 RP не собран: нет нативного хоста.");
  const payload = path.join(built.packageRoot, "payload");
  const staging = path.join(built.packageRoot, "rp-manifest");
  await fs.rm(staging, { recursive: true, force: true });
  await fs.mkdir(staging, { recursive: true });
  try {
    const input = path.join(staging, "manifest.json");
    const output = path.join(staging, PLACES_RP_MANIFEST);
    await fs.writeFile(input, JSON.stringify({ format: "astral.compile-manifest", version: 1, dependencies }));
    await compile("compile-manifest", { input, output });
    const bytes = await fs.readFile(output).catch(() => null);
    if (!bytes?.length) throw new Error("Манифест арены для GTA 5 RP не собрался.");
    await fs.writeFile(path.join(payload, PLACES_RP_MANIFEST_PAYLOAD), bytes);
    return { name: PLACES_RP_MANIFEST, payload: PLACES_RP_MANIFEST_PAYLOAD, sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length };
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

/** Строка журнала о переезде: набор стоял в пакете, который клиент Majestic пропускает, а ставится контейнером. */
const placesMoveLine = (setId) =>
  `Места на сервере: набор ${setId} стоял в пакете astral_places, его клиент сервера не подключает; ставится заново через update.rpf, прежняя запись уходит той же установкой.`;

/** Строка журнала про носитель сетевой карты: сколько файлов и что осталось «не видно». */
const carrierLine = (setId, files, split) =>
  `Места на сервере: набор ${setId} — ${files.length} снятых файлов едут носителем сетевой карты (пакет ${MAP_CARRIER_PACK}, набор GROUP_MAP)${split?.refused?.length ? `; не видно: ${split.refused.map(({ id }) => id).join(", ")}` : ""}.`;

/**
 * Проверка собранного по настоящим размерам и манифест контейнерной формы вместо манифеста пакета. До первой записи в игру: не влезло — `PlacesContainerRefusal("over-budget")`.
 * `built` — результат сборки набора (`{ manifest, packageRoot, payloadFiles, summary }`), `statSize` — подмена чтения размера файла (тесты).
 */
export async function finishPlacesContainer({ built, request, statSize = async (file) => (await fs.stat(file)).size, compile = null }) {
  const { setId } = request;
  const payload = path.join(built.packageRoot, "payload");
  /* Штатные наполнители фасада Majestic (26.11.2026) контейнеру не нужны: в update.rpf они ничего не меняют, только занимают место. `rpOmit` набора (типы игры с рамками надписи Вайнвуда) на RP не кладётся. */
  const rpOmit = new Set(RECOLOR_SETS[setId].rpOmit || []);
  const payloadFiles = (built.payloadFiles || []).filter((file) => !file.filler && !rpOmit.has(file.name));
  /* Частичный набор: в контейнер идёт только то, что без перекрытий; снятое остаётся в сборке (пакетная форма) и в манифест контейнера не попадает. */
  const split = request.partial ? placesRpSplit(setId, payloadFiles.map((file) => file.name), { hall: request.hall === true, types: request.types === true }) : null;
  const carried = split ? new Set(split.kept) : null;
  /* Носитель сетевой карты: снятое, что он везёт, и группы, что после него видны (`places-map-carrier-split.js`, по требованию: модуль тянет таблицы наборов). */
  const viaCarrier = split && request.mapCarrier === true ? (await import("@modovik/install-engine/places-map-carrier-split.js")).placesMapCarrierSplit(setId, split) : null;
  const carrierNames = new Set(viaCarrier?.carried || []);
  /* Билборды (21.11.2026): «видно N из M щитов» — по проекту работы, а не по файлам (`billboards-rp-count.js`, по требованию: сборка щитов в стартовый граф не входит). */
  const shields = split && setId === "billboards" && request.project ? (await import("./billboards-rp-count.js")).billboardsRpShields(request.project, split.kept) : null;
  const files = [];
  for (const file of payloadFiles)
    if ((!carried || carried.has(file.name)) && !(split && file.name === PLACES_RP_MANIFEST)) files.push({ name: file.name, sha256: file.sha256, size: await statSize(path.join(payload, file.name)) });
  const carrierFiles = [];
  for (const file of payloadFiles) if (carrierNames.has(file.name)) carrierFiles.push({ name: file.name, sha256: file.sha256, size: await statSize(path.join(payload, file.name)) });
  if (!files.length && !carrierFiles.length) {
    /* Снято всё: нечего положить на RP — отказ с тем же кодом, что у набора целиком (`overrides` или `map-set`; режим включён сам — прежний путь и слова «на GTA 5 RP не видно»). */
    if (split) throw new PlacesContainerRefusal(setId === "billboards" ? "no-visible" : request.code || "overrides", { setId, count: split.dropped.length, total: shields?.total });
    throw new Error("Места через update.rpf: сборка не дала ни одного файла.");
  }
  /* Ни один щит работы на RP не виден (все листы в пакетах игры или щитам нужны копии и типы районов): класть нечего — отказ, как при «снято всё». */
  if (shields && shields.total > 0 && shields.seen === 0)
    throw new PlacesContainerRefusal("no-visible", {
      setId,
      count: split.dropped.length,
      total: shields.total,
    });
  const budget = placesBudgetBytes({
    updateLength: request.updateLength,
    reclaimBytes: request.reclaimBytes,
  });
  let keptNow = split ? split.kept : null;
  let shown = shields;
  /* Билборды не влезли в предел (контейнер 1 ГиБ или бюджет `update.rpf`): едут целые щиты, пока влезают, остальные остаются как в игре; в словах «видно N из M» и «не влезло K» (`billboardsRpFit`). Ни один не влез — отказ с кодом размера. */
  if (shields && shields.total > 0) {
    const probe = selectPlacesSet({ setId, files, budget });
    if (!probe.fits) {
      const { billboardsRpFit } = await import("./billboards-rp-count.js");
      /* Манифест контейнера ещё не собран: запас под него в пробе. */
      const fitted = billboardsRpFit({ project: request.project, files, fits: (list) => selectPlacesSet({ setId, files: [...list, { name: PLACES_RP_MANIFEST, size: 65536 }], budget }).fits });
      if (!fitted.seen) throw new PlacesContainerRefusal(probe.code, { setId, needMiB: miB(probe.cost), budgetMiB: miB(budget) });
      files.splice(0, files.length, ...files.filter((file) => fitted.names.has(file.name.toLowerCase())));
      keptNow = split.kept.filter((name) => fitted.names.has(name.toLowerCase()));
      shown = { seen: fitted.seen, total: fitted.total, limited: fitted.limited };
    }
  }
  /* Манифест частичного набора — заново по едущим файлам (полный называл бы снятые типы). */
  if (split && carried.has(PLACES_RP_MANIFEST)) {
    const manifest = await partialPlacesManifest({ setId, built, kept: keptNow, compile });
    if (manifest) files.push(manifest);
  }
  const answer = selectPlacesSet({ setId, files, budget });
  if (!answer.fits) throw new PlacesContainerRefusal(answer.code, { setId, needMiB: miB(answer.cost), budgetMiB: miB(budget) });
  const manifest = buildPlacesContainerManifest(setId, files, { carrier: carrierFiles });
  if (!isLocalPlacesContainerManifest(manifest, "Legacy")) throw new Error("Собранный набор не прошёл строгую проверку доверия (форма контейнера).");
  return { ...built, manifest, summary: { ...(built.summary || {}), ...(split ? { files: files.length } : {}), entry: `x64/astral/${RECOLOR_SETS[setId].container}`, archive: "update/update.rpf", viaUpdate: {
        set: setId,
        bytes: answer.bytes,
        cost: answer.cost,
        budget,
        lines: split ? [placesRpLine(setId, split), ...(carrierFiles.length ? [carrierLine(setId, carrierFiles, viaCarrier)] : [])] : [],
        ...(split ? { chosen: viaCarrier && carrierFiles.length ? viaCarrier.chosen : split.chosen, refused: viaCarrier && carrierFiles.length ? viaCarrier.refused : split.refused, droppedParts: [] } : {}),
        ...(carrierFiles.length ? { mapCarrier: { pack: MAP_CARRIER_PACK, files: carrierFiles.length } } : {}),
        ...(shown ? { shields: shown } : {}),
      },
    },
    viaUpdate: true,
  };
}

/**
 * Сборка набора мест с режимом контейнера. `build()` — прежняя сборка (как без режима). Режим выключен — ровно её результат. Режим включён: проверка набора до сборки, сборка, проверка и манифест
 * контейнерной формы. Отказ: включённый человеком — ошибка с кодом; включённый САМ (метка режима RP) — результат прежней сборки (пакет) и строка журнала `note`.
 * `note(line, level)`: `level` — "warn" только у отката на пакет `astral_places` (RAGE MP его не подключает: человек ничего не увидит), у остальных строк маршрута он пуст. Вызывающая сторона
 * кладёт строки в журнал приложения (09.12.2026: без них нельзя было доказать, каким путём прошла арена владельца; `console.warn` главного процесса в «Логи» не попадает).
 */
export async function placesViaUpdate({ env = process.env, setId, statUpdate, readState, targetId, stateDir, build, note = (line) => console.warn(`[astral] ${line}`), statSize, compile, project = null } = {}) {
  let request = null;
  try {
    request = await placesContainerRequest({ env, setId, statUpdate, readState, targetId, stateDir });
  } catch (error) {
    if (!(error instanceof PlacesContainerRefusal) || !placesRouteAuto(env)) throw error;
    majesticPlacesRefusal(error, { env, note });
    note(`${error.message} Режим включён автоматически: набор ставится прежним путём (пакет astral_places).`, "warn");
    return annotateRpFallback(await build(), rpFallbackInfo("places", error.code));
  }
  const built = await build();
  if (!request) return built;
  try {
    const done = await finishPlacesContainer({ built, request: project ? { ...request, project } : request, ...(statSize ? { statSize } : {}), ...(compile ? { compile } : {}) });
    if (request.moved) note(placesMoveLine(setId));
    for (const line of done.summary?.viaUpdate?.lines || []) note(line);
    return done;
  } catch (error) {
    if (!(error instanceof PlacesContainerRefusal) || !request.auto) throw error;
    majesticPlacesRefusal(error, { env, note });
    note(`${error.message} Режим включён автоматически: набор ставится прежним путём (пакет astral_places).`, "warn");
    return annotateRpFallback(built, rpFallbackInfo("places", error.code));
  }
}

/**
 * Majestic (15.12.2026, `majestic-skipped-packs.js`): клиент пропускает пакет `astral_places`, и откат на него дал бы «установлено» при пустой игре. Когда выбран Majestic, отказ контейнера не откатывается
 * на пакет, а доходит до человека: тот же код отказа (`PlacesContainerRefusal`), в конце — строка с кодом `majestic-pack-skipped`, по которой окно (`rp-update-notes.js`) собирает слова на языке интерфейса.
 * Вне режима Majestic (GTA 5 RP, оба клиента без выбора) ничего не делает: откат остаётся как был.
 */
function majesticPlacesRefusal(error, { env, note }) {
  if (!isMajesticRoute(env)) return;
  const refusal = new PlacesContainerRefusal(error.code, error.params);
  refusal.message = `${error.message} ${majesticSkipTail("astral_places")}`;
  refusal.majestic = true;
  note(refusal.message, "warn");
  throw refusal;
}

export { PLACES_VIA_UPDATE_ENV };
