/*
 * Облачный каталог главного процесса: запомненный и свежий (Т-27).
 *
 * Каталог на 3000 модов — 60 страниц v2 подряд, 4–14 секунд. Окно ждало
 * последнюю страницу на каждом запуске и всё это время показывало пустую
 * главную. Теперь:
 *
 *   - последний проверенный каталог лежит в userData (`cloud-catalog.json`)
 *     страницами, как они пришли из сети. На старте они собираются заново
 *     той же проверкой, что у сети (`catalogV2FromPages`), и окно получает
 *     каталог сразу, а свежий спрашивается фоном и приходит событием
 *     (`onUpdate`);
 *   - запомненного нет (первый запуск, другой облачный адрес или медиа-хост,
 *     битый файл) — окно получает событием первые страницы, пока идут
 *     остальные. Ответ на запрос остаётся полным каталогом: подготовке игры
 *     и мастерской нужен весь.
 *
 * Запрос свежего каталога один за раз: окно, подготовка игры и мастерская,
 * спросившие одновременно, ждут одних и тех же страниц.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import {
  AUDIO_ORIGINS,
  MEDIA_ORIGINS,
  normalizeAttribution,
  normalizeWork,
} from "./closed-part/part-06.js";
import { writeFileAtomic } from "./atomic-file.js";

/* Каталог v1 (сервер без v2, файл прежних версий) и загрузка без потока — по вызову, не на старте главного процесса (потолок исходников старта, `tests/main-startup-imports.test.js`). */
const catalogV1 = () => import("@modovik/contracts/catalog-v1");
const catalogV2 = () => import("@modovik/contracts/catalog-v2");
const catalogDeltas = () => import("@modovik/contracts/catalog-delta");
const catalogJob = () => import("./cloud-catalog-job.js");

export const REMEMBERED_CATALOG_FILE = "cloud-catalog.json";
/* Запасная копия «Моих подарков» — рядом с запомненным каталогом (`advent-gifts.js`). */
export const REMEMBERED_GIFTS_FILE = "cloud-gifts.json";
const FORMAT = 1;
/* Страницы весят около 3,4 КБ на мод (2818 модов — 9,4 МБ, 29.10): каталог на 25 000 модов (предел клиента, `catalogV2Limits`) — около 85 МБ. */
const MAX_REMEMBERED_BYTES = 128 * 1024 * 1024;
/* Первые страницы окно видит сразу, дальше — не чаще этого: каждая
   промежуточная выборка — это весь уже пришедший каталог через IPC и
   перерисовка главной. */
export const PARTIAL_EVERY_MS = 1500;
/* Запомненный каталог не старше этого свежим не спрашивается: каждый запуск скачивал все страницы заново (на 2800 модах — 57 запросов и 9 МБ), хотя через минуту после
   прошлого запуска в каталоге ничего нового нет. «Повторить» и вход перекачивают всегда (30.10.2026). */
export const FRESH_FOR_MS = 3 * 60_000;
/* Запомненный каталог моложе этого не перекачивается целиком: на старте спрашивается одна страница на один мод (верх каталога), и только новые моды сверху догружаются
   (`cloud-catalog-job.js`, «top-up»). Правки и снятые моды ниже верха так не видны — раз в час каталог скачивается целиком, фоном, в своём потоке; «Повторить» и вход
   перекачивают всегда (catalog-0812: 13 000 модов — 263 страницы и две минуты сети на каждом запуске). Час, а не больше: полный каталог фоном в потоке на стенде не дал
   главному процессу ни одного замирания после первой карточки и окну — одно событие с изменившимися модами, а снятый мод или новая обложка не должны ждать полдня. */
