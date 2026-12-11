/*
 * Копия update.rpf «до Astral» (`pristine`) со вобранным сдвигом громкости (находка 04.12.2026).
 *
 * `pristine` — цель «Вернуть GTA V без модов» (`pristine-baseline.js`), до 11.12.2026 и кандидат при пропавшем update.rpf (теперь там отказ), оригинал
 * «режима Rockstar» (`rockstar-mode/originals.js`) и «до Astral» редакторов (`pre-astral-base.js`). Перебазирование при первой своей нативной правке
 * берёт в него тогдашний `original` как есть (`direct-update-rebase.js`, `adoptBaseline`), а очистка основ (`healShiftBase`) смотрит только
 * `compositionBase`. Поэтому сдвиг слоя «Окружения», вобранный основой до починки 10–11.11, оставался в `pristine` навсегда: у владельца `pristine`
 * 01.11 несёт микс 9 раз, и возврат «без модов» положил бы в игру звук окружения на −100 дБ.
 *
 * Правило то же, что у `compositionBase`: штатный вид сдвиговой записи — только из защищённой копии игры, снятой после последнего обновления
 * (`directBaseReferences`, `stock`). Расходится — запись копии возвращается штатной (новый файл в `update-rebases`, метка `shiftAudit`, прежний
 * отпечаток — `healedFrom`: так копию по-прежнему узнают в живом архиве). Лечится и без следа слоя в состоянии (решение ведущей 04.12.2026):
 * накопление до 10.11 следа не оставило, а кнопка обещает игру без модов.
 *
 * Сверить не с чем (защищённой копии нет, она старше обновления игры или не читается): без следа сдвигового слоя — копия берётся как есть, как
 * раньше («Вернуть GTA V без модов» — последний выход, его не запираем); след есть — `unhealable`, и возврат отказывает словами
 * (`ORIGINAL_SHIFTED`, `target-restore.js`).
 */
import path from "node:path";
import {
  SHIFT_AUDIT_FORMAT,
  ShiftBaseRefused,
  directBaseReferences,
  healShiftEntries,
  resolveBaseTools,
  shiftEntryNames,
  shiftLayerEntries,
} from "./direct-base-cleanup.js";
import { ASTRAL_CONTAINER_ROOT } from "./astral-paths.js";
import { traceNote } from "./install-trace.js";
import { resolveInside } from "./manifest.js";
import { noteReconcile } from "./reconcile-report.js";

/* Отказ возврата «без модов»: `installFailure.js` даёт подсказку на всех языках. */
export const ORIGINAL_SHIFTED = "ASTRAL_ORIGINAL_SHIFTED";

export function originalShifted(entries, reason) {
  const why =
    reason === "stock-unreadable"
      ? "защищённая копия игры не читается"
      : reason === "pristine-unreadable"
        ? "сама копия «до Astral» не читается"
        : "защищённой копии игры нет или она снята до последнего обновления игры";
  return Object.assign(
    new Error(
      `Копию update.rpf «до Astral» не проверить: на записи ${entries.join(", ")} стоял сдвиг громкости звука Astral, а сверить её не с чем — ${why}. Такая копия могла вернуть игре приглушённый звук. Игра не тронута. Проверьте файлы игры в Steam, Rockstar Games Launcher или Epic Games и нажмите «Вернуть GTA V без модов» ещё раз: Astral примет штатный update.rpf (${ORIGINAL_SHIFTED}).`,
    ),
    { code: ORIGINAL_SHIFTED, entries: [...entries] },
  );
}

/* Отмена и нехватка места — наружу; прочий сбой чтения — «сверить не с чем». */
const passesThrough = (error, signal) =>
  signal?.aborted ||
  error?.name === "AbortError" ||
  error?.code === "ABORT_ERR" ||
  error?.code === "ASTRAL_INSUFFICIENT_SPACE" ||
  error?.code === "ENOSPC";

/**
 * Сверяет сдвиговые записи `pristine` ресурса update.rpf со штатными из защищённой копии и лечит их на месте (`resource.pristine` меняется).
 *
 * @returns {Promise<{ status: "none" | "clean" | "healed" | "unchecked" | "unhealable", healed?: Array<{ entry: string, from: string|null, to: string|null }>, from?: string, entries?: string[], reason?: string }>}
 *   `none` — копии нет, она уже проверена или помощника нет; `clean` — совпала со штатной (метка поставлена); `healed` — заменена вылеченной;
 *   `unchecked` — сверить не с чем, следа сдвигового слоя нет: копия берётся как есть; `unhealable` — сверить не с чем, а след есть.
 */
