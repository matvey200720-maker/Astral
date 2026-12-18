/*
 * Переполнение update.rpf контейнерами каталога (журнал игрока 16.12.2026: слой дорог каталога на 1,9 ГБ не встал,
 * update.rpf вышел бы 4152,6 МиБ при пределе формата 4096; слово владельца 16.12: «людям не приходилось ничем
 * жертвовать… могли спокойно ставить все модификации»).
 *
 * Контейнеры каталога (`x64/astral/<имя>.rpf/…`, цель `update/update.rpf`) раньше жили только в update.rpf. Когда
 * архив упирается в предел, контейнер переезжает в носитель, который игра на этой цели ЧИТАЕТ (`carrier-targets.js`:
 * `update2.rpf`, полосы-подпакеты штатных паков). Ничего не снимается и не режется: переезжают целые контейнеры,
 * минимальным набором и только когда без этого не влезть. Остальное остаётся в update.rpf — там, где читают все
 * клиенты (сюжет, GTA 5 RP, Majestic).
 *
 * Модуль чистый: ввода-вывода нет. Размеры, длины файлов, включённые носители и список старшинства подаёт вызывающий
 * (`apps/desktop/src/overflow-route.js`); применение раскладки к файлам манифеста — `applyOverflowPlacement`, её же
 * зовёт разбор пакета в движке (`overflow-update-install.js`).
 */
import {
  CARRIERS,
  CARRIER_QUEUE,
  carrierEntryRoot,
} from "./carrier-targets.js";
import {
  CARRIER_MAPS_RESERVE_BYTES,
  carrierFreeBytes,
} from "./carrier-budget.js";
import { seniorityAllows } from "./carrier-seniority.js";
import {
  RPF7_ARCHIVE_LIMIT_BYTES,
  RPF7_ARCHIVE_RESERVE_BYTES,
} from "./rpf-limits.js";

const MiB = 1024 * 1024;

export const OVERFLOW_UPDATE_TARGET = "update/update.rpf";

/**
 * Сколько update.rpf должен хранить свободным ПОСЛЕ установки (сверх запаса формата `RPF7_ARCHIVE_RESERVE_BYTES`):
 * место под малые записи, которые уехать в носитель не могут (регистрации, словари, файлы ганпаков без контейнера).
 * Меньше — слой лёг бы впритык, а следующая мелкая установка получила бы отказ. Одно число на весь движок.
 */
export const OVERFLOW_KEEP_FREE_BYTES = 256 * MiB;

/** Запас носителя `update2.rpf` под карты травы мастерской (`carrier-budget.js`): контейнеры каталога его не занимают. */
export const OVERFLOW_UPDATE2_KEEP_FREE_BYTES = CARRIER_MAPS_RESERVE_BYTES;

/** Запас полосы-подпакета: пустая полоса пустует целиком, но тела записей и хвост файла требуют зазора (правило хвоста). */
export const OVERFLOW_LANE_KEEP_FREE_BYTES = 64 * MiB;

const CONTAINER_ENTRY =
  /^x64\/astral\/([a-z0-9][a-z0-9._-]{0,119}\.rpf)\/(.+)$/i;

/** Контейнер записи `x64/astral/<имя>.rpf/…` → `{ name, inner }`; не контейнер слоя — `null`. */
export function containerOfEntry(entry) {
  const match = CONTAINER_ENTRY.exec(String(entry ?? "").replaceAll("\\", "/"));
  return match ? { name: match[1].toLowerCase(), inner: match[2] } : null;
}

const leafOf = (inner) => String(inner).split("/").pop().toLowerCase();

const sizeOf = (file) =>
  Number.isFinite(file?.size) && file.size > 0 ? file.size : 0;

/** Файл манифеста, что пишется в update.rpf (любой действие, кроме снятия). */
const writesUpdate = (file) =>
  String(file?.target ?? "").toLowerCase() === OVERFLOW_UPDATE_TARGET &&
  file?.action !== "delete";

/**
 * Сколько файлы кладут в update.rpf: `{ wantedBytes, containers: Map имя → { name, bytes, files, leaves } }`.
 * Контейнером считается только `import` записи `x64/astral/<имя>.rpf/…`; прочее (`replace`, не контейнер) только
 * в `wantedBytes`, переехать не может.
 */
export function updateWritesOf(files = []) {
  const containers = new Map();
  let wantedBytes = 0;
  for (const file of files) {
    if (!writesUpdate(file)) continue;
    wantedBytes += sizeOf(file);
    if (file.action !== "import") continue;
    const parts = containerOfEntry(file.entry);
    if (!parts) continue;
    const row = containers.get(parts.name) || {
      name: parts.name,
      bytes: 0,
      files: 0,
      leaves: [],
    };
    row.bytes += sizeOf(file);
    row.files += 1;
    row.leaves.push(leafOf(parts.inner));
    containers.set(parts.name, row);
  }
  return { wantedBytes, containers };
}

