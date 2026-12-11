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

const MiB = 1024 * 1024;

/**
 * Сколько байт в update.rpf записей из `files` манифеста пакета (`target: "update/update.rpf"`, у записи есть `size`). Записи в другие архивы
 * (пакеты `dlcpacks`, полосы) не считаются: место нужно только в update.rpf. Нет манифеста или размеров — ноль, и шаг «освободить место» пропускается.
 */
export function updateWantedBytes(manifest) {
  let bytes = 0;
  for (const file of manifest?.files || [])
    if (
      String(file?.target || "").toLowerCase() === UPDATE_TARGET &&
      Number.isFinite(file?.size) &&
      file.size > 0
    )
      bytes += file.size;
  return bytes;
}

/**
 * Сколько update.rpf освободили бы дороги и растительность, если бы очередь увела их в полосы (`freeUpdateRoom`): размеры их записей в update.rpf,
 * только у слоёв, чью работу можно собрать заново (`readWork`), и только при включённых полосах. Полос нет — ноль. Сборки интерьеров и мест
 * прибавляют это к «освободится при замене»: набор, которому не хватает места, не отказывает на сборке, а ждёт шага «Применить».
 */
export async function movableUpdateBytes({
  stateDir,
  targetId,
  env = process.env,
  readState = readStateOf,
  readWork = readLayerWork,
} = {}) {
  if (!updateLastInQueue(enabledCarrierIds(env))) return 0;
  const state = await readState({ stateDir }).catch(() => null);
  const modIds = [];
  for (const { set, modId } of movableLayers(state, targetId)) {
    const work = await readWork({ stateDir, targetId, set }).catch(() => null);
    if (work && work.modId === modId) modIds.push(modId);
  }
  return releasedUpdateBytes(state, targetId, modIds);
}

/* Свои наборы мастерской — по слову в id (`local-legacy-<набор>-<хэш>`), одежда, ганпаки и скины — по приставке; мод каталога — его id как есть. */
const kindOf = (modId) => {
  const id = String(modId);
  const set = /^local-legacy-([a-z0-9]+)-[a-f0-9]{12}$/.exec(id)?.[1];
  if (set) return set;
  if (id.startsWith("local-clothing-")) return "clothing";
  if (id.startsWith("local-gunpack-")) return "gunpack";
  if (id.startsWith("local-weapon-skin-")) return "weapon-skin";
  return id;
};

/**
 * Что занимает update.rpf больше всего: `[{ kind, bytes }]`, по убыванию, до `limit` штук. Считаются записи работ Astral в update.rpf (размеры из состояния);
 * несколько работ одного набора складываются. Нужно словам «Архив игры заполнен»: что снять, чтобы влезло, с размерами.
 */
export function updateOccupants(state, targetId, { limit = 3 } = {}) {
  const byKind = new Map();
  for (const item of state?.targets?.[targetId]?.installed || []) {
    let bytes = 0;
    for (const entry of item?.archiveEntries || [])
      if (
        String(entry?.target || "").toLowerCase() === UPDATE_TARGET &&
        Number.isFinite(entry?.size)
      )
        bytes += entry.size;
    if (bytes > 0)
      byKind.set(
        kindOf(item.modId),
        (byKind.get(kindOf(item.modId)) || 0) + bytes,
      );
  }
  return [...byKind]
    .map(([kind, bytes]) => ({ kind, bytes }))
    .sort((a, b) => b.bytes - a.bytes || (a.kind < b.kind ? -1 : 1))
    .slice(0, limit);
}

/** Метка в конце сообщения отказа: окно разбирает её (`utils/installFailure.js: refineArchiveFull`) и называет числа словами на языке человека. */
export const ROOM_MARK = "[astral-room";

/**
 * Метка с числами (МБ): `need` — сколько не влезло (0 — неизвестно), `free` — сколько свободно сейчас, `archive` и `limit` — сколько занято и предел формата,
 * `top` — что занимает больше всего (`вид|МБ;вид|МБ`). Вид — слово набора или id мода без `;|]` и переводов строки.
 */
