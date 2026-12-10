/*
 * «Интерьеры серверов»: набор файлов интерьера приходит с сервера Astral по аккаунту (27.11.2026, только alpha и dev). Человек файлы не
 * выбирает и не загружает: главный процесс просит право (`POST /api/v1/beta/server-interiors/grant`, подпись устройства), качает набор
 * (`GET …/files?ticket=…`, tar, докачка по Range), сверяет sha256 с тем, что назвал сервер, распаковывает в кэш рядом с остальным
 * состоянием Astral и отдаёт папку как обычный источник проекта (`kind: "folder"`) — дальше каталог и сцена идут прежним путём.
 *
 * Раскладка кэша: `<кэш>/<проект>/<пак>/files/…` (источник) и рядом `ready.json` ({ version, sha256, bytes }). Новая версия кладётся в
 * `files.new`, потом меняется местами со старой, поэтому путь источника не меняется. Нет сети, а набор уже лежит — работает с диска.
 * Отказы — код `ServerInteriorsError.code`, окно переводит его в слова на шести языках:
 *   NO_ACCESS (нет активации) · CHANNEL_DENIED (ветка аккаунта не та) · NOT_FOUND (набора нет на сервере) · BUSY (сервер занят, `retryAfterSec`) ·
 *   NO_NETWORK · SERVER · HASH (sha256 не сошёлся) · DISK (нет места) · UNPACK (набор не раскрылся) · ABORTED.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { cdnGate, cdnPartsOn } from "@modovik/install-engine/cdn-gate.js";
import {
  DownloadError,
  downloadFile,
  sha256File,
} from "../updates/download.js";
import { downloadParallel, planParts } from "../updates/download-parallel.js";
import { TarError, unpackTar } from "./tar-unpack.js";

/*
 * Части (08.12.2026, слово владельца «чтобы всё быстро загружалось»): наборы весят 25–283 МБ, а одно соединение с сервером даёт ~0,85 МБ/с —
 * набор в 62 МБ шёл ~75 с, в 283 МБ — ~5,5 мин. Набор от `PARTS.threshold` качается Range-блоками в 8 соединений (`download-parallel.js`, как база
 * обновления: блоки по порядку в один `.part`, хэш по порядку, обрыв блока — повтор с места внутри него) под общим шлюзом процесса (`cdn-gate.js`).
 * Сервер всё же ответил на диапазон целиком (200) — молча одним потоком, как раньше. `ASTRAL_CDN_PARTS=0` — всегда одним потоком.
 */
const MIB = 1024 * 1024;
const PARTS = Object.freeze({
  connections: 8,
  threshold: 4 * MIB,
  minPart: MIB,
});
/* Блок одного запроса: мелкий набор — по 2 МиБ, крупный — 4 МиБ (`planBlocks` сам укрупняет так, чтобы запросов было не больше 48). */
const partsBlockBytes = (size) => (size < 64 * MIB ? 2 * MIB : 4 * MIB);
/*
 * Прогрев (08.12.2026, тот же заход): человек вошёл в раздел проекта — ясное намерение; у наборов этого проекта, что уже лежат на диске (их открывали),
 * вышла новая версия — она качается заранее в полосе warm общего шлюза (уступает окну и «Загрузкам»), сверяется с sha256 сервера и ждёт в `.download`
 * целым tar; «Открыть» потом только распаковывает. Наборы весят 25–283 МБ, поэтому по наведению не греется ничего (наведение — только < 20 МБ).
 * Не больше `WARM_UPDATES_MAX` наборов за вход, по одному, и не больше `WARM_SESSION_BYTES` за запуск Astral. Без частей (`ASTRAL_CDN_PARTS=0`) или
 * когда сервер не отдаёт диапазоны — не греется вовсе, одним потоком прогрев не идёт. Щелчок по набору, пока он греется, поднимает прогрев в передний ряд.
 * Самоочистка: у пака в `.download` живёт только текущая версия (прежние — и целые, и `.part` — убираются при следующем праве на него), а прогретый
 * tar, который так и не открыли, — не дольше `WARM_TAR_KEEP_MS`. Недокачанный `.part` настоящей закачки (Astral закрыли посреди) остаётся для докачки.
 */
