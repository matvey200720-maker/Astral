/*
 * «Ядра попаданий» редуксов (`packages/fx-loops/hit-kit.js`) — разбор ядра автора, который сделала сборка редукса, — со своего origin.
 *
 * Как `fx-loops.js`: окно ходит только на свой origin, а кит лежит на нашем CDN в папке пакета `<ASTRAL_MEDIA_ORIGIN>sha256/<SET>/`, где `SET` — sha256 её
 * `manifest.json`. Набор сборки — константа в коде (`fx-hit-kits-set.js`); часть новее сборки называет свой набор сама (`domain.hitKit.set` → `set` в адресе,
 * 16.12.2026). Окно просит у локального API:
 *
 *   GET /api/fx-hit-kits/kit/<id>?sha=<hex>[&set=<hex>]         — опись кита: `{ id, sha256, files: { имя: { bytes, sha256 } } }`; `sha` — sha256 описи из записи части;
 *   GET /api/fx-hit-kits/file/<id>/<name>?sha=<hex>[&set=<hex>] — файл кита: качается с CDN, размер и sha256 сверяются с манифестом, потом файл ложится в вечный кэш.
 *
 * Не сошлось хоть что-то (SET пуст, набор не отвечает, кита нет, хэш в адресе не тот) — 404, и окно остаётся при прежнем: без ядра автора штатные клоунские шаблоны
 * в живую петлю не идут.
 */
import path from "node:path";
import { HIT_KIT_FILE, HIT_KIT_FILE_MAX_BYTES, HIT_KIT_ID, HIT_KIT_MANIFEST, hitKitPath, parseHitKitManifest } from "@modovik/fx-loops/hit-kit.js";
import { createCdnPool, readSetManifest, setHashes, storeCdnFile, sweepSetCache } from "./cdn-parts.js";
import { cloudMediaOrigin } from "./cloud-media.js";
import { FX_HIT_KITS_SET } from "./fx-hit-kits-set.js";
import { readdir, rm, stat, utimes } from "node:fs/promises";

const MANIFEST_MAX_BYTES = 4 * 1024 * 1024;
const HEX = /^[0-9a-f]{64}$/;
const typeOf = (name) => (name.endsWith(".json") ? "application/json" : "application/octet-stream");

/* Наборы частей лежат отдельно от набора сборки: `sweepSetCache` держит один набор и чужие файлы стёр бы. */
const OWN_SETS = "sets";
/** Сколько наборов частей держит диск: в наборе один редукс, 0,4–10 МБ. Давно не открытые уходят первыми. */
export const OWN_SETS_KEPT = 24;

/** Убирает с диска папки наборов частей сверх `keep` самых свежих; возвращает имена убранных. */
export async function sweepOwnSets(root, keep = OWN_SETS_KEPT) {
  const folders = await readdir(root, { withFileTypes: true }).catch(() => []);
  const names = folders.filter((folder) => folder.isDirectory() && HEX.test(folder.name)).map((folder) => folder.name);
  const dated = await Promise.all(names.map(async (name) => ({ name, at: (await stat(path.join(root, name)).catch(() => null))?.mtimeMs ?? 0 })));
  const old = dated.sort((a, b) => b.at - a.at).slice(keep);
  for (const { name } of old) await rm(path.join(root, name), { recursive: true, force: true }).catch(() => null);
  return old.map(({ name }) => name);
}

/**
 * @param {object} options
 * @param {string} options.origin — медиа-хост (через `cloudMediaOrigin`), пусто — набора нет
 * @param {string} options.cacheRoot — папка кэша файлов
 * @param {string} [options.set] — sha256 манифеста набора сборки; не 64 знака hex — его нет (наборы частей работают и без него)
 */
