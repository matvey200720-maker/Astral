import fs from "node:fs/promises";
import path from "node:path";
import {
  CARRIERS,
  CARRIER_QUEUE,
  enabledCarrierIds,
} from "@modovik/install-engine/carrier-targets.js";
import { storedFileSize } from "@modovik/install-engine/chunk-store.js";
import {
  OVERFLOW_UPDATE_TARGET,
  applyOverflowPlacement,
  effectiveUpdateLength,
  overflowNoticeOf,
  placementReportOf,
  planOverflow,
  relocationNoticeOf,
  standingContainersOf,
  updateWritesOf,
} from "@modovik/install-engine/overflow-placement.js";
import { carrierLengthBytes } from "./carrier-length.js";
import { CLOSED, readStockPackSeniority } from "./carrier-seniority-reader.js";
import { releasedUpdateBytes } from "./update-room.js";
import {
  readHostSubpackInfo,
  subpackLaneUsable,
} from "./subpack-lane-check.js";

/*
 * Переполнение update.rpf при установке из каталога (16.12.2026, журнал игрока: слой дорог на 1,9 ГБ не встал, update.rpf вышел бы
 * 4152,6 МиБ при пределе формата 4096; слово владельца: «людям не приходилось ничем жертвовать»). Здесь — стык приложения: собрать факты
 * (живая длина update.rpf и основа сборки, включённые носители, стоящие контейнеры, старшинство паков), спросить решатель
 * (`overflow-placement.js`, чистый) и отдать установке (1) раскладку для движка (`overflowRoute`, `overflow-update-install.js`),
 * (2) манифесты после раскладки — их размер в update.rpf считает проверка места, (3) слово окну.
 *
 * Куда можно. Только туда, где игра на этой цели ЧИТАЕТ контейнер (`docs/handoff`, таблица носителей `carrier-targets.js`):
 *  • `update2.rpf` — сюжет проверен, GTA 5 RP проверена на текстурах и картах; ставится и тем, у кого режим RP не включён (только сюжет);
 *  • полосы-подпакеты штатных паков — только если их слова стоят в `ASTRAL_CARRIERS` (режим RP со слоями полос), старшинство паков прочитано;
 *  • режим «только Majestic» (`ASTRAL_RP_SERVER=majestic`) — никуда: чтение update2 и полос на Majestic не проверено, там контейнер живёт
 *    в update.rpf, а не поместившееся честно отказывает (`OVERFLOW_ON_MAJESTIC`).
 * Снятие в той же записи (`removeModIds`) носитель не трогает: порядок записи у такой пары небезопасен (`carrier-order.js:
 * CARRIER_MIXED_REFUSAL`). Замена стоящего (обновление мода): место прежней версии в update.rpf освобождается и засчитывается;
 * если прежняя версия сама стоит в носителе — носитель не трогается (снятие там и запись рядом: порядок небезопасен), слой остаётся
 * в update.rpf, и если не влезает, отказ честный.
 *
 * Ничего не пишет в игру и в состояние: расчёт и слово. Любой сбой чтения фактов — `null` (установка идёт как шла, решает движок).
 */

/** Решение владельца не принято: переполнение в режиме «только Majestic» выключено. Меняется здесь одной строкой после проверки на Majestic. */
export const OVERFLOW_ON_MAJESTIC = false;

const RP_SERVER_ENV = "ASTRAL_RP_SERVER";

/** Пакет без контейнеров каталога меньше этого размера вторую фазу не зовёт: состояние ради него не читается. */
export const RELOCATION_MIN_WANTED_BYTES = 64 * 1024 * 1024;

const readStateOf = async ({ stateDir }) =>
  (await import("@modovik/install-engine")).inspectProfile({ stateDir });

/** Носители, которые можно предложить решателю в этом режиме (слова `ASTRAL_CARRIERS`; без них — только `update2.rpf`, режим «сюжет»). */
export function overflowCarrierIds(env = process.env) {
  if (
    String(env?.[RP_SERVER_ENV] ?? "")
      .trim()
      .toLowerCase() === "majestic" &&
    !OVERFLOW_ON_MAJESTIC
  )
    return [];
  const words = enabledCarrierIds(env);
  return words.length ? words : ["update2"];
}