export function roomMark({
  wantedBytes = 0,
  archiveBytes,
  releasedBytes = 0,
  occupants = [],
}) {
  const room = rpf7Room({ archiveBytes, releasedBytes, wantedBytes });
  const clean = (text) =>
    String(text)
      .replace(/[;|\]\r\n]+/g, " ")
      .trim();
  const top = occupants
    .map(({ kind, bytes }) => `${clean(kind)}|${Math.ceil(bytes / MiB)}`)
    .join(";");
  return `${ROOM_MARK} need=${Math.ceil(wantedBytes / MiB)} free=${Math.floor(room.freeBytes / MiB)} archive=${Math.ceil(archiveBytes / MiB)} limit=${Math.floor(room.limitBytes / MiB)}${top ? ` top=${top}` : ""}]`;
}

/**
 * Метка с числами к любому отказу про место (`error.message` дополняется): что не влезло, сколько свободно, что занимает больше всего. Уже с меткой или длину
 * update.rpf не прочитать — отказ как был. Сообщение остаётся первым: по нему окно узнаёт семейство `archive-full`, метка — только добавка.
 */
export async function markRoomRefusal(
  error,
  {
    stateDir,
    targetId,
    gameRoot,
    wantedBytes = 0,
    releasedBytes = 0,
    releasedModIds = [],
    archiveBytes = null,
    readState = readStateOf,
    stat = statUpdate,
  } = {},
) {
  if (!error || String(error.message).includes(ROOM_MARK)) return error;
  try {
    const archive = archiveBytes ?? (await stat(gameRoot));
    if (archive === null) return error;
    const state = await readState({ stateDir }).catch(() => null);
    /* Заменяемые работы уйдут с установкой: их место свободно, и число «свободно» считается с ним. */
    const released =
      releasedBytes || releasedUpdateBytes(state, targetId, releasedModIds);
    error.message = `${error.message} ${roomMark({
      wantedBytes,
      archiveBytes: archive,
      releasedBytes: released,
      occupants: updateOccupants(state, targetId),
    })}`;
  } catch {
    /* числа — добавка к отказу, не его причина */
  }
  return error;
}

/** Отказ движка «архив за пределом» с числами (`markRoomRefusal`); чужой отказ — как был. */
export async function explainArchiveFull(error, options = {}) {
  if (!error || !isArchiveFull(error)) return error;
  return markRoomRefusal(error, options);
}

/**
 * Освободить место в update.rpf: дороги, потом растительность собираются заново той же работой, новая очередь уводит их в полосы.
 * `wantedBytes`/`releasedBytes` — если даны, следующий слой не трогается, как только место есть. `onStage({ set, state })` — ход для окна.
 * Полос нет (режим без подпакетов, Majestic) — уводить некуда, ничего не делается.
 * Ответ: `{ moved: [наборы], archiveBytes }`.
 */
async function freeLayers({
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

/* Пересборка слоя сама ставит набор, а установка набора освобождает место ПЕРЕД собой (`applyStock`): второй вход изнутри первого — пустой, иначе
   дороги пересобирали бы растительность, а она — дороги. Флаг на процесс: пересборки идут по одной (замок установки). */
let freeing = false;

export async function freeUpdateRoom(options = {}) {
  if (freeing)
    return {
      moved: [],
      archiveBytes: await (options.stat || statUpdate)(options.gameRoot),
    };
  freeing = true;
  try {
    return await freeLayers(options);
  } finally {
    freeing = false;
  }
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
    /* Движок уже сказал «не влезло»: оценка по размерам файлов промахнулась, поэтому освобождается всё, что можно, а не «пока оценка не сойдётся». Размер набора нужен только словам отказа. */
    const {
      wantedBytes: _wantedBytes,
      releasedBytes: _releasedBytes,
      ...forFree
    } = options;
    const { moved } = await (options.free || freeUpdateRoom)(forFree);
    /* Некуда уводить или и после не влезло: отказ остаётся, но с числами — что не влезло и что занимает больше всего (`explainArchiveFull`). */
    if (!moved.length || options.signal?.aborted)
      throw await explainArchiveFull(error, options);
    try {
      return await run();
    } catch (again) {
      throw await explainArchiveFull(again, options);
    }
  }
}
