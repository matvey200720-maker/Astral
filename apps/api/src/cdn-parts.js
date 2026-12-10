/*
 * Файлы наборов FX с CDN — частями в несколько соединений (08.12, слово владельца: «ждать 16 секунд, чтобы скачалось, запустил те же трейсеры —
 * это чересчур долго»). CDN отдаёт одному соединению ~0,86 МБ/с, а нескольким — кратно больше: 16 МБ одним соединением ~19 с, четырьмя 4,9 с,
 * восемью 2,6 с, двенадцатью 2,0 с (замер с ПК владельца 08.12, диапазоны `Range`). Петля редактора — 14–21 МБ одним файлом, и вход ждал её целиком.
 *
 * Большой файл (`SPLIT_FROM` и больше) качается частями по `PART_BYTES` через общий пул соединений (`CONNECTIONS`), части ложатся в один буфер на своё
 * место, sha256 считается по мере того, как сходится начало файла (главный процесс Electron не стоит на одном хэше в 20 МБ). Две полосы:
 *   front — просьба окна: идёт первой и берёт все соединения;
 *   warm  — прогрев заранее: не больше `WARM_CONNECTIONS` соединений и только когда просьб окна нет ни в очереди, ни в работе — уступает между частями.
 * Окно попросило файл, который уже греется, — его оставшиеся части переходят в полосу окна (`promote`).
 *
 * Докачка (08.12, ведущая: «обрыв посреди — докачка частей с диска, а не с нуля»): сошедшиеся части ложатся в обрывок `<файл>.partial` на своё место,
 * их номера — в `<файл>.partial.done`; следующая попытка берёт их с диска и просит у CDN только недостающие. Размер и sha256 сверяются по всему файлу
 * после сборки частей (`storeCdnFile`): не сошлось — обрывок удаляется, следующая попытка идёт с нуля.
 *
 * CDN не понял `Range` (ответ 200) — файл берётся этим же ответом целиком. Часть не пришла — ещё одна попытка, потом отказ всего файла.
 * `ASTRAL_CDN_PARTS=0` — по-старому: каждый файл одним запросом (замер A/B из одного коммита).
 *
 * Кэш набора на диске (`<папка>/<2 знака>/<hex>`) не растёт больше одного набора: принят манифест — файлы прежних наборов и обрывки записи уходят
 * (`sweepSetCache`). Потолок — вес набора: петли ~310 МБ, сцены ~63 МБ (08.12).
 */