/**
 * @param manifests  `[{ id, files }]` — подписанные манифесты установки как они пришли (цель контейнеров — `update/update.rpf`)
 * @param removing   список снимаемых в той же записи; replaceModIds — вытесняемые (замена)
 * @returns `null` (переносить нечего или нельзя узнать) или `{ route, manifests, plan, report, notice }`: `route` — для
 *   `engineOptions.overflowRoute` (`null`, если не переехало ничего), `manifests` — те же манифесты с переписанными целями для проверки места
 *   (`updateRoom.updateWantedBytes`), `plan` — ответ решателя, `report` — строки «куда что легло», `notice` — слово окну.
 */
export async function planCatalogOverflow({
  manifests = [],
  gameRoot,
  targetId,
  stateDir,
  env = process.env,
  removing = [],
  replaceModIds = [],
  note = () => {},
  readState = readStateOf,
  statFile = (file) => fs.stat(file),
  storedSize = storedFileSize,
  readOverlap = (options) => readStockPackSeniority(options),
  readSubpackHost = (carrier) => readHostSubpackInfo({ gameRoot, carrier }),
  detectMajestic = async () =>
    (await import("./rp-mode-channel.js")).findMajestic(),
  /* Вторая фаза: можно ли предлагать переезд уже стоящих слоёв (`relocation`) и как читать размер файла слоя в хранилище. */
  relocation = true,
  layerSize = (file) => storedSize(file),
} = {}) {
  /* Быстрый выход без чтения состояния: нет контейнера каталога, который мог бы переехать, и пакет не из тех, что сами заполняют update.rpf
     (тяжёлую запись без контейнеров — текстуры оружия на сотни МиБ — решает вторая фаза: переезжает стоящий слой). */
  if (
    !manifests.some((manifest) => {
      const writes = updateWritesOf(manifest?.files || []);
      return (
        writes.containers.size > 0 ||
        (relocation && writes.wantedBytes >= RELOCATION_MIN_WANTED_BYTES)
      );
    })
  )
    return null;
  if (removing.length) return null;
  const ids = overflowCarrierIds(env);
  if (!ids.length) return null;
  try {
    const live = await statFile(
      path.join(String(gameRoot), "update", "update.rpf"),
    );
    const state = await readState({ stateDir });
    const target = state?.targets?.[targetId] || {};
    /* Прежняя версия, что стоит в носителе, снимается там же, где пишется новая: порядок записи небезопасен — носитель не трогается. */
    const replaced = new Set(replaceModIds);
    const carrierTargets = new Set(CARRIERS.map((carrier) => carrier.target));
    const standsInCarrier = (target.installed || []).some(
      (record) =>
        replaced.has(record?.modId) &&
        (record.archiveEntries || []).some((entry) =>
          carrierTargets.has(String(entry?.target ?? "").toLowerCase()),
        ),
    );
    if (standsInCarrier) return null;
    const base = target.resources?.[OVERFLOW_UPDATE_TARGET]?.compositionBase;
    const baseBytes =
      base?.exists && base.path
        ? (await storedSize(base.path).catch(() => null)) || 0
        : 0;
    const length = effectiveUpdateLength({ liveBytes: live.size, baseBytes });
    const statCarrier = async (relative) =>
      (
        await statFile(
          path.join(String(gameRoot), ...String(relative).split("/")),
        )
      ).size;
    const carriers = [];
    for (const id of CARRIER_QUEUE.filter((word) => ids.includes(word))) {
      const carrier = CARRIERS.find((row) => row.id === id);
      const packLength = await carrierLengthBytes({
        carrier,
        statCarrier,
        owned: Boolean(target.resources?.[carrier.target]),
      });
      if (packLength === null) continue;
      if (
        !(await subpackLaneUsable({
          carrier,
          target,
          packLength,
          readSubpackHost,
        }))
      )
        continue;
      carriers.push({ id, length: packLength });
    }
    /* Старшинство паков читается, только если есть полосы: без него (или закрытое) в полосу контейнер не едет. */
    const lanes = carriers.some((row) => row.id !== "update2");
    const overlap = lanes
      ? await Promise.resolve(readOverlap({ gameRoot, stateDir })).catch(
          () => CLOSED,
        )
      : null;
    const plan = planOverflow({
      incoming: manifests.map((manifest) => ({
        id: manifest.id,
        files: manifest.files || [],
      })),
      update: {
        length,
        releasedBytes: releasedUpdateBytes(state, targetId, replaceModIds),
      },
      carriers,
      standing: standingContainersOf(
        (target.installed || []).filter(
          (record) => !replaced.has(record?.modId),
        ),
      ),
      overlap,
    });
    if (!plan.needed) return null;
    /* Первой фазы не хватило даже с носителями: слой, что давно стоит в update.rpf, переезжает в носитель (`overflow-relocation.js`). */
    if (relocation && plan.shortBytes > 0) {
      const proposal = await relocationProposal({
        manifests,
        target,
        replaced,
        length,
        releasedBytes: releasedUpdateBytes(state, targetId, replaceModIds),
        carriers,
        overlap,
        layerSize,
        note,
      });
      if (proposal)
        return {
          route: null,
          manifests,
          plan,
          report: [],
          notice: null,
          relocation: {
            ...proposal,
            majestic: Boolean(await detectMajestic().catch(() => false)),
          },
        };
    }
    const next = manifests.map((manifest) => ({
      ...manifest,
      files: applyOverflowPlacement({
        files: manifest.files || [],
        modId: manifest.id,
        moves: plan.moves,
      }).files,
    }));
    const report = placementReportOf(plan.moves);
    const mib = (bytes) => Math.round(bytes / (1024 * 1024));
    note(
      plan.moves.length
        ? `Переполнение update.rpf: нужно ${mib(plan.update.wantedBytes + plan.moves.reduce((sum, move) => sum + move.bytes, 0))} МиБ, в update.rpf остаётся ${mib(plan.update.wantedBytes)} МиБ (свободно ${mib(plan.update.roomBytes)} МиБ); уходят ${plan.moves.map((move) => `${move.name} → ${move.carrier} (${mib(move.bytes)} МиБ)`).join(", ")}.`
        : `Переполнение update.rpf: места не хватает (свободно ${mib(plan.update.roomBytes)} МиБ), а перенести некуда (носителей ${carriers.length}).`,
    );
    return {
      route: plan.moves.length ? { moves: plan.moves, note } : null,
      manifests: next,
      plan,
      report,
      notice: overflowNoticeOf(plan.moves, {
        majestic: plan.moves.length
          ? Boolean(await detectMajestic().catch(() => false))
          : false,
      }),
    };
  } catch (error) {
    note(
      `Переполнение update.rpf: факты не прочитаны (${String(error?.message || error).slice(0, 160)}), установка идёт как была.`,
    );
    return null;
  }
}

