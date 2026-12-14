/*
 * Копия update.rpf «до Astral» (`pristine`) с записями самого Astral (находка стенда 04.12.2026: у владельца в копии `x64/astral/…` — ангар,
 * небо, метка слоя, — и «Вернуть GTA V без модов» оставляло их в игре).
 *
 * Как попали (`direct-update-rebase.js`). Перебазирование принимает живой update.rpf основой; не прошла очистка (`cleanOrNull` → `null`: помощника
 * нет или он упал) — основа и `original` несут записи движка, и движок помнит их в `carried`. Чужая правка снимает `pristine`
 * (`adoptBaseline(…, null)`), а следующая своя нативная правка без `pristine` брала на его место `original` как есть — с записями Astral. У
 * владельца update.rpf `deb83d29…` собрал сам движок (звено истории 01.11 12:37 UTC, карта мира), в 13:33 он принят как чужая правка
 * (`adoptedUpdate`) с неочищенной основой, а позже своя правка сделала эту основу копией «до Astral». В ней же — работы мастерской (прицел,
 * частицы, таймцикл, килл-эффекты, мини-карта), реестры с регистрациями Astral, карта мира и сдвиг микса: чужих модов в ней нет.
 *
 * Правило: записи, про которые доказуемо, что их положил Astral, в копии «до Astral» не живут (`removeAstralEntries`):
 *  • папка `x64/astral/` (её создаёт только Astral; метка слоя `astral_layer.json` — там же) и `carried` (движок сам записал их своими);
 *  • регистрации Astral в `content.xml` и `dlclist.xml` (`update:/%PLATFORM%/astral/…`, `dlcpacks:/astral_*`) — без контейнеров они роняли бы игру;
 *  • запись, где лежит ровно тот файл, что Astral клал по этому пути: слой движка (`archives`, `parked`) или работа мастерской (`*-patches`).
 * Прочее — игра человека, чужие моды в том числе: «без модов» значит «без модов Astral», их не трогаем. Запись по пути Astral, чьё содержимое в
 * кэше уже не найти (прежние версии карты), не доказана и остаётся.
 *
 * Раз на копию (метка `astralAudit`): снятое — новым файлом в `update-rebases`, прежний отпечаток — `healedFrom` (байты прежней копии в игре —
 * по-прежнему «до Astral», `preAstralHashes`), событие `pristine-astral-removed`. Снять нечем (нет помощника, копия не читается, нет штатного вида
 * доказанной записи), а записи Astral в копии известны, — `unhealable`: возврат отказывает словами (`ORIGINAL_HAS_ASTRAL`, `target-restore.js`),
 * кроме случая, когда в живом архиве метки слоя уже нет. Ничего не известно — копия берётся как есть: последний выход не запираем.
 *
 * Копии «до Astral» нет (чужая правка её сняла) — возврат берёт `original`, и он тоже бывает неочищенным. С него снимается очищенная копия и
 * становится копией «до Astral»; сам `original` — тот же объект, что `compositionBase`, — не меняется: сборка снимает `carried` сама.
 */
import fs from "node:fs/promises";
import path from "node:path";
import {
  PROTECTED_UPDATE_COPY,
  directBaseReferences,
  removeAstralEntries,
  resolveBaseTools,
} from "./direct-base-cleanup.js";
import { traceNote } from "./install-trace.js";
import { ASTRAL_AUDIT_FORMAT } from "./pristine-baseline.js";
import { noteReconcile } from "./reconcile-report.js";

/* Отказ возврата «без модов»: `installFailure.js` даёт подсказку на всех языках. */
export const ORIGINAL_HAS_ASTRAL = "ASTRAL_ORIGINAL_HAS_ASTRAL";
export { ASTRAL_AUDIT_FORMAT };

const TARGET = "update/update.rpf";
const lowerEntry = (entry) =>
  String(entry || "")
    .replaceAll("\\", "/")
    .toLowerCase();