export const FULL_REFRESH_EVERY_MS = 60 * 60_000;
/* Первые страницы окно видит сразу, дальше — новыми модами всё реже: 1,5 → 3 → 6 → 12 с. */
export const PARTIAL_EVERY_MAX_MS = 12_000;
/* Одна страница каталога: потолок на запрос и тело, повторы по тому же курсору при обрыве связи и «не сейчас» сервера (`fetchCatalogV2`). Страница — до 250 КБ, на плохом
   Wi-Fi это секунды, а не минуты; зависший запрос без потолка держал всю цепочку страниц, пока не оборвётся сам. */
export const PAGE_TIMEOUT_MS = 20_000;
export const PAGE_RETRIES = 4;

/* Словари публикации для разбора каталога v2: пакет контрактов сам ни от чего не зависит. */
export const CATALOG_V2_DICTIONARIES = Object.freeze({
  mediaOrigins: MEDIA_ORIGINS,
  audioOrigins: AUDIO_ORIGINS,
  normalizeWork,
  normalizeAttribution,
});

/**
 * Разбор запомненного файла: чтение, JSON и проверка страниц той же проверкой,
 * что у сети. Чистая функция — её выполняет и поток пула (`remembered-catalog`,
 * `heavy-work-jobs.js`), и главный процесс, если пул не поднялся. На главном
 * процессе каталог на 5000 модов держал цикл событий на 0,3 с. Возвращает
 * `{ catalog, drop }`: `drop` — что сказать в журнале и стереть файл.
 * Другой облачный адрес или медиа-хост — не ошибка: файл заменит первый же
 * свежий каталог (`catalog: null`, файл цел).
 */