/** Целая запись состояния про своего носителя: цель, где лежит контейнер. Стоящие контейнеры — по `installed[].archiveEntries`. */
const normalTarget = (value) =>
  String(value ?? "")
    .replaceAll("\\", "/")
    .toLowerCase();

/**
 * Что стоит в игре: имена контейнеров и имена файлов внутри них (для проверки полос: контейнер в полосе проигрывает
 * одноимённому файлу контейнера в update.rpf и update2 — игра читает полосы раньше, `carrier-seniority.js`).
 * `installed` — `state.targets[id].installed`. Ответ: `{ names: Set, leaves: Set }`.
 */
export function standingContainersOf(installed = []) {
  const names = new Set();
  const leaves = new Set();
  for (const item of installed) {
    for (const entry of item?.archiveEntries || []) {
      const target = normalTarget(entry?.target);
      if (
        target !== OVERFLOW_UPDATE_TARGET &&
        !CARRIERS.some((carrier) => carrier.target === target)
      )
        continue;
      const parts =
        containerOfEntry(entry?.entry) || formContainerOf(entry?.entry);
      if (!parts) continue;
      names.add(parts.name);
      leaves.add(leafOf(parts.inner));
    }
  }
  return { names, leaves };
}

/** Форма М (`x64/levels/gta5/astral_….rpf/<файл>`): контейнер в полосе или штатном пакете. */
const FORM_CONTAINER_ENTRY =
  /^x64\/levels\/gta5\/(astral_[a-z0-9._-]{0,110}\.rpf)\/(.+)$/i;
function formContainerOf(entry) {
  const match = FORM_CONTAINER_ENTRY.exec(
    String(entry ?? "").replaceAll("\\", "/"),
  );
  return match ? { name: match[1].toLowerCase(), inner: match[2] } : null;
}

/**
 * Эффективная длина update.rpf для расчёта места. Сборка пишет из ОСНОВЫ (`compositionBase`), а не из живого файла: у
 * игрока 16.12 живой update.rpf был уплотнён до 1535 МиБ, а основа осталась 2269,5 МиБ — оценка «3417 влезает» не
 * совпала с настоящей сборкой 4152,6. Берётся большее из двух.
 */
export const effectiveUpdateLength = ({ liveBytes = 0, baseBytes = 0 } = {}) =>
  Math.max(0, Number(liveBytes) || 0, Number(baseBytes) || 0);

/** Свободное место update.rpf под новое (за вычетом запаса формата, без запаса «оставить»). */
export const updateRoomBytes = ({ length = 0, releasedBytes = 0 } = {}) => {
  const current = Math.max(0, Number(length) || 0);
  const released = Math.max(0, Math.min(Number(releasedBytes) || 0, current));
  return Math.max(
    0,
    RPF7_ARCHIVE_LIMIT_BYTES -
      RPF7_ARCHIVE_RESERVE_BYTES -
      (current - released),
  );
};

const carrierKeepFree = (carrier) =>
  carrier.id === "update2"
    ? OVERFLOW_UPDATE2_KEEP_FREE_BYTES
    : OVERFLOW_LANE_KEEP_FREE_BYTES;

/**
 * Куда переехать контейнеру: первый носитель очереди, где он по размеру влезает и по правилам разрешён.
 * Очередь — `CARRIER_QUEUE` (update2, затем полосы по таблице). Полоса — только форма М: имя контейнера начинается с
 * `astral_`, ни один файл не перекрыт штатным паком позже хозяина (`seniorityAllows`) и не одноимён файлу контейнера,
 * что уже стоит в update.rpf или update2 (полоса читается раньше, старый контейнер перекрыл бы новый).
 */
function laneFor({ container, queue, free, allows, standing, otherLeaves }) {
  for (const carrier of queue) {
    if (free[carrier.id] < container.bytes) continue;
    if (carrier.registration !== "update-content") {
      if (!container.name.startsWith("astral_")) continue;
      if (container.leaves.some((leaf) => !allows(carrier.id, leaf))) continue;
      if (
        container.leaves.some(
          (leaf) => standing.leaves.has(leaf) || otherLeaves.has(leaf),
        )
      )
        continue;
    }
    return carrier;
  }
  return null;
}