export function createFxHitKitsHandlers({ origin, cacheRoot, set = FX_HIT_KITS_SET, fetchImpl = fetch, maxBytes = HIT_KIT_FILE_MAX_BYTES, pool = createCdnPool({ fetchImpl }) }) {
  const inflight = new Map();
  const shelves = new Map();
  const ownRoot = path.join(cacheRoot, OWN_SETS);

  /* Полка набора: адрес на CDN, место в кэше и манифест (один запрос на набор; не ответил — следующий запрос пробует снова). */
  function openShelf(hex) {
    const ofBuild = hex === set;
    const root = ofBuild ? cacheRoot : path.join(ownRoot, hex);
    const base = `${origin}sha256/${hex}/`;
    const fileOf = (sha) => path.join(root, sha.slice(0, 2), sha);
    let manifest = null;
    let pending = null;
    const load = async () => {
      try {
        manifest = await readSetManifest({ set: hex, file: fileOf(hex), url: `${base}${HIT_KIT_MANIFEST}`, fetchImpl, maxBytes: MANIFEST_MAX_BYTES, parse: parseHitKitManifest });
      } catch {
        /* кита нет, пока CDN не отдаст тот манифест, чей хэш назван */
        return null;
      }
      if (ofBuild) sweepSetCache(cacheRoot, setHashes(hex, manifest.kits)).catch(() => null);
      else {
        const now = new Date();
        await utimes(root, now, now).catch(() => null);
        sweepOwnSets(ownRoot).catch(() => null);
      }
      return manifest;
    };
    const read = async () => {
      if (manifest) return manifest;
      pending ??= load().finally(() => {
        pending = null;
      });
      return pending;
    };
    return { base, fileOf, read };
  }

  /** Полка по запросу: `set` адреса, без него — набор сборки; не hex или нет медиа-хоста — `null`. */
  function shelfOf(request) {
    const hex = String(request.query?.set || set);
    if (!origin || !HEX.test(hex)) return null;
    if (!shelves.has(hex)) shelves.set(hex, openShelf(hex));
    return shelves.get(hex);
  }

  async function cached(file) {
    try {
      return (await stat(file)).isFile() ? file : null;
    } catch {
      return null;
    }
  }

  const kitById = async (shelf, id) => {
    if (!shelf || !HIT_KIT_ID.test(String(id || ""))) return null;
    const current = await shelf.read();
    return current?.kits.find((item) => item.id === id) ?? null;
  };

  async function ensure(shelf, kit, name, file) {
    const target = shelf.fileOf(file.sha256);
    const ready = await cached(target);
    if (ready) return ready;
    let job = inflight.get(target);
    if (!job) {
      job = storeCdnFile(pool, { url: `${shelf.base}${hitKitPath(kit.id, name)}`, bytes: file.bytes, sha256: file.sha256, target, maxBytes, lane: "front" });
      job.promise.then(
        () => inflight.delete(target),
        () => inflight.delete(target),
      );
      inflight.set(target, job);
    } else job.promote();
    return job.promise;
  }

  return {
    /** `GET /api/fx-hit-kits/kit/:id?sha=<hex>[&set=<hex>]` */
    async kit(request, response) {
      const sha = String(request.query?.sha || "");
      const kit = HEX.test(sha) ? await kitById(shelfOf(request), request.params?.id) : null;
      /* Опись в адресе — не этого кита: окно держит старый дескриптор или старый манифест. */
      if (!kit || kit.sha256 !== sha) return response.status(404).end();
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      return response.status(200).end(JSON.stringify(kit));
    },

    /** `GET /api/fx-hit-kits/file/:id/:name?sha=<hex>[&set=<hex>]` — `sha` файла из описи кита. */
    async file(request, response) {
      const { id, name } = request.params || {};
      const sha = String(request.query?.sha || "");
      if (!HIT_KIT_FILE.test(String(name || "")) || !HEX.test(sha)) return response.status(404).end();
      const shelf = shelfOf(request);
      const kit = await kitById(shelf, id);
      const file = kit?.files[name];
      if (!file || file.sha256 !== sha) return response.status(404).end();
      let target;
      try {
        target = await ensure(shelf, kit, name, file);
      } catch (error) {
        return response.status(error.status || 502).end();
      }
      response.setHeader("Content-Type", typeOf(name));
      response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cross-Origin-Resource-Policy", "same-site");
      return response.sendFile(target, { dotfiles: "allow" }, (error) => {
        if (!error || response.headersSent) return;
        response.setHeader("Cache-Control", "no-store");
        response.status(404).end();
      });
    },
  };
}

/** Обработчики с медиа-хостом из `ASTRAL_MEDIA_ORIGIN` и кэшем в runtime. */
export function fxHitKitsFromEnv(runtimeRoot, env = process.env, { pool } = {}) {
  return createFxHitKitsHandlers({ origin: cloudMediaOrigin(env.ASTRAL_MEDIA_ORIGIN), cacheRoot: path.join(runtimeRoot, "fx-hit-kits"), ...(pool ? { pool } : {}) });
}