const WARM_UPDATES_MAX = 3;
const WARM_SESSION_BYTES = 2 ** 30;
const WARM_TAR_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const TERMINAL = new Set(["ready", "error", "warmed"]);
const INCOMING =
  /^([a-z0-9]+)-([a-z0-9_]+)-([0-9a-f]{12})\.tar(?:\.(\d+)\.(\d+))?(\.part)?$/;

export const SERVER_INTERIORS_GRANT_PATH =
  "/api/v1/beta/server-interiors/grant";
const FILES_PREFIX = "/api/v1/beta/server-interiors/files?ticket=";
const JSON_HEADERS = {
  "content-type": "application/json",
  accept: "application/json",
};
const PROJECTS = ["majestic", "gta5rp", "novarp"];
const PACK = /^[a-z0-9][a-z0-9_]{0,63}$/;
const VERSION = /^[0-9a-f]{12}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const MAX_BYTES = 1 << 30;

export class ServerInteriorsError extends Error {
  constructor(code, message, { retryAfterSec = 0 } = {}) {
    super(message);
    this.name = "ServerInteriorsError";
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Отказ ответа сервера → код окна. */
async function refusal(response) {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const code = isObject(body) && typeof body.code === "string" ? body.code : "";
  const retry = Number(response.headers?.get?.("retry-after"));
  const retryAfterSec =
    Number.isFinite(retry) && retry > 0 ? Math.min(Math.ceil(retry), 600) : 0;
  const { status } = response;
  if (code === "CHANNEL_DENIED" || code === "BETA_CHANNEL_DENIED")
    return new ServerInteriorsError(
      "CHANNEL_DENIED",
      "Интерьеры серверов доступны только в закрытой сборке.",
    );
  if (status === 404 || code === "INTERIOR_NOT_FOUND")
    return new ServerInteriorsError("NOT_FOUND", "Набора нет на сервере.");
  if (status === 401 || status === 403)
    return new ServerInteriorsError(
      "NO_ACCESS",
      `Доступ отклонён (${code || status}).`,
    );
  if (
    status === 429 ||
    status === 503 ||
    code === "SERVER_BUSY" ||
    code === "RATE_LIMITED"
  )
    return new ServerInteriorsError("BUSY", "Сервер занят.", {
      retryAfterSec: retryAfterSec || 30,
    });
  return new ServerInteriorsError(
    "SERVER",
    `Сервер ответил ${status}${code ? ` (${code})` : ""}.`,
  );
}

function grantOf(payload, project, pack) {
  if (
    !isObject(payload) ||
    payload.project !== project ||
    payload.pack !== pack ||
    !VERSION.test(String(payload.version)) ||
    !DIGEST.test(String(payload.sha256)) ||
    !Number.isInteger(payload.bytes) ||
    payload.bytes <= 0 ||
    payload.bytes > MAX_BYTES ||
    typeof payload.url !== "string" ||
    !payload.url.startsWith(FILES_PREFIX)
  )
    throw new ServerInteriorsError(
      "SERVER",
      "Ответ сервера о наборе неполный.",
    );
  return {
    version: payload.version,
    sha256: payload.sha256,
    bytes: payload.bytes,
    url: payload.url,
  };
}

const stateKey = (project, pack) => `${project}/${pack}`;

/**
 * @param {object} deps
 * @param {() => Promise<object|null>} deps.getGuard  защита беты (`active()`, `signedFetch()`); `null` — не бета-сборка.
 * @param {string} deps.cacheRoot  папка кэша наборов (вне папок игрока и игры).
 * @param {string} [deps.appVersion]
 * @param {(line: string) => void} [deps.log]
 */
export function createRemoteInteriors({
  getGuard,
  cacheRoot,
  appVersion = "",
  log = () => {},
  sleep,
  maxAttempts = 6,
  /* Части и шлюз (тесты подменяют): `parts` — по умолчанию `ASTRAL_CDN_PARTS`, `gate` — шлюз процесса. */
  parts = cdnPartsOn(),
  gate = null,
}) {
  const jobs = new Map();
  let warmBytes = 0;
  const warmedProjects = new Set();

  const folderOf = (project, pack) =>
    path.join(cacheRoot, project, pack, "files");
  const readyOf = (project, pack) =>
    path.join(cacheRoot, project, pack, "ready.json");

  async function readReady(project, pack) {
    try {
      const ready = JSON.parse(
        await fs.readFile(readyOf(project, pack), "utf8"),
      );
      if (!VERSION.test(String(ready?.version))) return null;
      if (
        !(
          await fs.stat(folderOf(project, pack)).catch(() => null)
        )?.isDirectory()
      )
        return null;
      return ready;
    } catch {
      return null;
    }
  }

  async function askGrant(guard, project, pack, signal) {
    const active = await Promise.resolve(guard?.active?.()).catch(() => null);
    if (!active?.activationId || typeof guard.signedFetch !== "function")
      throw new ServerInteriorsError("NO_ACCESS", "Нет активации Astral.");
    const body = {
      activation_id: active.activationId,
      app_version: String(appVersion || "").slice(0, 40),
      project,
      pack,
    };
    if (active.machine) body.machine = active.machine;
    let response;
    try {
      response = await guard.signedFetch(SERVER_INTERIORS_GRANT_PATH, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (signal?.aborted)
        throw new ServerInteriorsError("ABORTED", "Загрузка отменена.");
      throw new ServerInteriorsError(
        "NO_NETWORK",
        error?.message || "Нет связи с сервером.",
      );
    }
    if (!response.ok) throw await refusal(response);
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new ServerInteriorsError("SERVER", "Ответ сервера не разобрать.");
    }
    return grantOf(payload, project, pack);
  }

  /** Набор в `target`. Ответ — sha256, посчитанный по ходу частей, или `null` (одним потоком: хэш считает звонящий по файлу). */
  async function download(guard, grant, target, job, signal) {
    let current = grant;
    const onProgress = (snapshot) => {
      job.state.received = snapshot.received;
      job.state.total = snapshot.total ?? grant.bytes;
    };
    const plan = parts ? planParts(grant.bytes, PARTS) : null;
    let ranges = Boolean(plan && plan.length >= 2);
    if (job.warm && !ranges)
      throw warmSkipped("набор мелкий или части выключены");
    for (let round = 1; ; round += 1) {
      try {
        if (ranges) {
          /* Полоса читается у задачи на каждом запросе: щелчок по греющемуся набору переводит оставшиеся части в передний ряд. */
          const gated = (gate || cdnGate()).fetch(
            (url, init) => guard.signedFetch(url, init),
            () => job.lane,
          );
          try {
            const done = await downloadParallel({
              fetchRange: (start, end, partSignal) =>
                gated(current.url, {
                  method: "GET",
                  headers: { Range: `bytes=${start}-${end}` },
                  signal: partSignal,
                }),
              target,
              size: grant.bytes,
              parts: plan,
              blockBytes: partsBlockBytes(grant.bytes),
              signal,
              maxAttempts,
              ...(sleep ? { sleep } : {}),
              onProgress,
            });
            return done.sha256;
          } catch (error) {
            if (!(error instanceof DownloadError) || error.code !== "NO_RANGE")
              throw error;
            if (job.warm) throw warmSkipped("сервер не отдаёт диапазоны");
            log(
              `интерьеры серверов: ${stateKey(job.project, job.pack)} — сервер не отдаёт диапазоны, качаем одним потоком`,
            );
            ranges = false;
          }
        }
        await downloadFile({
          fetchPart: (offset, partSignal) => {
            const init = { method: "GET", signal: partSignal };
            if (offset > 0) init.headers = { Range: `bytes=${offset}-` };
            return guard.signedFetch(current.url, init);
          },
          target,
          size: grant.bytes,
          signal,
          expectRange: false,
          maxAttempts,
          sleep,
          onProgress,
        });
        return null;
      } catch (error) {
        /* 401 или 403 от files (билет погас, edge перезапущен): один повтор через новый grant, `.part` остаётся — докачка идёт с того же места (версия набора та же). */
        if (
          error instanceof DownloadError &&
          (error.status === 401 || error.status === 403) &&
          round < 2
        ) {
          const next = await askGrant(guard, job.project, job.pack, signal);
          if (next.version !== grant.version || next.sha256 !== grant.sha256)
            throw new ServerInteriorsError(
              "SERVER",
              "Набор на сервере обновился во время загрузки.",
            );
          current = next;
          continue;
        }
        throw error;
      }
    }
  }

  async function run(job) {
    const { project, pack, signal, state } = job;
    const guard = await Promise.resolve(getGuard?.()).catch(() => null);
    state.phase = "grant";
    let grant;
    try {
      grant = await askGrant(guard, project, pack, signal);
    } catch (error) {
      /* Нет сети, а набор уже на диске — работаем с него. */
      if (error?.code === "NO_NETWORK") {
        const have = await readReady(project, pack);
        if (have) {
          log(
            `интерьеры серверов: ${stateKey(project, pack)} — сети нет, берём набор ${have.version} с диска`,
          );
          return {
            folder: folderOf(project, pack),
            version: have.version,
            cached: true,
          };
        }
      }
      throw error;
    }
    const have = await readReady(project, pack);
    if (have && have.version === grant.version && have.sha256 === grant.sha256)
      return {
        folder: folderOf(project, pack),
        version: have.version,
        cached: true,
      };

    const root = path.join(cacheRoot, project, pack);
    const incoming = path.join(cacheRoot, ".download");
    await fs.mkdir(incoming, { recursive: true });
    const tarFile = path.join(
      incoming,
      `${project}-${pack}-${grant.version}.tar`,
    );
    await sweepIncoming(incoming, (name) => {
      const match = INCOMING.exec(name);
      return Boolean(
        match &&
        match[1] === project &&
        match[2] === pack &&
        match[3] !== grant.version,
      );
    });
    /* Прогретый tar этой версии уже лежит целым: закачки нет, только сверка и распаковка. */
    const warmed =
      (await fs.stat(tarFile).catch(() => null))?.size === grant.bytes;
    if (job.warm) {
      if (!have) throw warmSkipped("набор ещё не открывали");
      if (warmed) return { warmed: true, version: grant.version };
      if (warmBytes + grant.bytes > WARM_SESSION_BYTES)
        throw warmSkipped("исчерпан прогрев на этот запуск");
      warmBytes += grant.bytes;
    }
    state.phase = "download";
    state.total = grant.bytes;
    try {
      await fs.mkdir(root, { recursive: true });
      let digest = "";
      if (warmed) {
        state.phase = "verify";
        state.received = grant.bytes;
        digest = (await sha256File(tarFile, { signal })).sha256;
        if (digest === grant.sha256)
          log(
            `интерьеры серверов: ${stateKey(project, pack)} ${grant.version} — прогретый набор с диска, без закачки`,
          );
        else {
          /* Прогретый tar испорчен на диске — не отказ человеку, а закачка заново. */
          await fs.rm(tarFile, { force: true });
          digest = "";
          state.phase = "download";
          state.received = 0;
        }
      }
      if (!digest) {
        const hashed = await download(guard, grant, tarFile, job, signal);
        state.phase = "verify";
        digest = hashed ?? (await sha256File(tarFile, { signal })).sha256;
      }
      if (digest !== grant.sha256) {
        await fs.rm(tarFile, { force: true });
        throw new ServerInteriorsError(
          "HASH",
          "Набор не сошёлся с подписью сервера.",
        );
      }
      /* Прогрев кончается целым сверенным tar: распаковка поменяла бы набор, с которым человек, может быть, сейчас работает. */
      if (job.warm) {
        log(
          `интерьеры серверов: ${stateKey(project, pack)} ${grant.version} — новая версия прогрета (${grant.bytes} байт), ждёт «Открыть»`,
        );
        return { warmed: true, version: grant.version };
      }
      state.phase = "unpack";
      const fresh = path.join(root, "files.new");
      await fs.rm(fresh, { recursive: true, force: true });
      await unpackTar(tarFile, fresh, { signal });
      await fs.rm(path.join(root, "ready.json"), { force: true });
      await fs.rm(path.join(root, "files"), { recursive: true, force: true });
      await fs.rename(fresh, path.join(root, "files"));
      await fs.writeFile(
        readyOf(project, pack),
        `${JSON.stringify({ version: grant.version, sha256: grant.sha256, bytes: grant.bytes, at: new Date().toISOString() })}\n`,
      );
    } catch (error) {
      throw asServerInteriorsError(error, signal);
    }
    await fs.rm(tarFile, { force: true }).catch(() => {});
    log(
      `интерьеры серверов: ${stateKey(project, pack)} ${grant.version} — набор на месте (${grant.bytes} байт)`,
    );
    return {
      folder: folderOf(project, pack),
      version: grant.version,
      cached: false,
    };
  }

  /**
   * Набор интерьера готов на диске: `{ ok: true, folder, version }` или `{ ok: false, error: { code, retryAfterSec } }`.
   * `{ warm: true }` — прогрев (`warmUpdates`): `{ ok: true, warmed, version }` без распаковки; его задача не видна в `status`, когда кончилась.
   */
  function ensure(project, pack, { warm = false } = {}) {
    if (!PROJECTS.includes(project) || !PACK.test(String(pack || "")))
      return Promise.resolve(
        failure(new ServerInteriorsError("NOT_FOUND", "Набора нет.")),
      );
    const key = stateKey(project, pack);
    const known = jobs.get(key);
    if (known && !known.signal.aborted && !TERMINAL.has(known.state.phase)) {
      if (warm || !known.warm) return known.promise;
      /* Человек открыл набор, пока тот греется: та же закачка, с того же места, но дальше в переднем ряду и до распаковки. */
      known.warm = false;
      known.lane = "front";
      (gate || cdnGate()).refresh?.();
      return known.promise.then((done) =>
        done.ok && done.folder ? done : ensure(project, pack),
      );
    }
    const controller = new AbortController();
    const job = {
      project,
      pack,
      warm,
      lane: warm ? "warm" : "front",
      signal: controller.signal,
      controller,
      state: {
        phase: "grant",
        received: 0,
        total: 0,
        error: null,
        folder: "",
        version: "",
      },
    };
    /* Кончившийся прогрев уходит из `status`: окно не должно увидеть чужую фазу или отказ прогрева у набора, который оно ещё не просило. */
    const forgetWarm = () => {
      if (job.warm && jobs.get(key) === job) jobs.delete(key);
    };
    job.promise = run(job).then(
      (done) => {
        if (done.warmed !== undefined) {
          job.state.phase = "warmed";
          forgetWarm();
          return { ok: true, warmed: done.warmed, version: done.version };
        }
        Object.assign(job.state, {
          phase: "ready",
          folder: done.folder,
          version: done.version,
          error: null,
        });
        return {
          ok: true,
          folder: done.folder,
          version: done.version,
          cached: done.cached,
        };
      },
      (error) => {
        const wrapped = asServerInteriorsError(error, job.signal);
        job.state.phase = "error";
        job.state.error = {
          code: wrapped.code,
          retryAfterSec: wrapped.retryAfterSec,
        };
        log(`интерьеры серверов: ${key} — ${wrapped.code}: ${wrapped.message}`);
        forgetWarm();
        return failure(wrapped);
      },
    );
    jobs.set(key, job);
    return job.promise;
  }

  /**
   * Прогрев новых версий наборов проекта, которые уже лежат на диске (см. `WARM_UPDATES_MAX`). Один раз за запуск на проект, наборы по одному,
   * свежие первыми; отказ сервера или сети прекращает обход. Ответ — `{ ok: true, warmed }`, сколько наборов теперь ждут целым tar.
   */
  async function warmUpdates(project) {
    if (!parts || !PROJECTS.includes(project) || warmedProjects.has(project))
      return { ok: true, warmed: 0 };
    warmedProjects.add(project);
    const incoming = path.join(cacheRoot, ".download");
    const now = Date.now();
    await sweepIncoming(incoming, (name, stat) => {
      const match = INCOMING.exec(name);
      return Boolean(
        match &&
        !match[4] &&
        !match[6] &&
        now - stat.mtimeMs > WARM_TAR_KEEP_MS,
      );
    });
    const packs = await fs
      .readdir(path.join(cacheRoot, project))
      .catch(() => []);
    const sets = [];
    for (const pack of packs) {
      if (!PACK.test(pack)) continue;
      const ready = await readReady(project, pack);
      if (ready) sets.push({ pack, at: Date.parse(ready.at) || 0 });
    }
    sets.sort((a, b) => b.at - a.at);
    let warmed = 0;
    for (const { pack } of sets.slice(0, WARM_UPDATES_MAX)) {
      const done = await ensure(project, pack, { warm: true });
      if (done.ok && done.warmed) warmed += 1;
      if (!done.ok && done.error.code !== "SKIPPED") break;
    }
    return { ok: true, warmed };
  }

  const status = (project, pack) => {
    const { phase, received, total, error, version } = jobs.get(
      stateKey(project, pack),
    )?.state || {
      phase: "idle",
      received: 0,
      total: 0,
      error: null,
      version: "",
    };
    return { phase, received, total, error, version };
  };

  const cancel = (project, pack) => {
    jobs.get(stateKey(project, pack))?.controller.abort();
  };

  return { ensure, warmUpdates, status, cancel, folderOf, readReady };
}

/** Прогрев не идёт — не отказ человеку: код `SKIPPED`, в окно он не попадает. */
const warmSkipped = (why) =>
  new ServerInteriorsError("SKIPPED", `прогрев пропущен: ${why}`);

/** Убрать из `.download` файлы, на которые указал `doomed(name, stat)`. */
async function sweepIncoming(incoming, doomed) {
  const names = await fs.readdir(incoming).catch(() => []);
  for (const name of names) {
    const file = path.join(incoming, name);
    const stat = await fs.stat(file).catch(() => null);
    if (stat?.isFile() && doomed(name, stat))
      await fs.rm(file, { force: true }).catch(() => {});
  }
}

function failure(error) {
  return {
    ok: false,
    error: { code: error.code, retryAfterSec: error.retryAfterSec || 0 },
  };
}

function asServerInteriorsError(error, signal) {
  if (error instanceof ServerInteriorsError) return error;
  if (signal?.aborted || error?.code === "ABORTED")
    return new ServerInteriorsError("ABORTED", "Загрузка отменена.");
  if (error instanceof DownloadError) {
    if (error.code === "DISK_FULL")
      return new ServerInteriorsError("DISK", error.message);
    if (error.code === "NO_NETWORK")
      return new ServerInteriorsError("NO_NETWORK", error.message);
    if (error.status === 429 || error.status === 503)
      return new ServerInteriorsError("BUSY", error.message, {
        retryAfterSec: 30,
      });
    if (error.status === 404)
      return new ServerInteriorsError("NOT_FOUND", error.message);
    return new ServerInteriorsError("SERVER", error.message);
  }
  if (error instanceof TarError)
    return new ServerInteriorsError("UNPACK", error.message);
  if (error?.code === "ENOSPC")
    return new ServerInteriorsError("DISK", "На диске не осталось места.");
  return new ServerInteriorsError(
    "UNPACK",
    error?.message || "Набор не раскрылся.",
  );
}
