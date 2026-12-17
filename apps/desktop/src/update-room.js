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
import { storedFileSize } from "@modovik/install-engine/chunk-store.js";
import {
  RPF7_ARCHIVE_LIMIT_BYTES,
  RPF7_ARCHIVE_RESERVE_BYTES,
  rpf7Room,
  rpf7TooLargeError,
} from "@modovik/install-engine/rpf-limits.js";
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

/*
 * Что на самом деле войдёт в собранный update.rpf (журнал игрока 16.12.2026: «Архив игры заполнен до предела», NICK V4 Roads).
 *
 * Сборка идёт не от живого файла, а от ОСНОВЫ — сохранённой копии архива (`compositionBase`) — плюс все слои. Пишет её Rust-движок
 * (плотно: данные вне оглавления выбрасывает) или .NET-помощник: тот копирует основу целиком и правит копию на месте
 * (`tools/rpf-helper/Program.cs: ComposeAsync`, `File.Copy`), так что мёртвое место основы переезжает в собранный архив.
 * Запрос, который создаёт новый контейнер слоя `x64/astral/*.rpf`, достаётся помощнику (`rpf-composer.js: chooseComposeWriter`).
 * У игрока Steam подменил update.rpf (2 379 723 264 Б, из них 734,8 МиБ вне оглавления): подготовка пересобрала ЖИВОЙ архив плотно
 * (1535 МиБ), а основа осталась прежним файлом. Оценка брала живой файл: 1535 + 1882 = 3417 МиБ «влезает»; собрал помощник:
 * 2269,5 (основа) + 1881 (слой) + ~1,2 (оглавление, выравнивание) = 4152,6 МиБ. Отказ пришёл после 23 минут загрузки и сборки.
 */
const ASTRAL_CONTAINER_ENTRY = /^x64\/astral\/[^/]+\.rpf\//;
const normalEntry = (value) =>
  String(value ?? "")
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .toLowerCase();

/* Оглавление, выравнивание записей по 512 Б, реестры и хвост-запас сборки: у игрока 1,1–2,1 МиБ на 1881 МиБ слоя. Берём нижнюю половину — отказ по расчёту не должен ошибаться в сторону отказа. */
const buildOverheadBytes = (wantedBytes) =>
  Math.ceil(wantedBytes * 0.0005) + 512 * 1024;

/** Пакеты кладут в update.rpf новый контейнер слоя Astral (`x64/astral/<имя>.rpf/…`): такую сборку пишет .NET-помощник. */
export function createsAstralContainer(manifests = []) {
  for (const manifest of manifests)
    for (const file of manifest?.files || [])
      if (
        String(file?.target || "").toLowerCase() === UPDATE_TARGET &&
        String(file?.action || "replace").toLowerCase() !== "delete" &&
        ASTRAL_CONTAINER_ENTRY.test(normalEntry(file?.entry))
      )
        return true;
  return false;
}

const updateEntriesOf = (item) =>
  (item?.archiveEntries || []).filter(
    (entry) => String(entry?.target || "").toLowerCase() === UPDATE_TARGET,
  );

/** Сколько байт слоёв стоит в update.rpf (по размерам записей из состояния), без работ `skipModIds`, и есть ли среди них контейнер слоя Astral. */
export function standingUpdateLayers(state, targetId, skipModIds = []) {
  const skip = new Set(skipModIds.map(String));
  let bytes = 0;
  let container = false;
  for (const item of state?.targets?.[targetId]?.installed || []) {
    if (skip.has(String(item?.modId || ""))) continue;
    for (const entry of updateEntriesOf(item)) {
      if (Number.isFinite(entry?.size)) bytes += entry.size;
      if (ASTRAL_CONTAINER_ENTRY.test(normalEntry(entry?.entry)))
        container = true;
    }
  }
  return { bytes, container };
}

/** Размер основы сборки update.rpf (копия в хранилище Astral, может лежать кусками): `null` — основы нет или не прочесть. */
export async function updateBaseBytes(
  state,
  targetId,
  { sizeOf = storedFileSize } = {},
) {
  const base =
    state?.targets?.[targetId]?.resources?.[UPDATE_TARGET]?.compositionBase;
  if (!base?.exists || !base.path) return null;
  const bytes = await sizeOf(base.path).catch(() => null);
  return Number.isFinite(bytes) && bytes > 0 ? bytes : null;
}

