/*
 * Порядок регистрации наших контейнеров в content.xml: «что поставил позже, то главнее».
 *
 * Слово владельца, 27.11.2026: «что поставил позже, то главнее»; «если мод ставится на старый мод, то старый заменяется новым».
 * Игра читает регистрации набора CCS_TITLE_UPDATE_STREAMING по порядку, и при одном файле в двух контейнерах видна копия
 * из того, что зарегистрирован ниже (стенд S4, `ingame-qa`). До этой правки порядок задавало одно имя контейнера
 * (`astral_r<NNN>_<хэш id>_<kk>.rpf`, NNN — место архива в списке автора СВОЕГО редукса), а времени установки не было нигде:
 * арена brutal (`r090`), поставленная поверх сборки sakura (`r110`), оказывалась в игре ниже и проигрывала.
 *
 * Правило. Ключ 1 — ранг контейнера: наибольший `installSeq` среди владельцев верхних слоёв `astralContent` его записей
 * (нет записи установки, id системного слоя с `@` или нет поля — 0). Ключ 2 — имя контейнера без `x64/astral/`, `localeCompare`,
 * как было. Имена не меняются, ничего не стирается: снятие позднего мода пересобирает реестр из оставшихся записей, и в игре
 * снова виден файл предыдущего по порядку.
 *
 * `installSeq` — счётчик установки на цель (`target.installSeq` не убывает). Его пишет `stagePackage` (`claimInstallSeq`) в запись
 * установки. Единица установки — пост редукса: части одной сборки ставятся по одной (транзакция ≠ сборка), и без общей единицы
 * порядок автора `rNNN` внутри сборки потерялся бы. Признак единицы — хвост id (хэш адреса поста, `rpf-inspector/post-key.js`) с
 * необязательным суффиксом версии `-v<число>` (партии второй версии эффектов); у остальных — своя единица.
 *
 * Номер новой записи (`claimInstallSeq`, поправка лида 27.11.2026):
 *  1. Обновление остаётся на месте: стоит запись с ТЕМ ЖЕ id, либо пакет вытесняет запись с тем же id без суффикса версии
 *     (пересборка поста `-v2` встаёт на место старой части) — берётся её номер. Другая часть того же поста, вытеснившая соседку
 *     слотом (вторая арена сборки), обновлением не считается: она идёт по правилу 2.
 *  2. Часть стоящей единицы (другие id того же поста) берёт номер единицы, пока после неё не поставили ничего чужого: сборку ставят
 *     частями подряд, и порядок автора `rNNN` между ними сохраняется. Если среди стоящих записей есть номер больше (после сборки
 *     поставили что-то чужое — например арену другого редукса, что слотом вытеснила арену этой сборки, и теперь её берут снова),
 *     часть получает новый номер и встаёт выше чужого: «что поставил позже, то главнее». Сравнение — со стоящими записями, а не со
 *     счётчиком: чужое поставили и сняли — сборка снова последняя.
 *  3. Иначе — новый номер.
 * Следствие правила 2: часть сборки, доставленная после чужой установки, встаёт выше и своих соседей по сборке (время главнее
 * порядка автора между ней и остальной сборкой).
 *
 * Записи, сделанные до правки, поля не несут: их ранг 0, порядок прежний — по имени, `content.xml` байт в байт как был.
 */

import { ASTRAL_CONTAINER_ROOT, astralContainerOf } from "./astral-paths.js";
import { installTraceActive, traceNote } from "./install-trace.js";

const UPDATE_ARCHIVE = "update/update.rpf";
const CONTENT_ENTRY = "content.xml";
const ROOT_PREFIX = `${ASTRAL_CONTAINER_ROOT}/`;

