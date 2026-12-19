/*
 * Что подготовка игры сделала с update.rpf — строкой в журнал (04.11.2026).
 *
 * Подготовка идёт при запуске и после правок, пересборка занимает до двух минут и два гигабайта
 * записи, а в журнале её не было: канал `prepare-game` не из каналов установки. В тикете по
 * жалобе «мини-карта и прицел пропали» нечем было доказать, когда и почему архив пересобрали и
 * кто его подменил. Теперь пересборка и подмена снаружи пишут по строке `[install]`.
 *
 * Отказ проверки поверхности (`surface.verify`) здесь не повторяется: его пишет свой обработчик.
 */
import { appLog } from "./app-log.js";
import { createLogThrottle, repeatsNote } from "./log-throttle.js";

const SOURCE = "install";

const pad = (value) => String(value).padStart(2, "0");

/** Размер словами с тонкими пробелами заменёнными на обычные: журнал читают глазами и ищут по тексту. */
export const bytesText = (size) =>
  Number.isFinite(size) ? `${Math.round(size).toLocaleString("ru-RU").replace(/\s/g, " ")} байт` : "размер неизвестен";

/** `дд.мм чч:мм:сс` по местному времени — так время подписано и в Discord. */
export function stampText(ms) {
  if (!Number.isFinite(ms)) return "время неизвестно";
  const date = new Date(ms);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

const fileText = (identity) =>
  identity && Number.isFinite(identity.size)
    ? `${bytesText(identity.size)} от ${stampText(identity.mtimeMs)}`
    : "неизвестный файл";

const secondsText = (seconds) => `${seconds.toFixed(1).replace(".", ",")} с`;

/** Мёртвого места в основе больше этого — отдельная строка уровня warn (след чужой сборки, 23.11.2026). */
export const DEAD_SPACE_WARN_BYTES = 16 * 1024 * 1024;

const megabytesText = (size) => `${(size / 1048576).toFixed(1).replace(".", ",")} МБ`;

/* Счёт записей сборки (`compose` в ответе подготовки, поля движка `compose-rpf`): «записей N → M, мёртвого места K МБ». Нет числа — нет и куска. */
function countText(compose) {
  if (!compose || !Number.isFinite(compose.entriesBefore) || !Number.isFinite(compose.entriesAfter)) return "";
  const dead = Number.isFinite(compose.deadBytesBefore) ? `, мёртвого места ${megabytesText(compose.deadBytesBefore)}` : "";
  return `; записей ${compose.entriesBefore} → ${compose.entriesAfter}${dead}`;
}

/* Причина пересборки: что именно заставило подготовку переписать архив. */
function reasonOf(result) {
  if (result.freshBaseline) return "первая подготовка игры";
  if (result.swap?.outside) return "архив подменён снаружи";
  if (result.rebased) return "правка мастерской вошла в основу";
  return "метка слоя или реестры Astral";
}

/* Что решено с модами при подмене: снятые проверкой файлов, игра штатная или слои легли обратно. */
function modsText(result) {
  const parked = [
    ...new Set(
      (result.reconcile || [])
        .filter((event) => event?.kind === "restored-by-launcher")
        .flatMap((event) => event.modIds || []),
    ),
  ];
  if (parked.length)
    return `моды сняты проверкой файлов и ждут «Установить снова»: ${parked.join(", ")}${result.stockHold ? "; игра остаётся штатной" : ""}`;
  if (result.stockHold) return "игра остаётся штатной";
  return "моды не снимались, слои Astral легли поверх нового архива";
}

/* Признак «игра изменена другой сборкой» (`foreignBase` ответа, `install-engine/foreign-base.js`): по каким числам решено. */
function foreignBaseText(foreign) {
  const parts = [];
  if (foreign.reasons?.includes("dead-space") && Number.isFinite(foreign.deadBytes))
    parts.push(`данных вне оглавления ${megabytesText(foreign.deadBytes)}`);
  if (foreign.reasons?.includes("size") && Number.isFinite(foreign.liveBytes) && Number.isFinite(foreign.stockBytes))
    parts.push(`update.rpf ${bytesText(foreign.liveBytes)} при штатных ${bytesText(foreign.stockBytes)}`);
  return parts.join("; ") || "признак без чисел";
}

/**
 * Строки журнала по ответу подготовки.
 *
 * @param {{result: object | null, before: object | null, after: object | null, seconds: number}} input
 *   `before`/`after` — `{ size, mtimeMs }` update.rpf до подготовки и после неё.
 * @returns {Array<{level: string, source: string, message: string}>}
 */
export function prepareLogEntries({ result, before = null, after = null, seconds = 0 }) {
  if (!result || typeof result !== "object") return [];
  const entries = [];
  /* Подготовка слоя отказала (в том числе страховкой: основа менялась в ходе снятия, архив беднее основы, `lost entries`): отказ в журнал, чтобы он был виден в «Логах». Это журнал, не интерфейс. */
  if (result.status === "unavailable")
    entries.push({
      level: "warn",
      source: SOURCE,
      message: `подготовка игры: слой Astral не подготовлен (${secondsText(seconds)}) — ${result.reason ? String(result.reason).slice(0, 600) : "причина не названа"}`,
    });
  /* Чужой `update.rpf`, который помощник не открывает (`install-engine/base-open-check.js`): пересобрано и без подмены живого файла. */
  if (result.baseRebuilt)
    entries.push({ level: "warn", source: SOURCE, message: "подготовка игры: помощник RPF не открывал основу update.rpf — движок переписал её" });
  if (result.swap?.outside)
    entries.push({
      level: "warn",
      source: SOURCE,
      message: `подготовка игры: update.rpf подменён снаружи — был ${fileText(result.swap.before)}, стал ${fileText(result.swap.found)}; ${modsText(result)}`,
    });
  if (result.committed) {
    entries.push({
      level: "info",
      source: SOURCE,
      message: `подготовка игры: архив пересобран за ${secondsText(seconds)} — причина: ${reasonOf(result)}; update.rpf ${bytesText(before?.size)} → ${bytesText(after?.size)}${countText(result.compose)}`,
    });
    if (Number.isFinite(result.compose?.deadBytesBefore) && result.compose.deadBytesBefore > DEAD_SPACE_WARN_BYTES)
      entries.push({
        level: "warn",
        source: SOURCE,
        message: `подготовка игры: в архиве игры было ${megabytesText(result.compose.deadBytesBefore)} данных вне оглавления (след чужой сборки) — в новый архив они не вошли`,
      });
  }
  else if (result.ownEdits)
    entries.push({
      level: "info",
      source: SOURCE,
      message: `подготовка игры: в архиве только правки мастерской, пересборка не нужна (${secondsText(seconds)}); update.rpf ${bytesText(after?.size)}`,
    });
  /* Игроку показана одна строка («Настройки → Игра → Сбросить GTA до стандартной»); здесь — на каких числах она стоит. Игра штатной после проверки магазином признака не несёт. */
  if (result.foreignBase && result.status !== "stock")
    entries.push({
      level: "warn",
      source: SOURCE,
      message: `подготовка игры: игра изменена другой сборкой (${foreignBaseText(result.foreignBase)}) — окно советует сначала сбросить GTA до стандартной`,
    });
  return entries;
}

/** Отказ подготовки одной из частей (хост оружия, хост одежды): одна строка warn; готовая часть — ничего. */
export function prepareRefusalEntries({ label, result }) {
  if (!result || typeof result !== "object" || result.status !== "unavailable") return [];
  return [
    {
      level: "warn",
      source: SOURCE,
      message: `подготовка игры: ${label} не подготовлен — ${result.reason ? String(result.reason).slice(0, 600) : "причина не названа"}`,
    },
  ];
}

/** Пишет отказ части подготовки в журнал процесса (разбор 01.12.2026: хост оружия не встал, а в «Логах» об этом не было ни слова). */
export function logPrepareRefusal(input, log = appLog) {
  try {
    for (const entry of prepareRefusalEntries(input)) log.record(entry);
  } catch {
    /* Строка журнала — не часть подготовки. */
  }
}

/*
 * Вторая папка Rockstar не вышла, и подготовка идёт в саму игру (разбор cg-orig 04.12.2026). Откат на оригинал задуман
 * (`installer-ipc.js`: «другой диск, нет места — подготовка идёт как раньше»), но молча его делать нельзя: лаунчер Rockstar
 * вернёт свой update.rpf при следующем запуске, и по журналу должно быть видно, почему моды легли не во вторую папку.
 * `result` — ответ `ensureCopyFor` (`{ skipped, problems }`, `{ copy: { id: "" } }`) или отказ `provisionOptional` (`{ status: "unavailable", reason }`).
 */
export function rockstarCopyFallbackEntries({ game, result }) {
  if (!result || typeof result !== "object" || result.copy?.id) return [];
  const why = result.problems?.length
    ? result.problems.map((problem) => String(problem)).join("; ")
    : result.reason
      ? String(result.reason)
      : result.copy
        ? "папка собрана, но в списке игр её нет"
        : "причина не названа";
  return [
    {
      level: "warn",
      source: SOURCE,
      message: `подготовка игры: вторая папка Rockstar не вышла — ${why.slice(0, 600)}; готовлю саму игру${game?.path ? ` (${game.path})` : ""}, лаунчер Rockstar может вернуть свой update.rpf`,
    },
  ];
}

/** Пишет откат подготовки со второй папки Rockstar на саму игру. */
export function logRockstarCopyFallback(input, log = appLog) {
  try {
    for (const entry of rockstarCopyFallbackEntries(input)) log.record(entry);
  } catch {
    /* Строка журнала — не часть подготовки. */
  }
}

/*
 * Очередь подготовок (разбор cg-orig 04.12.2026): окно перезагрузили, пока шла подготовка, и новая страница начала вторую разом
 * с первой — четыре-пять минут процессора на ту же работу, а вторая писала в оригинал. Теперь подготовки идут по одной: такая же
 * (`joined`) получает ответ идущей, другая (`queued`) ждёт её конца. Строка — чтобы по журналу было видно, кто ждал.
 */
export function prepareQueueEntries({ kind, targetId, running = [] }) {
  const now = running.length ? running.join(", ") : "—";
  if (kind === "joined")
    return [{ level: "info", source: SOURCE, message: `подготовка игры: такая же уже идёт (цель ${targetId || "—"}) — жду её и беру её ответ` }];
  if (kind === "queued")
    return [{ level: "info", source: SOURCE, message: `подготовка игры: цель ${targetId || "—"} ждёт конца идущей подготовки (${now})` }];
  return [];
}

/* Окно зовёт подготовку на каждом экране (игрок 15.12: 74 строки, 59 из них за 70 с): одна и та же строка — раз в минуту, остальные числом. */
const queueThrottles = new WeakMap();

/** Пишет строку очереди подготовок. */
export function logPrepareQueue(input, log = appLog) {
  try {
    let throttle = queueThrottles.get(log);
    if (!throttle) queueThrottles.set(log, (throttle = createLogThrottle()));
    const running = Array.isArray(input?.running) ? input.running.join(",") : "";
    for (const entry of prepareQueueEntries(input)) {
      const verdict = throttle(`${input?.kind}|${input?.targetId || ""}|${running}`);
      if (verdict.write) log.record({ ...entry, message: `${entry.message}${repeatsNote(verdict.skipped)}` });
    }
  } catch {
    /* Строка журнала — не часть подготовки. */
  }
}

/** Пишет строки подготовки в журнал процесса. Журнал не вправе уронить подготовку. */
export function logPrepare(input, log = appLog) {
  try {
    for (const entry of prepareLogEntries(input)) log.record(entry);
  } catch {
    /* Строка журнала — не часть подготовки. */
  }
}