/**
 * Каким выйдет update.rpf после установки.
 *   `liveBytes` — живой файл сейчас; `baseBytes` — основа сборки (или `null`); `wantedBytes` — записи пакетов в update.rpf;
 *   `releasedModIds` — работы, что уйдут этой же установкой (замена, снятие); `container` — пакеты кладут новый контейнер слоя.
 * Плотный писатель (Rust): живой файл без ушедших работ плюс пакет. .NET-помощник (есть новый контейнер — у пакета или у уже стоящих слоёв:
 * сборка идёт заново от основы): основа плюс все стоящие слои плюс пакет; берётся большее из двух, оценка не бывает щедрее прежней.
 * `deadBytes` — сколько основа с её слоями весит больше живого файла: мёртвое место чужой сборки, которое помощник унесёт в новый архив.
 */
export function projectUpdateBuild({
  state,
  targetId,
  liveBytes,
  baseBytes = null,
  wantedBytes = 0,
  releasedModIds = [],
  container = false,
  limitBytes = RPF7_ARCHIVE_LIMIT_BYTES,
}) {
  const released = releasedUpdateBytes(state, targetId, releasedModIds);
  const standing = standingUpdateLayers(state, targetId, releasedModIds);
  const overhead = buildOverheadBytes(wantedBytes);
  const dense = Math.max(0, liveBytes - released) + wantedBytes;
  const helperWrites = container || standing.container;
  const fromBase =
    baseBytes === null
      ? null
      : baseBytes + standing.bytes + wantedBytes + overhead;
  const projectedBytes =
    helperWrites && fromBase !== null ? Math.max(dense, fromBase) : dense;
  const deadBytes =
    baseBytes === null
      ? 0
      : Math.max(0, baseBytes + standing.bytes + released - liveBytes);
  return {
    projectedBytes,
    denseBytes: dense,
    baseBytes,
    liveBytes,
    wantedBytes,
    releasedBytes: released,
    standingBytes: standing.bytes,
    deadBytes,
    helperWrites,
    limitBytes,
    over: projectedBytes >= limitBytes,
    shortBytes: Math.max(0, projectedBytes - limitBytes),
  };
}

/**
 * Самые тяжёлые работы в update.rpf — каждая своим id (их можно снять по одной): `[{ modId, bytes }]`, по убыванию, до `limit` штук, без `skipModIds`
 * (пакеты, что установка и так заменяет). Нужно окну «Архив игры заполнен»: что снять одним щелчком.
 */
export function heavyUpdateMods(
  state,
  targetId,
  { limit = 5, skipModIds = [] } = {},
) {
  const skip = new Set(skipModIds.map(String));
  const out = [];
  for (const item of state?.targets?.[targetId]?.installed || []) {
    const modId = String(item?.modId || "");
    if (!modId || skip.has(modId)) continue;
    let bytes = 0;
    for (const entry of updateEntriesOf(item))
      if (Number.isFinite(entry?.size)) bytes += entry.size;
    if (bytes > 0) out.push({ modId, bytes });
  }
  return out
    .sort((a, b) => b.bytes - a.bytes || (a.modId < b.modId ? -1 : 1))
    .slice(0, limit);
}

/** Метка в конце сообщения отказа: окно разбирает её (`utils/installFailure.js: parseRoomMark`) и называет числа словами на языке человека. */
export const ROOM_MARK = "[astral-room";

/**
 * Метка с числами (МБ): `need` — сколько занимает пакет в update.rpf (0 — неизвестно), `free` — сколько ещё помещается за вычетом запаса (с основой сборки, а не по живому файлу),
 * `archive` и `limit` — сколько занято сейчас и предел формата, `short` — ТОЧНАЯ нехватка до предела (`build` − `limit`; есть, только когда известен размер, который был бы или стал),
 * `build` — каким стал бы update.rpf, `base` — размер основы сборки, `dead` — мёртвое место чужой сборки в основе (сверх живого файла), `mods` — самые тяжёлые работы в update.rpf
 * по id (`id|МБ;id|МБ`, их можно снять по одной), `top` — то же по видам наборов (`вид|МБ;вид|МБ`, последним: у вида бывают пробелы). Вид и id — без `;|]` и переводов строки.
 */
