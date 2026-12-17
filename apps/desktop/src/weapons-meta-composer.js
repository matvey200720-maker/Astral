/*
 * Композиция меты оружия из привязок `weapons-meta-tracer-patch-v1` (Р2, дополнение 2; 10.11.2026).
 *
 * Запись меты (`common/data/ai/weapons.meta`, `dlc_patch/<пакет>/common/data/ai/*.meta`) собирается у игрока из его файла в основе и JSON
 * привязок всех слоёв записи: по имени `WEAPON_*` заменяются правило следа и шансы (`TracerFx`, `TracerFxChanceSP`, `TracerFxChanceMP`),
 * остальное в файле игрока остаётся как есть. Снятие слоя — сборка заново без него, прежние значения возвращаются сами. Правку делает та же
 * команда, что и у трассеров каталога (`patchWeaponTracerBindings`: движок или помощник RPF, режим `weapons-meta-tracer-patch`).
 *
 * Стволы, которых в файле игрока нет (другая версия игры), и привязки, ничего не меняющие, пропускаются: помощник на них отказывает, а
 * установка пакета из-за ствола, которого у игрока нет, падать не должна.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { fingerprintSha256 as sha256File } from "@modovik/install-engine/file-fingerprint.js";
import { WEAPONS_META_STRATEGY, parseWeaponsMetaLayer } from "@modovik/install-engine/weapons-meta-bindings.js";
import { extractRpfEntry, patchWeaponTracerBindings } from "./rpf-composer.js";
import { readTracerBindings } from "./tracer-weapons.js";

/* Меняется, когда сборка меты начинает давать другие байты. */
const FORMAT = 1;

const throwIfAborted = (signal) => {
  if (signal?.aborted) throw signal.reason || new Error("Операция отменена.");
};

/* Привязки слоёв: слои идут снизу вверх, ствол верхнего слоя главнее. */
export async function bindingsOfLayers(layers, entry, resolveLayerSource = (cachePath) => cachePath) {
  return (await planOfLayers(layers, entry, resolveLayerSource)).bindings;
}

/**
 * Слои записи целиком: `{ bindings, renames }`. Привязки — как `bindingsOfLayers`; переименования (схема 2) — сверху вниз: верхний слой
 * (поставленный позже) берёт ствол первым, у нижнего на этом стволе уже чужое правило, и его переименование ствол не видит.
 */
export async function planOfLayers(layers, entry, resolveLayerSource = (cachePath) => cachePath) {
  const active = layers.filter((layer) => layer.action !== "delete" && layer.cachePath);
  if (!active.length) throw new Error(`Нет активных слоёв привязок трассеров: ${entry}`);
  const byWeapon = new Map();
  const renames = [];
  for (const layer of active) {
    if (layer.merge?.strategy !== WEAPONS_META_STRATEGY) throw new Error(`Несовместимые слои привязок трассеров в ${entry}.`);
    const bytes = await fs.readFile(resolveLayerSource(layer.cachePath));
    if (layer.sha256 && createHash("sha256").update(bytes).digest("hex") !== layer.sha256)
      throw new Error(`Payload привязок трассеров повреждён: ${entry}`);
    const read = parseWeaponsMetaLayer(bytes.toString("utf8"));
    renames.unshift(...read.renames);
    for (const binding of read.bindings) {
      /* След верхнего слоя главнее; шанс `null` в верхнем слое шанс нижнего не стирает (он значит «шанс ствола не трогать»). */
      const below = byWeapon.get(binding.weapon);
      byWeapon.set(binding.weapon, {
        ...binding,
        chanceSP: binding.chanceSP ?? below?.chanceSP ?? null,
        chanceMP: binding.chanceMP ?? below?.chanceMP ?? null,
      });
    }
  }
  return { bindings: [...byWeapon.values()], renames };
}

/**
 * Привязки с переименованиями поверх файла игрока (`now` — `readTracerBindings`): итог ствола — его привязка из слоёв или как в файле;
 * ствол, чей итог смотрит на `from` первого по порядку переименования, ведёт на его `to` (шанс — тот, что дала привязка, или `null`).
 * Правило сравнивается без учёта регистра, как его ищет игра (хеш имени строчными).
 */
export function withRenames(bindings, renames, now) {
  if (!renames.length) return bindings;
  const out = new Map(bindings.map((binding) => [binding.weapon, binding]));
  const weapons = new Set([...now.keys(), ...out.keys()]);
  for (const weapon of weapons) {
    const bound = out.get(weapon);
    const rule = String(bound ? bound.tracerFx : now.get(weapon)?.tracerFx || "").toLowerCase();
    if (!rule) continue;
    const rename = renames.find((item) => item.from.toLowerCase() === rule);
    if (!rename) continue;
    out.set(weapon, { weapon, tracerFx: rename.to, chanceSP: bound?.chanceSP ?? null, chanceMP: bound?.chanceMP ?? null });
  }
  return [...out.values()];
}

const sameChance = (wanted, now) => wanted === null || wanted === now;

