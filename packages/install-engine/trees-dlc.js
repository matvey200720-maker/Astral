/*
 * Пакет дополнения Astral с деревьями: `astral_trees` (03.12.2026).
 *
 * Листопад правит описания архетипов деревьев (`.ytyp`). У части деревьев
 * действующее описание лежит не в основных архивах, а в паках Rockstar
 * (`patchday2ng`, `patchday27ng`, `mp*`): типы из контейнера слоя Astral паку
 * проигрывают (так было у мест мастерской). Писать правку в сам `dlc.rpf` пака
 * нельзя — движок собирает архив пака целиком (на «Для всех» это были 11
 * паков, ~15 ГБ, десятки минут и десятки ГБ записи; разбор 28.11.2026).
 * Поэтому такие описания едут в свой маленький пакет, который грузится позже
 * всех паков Rockstar и берёт имена на себя — так же перекрывают ранние паки
 * сами Rockstar (`patchday2ng` поверх `patchday1ng`, `patchday27ng` поверх
 * `patchday2ng`) и так работает пакет мест (`places-dlc.js`).
 *
 * Моделей здесь нет: все модели деревьев, и из паков тоже, несёт контейнер
 * (`tree-package-manifest-trust.js`). RAGE MP (GTA 5 RP) свои пакеты Astral не
 * подключает, поэтому на нём описания из этого пакета не действуют.
 *
 * В пакете два архива:
 *   • `astral_trees.rpf` — описания архетипов пропов (`overlay`);
 *   • `astral_trees_metadata.rpf` — описания архетипов из архивов данных
 *     карты (`…_metadata.rpf` паков), как у `patchday2ng`.
 *
 * `order` 108: выше всех паков Rockstar (до 57), «Ухудшения текстур» (105) и
 * пакета мест (107), ниже растительности (110).
 *
 * Файлов игры установка не трогает, кроме строки регистрации в dlclist.xml
 * update.rpf. Пакет включён, пока в нём есть хоть одно описание
 * (`direct-dlcs.js`). Основу архива собирает приложение
 * (`apps/desktop/src/trees-dlc-host.js`) и передаёт путём `treesDlcHost`.
 */

import fs from "node:fs/promises";
import path from "node:path";
import {
  foreignAstralTraces,
  inspectModsShadow,
  MODS_SHADOW_ARCHIVE,
  settleForeignAstralTraces,
} from "./astral-layer.js";
import { rebaseDirectUpdateIfNeeded } from "./direct-update-rebase.js";
import { resolveInside, sha256File } from "./manifest.js";
import {
  ASTRAL_UPDATE_TARGET,
  composeDirectDlcRegistry,
} from "./registry-composers.js";
import { ensureArchiveResource } from "./resource-composition.js";
import { exists, missingBaseline } from "./storage-state.js";
import { copyFileCancellable } from "./transaction.js";

export const TREES_DLC_NAME = "astral_trees";
export const TREES_DLC_TARGET = "update/x64/dlcpacks/astral_trees/dlc.rpf";
export const TREES_DLC_CAPABILITY = "direct-trees-dlc-v1";
export const TREES_DLC_ORDER = 108;
/** Описания архетипов пропов. */
export const TREES_DLC_STREAM = "astral_trees.rpf";
/** Описания архетипов из архивов данных карты. */
export const TREES_DLC_METADATA = "astral_trees_metadata.rpf";
const TREES_DLC_OWNER = "@astral-trees-host";

/**
 * Подготовка к установке деревьев в пакет: ресурсы update.rpf (в нём
 * регистрация пакета) и самого пакета.
 */
export async function prepareTreesDlc({
  parsed,
  target,
  targetKey,
  paths,
  root,
  host,
  contentXmlProvider,
  dlcListProvider,
  rpfProbe,
  signal,
  onProgress,
}) {
  if (!parsed.files.some((file) => file.target === TREES_DLC_TARGET))
    throw new Error("Пакету деревьев Astral нечего писать в свой архив.");
  /* Следы прежней установки Astral в архиве (задача 1 ТЗ 10.10.2026). */
  let traces = null;
  if (!target.directDlcRegistrations?.[TREES_DLC_NAME]) {
    const shadow = await inspectModsShadow(root, exists);
    if (shadow.shadowed)
      throw new Error(
        `Игра читает ${MODS_SHADOW_ARCHIVE}, а не свой update.rpf: рядом стоит загрузчик (${[...shadow.hooks, ...shadow.plugins].join(", ")}). Уберите копию архива из папки mods или отключите загрузчик — иначе деревья в игре не изменятся.`,
      );
    const hadUpdateResource = Boolean(target.resources?.[ASTRAL_UPDATE_TARGET]);
    await rebaseDirectUpdateIfNeeded({
      target,
      root,
      paths,
      targetKey,
      contentXmlProvider,
      dlcListProvider,
      signal,
    });
    if (!hadUpdateResource)
      traces = await foreignAstralTraces({
        target,
        root,
        paths,
        targetKey,
        contentXmlProvider,
        dlcListProvider,
        rpfProbe,
        resolveInside,
      });
  }
  await ensureArchiveResource({
    target,
    archiveTarget: ASTRAL_UPDATE_TARGET,
    root,
    paths,
    targetKey,
    signal,
    onProgress,
  });
  await settleForeignAstralTraces({
    target,
    traces,
    paths,
    targetKey,
    dlcListProvider,
    signal,
  });
  return ensureTreesDlcResource({
    target,
    targetKey,
    paths,
    root,
    host,
    signal,
  });
}

