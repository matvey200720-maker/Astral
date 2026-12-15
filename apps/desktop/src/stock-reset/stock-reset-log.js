/*
 * Ход «Сбросить GTA до стандартной» — строками в журнал (разбор игрока GTA 5 RP, 14.12.2026).
 *
 * Сверка, перенос в карантин и открытая проверка магазина журнал не писали: по «Логам» человека нельзя было
 * сказать, дошёл ли он до проверки Steam, и какой был `update.rpf` до неё и после (у игрока четыре сброса подряд
 * возвращали одну и ту же чужую сборку, а был ли между ними шаг магазина, из журнала не видно). Строки идут только в
 * журнал, окно их не показывает и в словарь они не входят.
 *
 * Размер `update.rpf` — в начале сброса, после переноса и при каждой следующей сверке («Проверить снова»): так видно,
 * заменил ли магазин файл. В строках нет путей игры, имён и адресов: числа, магазин и счёт файлов.
 */
import { bytesText } from "../prepare-log.js";

export const STOCK_RESET_LOG_SOURCE = "stock-reset";

const UPDATE_ENTRY = "update/update.rpf";
const STORE_NAMES = {
  Steam: "Steam",
  Epic: "Epic Games",
  Rockstar: "Rockstar Games Launcher",
  AstralCopy: "вторая папка Astral",
};

const secondsText = (ms) =>
  `${(Math.max(0, ms) / 1000).toFixed(1).replace(".", ",")} с`;
const megabytesText = (size) =>
  `${(size / 1048576).toFixed(1).replace(".", ",")} МБ`;
const storeText = (verify) =>
  STORE_NAMES[verify?.store] || String(verify?.store || "магазин не определён");
const entry = (level, message) => ({
  level,
  source: STOCK_RESET_LOG_SOURCE,
  message: `сброс до стандартной: ${message}`,
});

/**
 * Что `update/update.rpf` сейчас: размер на диске и штатный по описи, если сверка его назвала.
 * Опись называет размер в списке `modified` (размер не сошёлся); в списке нет — размер сошёлся с описью.
 * @param {{ size?: number }|null} file `fs.stat` живого файла или `null`
 * @param {{ manifest?: { status?: string }, modified?: Array<{ path: string, expectedSize?: number }> }} [scan]
 * @returns {{ size: number|null, expected: number|null }}
 */
export function updateRpfOf(file, scan) {
  const size = Number.isFinite(file?.size) ? file.size : null;
  const listed = (scan?.modified || []).find(
    (item) => String(item?.path).toLowerCase() === UPDATE_ENTRY,
  );
  if (Number.isFinite(listed?.expectedSize))
    return { size, expected: listed.expectedSize };
  return {
    size,
    expected:
      scan?.manifest?.status === "matched" && size !== null ? size : null,
  };
}

/** `update.rpf 2 325 649 408 байт, по описи 2 014 193 664 байт` / `…, как в описи` / `update.rpf не найден`. */
export function updateText(update) {
  if (!update || update.size === null || update.size === undefined)
    return "update.rpf не найден";
  const note =
    update.expected === null || update.expected === undefined
      ? ""
      : update.expected === update.size
        ? ", как в описи"
        : `, по описи ${bytesText(update.expected)}`;
  return `update.rpf ${bytesText(update.size)}${note}`;
}

function manifestText(manifest) {
  const status = manifest?.status || "missing";
  if (status === "matched")
    return `опись сошлась${manifest.exeVersion ? ` (игра ${manifest.exeVersion})` : ""}`;
  return `опись не сошлась (${status})`;
}

/* Что с `update.rpf` с начала сброса: размер тот же или другой (вывод «магазин файл не менял» из размера не делаем). */
function sinceText(update, began) {
  if (!began || began.size === null || began.size === undefined) return "";
  if (update?.size === null || update?.size === undefined) return "";
  return began.size === update.size
    ? `; с начала сброса размер тот же (${bytesText(began.size)})`
    : `; в начале сброса было ${bytesText(began.size)}`;
}

