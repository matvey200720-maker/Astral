/*
 * Загрузка облачного каталога v2 целиком — сеть, разбор, проверка, запись
 * файла и разница с тем, что уже есть (catalog-0812). Выполняется в своём
 * потоке (`cloud-catalog-worker.js`): каталог на 13 000 модов — 263 страницы
 * и 51 МБ, и на главном процессе их разбор, копии и запись держали окно
 * Electron (жалоба владельца 08.12: фризы и долгий отклик на первом запуске).
 * Тот же код идёт на главном процессе, если поток не поднялся.
 *
 * Режимы:
 *   full   — все страницы с первой; окну по пути — только новые моды
 *            кусками (`emit`), реже и реже;
 *   top-up — запомненный каталог свежий: одна страница на один мод
 *            (верх каталога). Верх тот же — каталог не скачивается вовсе.
 *            Сверху новые моды — догружаются только верхние страницы, а
 *            остальные берутся из файла (курсор страницы — id последнего
 *            мода прежней страницы, так цепочка остаётся той же).
 *            Правки и снятые моды ниже верха так не видны: раз в
 *            `FULL_REFRESH_EVERY_MS` каталог скачивается целиком.
 *
 * Ответ:
 *   { kind: "unchanged" }                      — верх тот же, файл не тронут;
 *   { kind: "delta", upserts, removed, order, count, fields, media, prints, … }
 *                                              — к каталогу главного процесса
 *                                                (его `base`: id и отпечатки);
 *   { kind: "full", tail, fields, media, prints, … }
 *                                              — каталог целиком: куски, уже
 *                                                ушедшие `emit`, и `tail`;
 *   { kind: "v1", reason }                     — сервер без v2: старый путь.
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { catalogDelta } from "@modovik/contracts/catalog-delta";
import {
  CatalogV2Error,
  CatalogV2Unavailable,
  catalogV2FromPages,
  catalogV2Limits,
  fetchCatalogV2,
  parseCatalogV2Page,
} from "@modovik/contracts/catalog-v2";
import { writeFileAtomic } from "./atomic-file.js";

const FORMAT = 1;
const MAX_REMEMBERED_BYTES = 128 * 1024 * 1024;
/* Сколько верхних страниц догружать, прежде чем считать, что дешевле скачать всё: 20 страниц — 1000 новых модов. */
const TOP_UP_MAX_PAGES = 20;

/** Отпечаток мода в ответе сервера: тот же текст — тот же мод. */
export function itemPrint(item) {
  return createHash("sha1")
    .update(JSON.stringify(item))
    .digest("base64url")
    .slice(0, 16);
}

/** Отпечатки модов каталога по страницам: столько же и в том же порядке, что `catalog.mods`. */
export function printsOfPages(pages, count) {
  const prints = [];
  for (const page of pages) {
    for (const item of page?.payload?.items || []) {
      if (prints.length >= count) return prints;
      prints.push(itemPrint(item));
    }
  }
  return prints;
}

const lower = (id) => String(id || "").toLowerCase();

/* Поля каталога, кроме модов и медиа, — маленькие, уходят всегда. */
function catalogFields(catalog) {
  const fields = {
    source: catalog.source,
    platforms: catalog.platforms,
    categories: catalog.categories,
  };
  if (catalog.truncated) fields.truncated = true;
  return fields;
}

function pageRequestInit(signal) {
  return {
    method: "GET",
    redirect: "error",
    credentials: "omit",
    headers: { Accept: "application/json" },
    signal,
  };
}

function attemptSignal(pageTimeoutMs) {
  return pageTimeoutMs > 0 ? AbortSignal.timeout(pageTimeoutMs) : undefined;
}

/* Одна страница с любым `limit` (сервер берёт 1–50): для пробы верха и для выравнивания догрузки. */
async function requestPage(
  { origin, fetchImpl, pageTimeoutMs },
  cursor,
  limit,
) {
  const base = new URL(origin).origin;
  const suffix = cursor ? `&cursor=${cursor}` : "";
  const response = await fetchImpl(
    `${base}/api/v2/public/catalog?limit=${limit}${suffix}`,
    pageRequestInit(attemptSignal(pageTimeoutMs)),
  );
  if (!response.ok) {
    await response.body?.cancel?.().catch(() => {});
    throw new CatalogV2Error(`страница каталога: ${response.status}`);
  }
  if (
    !String(response.headers.get("content-type") ?? "").includes(
      "application/json",
    )
  )
    throw new CatalogV2Error();
  const text = await response.text();
  if (text.length > catalogV2Limits.maximumPageBytes)
    throw new CatalogV2Error();
  return JSON.parse(text);
}

