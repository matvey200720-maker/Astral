/*
 * Снег на земле: установка силы белого покрова и его цвета в игру и снятие (3.12.2026, цвет — 10.12.2026).
 *
 * Что правится и почему так — `@modovik/timecycle/snow-ground.js`: числа снега в `PS_snow` девяти файлов эффектов внутри
 * `update/update2.rpf`. Сами файлы берутся из игры человека: подлинные копии лежат в состоянии приложения
 * (`snow-ground/<игра>/originals/<sha256>.fxc`), правленые собираются на его ПК.
 *
 * ОСТОРОЖНОСТИ `update2.rpf`
 *
 * — Запись только через `install-rpf-patch`: он пересобирает архив с точкой отката и не трогает прочих записей (дороги,
 *   растительность, графические паки живут в том же файле). В пакете — только эти девять замен.
 * — Установка: все девять файлов обязаны узнаться (штатный `PS_snow` или поставленный нами). Чужой мод шейдера — отказ
 *   словами, ни одной записи. Снятие чужой файл не трогает (его положил графический пак уже после нас) и возвращает только
 *   наши: иначе после такого пака ползунок было бы не снять совсем.
 * — Пишутся только те файлы, что и правда меняются.
 * — GTA V Enhanced (`GTA5_Enhanced.exe` в папке): у неё свои шейдеры DirectX 12 и нет этих файлов — отказ словами до чтения.
 * — DirectX 10, 10.1 и 11 у Legacy берут одни и те же наборы (своего набора у DX11 нет): правим все три набора, модель
 *   шейдера та же, поэтому правленый создаётся на тех же уровнях, что штатный.
 * — `mods/update/update2.rpf` в папке игры перекрывает файл, который мы пишем: правка не была бы видна, отказ установки
 *   (снятие не запрещается).
 * — Игру обновили или вернули проверкой файлов — в игре снова штатные файлы, и основой становятся они.
 * — Точка отката: каждая запись идёт с ней. Пока архив после нашей записи никто не менял, смена силы и снятие сначала
 *   возвращают его из точки (`restore-rpf-point` сам сверяет, что архив — тот, что оставили мы), и снятие возвращает файл бит
 *   в бит. Не вышло (после нас писали дороги или растительность) — поверх, подлинными байтами.
 * — Уборка точек (`snow-ground-points.js`): после записи остаётся одна точка этой игры, после снятия — ни одной; точку,
 *   которой архив уже не соответствует, добирает фоновая уборка кэша.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import {
  SNOW_SHADER_CHECK_MESSAGE,
  SNOW_SHADER_ENTRIES,
  SNOW_SHADER_UNKNOWN_MESSAGE,
  SnowShaderError,
  buildSnowShaderFile,
  isStockSnowShader,
  snowGroundColour,
  verifySnowShaderFile,
} from "@modovik/timecycle/snow-ground.js";
import { skyPatchManifest } from "@modovik/timecycle/compile-look.js";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";
import { callNativeEngine } from "./native-engine.js";
import { nativeRestorePointsRoot } from "./native-restore-chain.js";
import {
  SNOW_GROUND_ARCHIVE,
  SNOW_GROUND_PATCH_FAMILY,
  keepOnlySnowGroundPoint,
  readSnowGroundState,
  snowGroundArchivePath,
  snowGroundDirectory,
  writeSnowGroundState,
} from "./snow-ground-points.js";

export { SNOW_GROUND_ARCHIVE };
export const SNOW_GROUND_TARGET_PREFIX = "update/update2:/";
const MAX_SHADER_BYTES = 8 * 1024 * 1024;

/* Отказы словами без переменных частей: окно переводит их по словарю. */
export const SNOW_GROUND_MODS_MESSAGE =
  "В папке mods игры лежит свой update2.rpf: игра читает его, и правка снега не будет видна. Уберите его из mods и повторите.";
export const SNOW_GROUND_MISSING_MESSAGE =
  "В update2.rpf нет файлов снега: эту версию игры Astral не знает.";
export const SNOW_GROUND_MISMATCH_MESSAGE =
  "Файлы снега в update2.rpf после записи не те, что собраны. Проверьте файлы игры.";
