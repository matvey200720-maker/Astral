/*
 * Переезд УЖЕ стоящих слоёв каталога в носитель (вторая фаза переполнения update.rpf, 17.12.2026; решает, кого переставлять,
 * `overflow-relocation.js`). Контейнеры мода, что стоят в `update.rpf` (`x64/astral/<имя>.rpf/…`), переезжают в `update2.rpf` или
 * полосу-подпакет ОДНОЙ транзакцией: слои тех же записей (файлы в хранилище движка, `cachePath`) получают новую цель, регистрация и
 * хозяин полосы собираются как при установке и «Установить снова» (`parked-restore.js`). Мод остаётся установленным, ничего не качается
 * и не пересобирается из каталога: байты те же, что стояли.
 *
 * Модуль грузится по вызову (`apps/desktop/src/overflow-route.js`), в граф запуска не входит. Снятие после переезда идёт обычным путём:
 * записи состояния и опись мода (`installed[].archiveEntries`) указывают на новую цель.
 */
import { CARRIERS, carrierEntryRoot } from "./carrier-targets.js";
import {
  OVERFLOW_UPDATE_TARGET,
  containerOfEntry,
} from "./overflow-placement.js";
import {
  addCarrierRegistryArchive,
  composeAstralContentRegistry,
  isAstralUpdateTarget,
  touchesCarrierRegistry,
} from "./registry-composers.js";
import {
  composeArchiveResource,
  ensureArchiveResource,
} from "./resource-composition.js";
import { rebaseDirectUpdateIfNeeded } from "./direct-update-rebase.js";
import { rebasableArchive, rebaseArchiveIfNeeded } from "./archive-rebase.js";
import { readState, serializeMutation } from "./engine-state.js";
import { checkedRecordKey, ownRecordValue } from "./state-record.js";
import {
  activeBaselinePath,
  DEFAULT_DIR,
  statePaths,
} from "./storage-state.js";
import { recoverPendingTransactions, transact } from "./transactions.js";
import { resolveInside } from "./manifest.js";
import { assertRuntimeSafe, throwIfAborted } from "./runtime-guard.js";
import { orderForCarriers } from "./carrier-order.js";
import { addSubpackHostArchives } from "./subpack-closure.js";
import { LIVE_CARRIER_TARGETS } from "./carrier-targets.js";

const normal = (value) =>
  String(value ?? "")
    .replaceAll("\\", "/")
    .toLowerCase();

/** Файлы слоёв контейнеров каталога в записях `update.rpf` (для чтения размеров в хранилище): пути `cachePath` слоёв модов, установленных сейчас. */
export function containerLayerPaths(target) {
  const installed = new Set(
    (target?.installed || []).map((item) => item?.modId),
  );
  const paths = [];
  for (const [entry, state] of Object.entries(
    target?.archives?.[OVERFLOW_UPDATE_TARGET]?.entries || {},
  )) {
    if (!containerOfEntry(entry)) continue;
    for (const layer of state?.layers || [])
      if (layer?.cachePath && installed.has(layer.modId))
        paths.push(layer.cachePath);
  }
  return paths;
}

/**
 * Что можно переставить: контейнеры слоя каталога, что стоят в `update.rpf` и у мода нет записи переигрывания (`engineReplay`: такой мод
 * ставится своим путём) и все файлы слоёв на месте (`hasFile(cachePath)`). Ответ — `[{ modId, containers: [{ name, bytes, leaves }] }]`
 * для `planRelocation`; размер контейнера — по длине слоя (`sizeOf(cachePath)`, как в хранилище).
 */
