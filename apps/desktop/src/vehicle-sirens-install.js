/*
 * Маячки в установке «Настройки автомобиля»: какие файлы update.rpf встанут
 * в патч (`wheel-smoke.js`, `materialize`).
 *
 * Берутся живые `carcols` игры, из них по записке (`vehicle-sirens-files.js`)
 * возвращаются штатные значения прежней работы Astral, и на этой основе
 * ставятся новые. Поэтому ползунки не накапливаются от установки к установке,
 * а «как в игре» отдаёт штатные файлы байт в байт и убирает записку.
 */

import fs from "node:fs/promises";
import path from "node:path";
import {
  VEHICLE_SIRENS_BASE_ENTRY,
  VEHICLE_SIRENS_NOTE_ENTRY,
  VEHICLE_SIRENS_PACKS,
  normalizeVehicleSirens,
  vehicleSirensAreStock,
  vehicleSirensPackEntry,
} from "@modovik/ptfx-studio/vehicle-sirens.js";
import {
  buildSirenFile,
  readSirenNote,
  restoreSirenFile,
  sha256,
  writeSirenNote,
} from "./vehicle-sirens-files.js";

const PACK_NAME = /^[a-z0-9_]{1,40}$/;

/* Дополнения игры по папкам: у нового дополнения может появиться свой carcols в dlc_patch. */
async function gamePacks(gameRoot) {
  const names = await fs
    .readdir(path.join(gameRoot, "update", "x64", "dlcpacks"))
    .catch(() => []);
  return [
    ...new Set([
      ...VEHICLE_SIRENS_PACKS,
      ...names.map((name) => name.toLowerCase()),
    ]),
  ].filter((name) => PACK_NAME.test(name));
}

const nothing = () => ({ actions: [], carry: [], report: null });

/**
 * `extract(entries, directory)` — записи update.rpf во временную папку:
 * `Map<запись строчными, файл>` (нет записи — нет в ответе). Ответ:
 * `{ actions, carry, report }` — действия патча, неизменившиеся файлы работы
 * (их несёт новый патч целиком, см. `materialize`) и что нашлось в игре.
 */
export async function sirenActions({ extract, gameRoot, directory, settings }) {
  const sirens = normalizeVehicleSirens(settings);
  const wants = !vehicleSirensAreStock(sirens);
  const noteEntry = VEHICLE_SIRENS_NOTE_ENTRY;
  const noteFiles = await extract([noteEntry], path.join(directory, "note"));
  const noteFile = noteFiles.get(noteEntry.toLowerCase());
  const liveNote = noteFile ? await fs.readFile(noteFile) : null;
  const note = liveNote ? readSirenNote(liveNote) : { files: {} };
  /* Маячки не трогали и не трогаем — файлы сирен даже не читаются. */
  if (!wants && !liveNote) return nothing();

  const candidates = wants
    ? [
        VEHICLE_SIRENS_BASE_ENTRY,
        ...(await gamePacks(gameRoot)).map(vehicleSirensPackEntry),
      ]
    : [];
  const entries = [...new Set([...candidates, ...Object.keys(note.files)])];
  const found = await extract(entries, path.join(directory, "files"));
  if (wants && !found.has(VEHICLE_SIRENS_BASE_ENTRY.toLowerCase()))
    throw new Error(
      "В update.rpf нет carcols.ymt — маячкам некуда встать (другая сборка игры).",
    );

  const actions = [];
  const carry = [];
  const written = {};
  /* `skipped` — файлы дополнений, которые Astral разобрать не смог и не тронул: `[{ entry, reason }]`; окно называет их в итоге. */
  const report = { files: 0, changed: 0, values: 0, skipped: [] };
  for (const entry of entries) {
    const file = found.get(entry.toLowerCase());
    if (!file) continue;
    const live = await fs.readFile(file);
    let pristine;
    let built;
    try {
      const record = note.files[entry];
      pristine = record ? restoreSirenFile(live, record).bytes : live;
      built = wants
        ? buildSirenFile(pristine, sirens)
        : { bytes: pristine, changes: [] };
    } catch (error) {
      const reason = String(error?.message || error);
      /* Базовый carcols.ymt — основа всей работы: не разобрался — отказ словами, как раньше. */
      if (entry.toLowerCase() === VEHICLE_SIRENS_BASE_ENTRY.toLowerCase())
        throw new Error(`${entry} не разобран: ${reason}`);
      /*
       * Необычный carcols.meta чужого дополнения (запятая в числе, не 20 огней, текст вместо числа в правимом поле, 27.11.2026) не валит всю работу: файл не
       * трогается и остаётся как есть, остальное ставится. Прежняя записка об этом файле (наши прошлые правки) сохраняется — вернуть их можно, когда файл починят.
       */
      report.skipped.push({ entry, reason });
      if (note.files[entry]) written[entry] = note.files[entry];
      continue;
    }
    report.files += 1;
    report.values += built.changes.length;
    const hasOurs = built.changes.length > 0;
    if (hasOurs)
      written[entry] = {
        base: sha256(pristine),
        produced: sha256(built.bytes),
        changes: built.changes,
      };
    const action = {
      action: "Replace",
      entry,
      bytes: Buffer.from(built.bytes),
      restore: !hasOurs,
    };
    if (!action.bytes.equals(live)) {
      actions.push(action);
      report.changed += 1;
    } else if (hasOurs) carry.push(action);
  }
  if (wants && !report.values)
    throw new Error(
      "В carcols игры не нашлось ни одного маячка выбранных машин — так бывает у чужого мода маячков.",
    );

  /* Записка — Import: он ставит запись и там, где библиотека уже перемотала архив без неё. */
  if (Object.keys(written).length) {
    const bytes = writeSirenNote(written);
    const action = {
      action: "Import",
      entry: noteEntry,
      bytes,
      restore: false,
    };
    if (liveNote && bytes.equals(liveNote)) carry.push(action);
    else actions.push(action);
  } else if (liveNote) {
    actions.push({
      action: "Delete",
      entry: noteEntry,
      bytes: Buffer.alloc(0),
      restore: true,
    });
  }
  return { actions, carry, report };
}