export const SNOW_GROUND_ENHANCED_MESSAGE =
  "В GTA V Enhanced снег рисуют другие шейдеры (DirectX 12): снег на земле Astral меняет только в GTA V Legacy.";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const refusal = (code, message) => Object.assign(new Error(message), { code });

const defaultTools = () => ({
  native: callNativeEngine,
  archiveSupport: provisionArchiveSupport,
  pointsRoot: nativeRestorePointsRoot,
});

function requireGameRoot(input) {
  const selected = String(input?.gameRoot || "").trim();
  if (!selected || !path.isAbsolute(selected))
    throw new Error("Выберите папку GTA V Legacy.");
  return path.resolve(selected);
}

/** Что просят: проценты 0..99 или `null` — «как в игре» (100 % — то же самое). */
export function snowGroundTarget(share) {
  if (share === null || share === undefined || share === "") return null;
  const value = Math.round(Math.min(1, Math.max(0, Number(share))) * 100);
  return Number.isFinite(value) && value < 100 ? value : null;
}

/** Что просят целиком: `{ percent, colour }` или `null` — как в игре (100 % и белый). */
export function snowGroundWanted(input) {
  const percent = snowGroundTarget(input?.share);
  const colour = snowGroundColour(input?.colour);
  if (percent === null && colour === null) return null;
  return { percent: percent ?? 100, colour };
}

const isEnhancedGame = (gameRoot) =>
  fs.stat(path.join(gameRoot, "GTA5_Enhanced.exe")).then(
    (stat) => stat.isFile(),
    () => false,
  );

const originalFile = (directory, hash) =>
  path.join(directory, "originals", `${hash}.fxc`);

/** Девять файлов эффектов из живого `update2.rpf`; нет хоть одного — отказ. */
async function readLive({ gameRoot, keys, context, native, work }) {
  const output = path.join(work, randomUUID());
  const result = await native(
    "extract-archive-entries",
    {
      input: snowGroundArchivePath(gameRoot),
      outputDirectory: output,
      entries: [...SNOW_SHADER_ENTRIES],
      gameRoot,
      keys,
    },
    context,
  );
  const written = new Map(
    (result?.files || []).map((file) => [
      String(file.entry).replace(/\\/g, "/").toLowerCase(),
      file.file,
    ]),
  );
  const live = new Map();
  for (const entry of SNOW_SHADER_ENTRIES) {
    const name = written.get(entry.toLowerCase());
    if (!name)
      throw Object.assign(
        refusal("SNOW_GROUND_MISSING", SNOW_GROUND_MISSING_MESSAGE),
        { detail: entry },
      );
    const file = path.join(output, name);
    if ((await fs.stat(file)).size > MAX_SHADER_BYTES)
      throw Object.assign(
        refusal("SNOW_GROUND_MISSING", SNOW_GROUND_MISSING_MESSAGE),
        { detail: `${entry}: слишком велик` },
      );
    live.set(entry, await fs.readFile(file));
  }
  return live;
}

/*
 * Подлинный файл каждой записи. Поставленное нами — из копии; штатное — само по себе (в том числе после обновления игры);
 * всё прочее — чужое: при установке отказ, при снятии (`keepForeign`) запись пропускается — в ней уже нет нашего файла.
 */
async function originalsOf(
  live,
  state,
  directory,
  { keepForeign = false } = {},
) {
  const originals = new Map();
  let ours = 0;
  for (const [entry, bytes] of live) {
    const known = state?.files?.[entry];
    if (known && known.currentSha256 === sha256(bytes)) {
      const copy = await fs
        .readFile(originalFile(directory, known.originalSha256))
        .catch(() => null);
      if (copy && sha256(copy) === known.originalSha256) {
        originals.set(entry, copy);
        ours += 1;
        continue;
      }
    }
    if (!isStockSnowShader(bytes)) {
      if (keepForeign) continue;
      throw new SnowShaderError(
        SNOW_SHADER_UNKNOWN_MESSAGE,
        "SNOW_SHADER_UNKNOWN",
        entry,
      );
    }
    originals.set(entry, bytes);
  }
  return { originals, ours };
}