const WHY = Object.freeze({
  "no-helper": "встроенный помощник Astral не запустился",
  "pristine-unreadable": "сама копия «до Astral» не читается",
  "stock-unreadable":
    "штатный вид этих записей есть только в защищённой копии игры, а она не читается",
  "no-stock":
    "штатный вид этих записей есть только в защищённой копии игры, а её нет или она снята до последнего обновления игры",
});

export function originalHasAstral(entries, reason) {
  const shown =
    entries.slice(0, 3).join(", ") +
    (entries.length > 3 ? ` и ещё ${entries.length - 3}` : "");
  return Object.assign(
    new Error(
      `Копию update.rpf «до Astral» не очистить: в ней лежат записи самого Astral (${shown}), а убрать их нечем — ${WHY[reason] || WHY["pristine-unreadable"]}. С такой копией «Вернуть GTA V без модов» оставило бы в игре моды Astral. Игра не тронута. Проверьте файлы игры в Steam, Rockstar Games Launcher или Epic Games и нажмите «Вернуть GTA V без модов» ещё раз: Astral примет штатный update.rpf (${ORIGINAL_HAS_ASTRAL}).`,
    ),
    { code: ORIGINAL_HAS_ASTRAL, entries: [...entries], reason },
  );
}

/* Отмена и нехватка места — наружу; прочий сбой чтения — «снять нечем». */
const passesThrough = (error, signal) =>
  signal?.aborted ||
  error?.name === "AbortError" ||
  error?.code === "ABORT_ERR" ||
  error?.code === "ASTRAL_INSUFFICIENT_SPACE" ||
  error?.code === "ENOSPC";

/*
 * Файлы, которые Astral клал в update.rpf, по путям: слои движка (стоящие и снятые проверкой файлов) и работы мастерской — их описи
 * `<кэш>/<вид>-patches/<работа>/manifest.json` (`Actions`: `TargetPath` `update:/…`, `SourcePath`, `Sha256`), как их читает история точек
 * приложения. Действия — `Replace` (замена файла игры) и `Import` (новый файл). Вложенный архив целиком (`IsWholeReplaceNestedRpf`) не
 * берётся: его не сверить и не удалить.
 */
const WORK_WRITES = new Set(["replace", "import"]);
/* Цель в update.rpf: `update:/…` у работ мастерской, `update/update:/…` у анимаций. */
const UPDATE_TARGET = /^(update\/)?update:\//i;