export function roomMark({
  wantedBytes = 0,
  archiveBytes,
  releasedBytes = 0,
  occupants = [],
  heavy = [],
  buildBytes = null,
  baseBytes = null,
  deadBytes = 0,
  freeBytes = null,
}) {
  const room = rpf7Room({ archiveBytes, releasedBytes, wantedBytes });
  const clean = (text) =>
    String(text)
      .replace(/[;|\]\s]+/g, " ")
      .trim()
      .replaceAll(" ", "-");
  const top = occupants
    .map(
      ({ kind, bytes }) =>
        `${String(kind)
          .replace(/[;|\]\r\n]+/g, " ")
          .trim()}|${Math.ceil(bytes / MiB)}`,
    )
    .join(";");
  const mods = heavy
    .map(({ modId, bytes }) => `${clean(modId)}|${Math.ceil(bytes / MiB)}`)
    .join(";");
  const free = Math.floor((freeBytes ?? room.freeBytes) / MiB);
  const limit = Math.floor(room.limitBytes / MiB);
  const over = Number.isFinite(buildBytes) && buildBytes >= room.limitBytes;
  const extra = [
    over
      ? `short=${Math.max(1, Math.ceil((buildBytes - room.limitBytes) / MiB))}`
      : "",
    Number.isFinite(buildBytes) && buildBytes > 0
      ? `build=${Math.ceil(buildBytes / MiB)}`
      : "",
    Number.isFinite(baseBytes) && baseBytes > 0
      ? `base=${Math.ceil(baseBytes / MiB)}`
      : "",
    deadBytes > 0 ? `dead=${Math.ceil(deadBytes / MiB)}` : "",
    mods ? `mods=${mods}` : "",
    top ? `top=${top}` : "",
  ].filter(Boolean);
  return `${ROOM_MARK} need=${Math.ceil(wantedBytes / MiB)} free=${free} archive=${Math.ceil(archiveBytes / MiB)} limit=${limit}${extra.length ? ` ${extra.join(" ")}` : ""}]`;
}

/**
 * Метка с числами к любому отказу про место (`error.message` дополняется): что не влезло, сколько свободно, что занимает больше всего. Уже с меткой или длину
 * update.rpf не прочитать — отказ как был. Сообщение остаётся первым: по нему окно узнаёт семейство `archive-full`, метка — только добавка.
 * Нехватка точная, если отказ принёс размер собранного архива (`error.bytes`, писатель движка и проверка перед подменой его называют); иначе — расчёт по основе (`projectUpdateBuild`).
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
    manifests = [],
    readState = readStateOf,
    stat = statUpdate,
    baseBytesOf = updateBaseBytes,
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
    const baseBytes = await baseBytesOf(state, targetId).catch(() => null);
    const projection = projectUpdateBuild({
      state,
      targetId,
      liveBytes: archive,
      baseBytes,
      wantedBytes,
      releasedModIds,
      container: createsAstralContainer(manifests),
    });
    const reached = Number(error.bytes);
    const buildBytes =
      Number.isFinite(reached) && reached > 0
        ? reached
        : projection.over
          ? projection.projectedBytes
          : null;
    error.message = `${error.message} ${roomMark({
      wantedBytes,
      archiveBytes: archive,
      releasedBytes: released,
      occupants: updateOccupants(state, targetId),
      heavy: heavyUpdateMods(state, targetId, { skipModIds: releasedModIds }),
      buildBytes,
      baseBytes,
      deadBytes: projection.deadBytes,
      freeBytes:
        baseBytes === null
          ? null
          : Math.max(
              0,
              RPF7_ARCHIVE_LIMIT_BYTES -
                RPF7_ARCHIVE_RESERVE_BYTES -
                (projection.projectedBytes - wantedBytes),
            ),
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
 * Расчёт ДО загрузки и сборки (журнал игрока 16.12.2026: отказ пришёл через 23 минуты). Берутся записи пакетов установки (`manifests`), живой update.rpf, основа сборки и стоящие
 * слои (`projectUpdateBuild`). Влезает — ответ с расчётом, установка идёт как шла (поздний отказ движка остаётся страховкой). Не влезает — сначала то, что умеет прежний шаг:
 * дороги и растительность уходят в полосы, если они включены (`freeUpdateRoom`, без `wantedBytes`: как после отказа движка, освобождается всё), и расчёт заново. Не влезло и после —
 * отказ «архив за пределом» сразу: точная нехватка, самые тяжёлые работы и мёртвое место основы лежат в метке (`markRoomRefusal`). Нет записей в update.rpf, нет живого файла или
 * основа неизвестна и плотный расчёт влезает — ответ `null` или расчёт, поведение прежнее. Отказывает только расчёт, который не мягче сборки (`buildOverheadBytes` взят с запасом вниз).
 */
