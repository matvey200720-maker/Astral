import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { catalogV2FromPages } from "@modovik/contracts/catalog-v2";

/*
 * «Мои подарки» (ТЗ 19.11.2026): паки из забранных призов видны в каталоге только получившему. Сервер отдаёт их страницей
 * каталога v2 обычной формы (`GET /api/v1/app/advent/gifts`, ответ личный, `no-store`); окно разбирает её тем же разбором
 * и подмешивает в каталог окна с пометками `adventGift` (подпись «Подарок») и `unique` (фильтр «Уникальные» — общий, он
 * пойдёт и на другие личные моды). Общий кэш каталога облака не трогается: подарки лежат отдельно,
 * на входе и выходе человека сбрасываются, а при ошибке каталог остаётся прежним.
 *
 * Запасная копия на диске (25.11.2026): без неё после перезапуска без сети человек не видел бы в библиотеке уже поставленный
 * призовой пак. Лежит рядом с запомненным каталогом, с меткой аккаунта: читает её только он, чужая стирается, на выходе
 * стирается. В файле — только страницы ответа, как пришли; читаются они тем же разбором, что ответ сервера, и первый же
 * удачный ответ заменяет их целиком.
 */

export const GIFTS_PATH = "/api/v1/app/advent/gifts";
const PAGE_LIMIT = 50;
const MAX_PAGES = 12;
/* Паузы повторов после отказа. Окно спрашивает каталог в основном на старте, и без повтора один сетевой сбой прятал бы
   призовой пак из «Уникальных» и библиотеки до перезапуска. */
export const GIFTS_RETRY_MS = Object.freeze([5_000, 30_000, 120_000, 600_000]);
const FORMAT = 1;
/* До трёх паков за день декабря по две карточки — около 190 карточек, и у каждой `domain` до 16 КБ (предел разбора): в худшем
   случае несколько МБ. Файл больше предела — не наш. */
const MAX_REMEMBERED_BYTES = 16 * 1024 * 1024;
const NO_GIFTS = Object.freeze({
  mods: Object.freeze([]),
  categories: Object.freeze([]),
});

/** Пометка карточки подарка: подпись «Подарок» и фильтр «Уникальные». */
const adventGiftMark = (mod) => ({ ...mod, adventGift: true, unique: true });

/** Подмешать подарки в каталог: сначала подарки, потом общий список; мод, который уже есть в каталоге, не дублируется. */
export function mixGifts(cloud, gifts) {
  if (!gifts?.mods?.length) return cloud;
  const have = new Set((cloud.mods || []).map((mod) => mod.id));
  const mods = gifts.mods.filter((mod) => !have.has(mod.id));
  if (!mods.length) return cloud;
  const known = new Set(
    (cloud.categories || []).map((category) => category.id),
  );
  return {
    ...cloud,
    categories: [
      ...(cloud.categories || []),
      ...(gifts.categories || []).filter((category) => !known.has(category.id)),
    ],
    mods: [...mods, ...(cloud.mods || [])],
  };
}

const same = (a, b) =>
  a.length === b.length && a.every((mod, index) => mod.id === b[index].id);

/*
 * Файл запасной копии. `read` отдаёт разобранное только своему аккаунту того же облака; чужой, старого формата или битый
 * файл — `null`, и он стирается. Операции идут по одной: стирание на выходе не обгонит запись, начатую до него.
 */
function giftsMemory({ file, origin, mediaOrigin }) {
  let queue = Promise.resolve();
  const inTurn = (job) => {
    const run = queue.then(job);
    queue = run.catch(() => {});
    return run;
  };
  const remove = () => fs.rm(file, { force: true }).catch(() => {});
  return {
    read: (account, parse) =>
      inTurn(async () => {
        try {
          if ((await fs.stat(file)).size > MAX_REMEMBERED_BYTES)
            throw new Error("файл больше предела");
          const value = JSON.parse(await fs.readFile(file, "utf8"));
          if (
            value?.format !== FORMAT ||
            value.account !== account ||
            value.origin !== origin ||
            value.mediaOrigin !== mediaOrigin
          )
            throw new Error("файл не этого входа");
          return parse(value.pages);
        } catch (error) {
          if (error?.code !== "ENOENT") await remove();
          return null;
        }
      }),
    write: (account, pages) =>
      inTurn(async () => {
        const body = JSON.stringify({
          format: FORMAT,
          origin,
          mediaOrigin,
          account,
          pages,
        });
        if (Buffer.byteLength(body) > MAX_REMEMBERED_BYTES) return remove();
        await fs.mkdir(path.dirname(file), { recursive: true });
        /* Через временный файл: оборванная запись не оставляет половину. */
        const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
        try {
          await fs.writeFile(temporary, body);
          await fs.rename(temporary, file);
        } catch (error) {
          await fs.rm(temporary, { force: true }).catch(() => {});
          throw error;
        }
      }),
    forget: () => inTurn(remove),
  };
}

