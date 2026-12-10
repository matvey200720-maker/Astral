/*
 * Партия записей из архива игры, которая переживает отсутствие части записей (03.12.2026).
 *
 * Движок и помощник роняют ВСЮ партию на первой записи, которой в архиве нет: «RPF entry not found: <запись>», а если нет
 * папки или вложенного архива по пути к ней — «RPF directory not found: <звено>» / «Nested RPF not found: <звено>». У
 * «Групповых меток» партия — девять файлов update.rpf, и у сборок игры без одного словаря человек видел все метки очерком
 * и «Нечего ставить», а нам уходил отчёт об ошибке. Режима «пропускать отсутствующие» у движка нет, поэтому здесь —
 * повтор: названная запись (или всё, что лежит под названным звеном) убирается из партии, остальное читается заново.
 * Отсутствующие возвращаются списком `missing`: это состояние файлов игры, а не сбой.
 *
 * Любой другой отказ (занятый файл, нет ключей, битый архив) идёт наверх как есть, с первого же раза.
 *
 * Кому НЕ подходит: вызывающему, который сам вычисляет путь выгруженного файла из `outputDirectory`. Повтор пишет в
 * свою подпапку (помощник не убирает за собой файлы отказавшей партии и на готовый файл отвечает отказом), поэтому путь
 * брать только из `extracted[].output`.
 */

import path from "node:path";
import { withHostCallScope } from "./host-call-scope.js";

const ENTRY_GONE = /RPF entry not found:\s*([^\r\n]+)/i;
const PART_GONE = /(?:RPF directory not found|Nested RPF not found):\s*([^\s;,]+)/i;
const TRAILING_PUNCTUATION = /[\s.,;:)'"»]+$/;
const AFTER_ENTRY = /^[\s.,;:)'"»]/;

const keyOf = (entry) =>
  String(entry || "")
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .toLowerCase();

/* Запись партии, которую назвал отказ «RPF entry not found»: точное имя, а за ним — конец строки или знак. */
function namedEntry(message, batch) {
  const found = ENTRY_GONE.exec(message);
  if (!found) return null;
  const named = keyOf(found[1].replace(TRAILING_PUNCTUATION, ""));
  let best = null;
  for (const item of batch) {
    if (!item.key || !named.startsWith(item.key)) continue;
    const rest = named.slice(item.key.length);
    if (rest && !AFTER_ENTRY.test(rest)) continue;
    if (!best || item.key.length > best.key.length) best = item;
  }
  return best;
}

/* Места звена на пути записи (последнее звено — сам файл, оно не в счёт): пути до звена включительно. */
function routesThrough(item, link) {
  const links = item.key.split("/");
  const routes = [];
  for (let index = 0; index < links.length - 1; index += 1) if (links[index] === link) routes.push(links.slice(0, index + 1).join("/"));
  return routes;
}

/**
 * Что из партии отсутствует по словам отказа: `{ gone, alone }` или `null`, если отказ не про отсутствие.
 * `gone` — записей точно нет. `alone` — отказ назвал только имя звена, а оно в партии стоит в разных местах: какое из них
 * пусто, по одному ответу не понять, и такие записи читаются поодиночке.
 */
export function absentFromBatch(error, batch) {
  const message = String(error?.message ?? error ?? "");
  const entry = namedEntry(message, batch);
  if (entry) return { gone: [entry], alone: [] };
  const part = PART_GONE.exec(message);
  const link = part ? keyOf(part[1].replace(TRAILING_PUNCTUATION, "")) : "";
  if (!link) return null;
  const under = batch.filter((item) => routesThrough(item, link).length > 0);
  if (!under.length) return null;
  const places = new Set(under.flatMap((item) => routesThrough(item, link)));
  return places.size === 1 || under.length === 1 ? { gone: under, alone: [] } : { gone: [], alone: under };
}

/**
 * Прочитать партию терпимо. `extract` — `extractRpfEntries` или его подмена, `request` — его запрос.
 * Ответ — как у `extract` плюс `missing` (записи запроса, которых в архиве нет) и `attempts` (сколько раз звали `extract`;
 * повторов не больше, чем записей в партии). `origin` — метка вызвавшего для журнала хоста и отчёта (`host-call-scope.js`).
 */
export async function extractBatchTolerant(extract, request, { origin = "" } = {}) {
  const { entries: wanted = [], outputDirectory, ...rest } = request || {};
  const scope = { origin, absentEntryHandled: true };
  const batch = [...new Map(wanted.map((entry) => [keyOf(entry), { key: keyOf(entry), entry }])).values()];
  if (!batch.length) return withHostCallScope(scope, () => extract(request));

  const extracted = [];
  const missing = [];
  let attempts = 0;
  let answer = null;
  let refused = null;
  const call = (list) => {
    /* Повтор — в свою подпапку: файлы отказавшей попытки (помощник их оставляет) новой не мешают. */
    const directory = attempts === 0 ? outputDirectory : path.join(outputDirectory, `.retry-${attempts}`);
    attempts += 1;
    return withHostCallScope(scope, () => extract({ ...rest, entries: list.map((item) => item.entry), outputDirectory: directory }));
  };
  const read = async (list) => {
    let pending = list;
    while (pending.length) {
      /* Предохранитель: каждый повтор убирает из партии хотя бы одну запись, так что повторов не больше, чем записей. */
      if (attempts > batch.length) throw refused;
      let failure;
      try {
        answer = await call(pending);
        extracted.push(...(answer?.extracted || []));
        return;
      } catch (error) {
        failure = error;
      }
      const absent = absentFromBatch(failure, pending);
      if (!absent) throw failure;
      refused = failure;
      missing.push(...absent.gone);
      const settled = new Set([...absent.gone, ...absent.alone]);
      pending = pending.filter((item) => !settled.has(item));
      for (const item of absent.alone) await read([item]);
    }
  };
  await read(batch);
  return { ...(answer || {}), extracted, missing: missing.map((item) => item.entry), attempts };
}
