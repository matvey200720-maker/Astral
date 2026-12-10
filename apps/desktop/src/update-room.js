/*
 * Место в update.rpf (журнал игрока 06.12.2026: «Бронежилет · skeleton armor» на update.rpf 3,83 ГБ → движок «The archive is too
 * large for the RPF7 table of contents», предел формата ≈ 4 ГиБ, `rpf-limits.js`).
 *
 * Слово владельца 06.12: всё, что человек ставит, должно встать; что не помещается в update.rpf, уезжает в другие архивы игры, ничего не
 * снимается. Одежда в контейнере, ганпаки, арены живут только в update.rpf, а дороги и растительность умеют жить в полосах-подпакетах
 * (`carrier-targets.js`). До 06.12 они занимали update.rpf раньше полос; теперь при включённых полосах очередь update2 → полосы →
 * update.rpf (`carrier-budget.js: updateLastInQueue`). У того, у кого они уже легли в update.rpf, место освобождается здесь: слой
 * собирается заново той же работой (`rebuildLayer`), и новая очередь уводит его в полосы. Дороги и растительность остаются в игре.
 *
 * Пересборка — целые установки движка (журнал, откат); отмена проверяется только между слоями, поэтому слой не остаётся наполовину.
 * Пересборка отказала, а слой стоит — он пропускается (место не освобождено, решает движок).
 * Дороги и растительность в режиме носителя пересобираются двумя записями (`roads-carrier-apply.js`: снять прежнюю, поставить новую);
 * сорвалась вторая — работа ставится ещё раз из памяти (`layer-works.js`), чтобы слой не пропал из игры.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { updateLastInQueue } from "@modovik/install-engine/carrier-budget.js";
import { enabledCarrierIds } from "@modovik/install-engine/carrier-targets.js";
import { rpf7Room } from "@modovik/install-engine/rpf-limits.js";
import { announceStage, readLayerWork, rebuildLayer } from "./layer-works.js";

const UPDATE_TARGET = "update/update.rpf";

/* Свои контейнеры слоёв в update.rpf: дороги (`roads-update-install.js: SPILL_ENTRY`), растительность (`vegetation-update-install.js: CONTAINER_ENTRY`). Порядок — снизу вверх, как `rebuildDependents`. */
const MOVABLE = Object.freeze([
  Object.freeze({
    set: "roads",
    ownId: /^local-legacy-roads-[a-f0-9]{12}$/,
    entry: /^x64\/astral\/astral_rp_road_u(?:_b)?\.rpf\//i,
  }),
  Object.freeze({
    set: "vegetation",
    ownId: /^local-legacy-vegetation-[a-f0-9]{12}$/,
    entry: /^x64\/astral\/astral_rp_vegetation(?:_b)?\.rpf\//i,
  }),
]);

/** Отказ движка «архив за пределом RPF7» (оглавление: размер или имена) — тот же, что окно зовёт `archive-full` (`installFailure.js`). */
export const ARCHIVE_FULL_PATTERN =
  /too large for the RPF7 table of contents|too many file names for the RPF7 table of contents/i;
export const isArchiveFull = (error) =>
  ARCHIVE_FULL_PATTERN.test(String(error?.message || error || ""));

const statUpdate = async (gameRoot) =>
  (
    await fs
      .stat(path.join(String(gameRoot || ""), "update", "update.rpf"))
      .catch(() => null)
  )?.size ?? null;

const readStateOf = async ({ stateDir }) =>
  (await import("@modovik/install-engine")).inspectProfile({ stateDir });

const ownEntries = (item, pattern) =>
  (item?.archiveEntries || []).filter(
    (entry) =>
      String(entry?.target || "").toLowerCase() === UPDATE_TARGET &&
      pattern.test(String(entry?.entry || "")),
  );

/** Слои, что стоят в update.rpf и могут уехать в полосы: `[{ set, modId, files }]`, снизу вверх. */
export function movableLayers(state, targetId) {
  const installed = state?.targets?.[targetId]?.installed || [];
  const out = [];
  for (const { set, ownId, entry } of MOVABLE)
    for (const item of installed) {
      if (!ownId.test(String(item?.modId || ""))) continue;
      const files = ownEntries(item, entry).length;
      if (files) out.push({ set, modId: item.modId, files });
    }
  return out;
}

/** Сколько места в update.rpf освободит снятие работ `modIds` (размеры записей из состояния; без размера — ноль, сверка консервативна). */
export function releasedUpdateBytes(state, targetId, modIds = []) {
  const gone = new Set(modIds.map(String));
  let bytes = 0;
  for (const item of state?.targets?.[targetId]?.installed || []) {
    if (!gone.has(String(item?.modId || ""))) continue;
    for (const entry of item.archiveEntries || [])
      if (
        String(entry?.target || "").toLowerCase() === UPDATE_TARGET &&
        Number.isFinite(entry?.size)
      )
        bytes += entry.size;
  }
  return bytes;
}

const stands = (state, targetId, modId) =>
  (state?.targets?.[targetId]?.installed || []).some(
    (item) => item?.modId === modId,
  );

/**
 * Освободить место в update.rpf: дороги, потом растительность собираются заново той же работой, новая очередь уводит их в полосы.
 * `wantedBytes`/`releasedBytes` — если даны, следующий слой не трогается, как только место есть. `onStage({ set, state })` — ход для окна.
 * Полос нет (режим без подпакетов, Majestic) — уводить некуда, ничего не делается.
 * Ответ: `{ moved: [наборы], archiveBytes }`.
 */