/** Размеры файлов слоёв по хранилищу: `Map путь → байты | null` (файла нет). Читается пачками, слоёв бывает тысячи. */
async function layerSizesOf(paths, layerSize) {
  const sizes = new Map();
  const list = [...new Set(paths)];
  for (let at = 0; at < list.length; at += 64) {
    await Promise.all(
      list.slice(at, at + 64).map(async (file) => {
        const size = await Promise.resolve(layerSize(file)).catch(() => null);
        sizes.set(file, Number.isFinite(size) ? size : null);
      }),
    );
  }
  return sizes;
}

/**
 * Предложение второй фазы: какие стоящие слои переставить, чтобы место нашлось (`planRelocation`, чистый). `null` — переставлять нечего или
 * нечем (слоёв, чьи файлы на месте, нет; носители заняты): отказ остаётся честным. Модули второй фазы грузятся по вызову.
 */
async function relocationProposal({
  manifests,
  target,
  replaced,
  length,
  releasedBytes,
  carriers,
  overlap,
  layerSize,
  note,
}) {
  const incoming = new Set(manifests.map((manifest) => manifest.id));
  const standing = (target.installed || []).filter(
    (record) => !replaced.has(record?.modId) && !incoming.has(record?.modId),
  );
  const [{ planRelocation }, apply] = await Promise.all([
    import("@modovik/install-engine/overflow-relocation.js"),
    import("@modovik/install-engine/overflow-relocation-apply.js"),
  ]);
  const view = { ...target, installed: standing };
  const sizes = await layerSizesOf(apply.containerLayerPaths(view), layerSize);
  const candidates = apply.relocationCandidates(view, {
    sizeOf: (file) => sizes.get(file) ?? 0,
    hasFile: (file) => sizes.get(file) != null,
  });
  if (!candidates.length) return null;
  const answer = planRelocation({
    incoming: manifests.map((manifest) => ({
      id: manifest.id,
      files: manifest.files || [],
    })),
    update: { length, releasedBytes },
    carriers,
    installed: standing,
    candidates,
    overlap,
  });
  if (!answer.satisfied || !answer.moves.length) {
    note(
      `Переполнение update.rpf: переезд уже стоящих слоёв не помог (не хватает ${Math.round(answer.shortBytes / (1024 * 1024))} МиБ, слоёв для переезда ${candidates.length}).`,
    );
    return null;
  }
  note(
    `Переполнение update.rpf: переезжают уже стоящие слои (${answer.reinstall.length}): ${answer.moves.map((move) => `${move.name} → ${move.carrier}`).join(", ")}.`,
  );
  return { moves: answer.moves, mods: answer.reinstall };
}