async function writePatch(stateDir, files) {
  const patch = path.join(
    path.resolve(stateDir || os.tmpdir()),
    SNOW_GROUND_PATCH_FAMILY,
    randomUUID(),
  );
  const payload = path.join(patch, "payload");
  await fs.mkdir(payload, { recursive: true });
  const actions = [];
  let index = 0;
  for (const [entry, bytes] of files) {
    index += 1;
    const file = `${String(index).padStart(3, "0")}.fxc`;
    await fs.writeFile(path.join(payload, file), bytes, { flag: "wx" });
    actions.push({
      target: `${SNOW_GROUND_TARGET_PREFIX}${entry}`,
      action: "Replace",
      file,
      size: bytes.length,
      sha256: sha256(bytes),
    });
  }
  await fs.writeFile(
    path.join(patch, "manifest.json"),
    `${JSON.stringify(skyPatchManifest({ name: "Astral — снег на земле", files: actions }), null, 2)}\n`,
    { flag: "wx" },
  );
  return patch;
}

/* Перед записью: то, что лежит в пакете на диске, ещё раз сверяется с подлинным — модель, сумма, только числа снега. */
async function verifyPatch(patch, originals, percent, colour) {
  const manifest = JSON.parse(
    await fs.readFile(path.join(patch, "manifest.json"), "utf8"),
  );
  for (const action of manifest.Actions) {
    const entry = String(action.TargetPath).slice(
      SNOW_GROUND_TARGET_PREFIX.length,
    );
    const original = originals.get(entry);
    const built = await fs.readFile(path.join(patch, action.SourcePath));
    if (!original || sha256(built) !== action.Sha256)
      throw new SnowShaderError(
        SNOW_SHADER_CHECK_MESSAGE,
        "SNOW_SHADER_CHECK",
        entry,
      );
    verifySnowShaderFile(original, built, percent, colour);
  }
}

async function write({
  patch,
  gameRoot,
  stateDir,
  context,
  native,
  archiveSupport,
}) {
  const support = await archiveSupport({ stateDir });
  return native(
    "install-rpf-patch",
    {
      patch,
      gameRoot,
      archiveFix: path.join(support.directory, "ArchiveFix.exe"),
      keys: support.directory,
    },
    context,
  );
}

const sameFiles = (left, right) =>
  [...right].every(([entry, bytes]) => left.get(entry)?.equals(bytes));