/**
 * Решение о переезде. Вход:
 *  - `incoming` — `[{ id, files }]`: файлы манифестов, что ставятся (как `parsed.files`: `target`, `entry`, `action`, `size`);
 *  - `update` — `{ length, releasedBytes }`: эффективная длина update.rpf (`effectiveUpdateLength`) и сколько освободит
 *    замена того, что в ней уже стоит;
 *  - `carriers` — `[{ id, length }]`: включённые носители, которые УМЕЮТ принять (файл на месте, полоса пригодна);
 *    длина — настоящая длина файла носителя;
 *  - `standing` — `standingContainersOf(installed)`; `overlap` — список старшинства (`readStockPackSeniority`);
 *  - `keepFreeBytes` — сколько update.rpf оставить свободным после установки (`OVERFLOW_KEEP_FREE_BYTES`).
 * Ответ: `{ needed, moves: [{ modId, name, carrier, bytes }], leftBytes, shortBytes, update: { roomBytes, wantedBytes, afterFreeBytes },
 * carriers: { <id>: { length, takes, freeAfter } } }`. `shortBytes > 0` — места не нашлось даже с носителями: вызывающий
 * (проверка места `update-room.js`) откажет честно, раскладка при этом всё равно перенесла, что смогла.
 */
export function planOverflow({
  incoming = [],
  update = {},
  carriers = [],
  standing = { names: new Set(), leaves: new Set() },
  overlap = null,
  keepFreeBytes = OVERFLOW_KEEP_FREE_BYTES,
} = {}) {
  const rows = [];
  let wantedBytes = 0;
  for (const item of incoming) {
    const writes = updateWritesOf(item?.files || []);
    wantedBytes += writes.wantedBytes;
    for (const container of writes.containers.values())
      rows.push({ modId: item.id, ...container });
  }
  const roomBytes = updateRoomBytes(update);
  const needBytes = wantedBytes + Math.max(0, keepFreeBytes);
  const result = {
    needed: false,
    moves: [],
    leftBytes: wantedBytes,
    shortBytes: 0,
    update: { roomBytes, wantedBytes, afterFreeBytes: roomBytes - wantedBytes },
    carriers: {},
  };
  if (needBytes <= roomBytes) return result;
  /* Контейнер, что уже стоит в игре под этим именем (замена той же работы), не переезжает: у замены свой порядок записи
     (`CARRIER_MIXED_REFUSAL`), а старое имя уже закреплено за местом. */
  const movable = rows.filter((row) => !standing.names.has(row.name));
  const queue = CARRIER_QUEUE.map(
    (id) =>
      carriers.find((carrier) => carrier.id === id) &&
      CARRIERS.find((row) => row.id === id),
  ).filter(Boolean);
  const free = Object.fromEntries(
    queue.map((carrier) => {
      const length = Number(
        carriers.find((row) => row.id === carrier.id)?.length ??
          carrier.baseBytes,
      );
      return [
        carrier.id,
        Math.max(
          0,
          carrierFreeBytes(carrier, length) - carrierKeepFree(carrier),
        ),
      ];
    }),
  );
  for (const carrier of queue)
    result.carriers[carrier.id] = {
      length: Number(
        carriers.find((row) => row.id === carrier.id)?.length ??
          carrier.baseBytes,
      ),
      takes: 0,
      freeAfter: free[carrier.id],
    };
  const allows = seniorityAllows(overlap);
  const leavesOf = (rest) => new Set(rest.flatMap((row) => row.leaves));
  let excess = needBytes - roomBytes;
  const chosen = new Set();
  /* Минимальный набор: пока не хватает, берётся самый маленький контейнер, которому одному хватит; нет такого — самый
     большой из подходящих носителю. Контейнер, которому некуда, пропускается (останется в update.rpf). */
  while (excess > 0) {
    const open = movable.filter((row) => !chosen.has(row));
    const pick = (row) =>
      laneFor({
        container: row,
        queue,
        free,
        allows,
        standing,
        otherLeaves: leavesOf(
          rows.filter((other) => other !== row && !chosen.has(other)),
        ),
      });
    const fits = open.filter((row) => pick(row));
    if (!fits.length) break;
    const enough = fits
      .filter((row) => row.bytes >= excess)
      .sort((a, b) => a.bytes - b.bytes || a.name.localeCompare(b.name));
    const row =
      enough[0] ||
      fits.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))[0];
    const carrier = pick(row);
    free[carrier.id] -= row.bytes;
    result.carriers[carrier.id].takes += row.bytes;
    result.carriers[carrier.id].freeAfter = free[carrier.id];
    chosen.add(row);
    result.moves.push({
      modId: row.modId,
      name: row.name,
      carrier: carrier.id,
      bytes: row.bytes,
    });
    excess -= row.bytes;
  }
  const moved = result.moves.reduce((sum, move) => sum + move.bytes, 0);
  result.needed = true;
  result.leftBytes = wantedBytes - moved;
  result.update = {
    roomBytes,
    wantedBytes: result.leftBytes,
    afterFreeBytes: roomBytes - result.leftBytes,
  };
  /* Не хватило и с носителями: честно считается, сколько не влезает даже БЕЗ запаса «оставить» (запас — желание, предел — закон). */
  result.shortBytes = Math.max(0, result.leftBytes - roomBytes);
  return result;
}