export function relocationCandidates(target, { sizeOf, hasFile } = {}) {
  const source = target?.archives?.[OVERFLOW_UPDATE_TARGET]?.entries || {};
  const byMod = new Map();
  for (const [entry, state] of Object.entries(source)) {
    const parts = containerOfEntry(entry);
    if (!parts) continue;
    for (const layer of state?.layers || []) {
      if (!layer?.modId || String(layer.modId).startsWith("@")) continue;
      const mod = byMod.get(layer.modId) || {
        modId: layer.modId,
        ok: true,
        containers: new Map(),
      };
      const container = mod.containers.get(parts.name) || {
        name: parts.name,
        bytes: 0,
        leaves: [],
      };
      const size = Number(sizeOf?.(layer.cachePath)) || 0;
      if (!layer.cachePath || (hasFile && !hasFile(layer.cachePath)))
        mod.ok = false;
      container.bytes += size;
      container.leaves.push(parts.inner.split("/").pop().toLowerCase());
      mod.containers.set(parts.name, container);
      byMod.set(layer.modId, mod);
    }
  }
  const installed = new Map(
    (target?.installed || []).map((item) => [item?.modId, item]),
  );
  return [...byMod.values()]
    .filter(
      (mod) =>
        mod.ok &&
        installed.has(mod.modId) &&
        !installed.get(mod.modId)?.engineReplay,
    )
    .map((mod) => ({
      modId: mod.modId,
      containers: [...mod.containers.values()],
    }));
}

/**
 * Состояние: слои контейнеров `moves` (`[{ modId, name, carrier }]`) переходят из записей `update.rpf` в записи носителя; опись мода
 * получает новую цель. Меняет `target` на месте. Ответ: `{ relocated: [{ modId, name, carrier, entries }], archives }` — множество целей, что
 * надо пересобрать (`update.rpf` и носители). Слоёв названного мода в названном контейнере нет — ход пропускается.
 */
export function relocateLayers(target, moves = []) {
  const archives = new Set();
  const relocated = [];
  const source = target?.archives?.[OVERFLOW_UPDATE_TARGET];
  if (!source?.entries) return { relocated, archives };
  for (const move of moves) {
    const carrier = CARRIERS.find((row) => row.id === move.carrier);
    if (!carrier)
      throw new Error(
        `Носитель ${move.carrier} не назван в таблице носителей.`,
      );
    const root = carrierEntryRoot(carrier);
    let entries = 0;
    for (const [entry, state] of Object.entries(source.entries)) {
      const parts = containerOfEntry(entry);
      if (!parts || parts.name !== move.name) continue;
      const own = (state?.layers || []).filter(
        (layer) => layer?.modId === move.modId,
      );
      if (!own.length) continue;
      state.layers = state.layers.filter(
        (layer) => layer?.modId !== move.modId,
      );
      if (!state.layers.length) delete source.entries[entry];
      const place = `${root}/${parts.name}/${parts.inner}`;
      const record = (target.archives[carrier.target] ||= { entries: {} });
      record.entries ||= {};
      const dest = (record.entries[place] ||= { layers: [] });
      dest.layers = [
        ...own,
        ...(dest.layers || []).filter((layer) => layer?.modId !== move.modId),
      ];
      delete record.lastBuilt;
      entries += 1;
    }
    if (!entries) continue;
    const item = (target.installed || []).find(
      (row) => row?.modId === move.modId,
    );
    for (const row of item?.archiveEntries || []) {
      if (normal(row?.target) !== OVERFLOW_UPDATE_TARGET) continue;
      const parts = containerOfEntry(row.entry);
      if (!parts || parts.name !== move.name) continue;
      row.target = carrier.target;
      row.entry = `${root}/${parts.name}/${parts.inner}`;
    }
    delete source.lastBuilt;
    archives.add(OVERFLOW_UPDATE_TARGET);
    archives.add(carrier.target);
    relocated.push({
      modId: move.modId,
      name: move.name,
      carrier: move.carrier,
      entries,
    });
  }
  return { relocated, archives };
}

/**
 * Переезд одной транзакцией. `moves` — `[{ modId, name, carrier }]` (ответ `planRelocation`). Остальное — как у `restoreParkedMods`: поставщики
 * `content.xml` и `dlclist.xml`, сборщик RPF, сигнал отмены, проверка безопасности, записи хода. Ответ: `{ state, relocated }`.
 */