/* Вернуть архив из нашей точки отката. Движок сам отказывает, если архив после нас меняли; тогда `false`. */
async function rewind({ state, native, context }) {
  if (!state?.restorePointId) return false;
  try {
    await native(
      "restore-rpf-point",
      { restorePointId: state.restorePointId },
      context,
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Поставить снег на земле силой `input.share` (0..1; `null` или 1 — как в игре) и цветом `input.colour` (`#rrggbb`; `null` или
 * белый — как в игре). Сила 100 % и белый — снять своё.
 * Ответ: `{ status: "installed" | "removed" | "unchanged" | "absent", percent, colour }`.
 */
export async function setSkyGroundSnow(
  input,
  context,
  stateDir,
  { assertRuntimeSafety, ...tools } = {},
) {
  const { native, archiveSupport, pointsRoot } = {
    ...defaultTools(),
    ...tools,
  };
  const gameRoot = requireGameRoot(input);
  const wanted = snowGroundWanted(input);
  const percent = wanted ? wanted.percent : null;
  const colour = wanted?.colour ?? null;
  const directory = snowGroundDirectory(stateDir, gameRoot);
  const state = await readSnowGroundState(directory);
  /* Убирать нечего — не открываем архив ради «ничего». */
  if (percent === null && !state)
    return { status: "absent", percent: null, colour: null };
  if (percent !== null && (await isEnhancedGame(gameRoot)))
    throw refusal("SNOW_GROUND_ENHANCED", SNOW_GROUND_ENHANCED_MESSAGE);
  await assertRuntimeSafety?.(gameRoot);
  /* Копия в `mods` перекрывает наш файл: ставить бесполезно. Снять своё из игры она не мешает. */
  const shadow = await fs
    .stat(path.join(gameRoot, "mods", "update", "update2.rpf"))
    .then(
      (stat) => stat.isFile(),
      () => false,
    );
  if (shadow && percent !== null)
    throw refusal("SNOW_GROUND_MODS", SNOW_GROUND_MODS_MESSAGE);
  const keys = await archiveKeysDirectory({
    keys: input?.keys,
    stateDir,
    provision: archiveSupport,
  });
  const work = path.join(
    path.resolve(stateDir || os.tmpdir()),
    "snow-ground-work",
    randomUUID(),
  );
  await fs.mkdir(work, { recursive: true });
  const read = () => readLive({ gameRoot, keys, context, native, work });
  /* Уборка точек не отменяет уже сделанную запись: что не убралось, доберёт фоновая уборка кэша. */
  const keepPoint = (keep) =>
    keepOnlySnowGroundPoint({ root: pointsRoot(), gameRoot, keep }).catch(
      () => [],
    );
  try {
    let live = await read();
    const keepForeign = percent === null;
    let { originals, ours } = await originalsOf(live, state, directory, {
      keepForeign,
    });
    const target = () =>
      new Map(
        [...originals].map(([entry, original]) => [
          entry,
          percent === null
            ? original
            : buildSnowShaderFile(original, percent, colour),
        ]),
      );
    if (sameFiles(live, target())) {
      if (percent === null) {
        await writeSnowGroundState(directory, null);
        await keepPoint("");
        return { status: "absent", percent: null, colour: null };
      }
      await keepPoint(state?.restorePointId || "");
      return { status: "unchanged", percent, colour };
    }
    /* Архив после нас никто не менял — сначала вернуть его из точки: остаётся не больше одной нашей точки, а снятие даёт файл бит в бит. */
    if (ours === live.size && (await rewind({ state, native, context }))) {
      await writeSnowGroundState(directory, null);
      live = await read();
      if (percent === null && sameFiles(live, originals)) {
        await keepPoint("");
        return { status: "removed", percent: null, colour: null };
      }
      ({ originals } = await originalsOf(live, null, directory, {
        keepForeign,
      }));
    }
    /* Подлинные байты — на диск до записи в игру: без них снять было бы нечем. */
    await fs.mkdir(path.join(directory, "originals"), { recursive: true });
    for (const original of originals.values()) {
      const file = originalFile(directory, sha256(original));
      await fs.writeFile(file, original, { flag: "wx" }).catch((error) => {
        if (error?.code !== "EEXIST") throw error;
      });
    }
    const wanted = target();
    const files = new Map(
      [...wanted].filter(([entry, bytes]) => !live.get(entry).equals(bytes)),
    );
    const patch = await writePatch(stateDir, files);
    let installed;
    try {
      if (percent !== null)
        await verifyPatch(patch, originals, percent, colour);
      installed = await write({
        patch,
        gameRoot,
        stateDir,
        context,
        native,
        archiveSupport,
      });
    } finally {
      await fs.rm(patch, { recursive: true, force: true }).catch(() => {});
    }
    const restorePointId = installed?.id || installed?.restorePointId || "";
    const after = await read();
    if (!sameFiles(after, files))
      throw refusal("SNOW_GROUND_MISMATCH", SNOW_GROUND_MISMATCH_MESSAGE);
    if (percent === null) {
      /* Точка самого снятия вернула бы только снег: запись сверена выше, держать нечего. */
      await writeSnowGroundState(directory, null);
      await keepPoint("");
      return { status: "removed", percent: null, colour: null };
    }
    await writeSnowGroundState(directory, {
      percent,
      colour,
      restorePointId,
      files: Object.fromEntries(
        [...wanted].map(([entry, bytes]) => [
          entry,
          {
            originalSha256: sha256(originals.get(entry)),
            currentSha256: sha256(bytes),
          },
        ]),
      ),
    });
    /* Без id свою точку не узнать — тогда ничего не убираем, чтобы не снести только что созданную. */
    if (restorePointId) await keepPoint(restorePointId);
    return { status: "installed", percent, colour, restorePointId };
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

/** Что стоит по памяти приложения (без чтения архива): для редактора. */
export async function inspectSkyGroundSnow(input, stateDir) {
  const gameRoot = requireGameRoot(input);
  const state = await readSnowGroundState(
    snowGroundDirectory(stateDir, gameRoot),
  );
  return {
    installed: Boolean(state),
    percent: state?.percent ?? null,
    colour: state?.colour ?? null,
  };
}
