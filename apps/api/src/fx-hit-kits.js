/*
 * «Ядра попаданий» редуксов (`packages/fx-loops/hit-kit.js`) — разбор ядра автора, который сделала сборка редукса, — со своего origin.
 *
 * Как `fx-loops.js`: окно ходит только на свой origin, а кит лежит на нашем CDN в папке пакета `<ASTRAL_MEDIA_ORIGIN>sha256/<SET>/`, где `SET` — sha256 её
 * `manifest.json` и константа в коде (`fx-hit-kits-set.js`). Окно просит у локального API:
 *
 *   GET /api/fx-hit-kits/kit/<id>?sha=<hex>            — опись кита: `{ id, sha256, files: { имя: { bytes, sha256 } } }`; `sha` — sha256 описи, дескриптор из записи части;
 *   GET /api/fx-hit-kits/file/<id>/<name>?sha=<hex>    — файл кита: качается с CDN, размер и sha256 сверяются с манифестом, потом файл ложится в вечный кэш.
 *
 * Не сошлось хоть что-то (SET пуст, набор не отвечает, кита нет, хэш в адресе не тот) — 404, и окно остаётся при прежнем: без ядра автора штатные клоунские шаблоны
 * в живую петлю не идут.
 */
import path from "node:path";
import { HIT_KIT_FILE, HIT_KIT_FILE_MAX_BYTES, HIT_KIT_ID, HIT_KIT_MANIFEST, hitKitPath, parseHitKitManifest } from "@modovik/fx-loops/hit-kit.js";
import { createCdnPool, readSetManifest, setHashes, storeCdnFile, sweepSetCache } from "./cdn-parts.js";
import { cloudMediaOrigin } from "./cloud-media.js";
import { FX_HIT_KITS_SET } from "./fx-hit-kits-set.js";
import { stat } from "node:fs/promises";

const MANIFEST_MAX_BYTES = 4 * 1024 * 1024;
const HEX = /^[0-9a-f]{64}$/;
const typeOf = (name) => (name.endsWith(".json") ? "application/json" : "application/octet-stream");

/**
 * @param {object} options
 * @param {string} options.origin — медиа-хост (через `cloudMediaOrigin`), пусто — набора нет
 * @param {string} options.cacheRoot — папка кэша файлов
 * @param {string} [options.set] — sha256 манифеста набора; не 64 знака hex — набора нет
 */
export function createFxHitKitsHandlers({ origin, cacheRoot, set = FX_HIT_KITS_SET, fetchImpl = fetch, maxBytes = HIT_KIT_FILE_MAX_BYTES, pool = createCdnPool({ fetchImpl }) }) {
  let manifest = null;
  let manifestPending = null;
  const inflight = new Map();
  const fileOf = (hex) => path.join(cacheRoot, hex.slice(0, 2), hex);
  const base = origin && HEX.test(String(set)) ? `${origin}sha256/${set}/` : "";

  async function currentManifest() {
    if (!base) return null;
    if (manifest) return manifest;
    manifestPending ??= (async () => {
      try {
        manifest = await readSetManifest({ set, file: fileOf(set), url: `${base}${HIT_KIT_MANIFEST}`, fetchImpl, maxBytes: MANIFEST_MAX_BYTES, parse: parseHitKitManifest });
        sweepSetCache(cacheRoot, setHashes(set, manifest.kits)).catch(() => null);
      } catch {
        /* кита нет, пока CDN не отдаст тот манифест, чей хэш в сборке */
      }
      return manifest;
    })().finally(() => {
      manifestPending = null;
    });
    return manifestPending;
  }

  async function cached(hex) {
    const file = fileOf(hex);
    try {
      return (await stat(file)).isFile() ? file : null;
    } catch {
      return null;
    }
  }

  const kitOf = async (id, sha) => {
    if (!HIT_KIT_ID.test(String(id || "")) || !HEX.test(String(sha || ""))) return null;
    const current = await currentManifest();
    const kit = current?.kits.find((item) => item.id === id);
    /* Опись в адресе — не этого кита: окно держит старый дескриптор или старый манифест. */
    return kit && kit.sha256 === sha ? kit : null;
  };

  async function ensure(kit, name, file) {
    const ready = await cached(file.sha256);
    if (ready) return ready;
    let job = inflight.get(file.sha256);
    if (!job) {
      job = storeCdnFile(pool, { url: `${base}${hitKitPath(kit.id, name)}`, bytes: file.bytes, sha256: file.sha256, target: fileOf(file.sha256), maxBytes, lane: "front" });
      job.promise.then(
        () => inflight.delete(file.sha256),
        () => inflight.delete(file.sha256),
      );
      inflight.set(file.sha256, job);
    } else job.promote();
    return job.promise;
  }

  return {
    /** `GET /api/fx-hit-kits/kit/:id?sha=<hex>` */
    async kit(request, response) {
      const kit = await kitOf(request.params?.id, String(request.query?.sha || ""));
      if (!kit) return response.status(404).end();
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      return response.status(200).end(JSON.stringify(kit));
    },

    /** `GET /api/fx-hit-kits/file/:id/:name?sha=<hex>` — `sha` файла из описи кита. */
    async file(request, response) {
      const { id, name } = request.params || {};
      const sha = String(request.query?.sha || "");
      if (!HIT_KIT_FILE.test(String(name || "")) || !HEX.test(sha)) return response.status(404).end();
      const current = await currentManifest();
      const kit = current?.kits.find((item) => item.id === id);
      const file = kit?.files[name];
      if (!file || file.sha256 !== sha) return response.status(404).end();
      let target;
      try {
        target = await ensure(kit, name, file);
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
