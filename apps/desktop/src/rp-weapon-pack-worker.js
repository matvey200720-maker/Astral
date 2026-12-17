/*
 * Поток-работник для строки журнала при старте (`rp-mode-majestic.js`, 04.12.2026): какие работы, по записям установки, стоят в своём
 * пакете оружия `astral_weapons`. Файл состояния движка — десятки и сотни мегабайт JSON: его разбор в главном процессе останавливал окно
 * (`install-profile-reader.js`), поэтому здесь свой поток. Архивы игры не открываются; наружу уходит только `[{ targetId, modId }]`.
 *
 * Модуль можно импортировать и вне потока (тесты): без `workerData.file` он ничего не читает.
 */

import fs from "node:fs/promises";
import { parentPort, workerData } from "node:worker_threads";

/** Цель своего пакета оружия (`FAST_WEAPON_DLC_TARGET` движка). Здесь строкой: поток не тянет модули движка. */
export const WEAPON_PACK_TARGET = "update/x64/dlcpacks/astral_weapons/dlc.rpf";

const recordsOf = (state) =>
  Array.isArray(state?.installed)
    ? state.installed
    : Object.values(state?.targets || {}).flatMap((target) =>
        Array.isArray(target?.installed) ? target.installed : [],
      );

/** Работы, у которых в записи установки есть запись архива в `astral_weapons`. Служебные владельцы (`@…`) не в счёт. */
export function weaponPackWorks(state) {
  const out = [];
  const seen = new Set();
  for (const item of recordsOf(state)) {
    const modId = String(item?.modId ?? "");
    const targetId = String(item?.targetId ?? "");
    if (!modId || modId.startsWith("@") || seen.has(`${targetId}:${modId}`))
      continue;
    const entries = Array.isArray(item?.archiveEntries)
      ? item.archiveEntries
      : [];
    if (
      entries.some(
        (entry) =>
          String(entry?.target ?? "").toLowerCase() === WEAPON_PACK_TARGET,
      )
    ) {
      seen.add(`${targetId}:${modId}`);
      out.push({ targetId, modId });
    }
  }
  return out;
}

/**
 * Цели пакетов, которые клиент Majestic пропускает (15.12.2026, `majestic-skipped-packs.js`). Здесь строками: поток не тянет модули движка; равенство с движком держит `tests/majestic-skipped-packs.test.js`.
 */
export const SKIPPED_PACK_TARGETS = Object.freeze({
  astral_audio: "update/x64/dlcpacks/astral_audio/dlc.rpf",
  astral_places: "update/x64/dlcpacks/astral_places/dlc.rpf",
});

/** Работы, у которых в записи установки есть запись архива в пакете из `SKIPPED_PACK_TARGETS`: `[{ targetId, modId, pack }]`. Служебные владельцы (`@…`) не в счёт; контейнер `update.rpf` — тоже. */
export function skippedPackWorks(state) {
  const out = [];
  const seen = new Set();
  for (const item of recordsOf(state)) {
    const modId = String(item?.modId ?? "");
    const targetId = String(item?.targetId ?? "");
    if (!modId || modId.startsWith("@")) continue;
    const entries = Array.isArray(item?.archiveEntries)
      ? item.archiveEntries
      : [];
    for (const [pack, target] of Object.entries(SKIPPED_PACK_TARGETS)) {
      const key = `${pack}:${targetId}:${modId}`;
      if (seen.has(key)) continue;
      if (
        entries.some(
          (entry) => String(entry?.target ?? "").toLowerCase() === target,
        )
      ) {
        seen.add(key);
        out.push({ targetId, modId, pack });
      }
    }
  }
  return out;
}

if (parentPort && workerData?.file) {
  let works = [];
  try {
    const state = JSON.parse(await fs.readFile(workerData.file, "utf8"));
    /* `skipped` — какие работы стоят в пакетах, что пропускает Majestic; без него — прежний ответ про `astral_weapons`. */
    works =
      workerData.skipped === true
        ? skippedPackWorks(state)
        : weaponPackWorks(state);
  } catch {
    works = [];
  }
  parentPort.postMessage(works);
}