/* 8 hex хэша поста перед необязательным `-v<число>` в конце id (`godmode-minimap-94c967f6`, `godmode-minimap-94c967f6-v2`). */
const POST_TAIL = /-([0-9a-f]{8})(?:-v\d+)?$/;
const VERSION_TAIL = /-v\d+$/;
/* Id заявок режут `slice(0, 96)` с конца (`rpf-inspector/anatomy-drafts.js`: `ID_LIMIT`): у длинного id хвост съеден, а 8 hex на конце — совпадение. */
const TRUNCATED_ID_LENGTH = 94;
/* Служебные записи контейнера: у каждого контейнера свои, на перекрытие файлов не влияют. */
const SERVICE_FILES = new Set(["_manifest.ymf", "astral_layer.json"]);
const NOTE_FILES_MAX = 12;

/** Положительное целое `installSeq` записи установки; нет поля или оно не годится — 0. */
export function installSeqOf(record) {
  const value = record?.installSeq;
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

/**
 * Единица установки по id: `post:<хвост>` у части редукса с хвостом поста, иначе `mod:<id>` (своя единица).
 * Хвост берётся только по шаблону на конце id: у ганпаков и одежды 8 hex бывают в середине и хешем поста не являются, у работ
 * мастерской (`local-…`) хвост — отпечаток работы, у усечённых id (94 знака и больше) хвоста нет. Надёжного поля «раздел
 * редуксов» в записи установки нет (`slots` свободные, `origin` не несёт вида), поэтому судит только форма id.
 */
export function unitKeyOf(modId) {
  const id = String(modId || "").toLowerCase();
  if (!id || id.startsWith("local-") || id.startsWith("@") || id.length >= TRUNCATED_ID_LENGTH) return `mod:${id}`;
  const tail = POST_TAIL.exec(id)?.[1];
  return tail ? `post:${tail}` : `mod:${id}`;
}

/** Следующий номер установки: больше любого, что встречается в цели (счётчик, записи, «снятые»); никогда не убывает. */
export function nextInstallSeq(target) {
  let top = installSeqOf({ installSeq: target?.installSeq });
  for (const record of target?.installed || []) top = Math.max(top, installSeqOf(record));
  for (const item of Array.isArray(target?.parked) ? target.parked : []) top = Math.max(top, installSeqOf(item?.record));
  return top + 1;
}

/**
 * Номер установки пакета `modId` (правила 1–3 — в шапке файла). `replacedIds` — записи, которые этот пакет вытесняет в той же
 * установке (`supersedeInstalled`): вытесненная запись с тем же id без суффикса версии отдаёт своё место (пересборка поста встаёт
 * на место старой части и не поднимается над поставленным между ними). Зовётся ДО вытеснения. 0 — запись до правки (поля нет), поле не пишется:
 * часть старой сборки без чужих номеров рядом остаётся в прежнем порядке. Счётчик цели растёт вместе с выданным номером.
 */
export function claimInstallSeq(target, modId, replacedIds = []) {
  const installed = target?.installed || [];
  const unit = unitKeyOf(modId);
  const replaced = new Set(replacedIds);
  const seqs = (records) => records.reduce((top, record) => Math.max(top, installSeqOf(record)), 0);
  /* Пересборка — тот же id без суффикса версии. Другая часть того же поста, вытеснившая соседку слотом (вторая арена сборки), — новая установка, а не обновление. */
  const cardOf = (id) => String(id || "").toLowerCase().replace(VERSION_TAIL, "");
  const keepsPlace = installed.filter((record) => record?.modId === modId || (replaced.has(record?.modId) && cardOf(record?.modId) === cardOf(modId)));
  let seq;
  if (keepsPlace.length) {
    seq = seqs(keepsPlace);
  } else {
    const mates = installed.filter((record) => unitKeyOf(record?.modId) === unit);
    /* Часть стоящей единицы: номер единицы, пока ничего чужого после неё не поставили; иначе — выше чужого. */
    seq = mates.length && seqs(installed) <= seqs(mates) ? seqs(mates) : nextInstallSeq(target);
  }
  if (seq > installSeqOf({ installSeq: target?.installSeq })) target.installSeq = seq;
  return seq;
}

export const nameOf = (container) => container.slice(ROOT_PREFIX.length);

/**
 * Контейнеры слоя Astral в архиве и их ранг. Те же контейнеры, что у `ownedAstralContainers` (`registry-composers.js`): у записи
 * есть верхний слой с пометкой astralContent, служебный `content.xml` не в счёт.
 */
export function containerRanks(target, archive = target?.archives?.[UPDATE_ARCHIVE]) {
  const seqs = new Map();
  for (const record of target?.installed || []) seqs.set(record?.modId, installSeqOf(record));
  const ranks = new Map();
  for (const [entry, entryState] of Object.entries(archive?.entries || {})) {
    const top = entryState?.layers?.at(-1);
    if (!(entry !== CONTENT_ENTRY && top?.astralContent === true)) continue;
    const container = astralContainerOf(entry);
    if (!container) continue;
    const rank = String(top.modId || "").startsWith("@") ? 0 : seqs.get(top.modId) || 0;
    if (!ranks.has(container) || rank > ranks.get(container)) ranks.set(container, rank);
  }
  return ranks;
}

/** Контейнеры в порядке регистрации: возрастание «позднее главнее» — ранг, затем имя. Последний в списке главнее всех. */
export function orderedAstralContainers(target, archive = target?.archives?.[UPDATE_ARCHIVE]) {
  const ranks = containerRanks(target, archive);
  return [...ranks.keys()].sort((a, b) => ranks.get(a) - ranks.get(b) || nameOf(a).localeCompare(nameOf(b)));
}

/** Место каждого контейнера в порядке регистрации (`Map` контейнер → номер): окно судит о победителе тем же порядком, что игра. */
export function registrationIndex(target, archive = target?.archives?.[UPDATE_ARCHIVE]) {
  return new Map(orderedAstralContainers(target, archive).map((container, at) => [container, at]));
}

/**
 * Один файл в двух наших контейнерах с разными байтами: игра покажет копию того, что зарегистрирован ниже.
 * `[{ file, winner: { container, modId }, losers: [{ container, modId }] }]`; одинаковые байты (sha256 верхних слоёв) — не находка.
 * Читает только состояние, архивов не открывает.
 */
export function shadowedFiles(target, archive = target?.archives?.[UPDATE_ARCHIVE], order = orderedAstralContainers(target, archive)) {
  const position = new Map(order.map((container, at) => [container, at]));
  const groups = new Map();
  for (const [entry, entryState] of Object.entries(archive?.entries || {})) {
    const top = entryState?.layers?.at(-1);
    if (top?.astralContent !== true || top.action === "delete" || !top.sha256) continue;
    const container = astralContainerOf(entry);
    if (!container || !position.has(container) || entry.length <= container.length + 1) continue;
    const file = entry.slice(container.length + 1).toLowerCase();
    if (SERVICE_FILES.has(file)) continue;
    let group = groups.get(file);
    if (!group) groups.set(file, (group = []));
    group.push({ container, modId: String(top.modId || ""), sha256: String(top.sha256).toLowerCase() });
  }
  const found = [];
  for (const [file, group] of groups) {
    if (group.length < 2 || new Set(group.map((item) => item.sha256)).size < 2) continue;
    group.sort((a, b) => position.get(a.container) - position.get(b.container));
    const strip = ({ container, modId }) => ({ container, modId });
    found.push({ file, winner: strip(group.at(-1)), losers: group.slice(0, -1).map(strip) });
  }
  return found.sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * Сторож установки: пересечения с разными байтами — в журнал установки (`install-trace.js`), установку не блокирует и человеку
 * ничего не показывает. Без журнала (путь не из установки) не считает вовсе; любой сбой гасит.
 */
export function noteShadowedFiles(target, archive, order) {
  try {
    if (!installTraceActive()) return [];
    const found = shadowedFiles(target, archive, order);
    if (!found.length) return found;
    const label = ({ container, modId }) => `${nameOf(container)} (${modId})`;
    const rows = found.slice(0, NOTE_FILES_MAX).map((item) => `${item.file}: главнее ${label(item.winner)}, перекрыт ${item.losers.map(label).join(", ")}`);
    traceNote("перекрытые файлы", `${found.length}: ${rows.join("; ")}${found.length > NOTE_FILES_MAX ? "; …" : ""}`);
    return found;
  } catch {
    return [];
  }
}
