/*
 * Сироты носителя `update2.rpf` (журнал тестера 27.11.2026: `rpf-preflight-exists` на `x64/astral/astral_rp_vegetation_u2_b.rpf/ap1_01_b_lod.ytd` по кругу).
 *
 * Состояние цели бывает старше файлов игры: последняя запись Astral в игру в нём не числится. Тогда в живом `update2.rpf` лежат наши контейнеры, о которых
 * состояние не знает, а основа сборки носителя — копия живого файла (`ensureArchiveResource`, потерянная копия в `ensureBaseFile`, перебазирование в
 * `rebaseArchiveIfNeeded`) — уносит их с собой. У `update.rpf` такие следы снимает очистка основы (`cleanDirectUpdateBase`, `foreignContainers`), у носителя —
 * никто: они оставались в основе насовсем, и всякая установка в тот же контейнер отказывала сначала «уже лежит в живом архиве игры», потом «…в основе сборки».
 *
 * Здесь файлы под `x64/astral/` в основе носителя, которых не числит ни одна запись состояния, помечаются прежними своими (`carried`): сборка их снимает
 * (`@carried-removal`), если их не кладёт заново установленная работа, — повторное «Применить» и «Починить» чинят игру сами. Сам вложенный контейнер помощник
 * удалить не умеет (`ENGINE_DELETES_CONTAINERS`): он остаётся пустым и без регистрации, игра его не читает. Файлы вне `x64/astral/` не трогаются: это игра
 * и чужие моды, их защищает проверка перед установкой. Запись состояния, которая сама вложенный `.rpf` (`x64/astral/a.rpf/b.rpf`, `manifest.js`), числит своим
 * и всё, что лежит внутри него.
 *
 * Сверка — поиском помощника по оглавлению, без чтения файлов, один раз на основу и набор известных записей (`orphanSweep`: формат, SHA-256 основы и
 * отпечаток записей состояния под `x64/astral/`, у которых есть слой): работа снята или отложена (`dropLostLayers`, `parkLostCarrierMods`) — её записи
 * остаются без слоёв, набор стал другим, её файлы в основе теперь ничьи, и следующая сборка сверяет заново. Ответ помощника ограничен (5000 записей): упёрся в предел — обход по контейнерам, усечённый
 * контейнер — страницами по первым знакам имён; усечено и там — найденное снимается, но отметка не ставится, и сверка повторится. Поиска нет или он упал — сироты остаются, как было, отметки нет, строка в журнал; установка идёт
 * дальше (запись `x64/astral/` носителя своя по пути, `astral-paths.js`).
 */
import { createHash } from "node:crypto";
import { ASTRAL_CONTAINER_ROOT } from "./astral-paths.js";
import { UPDATE_CONTENT_CARRIER_TARGETS } from "./carrier-targets.js";
import { resolveBaseTools } from "./direct-base-cleanup.js";
import { installTraceActive, traceNote } from "./install-trace.js";
import { throwIfAborted } from "./runtime-guard.js";

export const ROOT = `${ASTRAL_CONTAINER_ROOT}/`;
/* Меняется, когда сверка начинает решать иначе при той же основе: 2 — отметка помнит набор известных записей. */
const ORPHAN_SWEEP_FORMAT = 2;
const MAX_ERROR_CHARS = 200;

export const entryKey = (entry) =>
  String(entry ?? "")
    .replaceAll("\\", "/")
    .toLowerCase();

let observer = null;

/** Приложение регистрирует наблюдателя сверки: `({ code: "CarrierSweepFailed" | "CarrierSweepTruncated", archive, error?, containers? }) => void`. `null` — снять. */
export function setCarrierSweepObserver(next) {
  if (next != null && typeof next !== "function")
    throw new TypeError("Наблюдатель сверки носителя должен быть функцией.");
  observer = next || null;
}

function tell(event) {
  if (installTraceActive())
    traceNote(
      `сверка ${event.archive}`,
      event.code === "CarrierSweepFailed"
        ? `поиск не удался: ${event.error}`
        : `ответ усечён: ${event.containers.join(", ")}`,
    );
  try {
    observer?.(event);
  } catch {
    // журнал не становится сбоем установки
  }
}

/** Носитель с контейнерами `x64/astral/*.rpf` (`update2.rpf`), а не штатный пакет и не подпакет. */
export const isRootCarrierTarget = (archiveTarget) =>
  UPDATE_CONTENT_CARRIER_TARGETS.includes(entryKey(archiveTarget));

/** Имя контейнера `x64/astral/<имя>.rpf` у записи внутри него. */
const containerOf = (entry) => entryKey(entry).slice(ROOT.length).split("/")[0];

/** Запись своя, если её числит состояние сама или её числит вложенный `.rpf`, внутри которого она лежит. */
function knownBy(known) {
  return (entry) => {
    if (known.has(entry)) return true;
    for (
      let at = entry.indexOf(".rpf/");
      at > 0;
      at = entry.indexOf(".rpf/", at + 1)
    )
      if (known.has(entry.slice(0, at + 4))) return true;
    return false;
  };
}

/** Отпечаток записей состояния под `x64/astral/`: меняется, когда работа снята, отложена или добавлена. */
const knownDigest = (known) =>
  createHash("sha256")
    .update(
      [...known]
        .filter((entry) => entry.startsWith(ROOT))
        .sort()
        .join("\n"),
    )
    .digest("hex")
    .slice(0, 16);

const isAbort = (error, signal) =>
  Boolean(signal?.aborted) || error?.name === "AbortError";