export async function assertRoomBeforeBuild({
  gameRoot,
  stateDir,
  targetId,
  manifests = [],
  releasedModIds = [],
  readState = readStateOf,
  stat = statUpdate,
  baseBytesOf = updateBaseBytes,
  free = freeUpdateRoom,
  /* Размер набора и «освободится» нужны словам отказа; освобождающему шагу они не отдаются: после расчёта он уводит в полосы всё, что можно (как после отказа движка). */
  wantedBytes: _given,
  releasedBytes: _released,
  ...rest
} = {}) {
  const wantedBytes = manifests.reduce(
    (sum, manifest) => sum + updateWantedBytes(manifest),
    0,
  );
  if (!(wantedBytes > 0)) return null;
  const container = createsAstralContainer(manifests);
  const measure = async () => {
    const liveBytes = await stat(gameRoot);
    if (liveBytes === null) return null;
    const state = await readState({ stateDir }).catch(() => null);
    const baseBytes = await baseBytesOf(state, targetId).catch(() => null);
    return projectUpdateBuild({
      state,
      targetId,
      liveBytes,
      baseBytes,
      wantedBytes,
      releasedModIds,
      container,
    });
  };
  let projection = await measure();
  if (!projection || !projection.over) return projection;
  const { moved } = await free({
    gameRoot,
    stateDir,
    targetId,
    readState,
    stat,
    ...rest,
  }).catch(() => ({ moved: [] }));
  if (moved?.length) {
    projection = (await measure()) || projection;
    if (!projection.over) return projection;
  }
  const refusal = rpf7TooLargeError(
    UPDATE_TARGET,
    projection.projectedBytes,
    projection.limitBytes,
    { planned: true },
  );
  throw await markRoomRefusal(refusal, {
    gameRoot,
    stateDir,
    targetId,
    wantedBytes,
    releasedModIds,
    archiveBytes: projection.liveBytes,
    manifests,
    readState,
    stat,
    baseBytesOf,
  });
}

/**
 * Параметры расчёта до сборки и страховки после отказа для установки пакетов каталога (`installer-ipc.js`, одиночная и пачка): `items` — `{ manifest, replaceModIds }`,
 * `removing` — работы, что уходят той же установкой. Размер записей в update.rpf и уходящие работы нужны словам отказа «Архив игры заполнен» (`explainArchiveFull`).
 */
export function catalogRoomOptions({
  items = [],
  removing = [],
  game,
  stateDir,
  signal,
  assertRuntimeSafety,
  onStage,
}) {
  const manifests = items.map((item) => item.manifest);
  return {
    stateDir,
    targetId: game.id,
    gameRoot: game.path,
    signal,
    assertRuntimeSafety,
    onStage,
    manifests,
    wantedBytes: manifests.reduce(
      (sum, manifest) => sum + updateWantedBytes(manifest),
      0,
    ),
    /* Тот же id уже стоит — установка его заменит, и его место свободно (обновление мода, переустановка), как у `catalog-replacements.js`. */
    releasedModIds: [
      ...new Set([
        ...items.flatMap((item) => item.replaceModIds || []),
        ...manifests.map((manifest) => manifest?.id).filter(Boolean),
        ...removing,
      ]),
    ],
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