export async function astralFilesByEntry({ target, paths }) {
  const found = new Map();
  const add = (entry, item) => {
    const key = lowerEntry(entry);
    if (!key || (!item.sha256 && !item.file)) return;
    if (!found.has(key)) found.set(key, []);
    found.get(key).push({
      sha256: item.sha256 ? String(item.sha256).toLowerCase() : null,
      file: item.file || null,
    });
  };
  const addLayers = (entry, layers) => {
    for (const layer of Array.isArray(layers) ? layers : [])
      if (layer?.action !== "delete" && (layer?.sha256 || layer?.cachePath))
        add(entry, { sha256: layer.sha256, file: layer.cachePath });
    /* Перешитая копия фильма мини-карты (`resource-composition.js`: `builtSha256`, цифры HP и брони шрифтом с цифрами) — тоже запись Astral. */
    for (const layer of Array.isArray(layers) ? layers : [])
      if (layer?.action !== "delete" && layer?.builtSha256)
        add(entry, { sha256: layer.builtSha256 });
  };
  for (const [entry, record] of Object.entries(
    target?.archives?.[TARGET]?.entries || {},
  ))
    addLayers(entry, record?.layers);
  for (const item of Array.isArray(target?.parked) ? target.parked : [])
    for (const row of item?.entries || [])
      if (lowerEntry(row?.archive) === TARGET) addLayers(row.entry, row.layers);
  const root = paths?.root;
  const kinds = root
    ? await fs.readdir(root, { withFileTypes: true }).catch(() => [])
    : [];
  /* Работы анимаций лежат в `animations/patches/<работа>` и пишут цель `update/update:/…` (`animation-install.js`). */
  const folders = [
    ...kinds
      .filter((kind) => kind.isDirectory() && /-patches$/i.test(kind.name))
      .map((kind) => path.join(root, kind.name)),
    ...(root ? [path.join(root, "animations", "patches")] : []),
  ];
  for (const folder of folders) {
    for (const work of await fs
      .readdir(folder, { withFileTypes: true })
      .catch(() => [])) {
      if (!work.isDirectory()) continue;
      const manifest = await fs
        .readFile(path.join(folder, work.name, "manifest.json"), "utf8")
        .then((text) => JSON.parse(text.replace(/^\uFEFF/, "")))
        .catch(() => null);
      for (const action of Array.isArray(manifest?.Actions)
        ? manifest.Actions
        : []) {
        const where = String(action?.TargetPath || "").replaceAll("\\", "/");
        const inUpdate = UPDATE_TARGET.exec(where);
        /* `Import` — новый файл, которого в игре не было (погода снега таймцикла, оружейные meta прицела): тоже файл Astral по своему пути
           (стенд 04.12.2026: 15 таких записей лечение не видело). */
        if (
          !inUpdate ||
          action?.IsWholeReplaceNestedRpf ||
          !WORK_WRITES.has(String(action?.Type || "Replace").toLowerCase())
        )
          continue;
        const source = String(action?.SourcePath || "");
        add(where.slice(inUpdate[0].length), {
          sha256: action?.Sha256,
          file: source ? path.join(folder, work.name, source) : null,
        });
      }
    }
  }
  return found;
}

const isProtectedCopy = (file, paths, targetKey) =>
  path.resolve(file).toLowerCase() ===
  path.resolve(paths.bases, targetKey, PROTECTED_UPDATE_COPY).toLowerCase();

/*
 * Копия, которую вернёт «Вернуть GTA V без модов» (`originalRestoreBaseline`): `pristine`, а без него — `original` (решение ведущей 04.12.2026).
 * `original` без очистки (перебазирование, у которого не прошла очистка: живой архив с `carried`, без `withoutAstral`) — тот же объект, что
 * `compositionBase`, и сборка снимает `carried` сама. Поэтому `original` не меняется: очищенная копия становится копией «до Astral» (`pristine`),
 * и её берут возврат (план сверяет живой архив уже с ней) и режим Rockstar. Очищенный движком `original` и сама защищённая копия — без Astral по
 * построению: их не читаем.
 */
function copyToHeal(resource, paths, targetKey) {
  if (resource?.pristine?.exists)
    return { key: "pristine", copy: resource.pristine };
  const original = resource?.original;
  if (!original?.exists || !original.path || original.withoutAstral === true)
    return null;
  if (isProtectedCopy(original.path, paths, targetKey)) return null;
  return { key: "original", copy: original };
}

/**
 * Снимает записи Astral с копии «до Astral» ресурса update.rpf (`resource.pristine` меняется). Копии нет — с неочищенного `original`: тогда
 * очищенная копия становится `resource.pristine`, а `original` (и `compositionBase`) остаются как были.
 *
 * @returns {Promise<{ status: "none" | "clean" | "healed" | "unchecked" | "unhealable", source?: "pristine" | "original", removed?: string[], restored?: string[], registries?: string[], entries?: string[], reason?: string }>}
 *   `none` — копии нет или она уже проверена; `clean` — Astral в ней нет (метка поставлена); `healed` — заменена очищенной; `unchecked` — снять
 *   нечем, но и не известно ничего: копия берётся как есть; `unhealable` — снять нечем, а записи Astral в ней известны.
 */