/**
 * Сверка («Проверить игру» и «Проверить снова»).
 * @param {{ result: object, update: object, ms: number, began?: object|null, again?: boolean }} input
 *   `began` — `update.rpf` в начале сброса, если сброс уже шёл в этом запуске; `again` — это не первая сверка запуска
 */
export function scanEntries({
  result,
  update,
  ms,
  began = null,
  again = false,
}) {
  const totals = result?.totals || {};
  const verify = result?.verify;
  const needed = Boolean(
    totals.modified || totals.missing || result?.manifest?.status !== "matched",
  );
  const mode = result?.mode === "full" ? "полная" : "быстрая";
  const units = `${totals.extraUnits ?? 0} (${totals.extraFiles ?? 0} файлов)`;
  const parts = [
    `${again || began ? "сверка снова" : "сверка"} (${mode}) за ${secondsText(ms)}`,
    manifestText(result?.manifest),
    `изменено стандартных ${totals.modified ?? 0}, не хватает ${totals.missing ?? 0}, лишнего ${units}`,
    `моды Astral ${result?.astral?.mods ?? result?.footprint?.mods ?? 0}`,
    `${updateText(update)}${sinceText(update, began)}`,
    `проверка у магазина (${storeText(verify)}) ${needed ? "нужна" : "не нужна"}`,
  ];
  return [entry("info", parts.join("; "))];
}

/** Сверка не вышла (опись, поток, диск). */
export function scanFailureEntries({ error, ms }) {
  return [
    entry(
      "warn",
      `сверка не вышла за ${secondsText(ms)}: ${String(error?.message || error).slice(0, 300)}`,
    ),
  ];
}

/**
 * Перенос в карантин и проверка магазином одним ответом «Сбросить».
 * @param {{ units: number, skipped: number, moved: { moved: unknown[], failed: unknown[] }, movedFiles: number, movedBytes: number,
 *   before: object, after: object, needed: boolean, opened: boolean, verify: object, ms: number }} input
 */
export function applyEntries({
  units,
  skipped,
  moved,
  movedFiles,
  movedBytes,
  before,
  after,
  needed,
  opened,
  verify,
  remaining,
  ms,
}) {
  const failed = moved?.failed?.length || 0;
  const lines = [
    entry(
      failed ? "warn" : "info",
      `в карантин единиц ${moved?.moved?.length ?? 0} из ${units} (файлов ${movedFiles}, ${megabytesText(movedBytes)}), снято с отметки ${skipped}, не перенеслось ${failed}; ${updateText(before)}`,
    ),
  ];
  const store = storeText(verify);
  const step = needed
    ? opened
      ? `проверка открыта в ${store}`
      : `проверка в ${store} не открылась, нужна вручную`
    : "проверка не нужна";
  lines.push(
    entry(
      needed && !opened ? "warn" : "info",
      `${step}; изменённых стандартных осталось ${remaining ?? 0}; ${updateText(after)}; сброс занял ${secondsText(ms)}`,
    ),
  );
  return lines;
}

/** Окно просит открыть проверку магазина ещё раз («Открыть проверку»). */
export function verifyEntries({ action, opened, update, began = null }) {
  return [
    entry(
      opened ? "info" : "warn",
      `${opened ? "проверка открыта" : "проверка не открылась"} (${storeText(action)}); ${updateText(update)}${sinceText(update, began)}`,
    ),
  ];
}

/** Возврат убранного из карантина. */
export function restoreEntries({ total, sessions }) {
  const lost = (total?.conflicts || 0) + (total?.failed || 0);
  return [
    entry(
      lost ? "warn" : "info",
      `возврат из карантина: сеансов ${sessions}, вернулось ${total?.returned ?? 0}, конфликтов ${total?.conflicts ?? 0}, не вернулось ${total?.failed ?? 0}, осталось ${total?.remaining ?? 0}`,
    ),
  ];
}

/** Отказ до переноса: игра запущена, идёт игра без модов, моды Astral ещё стоят. */
export function refusalEntries({ reason }) {
  return [entry("warn", `перенос отказал: ${String(reason).slice(0, 200)}`)];
}