/**
 * Вход обработчика установки из каталога: раскладка для пачки, ход — в `engineOptions.overflowRoute`, слово — окну (`sendProgress`).
 * Ответ — манифесты для проверки места: после раскладки, если она есть, иначе подписанные как есть.
 */
export async function applyCatalogOverflow({
  items,
  game,
  stateDir,
  removing,
  engineOptions,
  sendProgress,
  operationId,
  note,
  relocate = defaultRelocate,
  ...inject
}) {
  const ask = (extra = {}) =>
    planCatalogOverflow({
      manifests: items.map((item) => item.manifest),
      gameRoot: game.path,
      targetId: game.id,
      stateDir,
      removing,
      replaceModIds: items.flatMap((item) => item.replaceModIds || []),
      note,
      ...inject,
      ...extra,
    });
  let overflow = await ask();
  let relocated = null;
  if (overflow?.relocation) {
    /* Вторая фаза: слои переезжают раньше загрузки новых пакетов (одна транзакция движка), затем раскладка новых считается заново по живым файлам. */
    const proposal = overflow.relocation;
    relocated = await relocate({
      moves: proposal.moves,
      game,
      stateDir,
      engineOptions,
      note,
    }).catch((error) => {
      if (engineOptions?.signal?.aborted) throw error;
      note(
        `Переполнение update.rpf: переезд стоящих слоёв не удался (${String(error?.message || error).slice(0, 200)}), установка идёт как была.`,
      );
      return null;
    });
    overflow = await ask({ relocation: false });
    if (relocated?.length)
      overflow = {
        ...(overflow || { route: null, manifests: null, report: [] }),
        notice: relocationNoticeOf(relocated, {
          majestic: proposal.majestic,
        }),
      };
  }
  if (overflow?.route) engineOptions.overflowRoute = overflow.route;
  if (overflow?.notice) sendProgress({ operationId, notice: overflow.notice });
  return overflow?.manifests ?? items.map((item) => item.manifest);
}

/** Переезд стоящих слоёв настоящим движком (`overflow-relocation-apply.js`); ответ — что переехало (`[{ modId, name, carrier, entries }]`). */
async function defaultRelocate({ moves, game, stateDir, engineOptions }) {
  const { relocateMods } =
    await import("@modovik/install-engine/overflow-relocation-apply.js");
  const { ENTRY_MATERIALIZERS } = await import("./entry-materializers.js");
  const answer = await relocateMods({
    targetId: game.id,
    stateDir,
    moves: moves.map(({ modId, name, carrier }) => ({ modId, name, carrier })),
    rpfComposer: engineOptions.rpfComposer,
    contentXmlProvider: engineOptions.contentXmlProvider,
    dlcListProvider: engineOptions.dlcListProvider,
    signal: engineOptions.signal,
    assertRuntimeSafety: engineOptions.assertRuntimeSafety,
    onProgress: engineOptions.onProgress,
    ...ENTRY_MATERIALIZERS,
  });
  return answer.relocated;
}