/*
 * Первый знак имени файла в контейнере и следующие (`ASTRAL_CONTENT_ENTRY_PATTERN`, `manifest.js`): по ним ответ дробится на страницы. Среди следующих —
 * `/`: файлы в подпапке контейнера (`a/x.ytd`), иначе при дроблении страницы `a` они выпали бы молча, без пометки усечения. Заглавных не нужно: поиск
 * помощника регистра не различает (`search.rs`: запрос и путь — `to_lowercase`).
 */
const FIRST_SIGNS = "abcdefghijklmnopqrstuvwxyz0123456789_";
const NEXT_SIGNS = `${FIRST_SIGNS}.+~@-/`;
const PAGE_LEVELS = 3;

/** Всё, что лежит под `prefix` (строка пути, с которой записи начинаются): ответ упёрся в предел — страницы по следующему знаку, до `PAGE_LEVELS` знаков. */
async function collectUnder(search, request, prefix, signs, levels, out) {
  const answer = await search({ ...request, query: prefix });
  out.entries.push(...(answer || []));
  if (!answer?.truncated) return;
  if (!levels) {
    out.truncated.push(prefix.slice(ROOT.length));
    return;
  }
  for (const sign of signs)
    await collectUnder(
      search,
      request,
      `${prefix}${sign}`,
      NEXT_SIGNS,
      levels - 1,
      out,
    );
}

/**
 * Файлы под `x64/astral/` основы: одним ответом, а если он упёрся в предел помощника — по контейнерам (корень без вложенных архивов,
 * затем каждый `x64/astral/<имя>.rpf/`, а усечённый контейнер — страницами по первым знакам имён). `truncated` — какие ответы усечены и после этого.
 */
export async function listOwnFiles(search, request) {
  const whole = await search({ ...request, query: ROOT });
  if (!whole?.truncated) return { entries: [...(whole || [])], truncated: [] };
  const top = await search({ ...request, query: ROOT, maxNestedDepth: 0 });
  const out = { entries: [], truncated: top?.truncated ? [ROOT] : [] };
  const containers = [];
  for (const raw of top || []) {
    const entry = entryKey(raw);
    if (!entry.startsWith(ROOT)) continue;
    if (entry.endsWith(".rpf") && !entry.slice(ROOT.length).includes("/"))
      containers.push(entry);
    else out.entries.push(entry);
  }
  for (const container of containers.sort())
    await collectUnder(
      search,
      request,
      `${container}/`,
      FIRST_SIGNS,
      PAGE_LEVELS,
      out,
    );
  return out;
}

/**
 * Помечает сирот основы носителя прежними своими (`compositionBase.carried`) и возвращает их.
 *
 * @param {object} options
 * @param {string} options.archiveTarget архив игры (`update/update2.rpf`)
 * @param {object} options.compositionBase основа сборки — меняется на месте
 * @param {object} [options.archive] записи состояния этого архива (`target.archives[archiveTarget]`)
 * @returns {Promise<string[]>} снятые записи (пусто — сверка не нужна, уже была, не удалась или нечего снимать)
 */
export async function markCarrierOrphans({
  archiveTarget,
  compositionBase,
  archive = null,
  gameRoot = null,
  edition = null,
  baseTools = {},
  signal = null,
}) {
  if (
    !isRootCarrierTarget(archiveTarget) ||
    !compositionBase?.exists ||
    !compositionBase.path
  )
    return [];
  /* Своё — запись, у которой есть слой: снятая или отложенная работа (`dropLostLayers`, `parkMods`) оставляет запись без слоёв. */
  const known = new Set(
    Object.entries(archive?.entries || {})
      .filter(([, record]) => (record?.layers || []).length)
      .map(([entry]) => entryKey(entry)),
  );
  const stamp = `${ORPHAN_SWEEP_FORMAT}:${compositionBase.sha256 || ""}:${knownDigest(known)}`;
  if (compositionBase.orphanSweep === stamp) return [];
  const tools = resolveBaseTools(baseTools);
  if (typeof tools?.entrySearch !== "function") return [];
  throwIfAborted(signal);
  let listed;
  try {
    listed = await listOwnFiles(tools.entrySearch, {
      archivePath: compositionBase.path,
      archiveTarget,
      edition,
      gameRoot,
      signal,
    });
  } catch (error) {
    if (isAbort(error, signal)) throw error;
    tell({
      code: "CarrierSweepFailed",
      archive: archiveTarget,
      error: String(error?.message || error).slice(0, MAX_ERROR_CHARS),
    });
    return [];
  }
  const own = knownBy(known);
  const carried = Array.isArray(compositionBase.carried)
    ? compositionBase.carried.map(String)
    : [];
  const seen = new Set(carried.map(entryKey));
  const orphans = [];
  for (const raw of listed.entries) {
    const entry = entryKey(raw);
    /* Сам вложенный контейнер не снять (`ENGINE_DELETES_CONTAINERS`) — только файлы в нём. */
    if (
      !entry.startsWith(ROOT) ||
      entry.endsWith(".rpf") ||
      own(entry) ||
      seen.has(entry)
    )
      continue;
    seen.add(entry);
    orphans.push(entry);
  }
  if (orphans.length) compositionBase.carried = [...carried, ...orphans.sort()];
  if (listed.truncated.length)
    tell({
      code: "CarrierSweepTruncated",
      archive: archiveTarget,
      containers: listed.truncated,
    });
  else compositionBase.orphanSweep = stamp;
  return orphans;
}

/** Контейнеры, в которых нашлись сироты, — для строки «Что Astral исправил сам» (`astral-traces-removed`). */
export const orphanContainers = (orphans) =>
  [...new Set((orphans || []).map(containerOf).filter(Boolean))].sort();