export function createAdventGifts({
  authenticatedJSON,
  mediaOrigin = "",
  dictionaries,
  onChange = null,
  log = null,
  /* Чей вход: `() => id аккаунта` (локально, без сети; пусто — никто). */
  accountOf = null,
  /* Где держать запасную копию ответа (пусто — нигде) и с какого она облака. */
  file = "",
  origin = "",
  /* Тот же механизм у «Витрины недели» (05.12.2026, `weekly-lazy.js`): своя ручка, своя пометка карточек, своё имя в журнале. */
  path: pagePath = GIFTS_PATH,
  mark = adventGiftMark,
  label = "подарки календаря",
}) {
  // стирается копия всегда, а читается и пишется только с медиа-хостом (без него подарков нет)
  const memory = file ? giftsMemory({ file, origin, mediaOrigin }) : null;
  let current = NO_GIFTS;
  // чьи подарки в памяти; `fromDisk` — они с диска, ответа сервера ещё не было
  let owner = "";
  let fromDisk = false;
  let settling = Promise.resolve();
  let flight = null;
  let failing = false;
  let timer = null;
  let retries = 0;
  // растёт на выходе и смене человека: ответ, спрошенный прежним, не принимается
  let session = 0;

  function stopRetry() {
    clearTimeout(timer);
    timer = null;
  }

  function planRetry() {
    if (retries >= GIFTS_RETRY_MS.length) return;
    timer = setTimeout(() => {
      timer = null;
      void settle().then(ask);
    }, GIFTS_RETRY_MS[retries]);
    timer?.unref?.();
    retries += 1;
  }

  async function currentAccount() {
    try {
      return String((await accountOf?.()) || "");
    } catch {
      return "";
    }
  }

  // Страницы «подарков» → моды окна. Без медиа-хоста картинки некому отдать — подарков нет (как и v2-каталога).
  function parse(pages) {
    if (!mediaOrigin) return NO_GIFTS;
    const catalog = catalogV2FromPages(pages, { mediaOrigin, dictionaries });
    return {
      mods: catalog.mods.map(mark),
      categories: catalog.categories || [],
    };
  }

  /** Заменить набор; ответ — поменялся ли список модов. */
  function replace(next) {
    const changed = !same(current.mods, next.mods);
    current = next;
    return changed;
  }

  /* Прежнее — вон: ответ, спрошенный до этого, не принимается, повторы отменяются, из каталога окна подарки уходят. */
  function drop() {
    session += 1;
    flight = null;
    failing = false;
    retries = 0;
    stopRetry();
    fromDisk = false;
    if (replace(NO_GIFTS)) onChange?.(current);
  }

  /*
   * Сверить, чьи подарки в памяти, по одной сверке за раз. Вошёл другой — прежние убираются, свои поднимаются с диска.
   * Событие окну тут не нужно: каждый каталог собирается через `mix` после сверки и уже несёт поднятое.
   */
  function settle() {
    settling = settling
      .then(async () => {
        const account = await currentAccount();
        if (account === owner) return;
        drop();
        owner = account;
        if (!account || !memory || !mediaOrigin) return;
        const asked = session;
        const stored = await memory.read(account, parse);
        if (stored && asked === session && current === NO_GIFTS) {
          replace(stored);
          fromDisk = true;
        }
      })
      .catch(() => {});
    return settling;
  }

  // Ручка листает курсором, как каталог v2: подарков обычно десяток, но страница может быть не одна.
  async function fetchPages() {
    const pages = [];
    let cursor = "";
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const query = `?limit=${PAGE_LIMIT}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
      const payload = await authenticatedJSON("GET", `${pagePath}${query}`);
      pages.push({ cursor, payload });
      cursor =
        typeof payload?.next_cursor === "string" ? payload.next_cursor : "";
      if (!cursor) break;
    }
    return pages;
  }

  function ask() {
    if (flight) return flight;
    stopRetry();
    const asked = session;
    const run = (async () => {
      try {
        const account = await currentAccount();
        const pages = await fetchPages();
        const next = parse(pages);
        const still = await currentAccount();
        // пока шёл ответ, человек вышел или вошёл другой
        if (asked !== session || still !== account) return false;
        // первый ответ после копии с диска окно получает всегда: названия и обложки могли поменяться
        const changed = replace(next) || fromDisk;
        fromDisk = false;
        failing = false;
        retries = 0;
        if (account && memory && mediaOrigin)
          void memory
            .write(account, pages)
            .catch((error) =>
              log?.(
                "warn",
                `${label}: не запомнены — ${error?.message || error}`,
              ),
            );
        if (changed) onChange?.(current);
        return changed;
      } catch (error) {
        if (asked !== session) return false;
        // Нет подарков, нет входа или сервер не отвечает: каталог остаётся прежним, а новые попытки — по паузам
        // `GIFTS_RETRY_MS` и при следующем обновлении каталога.
        // В журнал — первый отказ подряд: каталог спрашивает подарки при каждом обновлении, а до декабря ручки может не быть.
        if (!failing)
          log?.("warn", `${label}: не получилось — ${error?.message || error}`);
        failing = true;
        planRetry();
        return false;
      }
    })().finally(() => {
      if (flight === run) flight = null;
    });
    flight = run;
    return run;
  }

  /** Спросить подарки сейчас: счёт повторов начинается заново. */
  function refresh() {
    retries = 0;
    return settle().then(ask);
  }

  return {
    /** Подарки сейчас (то, что уже скачано); сети не ждёт. */
    current: () => current,
    refresh,
    settle,
    /** Вышел человек: чужих подарков не должно быть ни в каталоге, ни на диске. */
    clear() {
      owner = "";
      drop();
      return memory ? memory.forget() : Promise.resolve();
    },
    mix: (cloud) => mixGifts(cloud, current),
  };
}