import { createHash, randomUUID } from "node:crypto";
import {
  appendFile,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import path from "node:path";

export const PART_BYTES = 1024 * 1024;
export const CONNECTIONS = 8;
export const WARM_CONNECTIONS = 4;
export const SPLIT_FROM = 2 * PART_BYTES;
/* Прогрев ждёт столько после последнего другого похода на CDN (картинки каталога, ролики): человек листает — картинки идут пачками. */
export const SHARED_QUIET_MS = 1500;
/* Часть молчит так долго — соединение рвётся, часть берётся заново. */
const PART_STALL_MS = 20_000;
const PART_TRIES = 2;

export const cdnPartsOn = (env = process.env) =>
  String(env?.ASTRAL_CDN_PARTS ?? "").trim() !== "0";

export const cdnFailure = (message, status = 502) =>
  Object.assign(new Error(message), { status });

/** Байты ответа целиком с потолком; больше — отказ, не обрезка. `onChunk` — на каждый кусок (продлевает отсечку молчания). */
export async function readCdnBody(
  response,
  maxBytes,
  what = "файл",
  onChunk = null,
) {
  if (!response.ok || !response.body) throw cdnFailure(`CDN не отдал ${what}.`);
  const declared = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes)
    throw cdnFailure("Файл больше потолка.");
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    onChunk?.();
    total += chunk.byteLength;
    if (total > maxBytes) throw cdnFailure("Файл больше потолка.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, total);
}

const dropBody = (response) => {
  try {
    void response?.body?.cancel?.().catch?.(() => {});
  } catch {
    /* тело уже закрыто */
  }
};

/**
 * Обрывок большого файла на диске для докачки: `file` — байты частей на своих местах (длина — весь файл), `file.done` — номера сошедшихся частей, по
 * строке (номер пишется после байтов своей части). Сбой записи загрузке не мешает: пропадает только докачка.
 */
function partialFile(file, size, partBytes) {
  const doneFile = `${file}.done`;
  const span = (index) => {
    const start = index * partBytes;
    return [start, Math.min(size, start + partBytes) - start];
  };
  let handle = null;
  let chain = Promise.resolve();
  return {
    /** Части прежней попытки — в `buffer`, ответ — их номера. Обрывок не той длины или без списка — заново, пустой. */
    async load(buffer, count) {
      const saved = [];
      try {
        await mkdir(path.dirname(file), { recursive: true });
        const info = await stat(file).catch(() => null);
        const listed =
          info?.size === size
            ? await readFile(doneFile, "utf8").catch(() => "")
            : "";
        const indexes = new Set(
          listed
            .split("\n")
            .filter((line) => /^\d+$/.test(line))
            .map(Number)
            .filter((index) => index < count),
        );
        handle = await open(file, indexes.size ? "r+" : "w+");
        if (!indexes.size) {
          await rm(doneFile, { force: true });
          await handle.truncate(size);
        }
        for (const index of indexes) {
          const [start, length] = span(index);
          const { bytesRead } = await handle.read(buffer, start, length, start);
          if (bytesRead === length) saved.push(index);
        }
      } catch {
        await handle?.close().catch(() => {});
        handle = null;
        return [];
      }
      return saved;
    },
    /** Часть сошлась — её байты на диск, потом её номер в список. */
    save(buffer, index) {
      const target = handle;
      if (!target) return;
      const [start, length] = span(index);
      chain = chain
        .then(() => target.write(buffer, start, length, start))
        .then(() => appendFile(doneFile, `${index}\n`))
        .catch(() => {});
    },
    async close() {
      await chain;
      const target = handle;
      handle = null;
      await target?.close().catch(() => {});
    },
  };
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {number} [options.connections] — соединений на всё (окно и прогрев вместе)
 * @param {number} [options.warmConnections] — сколько из них может взять прогрев
 * @param {number} [options.partBytes]
 * @param {number} [options.splitFrom] — файл меньше — одним запросом
 * @param {boolean} [options.parts] — `false`: каждый файл одним запросом (`ASTRAL_CDN_PARTS=0`)
 * @param {ReturnType<import("@modovik/install-engine/cdn-gate.js").createCdnGate> | null} [options.gate] — общий потолок соединений процесса
 *   (`server.js`): части, картинки и ролики берут в нём место наравне с «Загрузками» и «Интерьерами серверов». `null` — только свой потолок.
 */
export function createCdnPool({
  fetchImpl = fetch,
  connections = CONNECTIONS,
  warmConnections = WARM_CONNECTIONS,
  partBytes = PART_BYTES,
  splitFrom = SPLIT_FROM,
  parts = cdnPartsOn(),
  stallMs = PART_STALL_MS,
  quietMs = SHARED_QUIET_MS,
  now = Date.now,
  gate = null,
} = {}) {
  const queues = { front: [], warm: [] };
  const running = { front: 0, warm: 0 };
  /* Другие походы API на CDN (`share`): сколько идёт и когда был последний. */
  let shared = 0;
  let sharedAt = -Infinity;
  let wake = null;

  /* Прогрев берёт соединение, только когда окну ничего не нужно: ни частей FX, ни картинок каталога и роликов — и `quietMs` после последнего похода. */
  function warmAllowed() {
    if (running.front || shared || running.warm >= warmConnections)
      return false;
    const wait = sharedAt + quietMs - now();
    if (wait <= 0) return true;
    if (!wake) {
      wake = setTimeout(() => {
        wake = null;
        pump();
      }, wait);
      wake.unref?.();
    }
    return false;
  }

  function pump() {
    while (running.front + running.warm + shared < connections) {
      let task = queues.front.shift();
      if (!task && queues.warm.length && warmAllowed())
        task = queues.warm.shift();
      if (!task) return;
      const lane = task.job.lane;
      running[lane] += 1;
      Promise.resolve()
        .then(task.run)
        .catch(() => {})
        .finally(() => {
          running[lane] -= 1;
          pump();
        });
    }
  }

  function enqueue(job, run) {
    queues[job.lane].push({ job, run });
    pump();
  }

  /**
   * Ответ одной просьбы с отсечкой «молчит `stallMs`»: каждый кусок тела её продлевает. С общим шлюзом место берётся в полосе `lane()` (читается,
   * пока просьба ждёт: `promote` переводит её в front), а отсечка считается с начала запроса, не с очереди.
   */
  async function request(url, init, signal, lane = () => "front") {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    let timer = null;
    const poke = () => {
      clearTimeout(timer);
      timer = setTimeout(abort, stallMs);
    };
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    };
    const go = (target, options) => {
      poke();
      return fetchImpl(target, options);
    };
    try {
      const response = await (gate ? gate.fetch(go, lane) : go)(url, {
        ...init,
        signal: controller.signal,
      });
      poke();
      return { response, poke, done };
    } catch (error) {
      done();
      throw error;
    }
  }

  /**
   * Файл `url` размером `size` (из манифеста). `{ promise: Promise<{ bytes: Buffer, sha256: string | null }>, promote() }`: `sha256` — посчитанный по
   * частям хэш, `null` — файл пришёл одним ответом (хэш считает хозяин). Размер сверяет хозяин. `partial` — путь обрывка для докачки (без него части
   * живут только в памяти).
   */
  function fetchFile(
    url,
    size,
    { lane = "front", maxBytes = Infinity, partial = null } = {},
  ) {
    const job = { lane };
    const laneOfJob = () => job.lane;
    const init = { redirect: "error", credentials: "omit" };
    const controller = new AbortController();
    let settled = false;
    let onFail = null;
    job.promote = () => {
      if (job.lane === "front") return;
      const moving = queues.warm.filter((task) => task.job === job);
      queues.warm = queues.warm.filter((task) => task.job !== job);
      job.lane = "front";
      queues.front.push(...moving);
      pump();
      gate?.refresh();
    };
    job.promise = new Promise((resolve, reject) => {
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const fail = (error) => {
        if (settled) return;
        settled = true;
        controller.abort();
        /* Обрывок закрыт до отказа: попытка сразу следом найдёт на диске все сошедшиеся части. */
        Promise.resolve(onFail?.()).then(
          () => reject(error),
          () => reject(error),
        );
      };

      if (!(size <= maxBytes)) return fail(cdnFailure("Файл больше потолка."));

      /* Целиком одним ответом: маленький файл, части выключены или CDN не понял `Range`. */
      const whole = async (response, poke) => {
        const bytes = await readCdnBody(response, maxBytes, "файл", poke);
        finish({ bytes, sha256: null });
      };

      if (!parts || size < splitFrom) {
        enqueue(job, async () => {
          if (settled) return;
          try {
            const { response, poke, done } = await request(
              url,
              init,
              controller.signal,
              laneOfJob,
            );
            try {
              await whole(response, poke);
            } finally {
              done();
            }
          } catch (error) {
            fail(error);
          }
        });
        return;
      }

      const buffer = Buffer.allocUnsafe(size);
      const hash = createHash("sha256");
      const count = Math.ceil(size / partBytes);
      const ready = new Array(count).fill(false);
      const disk = partial ? partialFile(partial, size, partBytes) : null;
      onFail = () => disk?.close();
      let hashed = 0;
      let digested = false;
      let wholeTaken = false;
      const advance = () => {
        while (hashed < count && ready[hashed]) {
          hash.update(
            buffer.subarray(
              hashed * partBytes,
              Math.min(size, (hashed + 1) * partBytes),
            ),
          );
          hashed += 1;
        }
        if (hashed === count && !digested) {
          digested = true;
          const sha256 = hash.digest("hex");
          /* Обрывок закрыт до ответа: хозяин удалит его, как только сверит файл. */
          void (disk ? disk.close() : Promise.resolve()).then(() =>
            finish({ bytes: buffer, sha256 }),
          );
        }
      };

      const readPart = async (index) => {
        const start = index * partBytes;
        const end = Math.min(size, start + partBytes) - 1;
        const { response, poke, done } = await request(
          url,
          { ...init, headers: { Range: `bytes=${start}-${end}` } },
          controller.signal,
          laneOfJob,
        );
        try {
          if (settled) return dropBody(response);
          if (response.status === 200) {
            /* CDN отдал файл целиком: берём этим ответом, остальные части не нужны. */
            if (wholeTaken) return dropBody(response);
            wholeTaken = true;
            await disk?.close();
            await whole(response, poke);
            controller.abort();
            return;
          }
          if (response.status !== 206 || !response.body)
            throw cdnFailure("CDN не отдал часть файла.");
          const range = /\/(\d+)\s*$/.exec(
            String(response.headers?.get?.("content-range") || ""),
          );
          if (range && Number(range[1]) !== size)
            throw cdnFailure("Размер файла не сошёлся с манифестом.");
          let at = start;
          for await (const chunk of response.body) {
            if (settled) return;
            poke();
            if (at + chunk.byteLength > end + 1)
              throw cdnFailure("Часть файла больше заявленной.");
            buffer.set(chunk, at);
            at += chunk.byteLength;
          }
          if (at !== end + 1) throw cdnFailure("Часть файла не дошла целиком.");
          ready[index] = true;
          disk?.save(buffer, index);
          advance();
        } finally {
          done();
        }
      };

      /* Часть, что не пришла, перезапрашивается одна; не пришла и со второго раза — отказ файла, сошедшиеся части остаются в обрывке. */
      const queuePart = (index) =>
        enqueue(job, async () => {
          for (let attempt = 1; ; attempt += 1) {
            if (settled) return;
            try {
              await readPart(index);
              return;
            } catch (error) {
              if (settled) return;
              if (attempt >= PART_TRIES)
                return fail(
                  error?.status
                    ? error
                    : cdnFailure("CDN не отдал часть файла."),
                );
            }
          }
        });
      /* Части прежней попытки — с диска, у CDN — только недостающие. */
      void (disk ? disk.load(buffer, count) : Promise.resolve([]))
        .then((saved) => {
          for (const index of saved) ready[index] = true;
          advance();
          for (let index = 0; index < count; index += 1)
            if (!ready[index]) queuePart(index);
        })
        .catch(fail);
    });
    job.promise.catch(() => {});
    return job;
  }

  /**
   * `fetch` для других походов API на CDN (картинки каталога, ролики — `server.js`): идут сразу, без очереди, но занимают место под общим потолком
   * соединений, и прогрев ждёт, пока они идут, и ещё `quietMs` после последнего (считается до заголовков ответа: картинка — десятки и сотни КБ,
   * тело приходит следом). Человек листает каталог — картинки не ждут прогрева. С общим шлюзом они идут в его полосе front: место — до конца тела.
   */
  function share(through = fetchImpl) {
    const go = gate ? gate.fetch(through, "front") : through;
    return async (...args) => {
      shared += 1;
      sharedAt = now();
      try {
        return await go(...args);
      } finally {
        shared -= 1;
        sharedAt = now();
        pump();
      }
    };
  }

  return {
    fetchFile,
    share,
    stats: () => ({
      queued: queues.front.length + queues.warm.length,
      running: { ...running, shared },
    }),
  };
}

const sha256Of = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Байты — в `target` через временный файл рядом: читатель не увидит недописанного. */
export async function writeCacheFile(target, bytes) {
  await mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    const handle = await open(temporary, "wx");
    try {
      await handle.writeFile(bytes);
    } finally {
      await handle.close();
    }
    await rename(temporary, target);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

/**
 * Файл набора с CDN — в кэш на диске: размер и sha256 сверяются с манифестом, иначе на диск не попадает ничего. `{ promise: Promise<путь>, promote() }`.
 * @param {ReturnType<typeof createCdnPool>} pool
 * @param {{ url: string, bytes: number, sha256: string, target: string, maxBytes: number, lane?: "front" | "warm" }} file
 */
export function storeCdnFile(
  pool,
  { url, bytes: size, sha256, target, maxBytes, lane = "front" },
) {
  /* Обрывок для докачки — рядом с файлом. Файл сошёлся или обрывок оказался битым — обрывок уходит; обрыв сети — остаётся до следующей попытки. */
  const partial = `${target}.partial`;
  const dropPartial = () =>
    Promise.all([
      rm(partial, { force: true }),
      rm(`${partial}.done`, { force: true }),
    ]).catch(() => {});
  const job = pool.fetchFile(url, size, { lane, maxBytes, partial });
  const promise = job.promise.then(async ({ bytes, sha256: hashed }) => {
    if (bytes.byteLength !== size) {
      await dropPartial();
      throw cdnFailure("Размер файла не сошёлся с манифестом.");
    }
    if ((hashed ?? sha256Of(bytes)) !== sha256) {
      await dropPartial();
      throw cdnFailure("Хэш файла не сошёлся с манифестом.");
    }
    await writeCacheFile(target, bytes);
    await dropPartial();
    return target;
  });
  promise.catch(() => {});
  return { promise, promote: job.promote };
}

/**
 * Манифест набора: сначала с диска (`file` — его место в кэше по хэшу), потом с CDN. Байты в обоих случаях сверяются с `set` (хэш в сборке): чужой манифест
 * не принимается ни оттуда, ни отсюда. Принятый с CDN ложится на диск — после перезапуска вход в редактор не ждёт сети. `parse` — разбор формата набора.
 */
export async function readSetManifest({
  set,
  file,
  url,
  fetchImpl,
  maxBytes,
  parse,
}) {
  const local = await readFile(file).catch(() => null);
  if (local && sha256Of(local) === set) {
    try {
      return parse(local.toString("utf8"));
    } catch {
      /* битый файл — берём с CDN */
    }
  }
  const response = await fetchImpl(url, {
    redirect: "error",
    credentials: "omit",
  });
  const bytes = await readCdnBody(response, maxBytes, "манифест");
  if (sha256Of(bytes) !== set)
    throw cdnFailure("Манифест на CDN не тот, что в сборке.");
  const manifest = parse(bytes.toString("utf8"));
  await writeCacheFile(file, bytes).catch(() => {});
  return manifest;
}

/* Обрывок записи файла текущего набора (`<hex>.<uuid>.tmp`, `writeCacheFile`) старше этого — от сорванной записи, а не от идущей. */
const STALE_TEMP_MS = 60 * 60 * 1000;
const CACHE_NAME =
  /^([0-9a-f]{64})(\.[0-9a-f-]{36}\.tmp|\.partial|\.partial\.done)?$/;

/** Хэши, которые держит кэш набора: сам манифест (`set`) и все файлы его записей. */
export function setHashes(set, entries = []) {
  const keep = new Set([set]);
  for (const entry of entries)
    for (const file of Object.values(entry.files || {})) keep.add(file.sha256);
  return keep;
}

/**
 * Самоочистка кэша набора (`root`: файлы по хэшу, `<2 знака>/<hex>`): остаются файлы из `keep` (`setHashes` принятого манифеста), кэш не больше одного
 * набора. Файлы прежних наборов и их обрывки уходят; обрывок записи файла из `keep` — только старше часа (свежий может писаться сейчас), обрывок
 * докачки (`.partial`) файла из `keep` — только когда файл уже целиком на месте. Других имён и
 * папок не трогает, папки не удаляет (в пустую может лечь идущая загрузка). Возвращает `{ files, bytes }` убранного.
 */
export async function sweepSetCache(root, keep, { now = Date.now() } = {}) {
  const removed = { files: 0, bytes: 0 };
  const folders = await readdir(root, { withFileTypes: true }).catch(() => []);
  for (const folder of folders) {
    if (!folder.isDirectory() || !/^[0-9a-f]{2}$/.test(folder.name)) continue;
    const dir = path.join(root, folder.name);
    const items = await readdir(dir, { withFileTypes: true }).catch(() => []);
    const names = new Set(items.map((item) => item.name));
    for (const item of items) {
      const match = CACHE_NAME.exec(item.name);
      if (!item.isFile() || !match || !match[1].startsWith(folder.name))
        continue;
      const kept = keep.has(match[1]);
      if (kept && !match[2]) continue;
      /* Обрывок докачки файла набора, которого ещё нет целиком, — следующей попытке. */
      const partial = Boolean(match[2]?.startsWith(".partial"));
      if (kept && partial && !names.has(match[1])) continue;
      const file = path.join(dir, item.name);
      const info = await stat(file).catch(() => null);
      if (!info || (kept && !partial && now - info.mtimeMs < STALE_TEMP_MS))
        continue;
      if (
        await rm(file, { force: true }).then(
          () => true,
          () => false,
        )
      ) {
        removed.files += 1;
        removed.bytes += info.size;
      }
    }
  }
  return removed;
}