async function readOldPages({ file, origin, mediaOrigin }) {
  try {
    const value = JSON.parse(await fs.readFile(file, "utf8"));
    if (
      value?.format !== FORMAT ||
      value.origin !== origin ||
      value.contract !== "v2" ||
      value.mediaOrigin !== mediaOrigin
    )
      return null;
    return Array.isArray(value.pages) ? value.pages : null;
  } catch {
    return null;
  }
}

/**
 * Догрузка верха: страницы `[{ cursor, payload }]` нового каталога или `null`
 * (верх тот же — `"unchanged"`; не сошлось — нужен полный каталог: `"full"`).
 */
async function topUpPages(job, base) {
  const { mediaOrigin, dictionaries } = job;
  const knownTop = lower(base.ids[0]);
  const probe = await requestPage(job, "", 1);
  parseCatalogV2Page(probe, { mediaOrigin, dictionaries });
  const top = lower(probe.items[0]?.id);
  if (top === knownTop) return { verdict: "unchanged" };
  if (!top || !knownTop || top < knownTop)
    return { verdict: "full", why: "верх каталога ниже прежнего" };

  const oldPages = await readOldPages(job);
  if (!oldPages?.length)
    return { verdict: "full", why: "файл каталога не читается" };
  const fetched = [];
  let cursor = "";
  for (;;) {
    if (fetched.length >= TOP_UP_MAX_PAGES)
      return { verdict: "full", why: "новых модов слишком много" };
    const payload = await requestPage(job, cursor, catalogV2Limits.pageLimit);
    fetched.push({ cursor, payload });
    const items = payload.items || [];
    if (items.some((item) => lower(item.id) <= knownTop)) break;
    if (!payload.next_cursor)
      return { verdict: "pages", pages: fetched, topPages: fetched.length };
    cursor = payload.next_cursor;
  }
  const last = fetched.at(-1).payload;
  if (!last.next_cursor)
    return { verdict: "pages", pages: fetched, topPages: fetched.length };
  const lastId = lower(last.items.at(-1)?.id);
  let pageAt = -1;
  let itemAt = -1;
  for (let index = 0; index < oldPages.length && pageAt < 0; index += 1) {
    const items = oldPages[index]?.payload?.items || [];
    const at = items.findIndex((item) => lower(item.id) === lastId);
    if (at >= 0) {
      pageAt = index;
      itemAt = at;
    }
  }
  if (pageAt < 0) return { verdict: "full", why: "место догрузки не найдено" };
  const oldItems = oldPages[pageAt].payload.items;
  const rest = oldPages.slice(pageAt + 1);
  const expectedNext = rest[0]?.cursor ?? "";
  const tail = oldItems.length - 1 - itemAt;
  if (tail > 0) {
    /* Страница-выравнивание: моды до конца прежней страницы, чтобы дальше шли прежние страницы с теми же курсорами. */
    const align = await requestPage(job, last.next_cursor, tail);
    const want = oldItems.slice(itemAt + 1).map((item) => lower(item.id));
    const got = (align.items || []).map((item) => lower(item.id));
    if (
      got.length !== want.length ||
      got.some((id, index) => id !== want[index]) ||
      (align.next_cursor || "") !== expectedNext
    ) {
      return { verdict: "full", why: "ниже верха каталог поменялся" };
    }
    fetched.push({ cursor: last.next_cursor, payload: align });
  } else if (last.next_cursor !== expectedNext) {
    return { verdict: "full", why: "цепочка страниц не сошлась" };
  }
  return {
    verdict: "pages",
    pages: [...fetched, ...rest],
    topPages: fetched.length,
  };
}

async function writePages(job, { pages, account, fullAt, savedAt, stringify }) {
  if (!job.file) return;
  const head = {
    format: FORMAT,
    origin: job.origin,
    mediaOrigin: job.mediaOrigin,
    ...(account && { account }),
    contract: "v2",
    savedAt: new Date(savedAt).toISOString(),
    fullAt: new Date(fullAt).toISOString(),
  };
  const body = await stringify(head, pages);
  if (body.bytes > MAX_REMEMBERED_BYTES) {
    await fs.rm(job.file, { force: true }).catch(() => {});
    return;
  }
  await writeFileAtomic(job.file, body.chunks, {
    temporary: `${job.file}.${process.pid}.${randomUUID()}.tmp`,
  });
}

/* Разница каталога `catalog` (его отпечатки — `prints`) с основой главного процесса: id и отпечатки. */
function deltaAgainst(base, catalog, prints) {
  const before = {
    mods: base.ids.map((id, index) => ({ id, print: base.prints[index] })),
  };
  const after = {
    mods: catalog.mods.map((mod, index) => ({
      id: mod.id,
      print: prints[index],
      mod,
    })),
  };
  const delta = catalogDelta(before, after, {
    same: (old, fresh) => old.print === fresh.print,
  });
  if (!delta) return null;
  return {
    upserts: delta.upserts.map((entry) => entry.mod),
    removed: delta.removed,
    order: delta.order,
    count: delta.count,
  };
}