/** Привязки, которые что-то меняют в файле игрока (`now` — `readTracerBindings`); остальные пропускаются, их список — в `skipped`. */
export function changesFor(bindings, now) {
  const apply = [];
  const skipped = [];
  for (const binding of bindings) {
    const have = now.get(binding.weapon);
    if (!have) {
      skipped.push({ weapon: binding.weapon, why: "ствола нет в файле игрока" });
      continue;
    }
    if (have.tracerFx === binding.tracerFx && sameChance(binding.chanceSP, have.chanceSP) && sameChance(binding.chanceMP, have.chanceMP)) {
      skipped.push({ weapon: binding.weapon, why: "уже так" });
      continue;
    }
    apply.push({ weapon: binding.weapon, tracerFx: binding.tracerFx, chanceSP: binding.chanceSP, chanceMP: binding.chanceMP });
  }
  return { apply, skipped };
}

/*
 * Мета ствола дополнения, которой в update.rpf нет (15.12.2026, «Трейсеры» правилом автора: в Legacy у 15 стволов — SMG MK2, Tec, тяжёлая
 * винтовка… — мета только в `dlc.rpf` своего пакета). Игра накладывает `update.rpf/dlc_patch/<пакет>/` поверх пакета, если пакет в её списке
 * подмен (`extratitleupdatedata.meta`), — так же кладёт правленый файл мастерская (`tracer-weapons.js`, `ptfx-customizer.js`): основа сборки —
 * файл самого пакета, запись в update.rpf добавляется (`upsert`), а снятие последнего слоя оставляет update.rpf без неё, как было.
 * Пакеты первого года вложены в x64w.rpf, и у всех их стволов `dlc_patch` в update.rpf есть — их здесь нет.
 */
const DLC_PATCH_ENTRY = /^dlc_patch\/([a-z0-9_]+)\/(.+)$/i;
const ENTRY_MISSING = /not found|нет записи|не найден|missing/i;

/** Файл пакета для записи `dlc_patch/<пакет>/<путь>`: `{ archivePath, entry }` или `null`. */
export function packMetaSource(entry, gameRoot) {
  const found = DLC_PATCH_ENTRY.exec(String(entry || "").replaceAll("\\", "/"));
  if (!found || !gameRoot) return null;
  return { archivePath: path.join(gameRoot, "update", "x64", "dlcpacks", found[1].toLowerCase(), "dlc.rpf"), entry: found[2] };
}

async function extractBaseMeta({ extract, baseArchive, baseSource, entry, output, archiveTarget, edition, gameRoot }) {
  try {
    await extract({ archivePath: baseArchive, entry, archiveTarget, ...baseSource, output, edition, gameRoot });
  } catch (error) {
    const pack = packMetaSource(entry, gameRoot);
    if (!pack || !ENTRY_MISSING.test(String(error?.message || error))) throw error;
    await extract({ archivePath: pack.archivePath, entry: pack.entry, output, edition, gameRoot }).catch(() => {
      throw error;
    });
  }
}

export async function materializeWeaponsMetaEntry(
  { layers, entry, archiveTarget, baseArchive, baseSource = null, targetKey, edition, gameRoot, stateDir, resolveLayerSource = (cachePath) => cachePath, signal },
  { extract = extractRpfEntry, patch = patchWeaponTracerBindings } = {},
) {
  throwIfAborted(signal);
  const { bindings, renames } = await planOfLayers(layers, entry, resolveLayerSource);
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        format: FORMAT,
        base: await sha256File(baseArchive),
        /* Меты в update.rpf нет — она из common.rpf (`@modovik/install-engine/common-base.js`). */
        ...(baseSource ? { common: await sha256File(baseSource.archivePath) } : {}),
        entry,
        bindings,
        ...(renames.length ? { renames, vehicles: true } : {}),
      }),
    )
    .digest("hex");
  const entryKey = createHash("sha256").update(entry.toLowerCase()).digest("hex");
  const output = path.join(stateDir, "payloads", "_weapons-meta-composites", String(targetKey), entryKey, `${fingerprint}.meta`);
  try {
    const stat = await fs.lstat(output);
    if (stat.isFile() && stat.size > 16) return output;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await fs.mkdir(path.dirname(output), { recursive: true });
  const work = path.join(path.dirname(output), `.stage-${randomUUID()}`);
  await fs.mkdir(work, { recursive: true });
  try {
    const base = path.join(work, "base.meta");
    await extractBaseMeta({ extract, baseArchive, baseSource, entry, output: base, archiveTarget, edition, gameRoot });
    throwIfAborted(signal);
    /* Переименования («Трейсеры» правилом автора) видят и бортовое оружие: в игре автора его след тот же. */
    const now = readTracerBindings(await fs.readFile(base, "utf8"), null, { vehicles: renames.length > 0 });
    const { apply } = changesFor(withRenames(bindings, renames, now), now);
    const staged = path.join(work, "result.meta");
    if (apply.length) await patch({ input: base, output: staged, edition, gameRoot, bindings: apply });
    else await fs.copyFile(base, staged);
    throwIfAborted(signal);
    await fs.rename(staged, output);
    return output;
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }
}
