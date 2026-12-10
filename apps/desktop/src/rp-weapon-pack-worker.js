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

if (parentPort && workerData?.file) {
  let works = [];
  try {
    works = weaponPackWorks(
      JSON.parse(await fs.readFile(workerData.file, "utf8")),
    );
  } catch {
    works = [];
  }
  parentPort.postMessage(works);
}