/**
 * Выполнить загрузку. `hooks`:
 *   fetchImpl(url, init) — запрос страницы (в потоке — через главный процесс: там вход и DPoP);
 *   emit({ mods, fields })  — новые моды по пути (только `progressive`);
 *   account()               — чья метка ляжет в файл (спрашивается после страниц);
 *   log(level, text);
 *   stringify(head, pages)  — текст файла кусками (`stringifyRemembered`);
 *   now()                   — часы.
 */
export async function runCatalogJob(input, hooks) {
  const {
    dictionaries,
    fetchImpl,
    emit = () => {},
    account = async () => "",
    log = () => {},
    stringify,
    now = () => Date.now(),
  } = hooks;
  const job = { ...input, dictionaries, fetchImpl };
  const { origin, mediaOrigin, base = null, progressive = false } = input;
  const started = now();
  let mode = input.mode === "top-up" && base?.ids?.length ? "top-up" : "full";
  let pages = null;
  let catalog = null;
  let topPages = 0;
  let sent = 0;
  let fullAt = base?.fullAt || 0;

  if (mode === "top-up") {
    try {
      const outcome = await topUpPages(job, base);
      if (outcome.verdict === "unchanged")
        return { kind: "unchanged", tookMs: now() - started };
      if (outcome.verdict === "pages") {
        pages = outcome.pages;
        topPages = outcome.topPages;
        catalog = catalogV2FromPages(pages, { mediaOrigin, dictionaries });
      } else
        log(
          "info",
          `каталог: догрузка верха не вышла (${outcome.why}) — качаю целиком`,
        );
    } catch (error) {
      log(
        "warn",
        `каталог: догрузка верха не вышла (${error?.message || error}) — качаю целиком`,
      );
      pages = null;
      catalog = null;
    }
    if (!catalog) mode = "full";
  }

  if (mode === "full") {
    pages = [];
    let interval = input.chunkEveryMs ?? 1500;
    const maxInterval = Math.max(interval, input.chunkEveryMaxMs ?? 12_000);
    let shownAt = -Infinity;
    try {
      catalog = await fetchCatalogV2({
        origin,
        mediaOrigin,
        dictionaries,
        fetchImpl,
        pageTimeoutMs: input.pageTimeoutMs,
        pageRetries: input.pageRetries,
        ...(input.retryDelays && { retryDelays: input.retryDelays }),
        ...(hooks.pause && { pause: hooks.pause }),
        isRetryable: (error) =>
          error?.kind !== "unreachable" && error?.kind !== "rejected",
        onRetry: ({ page, attempt, error }) =>
          log(
            "warn",
            `каталог: страница ${page} не пришла (${error?.name === "TimeoutError" ? "потолок" : error?.message || error}) — повтор ${attempt}`,
          ),
        onPage: ({ cursor, payload, done, snapshot }) => {
          pages.push({ cursor, payload });
          if (!progressive || done) return;
          const at = now();
          if (at - shownAt < interval) return;
          const partial = snapshot();
          if (partial.mods.length <= sent) return;
          /* Реже и реже: каждая порция — перерисовка главной в окне. */
          if (shownAt !== -Infinity)
            interval = Math.min(interval * 2, maxInterval);
          shownAt = at;
          emit({
            mods: partial.mods.slice(sent),
            fields: catalogFields(partial),
          });
          sent = partial.mods.length;
        },
      });
    } catch (error) {
      if (
        error instanceof CatalogV2Unavailable ||
        error instanceof CatalogV2Error
      )
        return { kind: "v1", reason: error.message };
      throw error;
    }
    fullAt = now();
  }

  const prints = printsOfPages(pages, catalog.mods.length);
  const savedAt = now();
  const label = String((await account()) || "");
  try {
    await writePages(job, {
      pages,
      account: label,
      fullAt,
      savedAt,
      stringify,
    });
  } catch (error) {
    console.warn(`Astral: каталог не запомнен: ${error?.message || error}`);
  }
  const common = {
    fields: catalogFields(catalog),
    media: (catalog.media || []).join("\n"),
    prints,
    account: label,
    fullAt,
    savedAt,
    pages: pages.length,
    topPages,
    mode,
    tookMs: now() - started,
  };
  /* Полный каталог при основе — тоже разницей: главный процесс и окно получают только изменившееся. */
  const delta =
    base?.ids && base.prints?.length === base.ids.length && sent === 0
      ? deltaAgainst(base, catalog, prints)
      : null;
  if (delta) return { kind: "delta", ...delta, ...common };
  return {
    kind: "full",
    tail: catalog.mods.slice(sent),
    count: catalog.mods.length,
    ...common,
  };
}