/**
 * Применение раскладки к файлам одного пакета: файлы переехавших контейнеров получают цель носителя и запись под его
 * форму (`x64/astral/<имя>.rpf/…` у update2; `x64/levels/gta5/<имя>.rpf/…` у полосы-подпакета). `moves` — ответ
 * `planOverflow`, берутся строки этого пакета. Остальные файлы не меняются; то же самое делает разбор пакета в движке.
 * Ответ: `{ files, moved }`; `moved` — число переписанных файлов.
 */
export function applyOverflowPlacement({ files = [], modId, moves = [] }) {
  const mine = new Map(
    moves
      .filter((move) => move.modId === modId)
      .map((move) => [
        move.name,
        CARRIERS.find((carrier) => carrier.id === move.carrier),
      ]),
  );
  if (!mine.size) return { files, moved: 0 };
  let moved = 0;
  const next = files.map((file) => {
    if (!writesUpdate(file) || file.action !== "import") return file;
    const parts = containerOfEntry(file.entry);
    const carrier = parts && mine.get(parts.name);
    if (!carrier) return file;
    moved += 1;
    return {
      ...file,
      target: carrier.target,
      entry: `${carrierEntryRoot(carrier)}/${parts.name}/${parts.inner}`,
    };
  });
  return { files: next, moved };
}

/** Строки для отчёта окну: `[{ modId, name, carrier, target, bytes }]` по раскладке. */
export const placementReportOf = (moves = []) =>
  moves.map((move) => ({
    modId: move.modId,
    name: move.name,
    carrier: move.carrier,
    target:
      CARRIERS.find((carrier) => carrier.id === move.carrier)?.target ?? "",
    bytes: move.bytes,
  }));

/**
 * Слово человеку «куда что легло» (окно показывает его под названием установки полем `notice`, `live-progress.js`): строки —
 * ключи словаря интерфейса на шесть языков (`zone-overflow-placement-1612.js`), числа и имена файлов в них не входят.
 */
export const OVERFLOW_NOTICE_CODE = "overflow-placement";
const MAJESTIC_NOTE = " На Majestic эта часть может быть не видна.";
const UPDATE2_NOTICE =
  "Архив update.rpf уже полон: часть мода уложена в update2.rpf. Ничего не удалено.";
const LANES_NOTICE =
  "Архив update.rpf уже полон: часть мода уложена в штатные паки игры. Ничего не удалено.";
const BOTH_NOTICE =
  "Архив update.rpf уже полон: часть мода уложена в update2.rpf и штатные паки игры. Ничего не удалено.";
/* Слово второй фазы: уже установленные слои переехали из update.rpf в другие архивы игры (`overflow-relocation-apply.js`). */
const RELOCATE_NOTICE =
  "Архив update.rpf уже полон: часть уже установленных модов перенесена в другие архивы игры. Ничего не удалено.";
/* Восемь слов: три места × «есть Majestic» и переезд стоящих слоёв × «есть Majestic». Окно переводит строку целиком, поэтому каждая — своя запись словаря. */
export const OVERFLOW_NOTICE_TEXT = Object.freeze({
  update2: UPDATE2_NOTICE,
  lanes: LANES_NOTICE,
  both: BOTH_NOTICE,
  update2Majestic: UPDATE2_NOTICE + MAJESTIC_NOTE,
  lanesMajestic: LANES_NOTICE + MAJESTIC_NOTE,
  bothMajestic: BOTH_NOTICE + MAJESTIC_NOTE,
  relocate: RELOCATE_NOTICE,
  relocateMajestic: RELOCATE_NOTICE + MAJESTIC_NOTE,
});

/** Слово окну, когда переехали уже стоящие слои (вторая фаза); ничего не переехало — `null`. */
export function relocationNoticeOf(moves = [], { majestic = false } = {}) {
  if (!moves.length) return null;
  return {
    code: OVERFLOW_NOTICE_CODE,
    text: OVERFLOW_NOTICE_TEXT[majestic ? "relocateMajestic" : "relocate"],
  };
}

/**
 * `{ code, text }` для окна по раскладке; ничего не переехало — `null`. `majestic` — на этом ПК есть Majestic: часть слоя в update2.rpf или
 * в штатном паке на нём не проверена, окно говорит об этом прямо (слово ведущей 16.12.2026: «тихо молчать нельзя»).
 */
export function overflowNoticeOf(moves = [], { majestic = false } = {}) {
  if (!moves.length) return null;
  const update2 = moves.some((move) => move.carrier === "update2");
  const lanes = moves.some((move) => move.carrier !== "update2");
  const place = update2 && lanes ? "both" : update2 ? "update2" : "lanes";
  return {
    code: OVERFLOW_NOTICE_CODE,
    text: OVERFLOW_NOTICE_TEXT[majestic ? `${place}Majestic` : place],
  };
}