export async function healPristineShift({
  target,
  resource,
  paths,
  targetKey,
  gameRoot = target?.gameRoot,
  baseTools = {},
  signal = null,
}) {
  const pristine = resource?.pristine;
  if (
    !pristine?.exists ||
    !pristine.path ||
    pristine.shiftAudit === SHIFT_AUDIT_FORMAT
  )
    return { status: "none" };
  if (!resolveBaseTools(baseTools)) return { status: "none" };
  const references = await directBaseReferences({
    resource,
    gameRoot,
    paths,
    targetKey,
    previous: null,
    exclude: pristine.path,
  });
  const stock = references.find((reference) => reference.stock);
  let result = null;
  let unreadable = null;
  try {
    result = await healShiftEntries({
      target,
      base: pristine,
      references,
      paths,
      targetKey,
      baseTools,
      signal,
      entries: shiftEntryNames(),
    });
  } catch (error) {
    if (passesThrough(error, signal)) throw error;
    unreadable =
      error instanceof ShiftBaseRefused
        ? "stock-unreadable"
        : "pristine-unreadable";
    console.warn(
      `[astral-engine] Копия update.rpf «до Astral» не сверена со штатной: ${error?.message || error}`,
    );
  }
  /* Файла копии нет (ни файла, ни кусков) — не наша забота: возврат и восстановление скажут о нём сами. */
  if (result?.missing) return { status: "none" };
  if (!result?.audited) {
    const trace = shiftLayerEntries(target);
    if (!trace.length) return { status: "unchecked" };
    return {
      status: "unhealable",
      entries: trace,
      reason: unreadable || "no-stock",
    };
  }
  if (!result.changed) {
    resource.pristine = { ...pristine, shiftAudit: SHIFT_AUDIT_FORMAT };
    return { status: "clean" };
  }
  const from = path.basename(stock?.path || "");
  resource.pristine = {
    ...pristine,
    path: result.path,
    sha256: result.sha256,
    verified: true,
    shiftAudit: SHIFT_AUDIT_FORMAT,
    healedFrom: pristine.healedFrom || pristine.sha256,
  };
  const entries = result.healed.map((item) => item.entry);
  noteReconcile(target, {
    kind: "pristine-healed",
    entries,
    from,
    was: pristine.sha256 || null,
    now: result.sha256,
  });
  traceNote(
    "копия «до Astral» вылечена",
    `${entries.join(", ")}: штатный вид из ${from}`,
  );
  return { status: "healed", healed: result.healed, from };
}

/* Метка папки слоя Astral (`astral-layer.js`; своим именем — без кольца импортов, как в `direct-update-rebase.js`). */
const LAYER_MARKER_ENTRY = `${ASTRAL_CONTAINER_ROOT}/astral_layer.json`;

/**
 * Astral ушёл из живого update.rpf: состояние ждёт в нём метку папки слоя, а её там нет — архив положила проверка файлов в лаунчере (или обновление).
 * Такой архив и есть игра без модов Astral: возврат «без модов» оставляет его, а не кладёт копию «до Astral», которую не сверить (`target-restore.js`).
 * Сказать нечем (метки в состоянии нет, помощника нет, архив не открылся) — `false`.
 */
export async function astralMarkerGone({
  target,
  baseTools = {},
  signal = null,
}) {
  const marker =
    target?.archives?.["update/update.rpf"]?.entries?.[
      LAYER_MARKER_ENTRY
    ]?.layers?.at(-1);
  if (marker?.modId !== "@astral-layer" || marker.action === "delete")
    return false;
  const tools = resolveBaseTools(baseTools);
  if (!tools || !target.gameRoot) return false;
  try {
    const found = await tools.entryProbe({
      archivePath: resolveInside(target.gameRoot, "update/update.rpf"),
      entries: [LAYER_MARKER_ENTRY],
      archiveTarget: "update/update.rpf",
      edition: target.edition,
      gameRoot: target.gameRoot,
      signal,
    });
    return ![...(found || [])].some(
      (entry) => String(entry).toLowerCase() === LAYER_MARKER_ENTRY,
    );
  } catch (error) {
    if (passesThrough(error, signal)) throw error;
    return false;
  }
}