export async function readRememberedCatalogFile({ file, origin, mediaOrigin = "", dictionaries }) {
  let raw;
  try {
    if ((await fs.stat(file)).size > MAX_REMEMBERED_BYTES)
      throw new Error("файл больше предела");
    raw = await fs.readFile(file, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return { catalog: null, drop: null };
    return { catalog: null, drop: `Astral: запомненный каталог не прочитан: ${error.message}` };
  }
  try {
    const value = JSON.parse(raw);
    if (value?.format !== FORMAT) throw new Error("неизвестный формат");
    if (value.origin !== origin) return { catalog: null, drop: null };
    /* Чей это каталог: аккаунт, под которым его скачали (пусто — файл прежней версии). */
    const account = typeof value.account === "string" ? value.account : "";
    /* Когда скачан: от этого зависит, спрашивать ли свежий каталог на старте (`FRESH_FOR_MS`). */
    const savedAt = Date.parse(value.savedAt) || 0;
    /* Когда скачан целиком (догрузка верха его не меняет): файл прежней версии — когда сохранён. */
    const fullAt = Date.parse(value.fullAt) || savedAt;
    if (value.contract === "v2") {
      if (!mediaOrigin || value.mediaOrigin !== mediaOrigin) return { catalog: null, drop: null };
      const { catalogV2FromPages } = await catalogV2();
      const catalog = catalogV2FromPages(value.pages, { mediaOrigin, dictionaries });
      /* Отпечатки модов: по ним загрузка в потоке отдаёт только изменившиеся моды (`cloud-catalog-job.js`). */
      const { printsOfPages } = await catalogJob();
      return { catalog, account, savedAt, fullAt, contract: "v2", prints: printsOfPages(value.pages, catalog.mods.length), drop: null };
    }
    if (value.contract === "v1") return { catalog: (await catalogV1()).catalogV1FromPages(value.pages), account, savedAt, fullAt, contract: "v1", prints: null, drop: null };
    throw new Error("неизвестный контракт каталога");
  } catch (error) {
    return { catalog: null, drop: `Astral: запомненный каталог отброшен: ${error.message}` };
  }
}

/* Сколько подряд главный процесс собирает текст файла, не отдавая цикл событий: каталог на 12 000 карточек — 40 МБ, одним `JSON.stringify` это сотни миллисекунд тишины. */
export const WRITE_SLICE_MS = 6;
const yieldToLoop = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Текст запомненного файла кусками: `JSON.stringify({ ...head, pages })` байт в байт, но страницы собираются по одной, а между кусками (не дольше `WRITE_SLICE_MS`) цикл событий свободен.
 * `{ chunks, bytes }`: куски по порядку (их и пишет `writeFile`) и их общий вес в байтах.
 */
export async function stringifyRemembered(head, pages, sliceMs = WRITE_SLICE_MS) {
  if (!Array.isArray(pages)) {
    const text = JSON.stringify({ ...head, pages });
    return { chunks: [text], bytes: Buffer.byteLength(text) };
  }
  /* `"pages":0}` отрезается с хвоста: остаётся начало объекта до списка страниц. */
  const opening = JSON.stringify({ ...head, pages: 0 }).slice(0, -2);
  const chunks = [`${opening}[`];
  let bytes = Buffer.byteLength(chunks[0]);
  let sliceStart = performance.now();
  for (let at = 0; at < pages.length; at += 1) {
    const piece = `${at ? "," : ""}${JSON.stringify(pages[at]) ?? "null"}`;
    chunks.push(piece);
    bytes += Buffer.byteLength(piece);
    if (performance.now() - sliceStart >= sliceMs) {
      await yieldToLoop();
      sliceStart = performance.now();
    }
  }
  chunks.push("]}");
  return { chunks, bytes: bytes + 2 };
}

/**
 * Запомненный каталог: страницы `[{ cursor, payload }]` с адресом, откуда
 * они пришли. `read()` — каталог, заново проверенный, или `null`;
 * `write()` — заменить целиком. `offThread({ file, origin, mediaOrigin })` —
 * разбор в потоке пула (окно его не ждёт на главном процессе); сбой пула —
 * тот же разбор на главном процессе.
 */
export function rememberedCatalog({
  file,
  origin,
  mediaOrigin = "",
  dictionaries,
  now = () => Date.now(),
  offThread = null,
}) {
  const forget = () => fs.rm(file, { force: true }).catch(() => {});

  /* `{ catalog, account, savedAt }`: запомненный каталог, аккаунт, чей он (пусто — не знаем), и когда он скачан (мс; 0 — не знаем). */
  async function readWithAccount() {
    const input = { file, origin, mediaOrigin };
    let outcome;
    try {
      outcome = offThread ? await offThread(input) : await readRememberedCatalogFile({ ...input, dictionaries });
    } catch {
      outcome = await readRememberedCatalogFile({ ...input, dictionaries });
    }
    if (outcome.drop) {
      console.warn(outcome.drop);
      await forget();
    }
    return {
      catalog: outcome.catalog,
      account: outcome.account || "",
      savedAt: outcome.savedAt || 0,
      fullAt: outcome.fullAt || outcome.savedAt || 0,
      contract: outcome.contract || "",
      prints: Array.isArray(outcome.prints) ? outcome.prints : null,
    };
  }

  async function read() {
    return (await readWithAccount()).catalog;
  }

  async function write({ contract, pages, account = "" }) {
    const body = await stringifyRemembered(
      {
        format: FORMAT,
        origin,
        ...(contract === "v2" && { mediaOrigin }),
        ...(account && { account }),
        contract,
        savedAt: new Date(now()).toISOString(),
      },
      pages,
    );
    if (body.bytes > MAX_REMEMBERED_BYTES) {
      await forget();
      return false;
    }
    /* Через временный файл: оборванная запись не оставляет полкаталога. Имя
       своё у каждой записи: две записи одного процесса не должны делить файл.
       Запись и переименование терпят занятый файл (антивирус, индексатор на
       Windows): повторы и уборку временного файла делает общий помощник. */
    await writeFileAtomic(file, body.chunks, {
      temporary: `${file}.${process.pid}.${randomUUID()}.tmp`,
    });
    return true;
  }

  return { read, readWithAccount, write };
}

/**
 * `load()` — каталог для запроса окна: запомненный (свежий спрашивается
 * фоном) или, без него, свежий из сети. `onUpdate(catalog, { partial })` —
 * то, что окно должно увидеть без запроса: первые страницы, пока
 * запомненного нет (`partial: true`), и свежий каталог после того, как
 * окну уже отдали запомненный. `file` пуст — ничего не запоминается.
 */
export function createCloudCatalog({
  origin,
  mediaOrigin = "",
  dictionaries,
  fetchImpl = fetch,
  file = "",
  onUpdate = null,
  now = () => Date.now(),
  partialEveryMs = PARTIAL_EVERY_MS,
  partialEveryMaxMs = PARTIAL_EVERY_MAX_MS,
  offThread = null,
  /* Загрузка v2 в своём потоке: `(input, { onChunk, account, log })` (`cloud-catalog-thread.js`). Нет — та же загрузка на главном процессе (тесты, запасной путь). */
  runJob = null,
  /* Чей каталог скачивается: `() => id аккаунта` (локально, без сети; пусто — гость). Метка ложится в запомненный файл (`remembered`). */
  accountOf = null,
  /* Сколько запомненный каталог считается свежим; 0 — всегда спрашивать сеть. */
  freshForMs = FRESH_FOR_MS,
  /* Как часто каталог скачивается целиком, а не догрузкой верха; 0 — всегда целиком. */
  fullEveryMs = FULL_REFRESH_EVERY_MS,
  pageTimeoutMs = PAGE_TIMEOUT_MS,
  pageRetries = PAGE_RETRIES,
  retryDelays,
  pause,
  /* Журнал: `(level, message)` — что с каталогом на старте и сколько это стоило (весь каталог, повторы страниц, уход на v1). */
  log = null,
}) {
  const memory = file
    ? rememberedCatalog({ file, origin, mediaOrigin, dictionaries, now, offThread })
    : null;
  /* Последний полный проверенный каталог: запомненный или свежий. */
  let latest = null;
  /* Аккаунт, чей `latest` (пусто — не знаем: файл прежней версии или гость). */
  let latestAccount = "";
  /* Когда скачан `latest` (мс): запомненный — по файлу, свежий — по часам процесса. */
  let latestAt = 0;
  /* Когда `latest` скачан целиком, а не догрузкой верха (мс). */
  let latestFullAt = 0;
  /* Отпечатки модов `latest` по порядку (только v2): основа разницы для загрузки в потоке. */
  let latestPrints = null;
  /* `media` каталога одной строкой: та же строка — тот же список, и он не меняется. */
  let latestMedia = null;
  let memoryRead = null;
  let fresh = null;
  /* Сколько модов окно уже видело первыми страницами: повтор после обрыва
     начинает с первой страницы, и каталог в окне не должен съёживаться. */
  let shownPartially = 0;

  function adopt(catalog, { account, at, fullAt, prints }) {
    latest = catalog;
    latestAccount = account;
    latestAt = at;
    latestFullAt = fullAt;
    latestPrints = prints;
    latestMedia = null;
  }

  /* Каталог v1 и v2 без потока — как до catalog-0812: страницы на главном процессе. Остаётся для сервера без v2 и без медиа-хоста. */
  async function fetchPages({ progressive }) {
    const pages = [];
    let shownAt = -Infinity;
    const onPage = ({ cursor, payload, done, snapshot }) => {
      pages.push({ cursor, payload });
      if (!progressive || !onUpdate || done) return;
      const at = now();
      if (at - shownAt < partialEveryMs) return;
      const partial = snapshot();
      if (partial.mods.length <= shownPartially) return;
      shownAt = at;
      shownPartially = partial.mods.length;
      onUpdate(partial, { partial: true });
    };
    const { fetchCatalogV1 } = await catalogV1();
    const catalog = await fetchCatalogV1({ origin, fetchImpl, onPage });
    return { catalog, contract: "v1", pages };
  }

  async function legacyRefresh({ announce, started }) {
    const { catalog, contract, pages } = await fetchPages({ progressive: !announce });
    log?.("info", `каталог: ${catalog.mods.length} модов, ${pages.length} страниц, ${contract}, за ${((now() - started) / 1000).toFixed(1)} с`);
    const account = await currentAccount();
    adopt(catalog, { account, at: now(), fullAt: now(), prints: null });
    await memory?.write({ contract, pages, account }).catch((error) => {
      console.warn(`Astral: каталог не запомнен: ${error.message}`);
    });
    if (announce) onUpdate?.(catalog, { partial: false });
    return catalog;
  }

  /* Загрузка v2: в потоке, а если он не поднялся — здесь же. `onRestart` — перед повтором на главном процессе: его страницы идут с первой. */
  async function runV2(input, onChunk, onRestart) {
    const hooks = { onChunk, account: currentAccount, log: (level, message) => log?.(level, message) };
    if (runJob) {
      try {
        return await runJob(input, hooks);
      } catch (error) {
        if (!error?.workerFailed) throw error;
        log?.("warn", `каталог: поток не поднялся (${error.message}) — загрузка на главном процессе`);
        onRestart?.();
      }
    }
    const { runCatalogJob } = await catalogJob();
    return runCatalogJob(input, {
      dictionaries,
      fetchImpl,
      emit: onChunk,
      account: currentAccount,
      log: hooks.log,
      stringify: (head, pages) => stringifyRemembered(head, pages),
      now,
      ...(pause && { pause }),
    });
  }

  function mediaOf(text) {
    if (latest && latestMedia === null) latestMedia = (latest.media || []).join("\n");
    return latest && text === latestMedia ? latest.media : text ? text.split("\n") : [];
  }

  /* Маленькие поля каталога: те же по содержанию — те же объекты, чтобы окно не видело изменений, которых нет. */
  function fieldsOf(fields) {
    const result = {};
    for (const [key, value] of Object.entries(fields || {})) {
      const old = latest?.[key];
      result[key] = old !== undefined && JSON.stringify(old) === JSON.stringify(value) ? old : value;
    }
    return result;
  }

  async function refreshV2({ announce, forceFull, always = false, noBase = false, started }) {
    const accountNow = await currentAccount();
    const usable = !noBase && Boolean(latest && latestPrints && latestPrints.length === latest.mods.length);
    /* Возраст из будущего (часы ПК перевели назад) — не «свежий», а неизвестный: качаем целиком. */
    const fullAge = now() - latestFullAt;
    const topUp = usable && !forceFull && fullEveryMs > 0 && latestAccount === accountNow && latestFullAt > 0 && fullAge >= 0 && fullAge < fullEveryMs;
    const progressive = !announce && Boolean(onUpdate);
    let shown = [];
    const onChunk = ({ mods, fields }) => {
      if (!progressive) return;
      shown = shown.concat(mods);
      if (shown.length <= shownPartially) return;
      shownPartially = shown.length;
      onUpdate({ ...fieldsOf(fields), mods: shown }, { partial: true });
    };
    const input = {
      mode: topUp ? "top-up" : "full",
      progressive,
      origin,
      mediaOrigin,
      file,
      base: usable ? { ids: latest.mods.map((mod) => mod.id), prints: latestPrints, fullAt: latestFullAt } : null,
      pageTimeoutMs,
      pageRetries,
      ...(retryDelays && { retryDelays }),
      chunkEveryMs: partialEveryMs,
      chunkEveryMaxMs: partialEveryMaxMs,
    };
    /* Поток упал на середине: повтор шлёт страницы с первой, и уже показанные не должны прийти второй раз. */
    const result = await runV2(input, onChunk, () => {
      shown = [];
    });
    const took = `${((now() - started) / 1000).toFixed(1)} с`;
    if (result.kind === "v1") {
      log?.("warn", `каталог: v2 не вышел (${result.reason}) — спрашиваем v1`);
      return legacyRefresh({ announce, started });
    }
    if (result.kind === "unchanged") {
      latestAt = now();
      log?.("info", `каталог: ${latest.mods.length} модов, верх тот же — не качаю, за ${took}`);
      return latest;
    }
    const how = result.mode === "top-up" ? `догрузка верха: ${result.topPages} страниц` : `${result.pages} страниц`;
    const fields = fieldsOf(result.fields);
    const media = mediaOf(result.media);
    let catalog = null;
    let changed = true;
    if (result.kind === "delta") {
      const { applyCatalogDelta } = await catalogDeltas();
      const merged = applyCatalogDelta(latest, { delta: true, upserts: result.upserts, removed: result.removed, order: result.order, count: result.count });
      if (merged) {
        const sameFields = Object.keys(fields).every((key) => fields[key] === latest[key]) && Object.keys(latest).every((key) => key === "mods" || key === "media" || key in fields);
        changed = result.upserts.length > 0 || result.removed.length > 0 || media !== latest.media || !sameFields;
        catalog = changed ? { ...fields, media, mods: merged.mods } : latest;
        log?.("info", `каталог: ${result.count} модов, ${how}, v2, изменилось ${result.upserts.length}, снято ${result.removed.length}, за ${took}`);
      } else {
        log?.("warn", "каталог: разница не легла на прежний — беру целиком");
        return refreshV2({ announce, forceFull: true, always, noBase: true, started });
      }
    } else {
      catalog = { ...fields, media, mods: shown.length ? shown.concat(result.tail) : result.tail };
      log?.("info", `каталог: ${catalog.mods.length} модов, ${how}, v2, за ${took}`);
    }
    /* Предел клиента: каталог обрезан, а не отброшен (до 03.11.2026 переросший предел каталог падал целиком). */
    if (catalog.truncated) log?.("warn", `каталог: дошли до предела клиента (${catalog.mods.length} модов) — остальные страницы не спрошены`);
    adopt(catalog, { account: result.account || "", at: now(), fullAt: result.fullAt || now(), prints: result.prints });
    latestMedia = result.media;
    /* Окно получает событие, только если каталог изменился (или его перекачали по просьбе: вход, «Повторить»). */
    if (announce && (changed || always)) onUpdate?.(catalog, { partial: false });
    return catalog;
  }

  function refresh({ forceAnnounce = false } = {}) {
    if (fresh) return fresh;
    /* Окну уже отдали запомненный — свежий оно получит событием. Иначе оно
       ждёт этот запрос и видит первые страницы, пока идут остальные. */
    const announce = forceAnnounce || Boolean(latest);
    const started = now();
    fresh = (mediaOrigin ? refreshV2({ announce, forceFull: forceAnnounce, always: forceAnnounce, started }) : legacyRefresh({ announce, started })).finally(() => {
      fresh = null;
    });
    return fresh;
  }

  async function currentAccount() {
    try {
      return String((await accountOf?.()) || "");
    } catch {
      return "";
    }
  }

  /* Запомненный файл читается один раз за жизнь процесса: общий и для `load`, и для `remembered`. */
  function readMemory() {
    memoryRead ||= Promise.resolve(memory?.readWithAccount() ?? { catalog: null, account: "", savedAt: 0 }).then(
      ({ catalog, account, savedAt, fullAt, contract, prints }) => {
        if (!latest && catalog) {
          adopt(catalog, { account, at: savedAt, fullAt: fullAt || savedAt, prints: contract === "v2" ? prints : null });
        }
      },
    );
    return memoryRead;
  }

  /*
   * Запомненный каталог для аккаунта `accountId` — только с диска, сети не просит: окно видит его сразу, а открытость каталога и свежий проверяются фоном. Отдаётся лишь тому, кто его
   * скачал: каталог «только команде», и чужой файл (на компьютере вошёл другой человек) или файл прежней версии без метки сразу не показываются — они идут прежним путём (`load`).
   */
  async function remembered(accountId) {
    await readMemory();
    return accountId && latest && latestAccount === accountId ? latest : null;
  }

  /*
   * Запомненный каталог без метки аккаунта: файл прежней версии (до метки) или каталог гостя. Метка нужна, чтобы чужой каталог не показывался сразу; у файла без метки её нет, и он
   * ждёт ответа сети о доступе, как прежде, — но не дольше короткого бюджета (`catalogChecked`): после обновления Astral первый запуск ложился на тот же 8-секундный потолок, что и
   * вылечили для файлов с меткой. Каталог гостя пуст, а каталог прежней версии — того, кто на этом компьютере входил, и свежий каталог приходит событием сразу за ним.
   */
  async function rememberedUnlabelled() {
    await readMemory();
    return latest && !latestAccount ? latest : null;
  }

  async function load() {
    await readMemory();
    if (!latest) return refresh();
    /* Скачан только что — спрашивать нечего: страницы те же. */
    if (freshForMs > 0 && latestAt && now() - latestAt >= 0 && now() - latestAt < freshForMs) return latest;
    refresh().catch((error) => {
      console.warn(`Astral: каталог не обновился: ${error.message}`);
    });
    return latest;
  }

  /*
   * Перекачать каталог заново и отдать окну событием — после входа или когда
   * вход поднялся позже, чем ушли страницы (бета 14.10.2026: у админа первые
   * страницы ушли без входа, и сервер честно отдал пустой каталог гостя).
   * Идущий запрос дожидается и спрашивается ещё раз: он мог уйти без входа.
   */
  async function reload() {
    if (fresh) await fresh.catch(() => {});
    return refresh({ forceAnnounce: true });
  }

  return { load, reload, remembered, rememberedUnlabelled };
}

/*
 * Открыт ли каталог этому аккаунту (бета 14.10.2026: каталог — только команде).
 * `request()` — ответ `GET /api/v1/app/catalog/access`: `{ status, body }` или
 * `null`, если человек не входил (спрашивать не у кого). Правила — лида:
 *   200 `{ open }`    — как сказал сервер;
 *   404               — старый сервер, ворот ещё нет: открыто;
 *   сеть, 5xx, любое другое — закрыто, и запомненный каталог не показывается.
 * Ответ помнится недолго: каталог просят окно, подготовка игры и мастерская,
 * и каждому незачем стучаться на сервер.
 */
export const CATALOG_ACCESS_TTL_MS = 60_000;

export function createCatalogAccess({
  request,
  now = () => Date.now(),
  ttlMs = CATALOG_ACCESS_TTL_MS,
}) {
  let answered = null;
  let pending = null;

  /* С 14.10.2026 (вечер) закрывает сервер: каталог «только команде» он сам
     отдаёт пустым тому, кому не положено, а этот вопрос всегда отвечает
     «открыт». Поэтому сбой вопроса (сеть, 5xx, 401 до подъёма входа) больше
     не прячет каталог — раньше у админа на старте он так и выходил пустым.
     Явное `{ open: false }` по-прежнему закрывает. */
  async function ask() {
    try {
      const answer = await request();
      if (answer?.status === 200 && answer.body?.open === false) return false;
      return true;
    } catch {
      return true;
    }
  }

  return {
    async isOpen() {
      if (answered && now() - answered.at < ttlMs) return answered.open;
      pending ||= ask()
        .then((open) => {
          answered = { open, at: now() };
          return open;
        })
        .finally(() => {
          pending = null;
        });
      return pending;
    },
    /** После выхода из аккаунта прежний ответ не годится. */
    forget() {
      answered = null;
    },
  };
}

/** Облачная часть каталога, когда он закрыт: ни модов, ни разделов. */
export const CLOSED_CLOUD_CATALOG = Object.freeze({
  source: "astral-catalog-closed",
  platforms: [],
  categories: [],
  mods: [],
});
