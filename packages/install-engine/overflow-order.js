/*
 * Порядок регистрации контейнеров каталога, ушедших в носитель при переполнении `update.rpf` (16.12.2026, `docs/UPDATE-OVERFLOW.md`).
 * Грузится по вызову из `registry-composers.js`: у людей без переполнения этот модуль не нужен, и в граф старта он не входит.
 */

import { astralContainerOf } from "./astral-paths.js";
import { UPDATE_CONTENT_CARRIER_TARGETS } from "./carrier-targets.js";
import { containerRanks, installSeqOf, nameOf } from "./container-order.js";

const UPDATE_ARCHIVE = "update/update.rpf";
const CONTENT_ENTRY = "content.xml";

/**
 * Контейнеры в носителе `update2.rpf` и их ранг: `Map` контейнер → `{ rank, modId }`. Ранг считается так же, как у контейнеров
 * `update.rpf` (`containerRanks`): наибольший `installSeq` владельцев верхних слоёв `astralContent`.
 */
export function carrierContainerRanks(target) {
  const seqs = new Map(
    (target?.installed || []).map((record) => [
      record?.modId,
      installSeqOf(record),
    ]),
  );
  const out = new Map();
  for (const carrier of UPDATE_CONTENT_CARRIER_TARGETS) {
    for (const [entry, entryState] of Object.entries(
      target?.archives?.[carrier]?.entries || {},
    )) {
      const top = entryState?.layers?.at(-1);
      if (!(entry !== CONTENT_ENTRY && top?.astralContent === true)) continue;
      const container = astralContainerOf(entry);
      if (!container) continue;
      const modId = String(top.modId || "");
      const rank = modId.startsWith("@") ? 0 : seqs.get(top.modId) || 0;
      if (!out.has(container) || rank > out.get(container).rank)
        out.set(container, { rank, modId });
    }
  }
  return out;
}

/**
 * Работы мастерской (`local-…`, дороги и растительность через носитель) и системные слои (`@…`) лежат в носителе ВСЕГДА выше
 * контейнеров `update.rpf`: так было до переполнения, их регистрации идут после всех (`mergeAstralContentXml`, носители по имени).
 * Контейнеры каталога, уехавшие в носитель при переполнении `update.rpf` (`overflow-placement.js`), по возрасту ничем не отличаются
 * от остальных контейнеров каталога: «что поставил позже, то главнее» (слово владельца 27.11.2026) — их строки встают в общий ряд по рангу.
 * Ответ: `null`, если таких нет (регистрация байт в байт как была); иначе `{ ordered, rest }`: `ordered` — `[{ entry, carrier }]`
 * всё, что идёт общим рядом (контейнеры `update.rpf` в прежнем порядке, переполненные носителя вставлены по рангу и имени), `rest` —
 * контейнеры носителя, что остаются «после всех».
 */
export function interleaveOverflow(
  target,
  registrations,
  carrierRegistrations,
  archive = target?.archives?.[UPDATE_ARCHIVE],
) {
  const info = carrierContainerRanks(target);
  const overflow = carrierRegistrations
    .filter((container) => {
      const modId = info.get(container)?.modId || "";
      return (
        modId !== "" && !modId.startsWith("local-") && !modId.startsWith("@")
      );
    })
    .sort(
      (a, b) =>
        info.get(a).rank - info.get(b).rank ||
        nameOf(a).localeCompare(nameOf(b)),
    );
  if (!overflow.length) return null;
  const ranks = containerRanks(target, archive);
  /* Контейнер без ранга (усыновлённый след основы) остаётся в конце ряда, как был. */
  const rankOf = (container) =>
    ranks.has(container) ? ranks.get(container) : Number.POSITIVE_INFINITY;
  const ordered = [];
  let next = 0;
  for (const container of registrations) {
    while (
      next < overflow.length &&
      (info.get(overflow[next]).rank < rankOf(container) ||
        (info.get(overflow[next]).rank === rankOf(container) &&
          nameOf(overflow[next]).localeCompare(nameOf(container)) < 0))
    ) {
      ordered.push({ entry: overflow[next], carrier: true });
      next += 1;
    }
    ordered.push({ entry: container, carrier: false });
  }
  for (; next < overflow.length; next += 1)
    ordered.push({ entry: overflow[next], carrier: true });
  return {
    ordered,
    rest: carrierRegistrations.filter(
      (container) => !overflow.includes(container),
    ),
  };
}