export async function healPristineAstral({
  target,
  resource,
  paths,
  targetKey,
  gameRoot = target?.gameRoot,
  baseTools = {},
  signal = null,
}) {
  const chosen = copyToHeal(resource, paths, targetKey);
  const pristine = chosen?.copy;
  if (!pristine || pristine.astralAudit === ASTRAL_AUDIT_FORMAT)
    return { status: "none" };
  const known = [...new Set((pristine.carried || []).map(lowerEntry))].sort();
  const refused = (reason, entries = known) =>
    entries.length
      ? { status: "unhealable", source: chosen.key, entries, reason }
      : { status: "unchecked", source: chosen.key };
  if (!resolveBaseTools(baseTools)) return refused("no-helper");
  const references = await directBaseReferences({
    resource,
    gameRoot,
    paths,
    targetKey,
    previous: null,
    exclude: pristine.path,
  });
  const stock = references.find((reference) => reference.stock) || null;
  /* Копия, очищенная движком (`withoutAstral`), или сама защищённая копия игры — без работ Astral по построению: в ней ищется только папка
     слоя, а совпадение записи с файлом работы мастерской ничего не доказывает (работа могла положить и штатный файл). */
  const trusted =
    pristine.withoutAstral === true ||
    isProtectedCopy(pristine.path, paths, targetKey);
  let result;
  try {
    result = await removeAstralEntries({
      target,
      base: pristine,
      known,
      sources: trusted
        ? new Map()
        : await astralFilesByEntry({ target, paths }),
      stock,
      paths,
      targetKey,
      baseTools,
      signal,
    });
  } catch (error) {
    if (passesThrough(error, signal)) throw error;
    console.warn(
      `[astral-engine] Копия update.rpf «до Astral» не очищена от записей Astral: ${error?.message || error}`,
    );
    return refused("pristine-unreadable");
  }
  /* Файла копии нет (ни файла, ни кусков) — не наша забота: возврат и восстановление скажут о нём сами. */
  if (result.missing) return { status: "none" };
  if (result.needsStock?.length)
    return refused(
      result.stockUnreadable ? "stock-unreadable" : "no-stock",
      result.needsStock,
    );
  /* Метка и замена — новым объектом: `original` может быть тем же объектом, что `compositionBase` (`adoptBaseline`). */
  if (!result.changed) {
    if (result.audited)
      resource[chosen.key] = { ...pristine, astralAudit: ASTRAL_AUDIT_FORMAT };
    return { status: "clean", source: chosen.key };
  }
  /* Из `original` берётся только сама копия: `carried`, `workOver`, `absorbed`, `liveSha256` — сведения сборки о прежней основе, к очищенной
     копии они не относятся. */
  const { carried: _carried, ...rest } =
    chosen.key === "pristine"
      ? pristine
      : { exists: true, path: pristine.path, sha256: pristine.sha256 };
  resource.pristine = {
    ...rest,
    path: result.path,
    sha256: result.sha256,
    verified: true,
    ...(result.audited ? { astralAudit: ASTRAL_AUDIT_FORMAT } : {}),
    healedFrom: pristine.healedFrom || pristine.sha256,
  };
  const removed = result.removed || [];
  const restored = result.restored || [];
  const registries = result.registries || [];
  noteReconcile(target, {
    kind: "pristine-astral-removed",
    removed: removed.length,
    restored: restored.length,
    registries,
    entries: [...removed, ...restored].slice(0, 12),
    source: chosen.key,
    was: pristine.sha256 || null,
    now: result.sha256,
  });
  traceNote(
    chosen.key === "pristine"
      ? "копия «до Astral» очищена от Astral"
      : "копия «до Astral» снята с неочищенной основы без Astral",
    `снято ${removed.length}, к штатному виду ${restored.length}${registries.length ? `, строки Astral сняты из ${registries.join(", ")}` : ""}`,
  );
  return {
    status: "healed",
    source: chosen.key,
    removed,
    restored,
    registries,
  };
}
