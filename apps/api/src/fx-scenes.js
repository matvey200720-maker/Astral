/*
 * FX-сцены (`docs/fx-scenes.md`) — кадры GTA V с глубиной для предпросмотра эффектов — со своего origin.
 *
 * Окно Astral ходит только на свой origin (CSP `connect-src 'self'`, `img-src 'self'`), а кадры лежат на нашем CDN. У CDN нет своего
 * пути для сцен: набор — папка пакета `<ASTRAL_MEDIA_ORIGIN>sha256/<SET>/`, где `SET` — sha256 её `manifest.json` и константа в коде
 * (`fx-scenes-set.js`). Поэтому окно просит у локального API:
 *
 *   GET /api/fx-scenes/manifest                                        — манифест набора: байты с CDN сверены с `SET`, разобраны `parseManifest`;
 *   GET /api/fx-scenes/file/<mode>/<weaponClass>/<id>/<name>?sha=<hex> — файл сцены (`name` — `clean.png`, `frames/01-depth.png`, закодированный
 *                                                                          как один сегмент): качается с CDN, размер и sha256
 *                                                                          сверяются с манифестом, потом файл ложится в кэш.
 *
 * Не сошлось хоть что-то — в окно не попадает ничего. Манифест не тот, что в коде, — отказ, как и сбой сети: подменить набор на CDN
 * нельзя, а файлы набора сверены с манифестом. Набор неизменяем (его имя — хэш), поэтому манифест, раз принятый, живёт до перезапуска.
 * Адрес файла несёт его хэш из манифеста (`?sha=`), поэтому кэш — вечный. Нет медиа-хоста или набора — 404, и мастерская остаётся
 * со своим 3D-кадром.
 *
 * Большие файлы (серия килла — 13–14 МБ) качаются частями в несколько соединений (`cdn-parts.js`), общих с петлями. Принятый манифест лежит на диске по
 * своему хэшу и при чтении сверяется с SET: после перезапуска сцена не ждёт сети.
 */
import { stat } from "node:fs/promises";
import path from "node:path";
import { MODES, SCENE_ID, WEAPON_CLASSES, isSceneFileName, parseManifest } from "@modovik/fx-scenes/format.js";
import { createCdnPool, readSetManifest, setHashes, storeCdnFile, sweepSetCache } from "./cdn-parts.js";
import { cloudMediaOrigin } from "./cloud-media.js";
import { FX_SCENES_SET } from "./fx-scenes-set.js";

/* Потолок одного файла сцены: кадр 4K PNG и глубина — десятки МБ. */
export const FX_SCENE_FILE_MAX_BYTES = 64 * 1024 * 1024;
/* Манифест — текст на сотни сцен. */
const MANIFEST_MAX_BYTES = 2 * 1024 * 1024;
const HEX = /^[0-9a-f]{64}$/;
const typeOf = (name) => (name.endsWith(".json") ? "application/json" : "image/png");

/**
 * @param {object} options
 * @param {string} options.origin — медиа-хост (через `cloudMediaOrigin`), пусто — сцен нет
 * @param {string} options.cacheRoot — папка кэша файлов
 * @param {string} [options.set] — sha256 манифеста набора (по умолчанию константа сборки); не 64 знака hex — сцен нет
 * @param {ReturnType<typeof createCdnPool>} [options.pool] — соединения с CDN (общие с петлями, `server.js`)
 */
export function createFxScenesHandlers({ origin, cacheRoot, set = FX_SCENES_SET, fetchImpl = fetch, maxBytes = FX_SCENE_FILE_MAX_BYTES, pool = createCdnPool({ fetchImpl }) }) {
  let manifest = null;
  let manifestPending = null;
  let swept = Promise.resolve(null);
  const inflight = new Map();
  const fileOf = (hex) => path.join(cacheRoot, hex.slice(0, 2), hex);
  /* Папка набора на CDN: пакет с именем-хэшем манифеста. */
  const base = origin && HEX.test(String(set)) ? `${origin}sha256/${set}/` : "";

  /* Манифест: принятый живёт до перезапуска (набор неизменяем); пока не принят — с CDN, сверенный с `set`. Сбой или чужие байты — null. */
  async function currentManifest() {
    if (!base) return null;
    if (manifest) return manifest;
    manifestPending ??= (async () => {
      try {
        manifest = await readSetManifest({ set, file: fileOf(set), url: `${base}manifest.json`, fetchImpl, maxBytes: MANIFEST_MAX_BYTES, parse: parseManifest });
        /* Кэш — только этот набор: файлы прежних наборов уходят, пока окно идёт своим путём. */
        swept = sweepSetCache(cacheRoot, setHashes(set, manifest.scenes)).catch(() => null);
      } catch {
        /* сцен нет, пока CDN не отдаст тот манифест, чей хэш в сборке */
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

  function fetchAndStore(entry, name, file) {
    return storeCdnFile(pool, { url: `${base}${entry.path}/${name}`, bytes: file.bytes, sha256: file.sha256, target: fileOf(file.sha256), maxBytes }).promise;
  }

  return {
    /** `GET /api/fx-scenes/manifest` */
    async manifest(_request, response) {
      const current = await currentManifest();
      if (!current) return response.status(404).end();
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      return response.status(200).end(JSON.stringify(current));
    },

    /** `GET /api/fx-scenes/file/:mode/:weaponClass/:id/:name?sha=<hex>` */
    async file(request, response) {
      const { mode, weaponClass, id, name } = request.params || {};
      const sha = String(request.query?.sha || "");
      if (!MODES.includes(mode) || !WEAPON_CLASSES.includes(weaponClass) || !SCENE_ID.test(String(id || "")) || !isSceneFileName(name) || !HEX.test(sha)) return response.status(404).end();
      const current = await currentManifest();
      const entry = current?.scenes.find((item) => item.mode === mode && item.weaponClass === weaponClass && item.id === id);
      const file = entry?.files[name];
      /* Файла нет в манифесте или хэш в адресе — не его: окно держит старый манифест, пусть перечитает. */
      if (!file || file.sha256 !== sha) return response.status(404).end();
      let target = await cached(sha);
      if (!target) {
        let pending = inflight.get(sha);
        if (!pending) {
          pending = fetchAndStore(entry, name, file).finally(() => inflight.delete(sha));
          inflight.set(sha, pending);
        }
        try {
          target = await pending;
        } catch (error) {
          return response.status(error.status || 502).end();
        }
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

    /** Итог самоочистки кэша после принятия манифеста (`{ files, bytes }`; для тестов и замеров). */
    swept: () => swept,
  };
}

/** Обработчики с медиа-хостом из `ASTRAL_MEDIA_ORIGIN` и кэшем в runtime. */
export function fxScenesFromEnv(runtimeRoot, env = process.env, { pool } = {}) {
  return createFxScenesHandlers({ origin: cloudMediaOrigin(env.ASTRAL_MEDIA_ORIGIN), cacheRoot: path.join(runtimeRoot, "fx-scenes"), ...(pool ? { pool } : {}) });
}