/**
 * Регистрация пакета в dlclist.xml: один раз. Возвращает архив, который
 * пересобран, или `null`, если пакет уже был записан.
 */
export async function registerTreesDlc({
  target,
  targetKey,
  paths,
  dlcListProvider,
}) {
  target.directDlcRegistrations ||= {};
  if (target.directDlcRegistrations[TREES_DLC_NAME]) return null;
  target.directDlcRegistrations[TREES_DLC_NAME] = {
    owner: TREES_DLC_OWNER,
    registeredAt: new Date().toISOString(),
  };
  await composeDirectDlcRegistry({
    target,
    targetKey,
    paths,
    dlcListProvider,
    archiveTarget: ASTRAL_UPDATE_TARGET,
  });
  return ASTRAL_UPDATE_TARGET;
}

/**
 * Состояние архива пакета: основа — копия хоста в кэше движка. Хост сменился
 * (новая версия приложения) — основа обновляется, слои деревьев остаются и
 * лягут поверх новой при следующей сборке.
 */
export async function ensureTreesDlcResource({
  target,
  targetKey,
  paths,
  root,
  host,
  signal,
}) {
  if (!host) throw new Error("Основа пакета деревьев Astral не подготовлена.");
  const hostStat = await fs.lstat(host);
  if (!hostStat.isFile() || hostStat.isSymbolicLink())
    throw new Error("Основа пакета деревьев Astral небезопасна.");
  const hostHash = await sha256File(host);
  const directory = path.join(paths.bases, targetKey, "trees-dlc");
  const compositionPath = path.join(
    directory,
    `${TREES_DLC_NAME}.${hostHash.slice(0, 16)}.base.rpf`,
  );
  await fs.mkdir(directory, { recursive: true });
  if (!(await exists(compositionPath)))
    await copyFileCancellable(host, compositionPath, signal);
  const compositionBase = {
    exists: true,
    path: compositionPath,
    sha256: hostHash,
    verified: true,
  };
  target.resources ||= {};
  target.archives ||= {};
  const existing = target.resources[TREES_DLC_TARGET];
  if (existing) {
    if (existing.compositionBase?.sha256 !== hostHash) {
      existing.base = compositionBase;
      existing.compositionBase = compositionBase;
      delete target.archives[TREES_DLC_TARGET]?.lastBuilt;
    }
    existing.persistentManaged = false; /* состояние прежних сборок держало пустую оболочку */
    target.archives[TREES_DLC_TARGET] ||= { entries: {} };
    target.archives[TREES_DLC_TARGET].entries ||= {};
    return existing;
  }
  /* Файла пакета в игре до Astral не было — откат к оригиналу его убирает.
     Если он уже лежит (прежняя установка без состояния), он и есть
     оригинал: чужое движок не удаляет. */
  const livePath = resolveInside(root, TREES_DLC_TARGET);
  let original = missingBaseline();
  if (await exists(livePath)) {
    const liveStat = await fs.lstat(livePath);
    if (!liveStat.isFile() || liveStat.isSymbolicLink())
      throw new Error("Существующий пакет деревьев Astral небезопасен.");
    const originalPath = path.join(directory, "pre-astral.original.rpf");
    await copyFileCancellable(livePath, originalPath, signal);
    original = {
      exists: true,
      path: originalPath,
      sha256: await sha256File(originalPath),
      verified: true,
    };
  }
  const resource = {
    base: compositionBase,
    compositionBase,
    original,
    clean: missingBaseline(),
    /* Не держим пустую оболочку, как прочие свои пакеты: сняли последние деревья — файл удаляется («как было», 05.12). */
    persistentManaged: false,
    layers: [],
  };
  target.resources[TREES_DLC_TARGET] = resource;
  target.archives[TREES_DLC_TARGET] = { entries: {} };
  return resource;
}