export async function relocateMods({
  targetId = "default",
  stateDir = DEFAULT_DIR,
  moves = [],
  rpfComposer = null,
  contentXmlProvider = null,
  dlcListProvider = null,
  signal = null,
  assertRuntimeSafety = null,
  onProgress = null,
  ...materializers
}) {
  return serializeMutation(async () => {
    onProgress?.({ phase: "prepare", percent: 6, cancellable: true });
    await assertRuntimeSafe(assertRuntimeSafety, signal, "before-relocate");
    await recoverPendingTransactions({ stateDir });
    const current = await readState(stateDir);
    const next = structuredClone(current);
    const targetKey = checkedRecordKey(targetId, "Target ID");
    const target = ownRecordValue(next.targets, targetKey);
    if (!target) throw new Error("Игровой профиль не найден.");
    if (target.vanillaGuard && target.vanillaGuard.phase !== "restored")
      throw new Error(
        "Сначала завершите сеанс Vanilla Guard и восстановите профиль.",
      );
    const { relocated, archives } = relocateLayers(target, moves);
    if (!relocated.length) return { state: current, relocated: [] };
    const paths = statePaths(stateDir);
    const affected = new Set();
    for (const archiveTarget of archives) {
      if (target.resources?.[archiveTarget]) continue;
      throwIfAborted(signal);
      await ensureArchiveResource({
        target,
        archiveTarget,
        root: target.gameRoot,
        paths,
        targetKey,
        signal,
      });
    }
    for (const archiveTarget of archives) {
      throwIfAborted(signal);
      if (archiveTarget.toLowerCase() === OVERFLOW_UPDATE_TARGET)
        await rebaseDirectUpdateIfNeeded({
          target,
          root: target.gameRoot,
          paths,
          targetKey,
          contentXmlProvider,
          dlcListProvider,
          signal,
          parkRestored: false,
        });
      else if (rebasableArchive(archiveTarget))
        await rebaseArchiveIfNeeded({
          target,
          archiveTarget,
          paths,
          targetKey,
          signal,
          parkRestored: false,
        });
      if (target.archives?.[archiveTarget]) affected.add(archiveTarget);
    }
    if (touchesCarrierRegistry(target, affected))
      addCarrierRegistryArchive(target, affected);
    await addSubpackHostArchives({
      target,
      archives: affected,
      root: target.gameRoot,
      paths,
      targetKey,
      signal,
      onProgress,
    });
    onProgress?.({ phase: "compose", percent: 40, cancellable: true });
    for (const archiveTarget of affected) {
      throwIfAborted(signal);
      if (isAstralUpdateTarget(archiveTarget))
        await composeAstralContentRegistry({
          target,
          targetKey,
          paths,
          contentXmlProvider,
          archiveTarget,
          carrierWriting: new Set(
            [...affected].filter((archive) =>
              LIVE_CARRIER_TARGETS.includes(archive),
            ),
          ),
        });
      await composeArchiveResource({
        target,
        archiveTarget,
        targetKey,
        edition: target.edition,
        gameRoot: target.gameRoot,
        paths,
        rpfComposer,
        signal,
        assertRuntimeSafety,
        onProgress,
        ...materializers,
      });
    }
    const files = [...affected].map((relativePath) => {
      const resource = target.resources[relativePath];
      return {
        relativePath,
        livePath: resolveInside(target.gameRoot, relativePath),
        sourcePath:
          resource?.layers?.at(-1)?.cachePath ||
          activeBaselinePath(target, resource),
      };
    });
    onProgress?.({ phase: "ready-to-commit", percent: 90, cancellable: true });
    await assertRuntimeSafe(
      assertRuntimeSafety,
      signal,
      "before-relocate-commit",
    );
    onProgress?.({ phase: "commit", percent: 94, cancellable: false });
    const state = await transact({
      stateDir,
      current,
      next,
      targetId: targetKey,
      affected: orderForCarriers(files, "install"),
      action: "relocate-layers",
      signal,
    });
    onProgress?.({ phase: "finalizing", percent: 99, cancellable: false });
    return { state, relocated };
  });
}