export async function freeUpdateRoom({
  stateDir,
  targetId,
  gameRoot,
  assertRuntimeSafety = null,
  onStage = null,
  signal = null,
  wantedBytes = null,
  releasedBytes = 0,
  env = process.env,
  readState = readStateOf,
  stat = statUpdate,
  rebuild = rebuildLayer,
  readWork = readLayerWork,
  note = (line) => console.warn(`[astral] ${line}`),
} = {}) {
  const moved = [];
  if (!updateLastInQueue(enabledCarrierIds(env)))
    return { moved, archiveBytes: await stat(gameRoot) };
  const state = await readState({ stateDir });
  const layers = movableLayers(state, targetId);
  const enough = async () => {
    if (!Number.isFinite(wantedBytes)) return false;
    const archiveBytes = await stat(gameRoot);
    return (
      archiveBytes !== null &&
      rpf7Room({ archiveBytes, releasedBytes, wantedBytes }).fits
    );
  };
  for (const { set, modId } of layers) {
    if (moved.includes(set)) continue;
    if (signal?.aborted || (await enough())) break;
    const work = await readWork({ stateDir, targetId, set });
    if (!work || work.modId !== modId) continue;
    const context = {
      stateDir,
      targetId,
      gameRoot,
      modId,
      assertRuntimeSafety,
    };
    announceStage(onStage, set, "start");
    let result;
    try {
      result = await rebuild(set, context);
    } catch (error) {
      /* Слой стоит как стоял (сборка отказала до снятия: нет картинок окна, игра запущена…) — он цел, его место просто не освобождается;
         решает движок, и окно скажет «Архив игры заполнен», а не чужой отказ слоя. */
      const after = await readState({ stateDir }).catch(() => null);
      if (!after || stands(after, targetId, modId)) {
        note(
          `Место в update.rpf: «${set}» не пересобрался (${String(error?.message || error).slice(0, 160)}), слой стоит как стоял.`,
        );
        announceStage(onStage, set, "failed");
        continue;
      }
      /* Снятие прежней записи прошло, новая не встала: слой ставится ещё раз той же работой, уже без снятия. */
      note(
        `Место в update.rpf: «${set}» не встал в полосы (${String(error?.message || error).slice(0, 160)}), ставлю ещё раз.`,
      );
      try {
        result = await rebuild(set, context);
      } catch (again) {
        announceStage(onStage, set, "failed");
        throw again;
      }
    }
    announceStage(onStage, set, "done");
    if (!result) continue;
    moved.push(set);
    /* Пересборка дорог сама пересобирает растительность поверх них (`rebuildDependents`). */
    if (result.vegetation) moved.push("vegetation");
  }
  if (moved.length)
    note(
      `Место в update.rpf: ${moved.join(", ")} собраны заново, очередь увела их в полосы.`,
    );
  return { moved, archiveBytes: await stat(gameRoot) };
}

/**
 * Перед установкой в update.rpf: влезает ли `wantedBytes` (место работ `releasedModIds` уйдёт с заменой). Не влезает — освобождается место
 * (`freeUpdateRoom`). Ответ — сверка после (`rpf7Room`) с `moved`; не влезло и после — решает движок (оценка по размерам файлов
 * консервативна, отказ скажет он, а окно назовёт его «Архив игры заполнен»). Нет update.rpf — `null`.
 */
export async function ensureUpdateRoom({
  gameRoot,
  stateDir,
  targetId,
  wantedBytes = 0,
  releasedModIds = [],
  readState = readStateOf,
  stat = statUpdate,
  ...rest
} = {}) {
  if (!(wantedBytes > 0)) return null;
  const archiveBytes = await stat(gameRoot);
  if (archiveBytes === null) return null;
  let releasedBytes = 0;
  let room = rpf7Room({ archiveBytes, wantedBytes });
  /* Состояние читается, только если без замены не влезает. */
  if (!room.fits && releasedModIds.length) {
    releasedBytes = releasedUpdateBytes(
      await readState({ stateDir }).catch(() => null),
      targetId,
      releasedModIds,
    );
    room = rpf7Room({ archiveBytes, releasedBytes, wantedBytes });
  }
  if (room.fits) return { ...room, moved: [] };
  const { moved, archiveBytes: after } = await freeUpdateRoom({
    gameRoot,
    stateDir,
    targetId,
    wantedBytes,
    releasedBytes,
    readState,
    stat,
    ...rest,
  });
  return {
    ...rpf7Room({
      archiveBytes: after ?? archiveBytes,
      releasedBytes,
      wantedBytes,
    }),
    moved,
  };
}

/**
 * Установка с подстраховкой: движок отказал «архив за пределом» (до записи в игру) — место освобождается и установка идёт ещё раз.
 * Освобождать нечего или отмена — отказ уходит как был.
 */
export async function withUpdateRoom(run, options = {}) {
  try {
    return await run();
  } catch (error) {
    if (!isArchiveFull(error) || options.signal?.aborted) throw error;
    const { moved } = await (options.free || freeUpdateRoom)(options);
    if (!moved.length || options.signal?.aborted) throw error;
    return run();
  }
}
