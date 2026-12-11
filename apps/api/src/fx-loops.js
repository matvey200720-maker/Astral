/*
 * Петли эффектов (`docs/fx-loops.md`) — живые плиты GTA V с глубиной под эффектом автора — со своего origin.
 *
 * Как `fx-scenes.js`: окно ходит только на свой origin, а плиты лежат на нашем CDN в папке пакета `<ASTRAL_MEDIA_ORIGIN>sha256/<SET>/`, где `SET` —
 * sha256 её `manifest.json` и константа в коде (`fx-loops-set.js`). Окно просит у локального API:
 *
 *   GET /api/fx-loops/manifest                         — манифест набора: байты с CDN сверены с `SET`, разобраны `parseManifest`;
 *   GET /api/fx-loops/file/<mode>/<id>/<name>?sha=<hex> — файл петли (`name` — `loop.json`, `color-640.ivf`, `color-1920.ivf`, `depth.bin`, `poster.webp`): качается с CDN,
 *                                                         размер и sha256 сверяются с манифестом, потом файл ложится в вечный кэш.
 *   GET /api/fx-loops/warm/<mode>/<id>/<name>?sha=<hex> — тот же файл заранее, без тела ответа (204, когда он на диске): окно греет петли редакторов, пока
 *                                                         человек на полке (`loop-warm.js`). Прогрев уступает просьбам окна (`cdn-parts.js`).
 *
 * Большие файлы качаются частями в несколько соединений (`cdn-parts.js`): CDN отдаёт одному соединению меньше 1 МБ/с. Манифест, принятый раз, лежит на
 * диске рядом с файлами (по своему хэшу, сверяется с SET при чтении): после перезапуска вход в редактор не ждёт сети.
 *
 * Не сошлось хоть что-то — в окно не попадает ничего. SET пуст (набора на CDN нет) или набор не отвечает — 404, и везде остаётся прежнее поведение
 * (кадры FX-сцен v1, прежние сцены редакторов).
 */
import { stat } from "node:fs/promises";
import path from "node:path";
import { LOOP_ID, MODES, isLoopFileName, parseManifest } from "@modovik/fx-loops/format.js";
import { createCdnPool, readSetManifest, setHashes, storeCdnFile, sweepSetCache } from "./cdn-parts.js";
import { cloudMediaOrigin } from "./cloud-media.js";
import { FX_LOOPS_SET } from "./fx-loops-set.js";

/* Потолок одного файла петли: `color-1920.ivf` по цели веса — до 25 МБ вместе с глубиной; с запасом. */
export const FX_LOOP_FILE_MAX_BYTES = 48 * 1024 * 1024;
/* Манифест — текст на сотни петель по сотне файлов. */
const MANIFEST_MAX_BYTES = 16 * 1024 * 1024;
const HEX = /^[0-9a-f]{64}$/;
const typeOf = (name) => (name.endsWith(".json") ? "application/json" : name.endsWith(".webp") ? "image/webp" : "application/octet-stream");

/**
 * @param {object} options
 * @param {string} options.origin — медиа-хост (через `cloudMediaOrigin`), пусто — петель нет
 * @param {string} options.cacheRoot — папка кэша файлов
 * @param {string} [options.set] — sha256 манифеста набора (по умолчанию константа сборки); не 64 знака hex — петель нет
 * @param {ReturnType<typeof createCdnPool>} [options.pool] — соединения с CDN (общие со сценами, `server.js`)
 */
export function createFxLoopsHandlers({ origin, cacheRoot, set = FX_LOOPS_SET, fetchImpl = fetch, maxBytes = FX_LOOP_FILE_MAX_BYTES, pool = createCdnPool({ fetchImpl }) }) {
  let manifest = null;
  let manifestPending = null;
  let swept = Promise.resolve(null);
  const inflight = new Map();
  const fileOf = (hex) => path.join(cacheRoot, hex.slice(0, 2), hex);
  const base = origin && HEX.test(String(set)) ? `${origin}sha256/${set}/` : "";

  async function currentManifest() {
    if (!base) return null;
    if (manifest) return manifest;
    manifestPending ??= (async () => {
      try {
        manifest = await readSetManifest({ set, file: fileOf(set), url: `${base}manifest.json`, fetchImpl, maxBytes: MANIFEST_MAX_BYTES, parse: parseManifest });
        /* Кэш — только этот набор: файлы прежних наборов уходят, пока окно идёт своим путём. */
        swept = sweepSetCache(cacheRoot, setHashes(set, manifest.loops)).catch(() => null);
      } catch {
        /* петель нет, пока CDN не отдаст тот манифест, чей хэш в сборке */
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

  /* Запись манифеста и файл: проверка адреса, как у `file`. Не та — `null`. */
  async function lookup(request) {
    const { mode, id, name } = request.params || {};
    const sha = String(request.query?.sha || "");
    if (!MODES.includes(mode) || !LOOP_ID.test(String(id || "")) || !isLoopFileName(name) || !HEX.test(sha)) return null;
    const current = await currentManifest();
    const entry = current?.loops.find((item) => item.mode === mode && item.id === id);
    const file = entry?.files[name];
    /* Файла нет в манифесте или хэш в адресе — не его: окно держит старый манифест, пусть перечитает. */
    if (!file || file.sha256 !== sha) return null;
    return { entry, name, file, sha };
  }

  /* Файл на диске — путь; нет — одна загрузка на файл, сколько бы его ни просили. Окно присоединилось к прогреву — прогрев становится его просьбой. */
  async function ensure({ entry, name, file, sha }, lane) {
    const ready = await cached(sha);
    if (ready) return ready;
    let job = inflight.get(sha);
    if (!job) {
      job = storeCdnFile(pool, { url: `${base}${entry.path}/${name}`, bytes: file.bytes, sha256: file.sha256, target: fileOf(file.sha256), maxBytes, lane });
      job.promise.then(
        () => inflight.delete(sha),
        () => inflight.delete(sha),
      );
      inflight.set(sha, job);
    } else if (lane === "front") job.promote();
    return job.promise;
  }

  return {
    /** `GET /api/fx-loops/manifest` */
    async manifest(_request, response) {
      const current = await currentManifest();
      if (!current) return response.status(404).end();
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      return response.status(200).end(JSON.stringify(current));
    },

    /** `GET /api/fx-loops/file/:mode/:id/:name?sha=<hex>` */
    async file(request, response) {
      const found = await lookup(request);
      if (!found) return response.status(404).end();
      let target;
      try {
        target = await ensure(found, "front");
      } catch (error) {
        return response.status(error.status || 502).end();
      }
      const { name } = found;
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

    /** `GET /api/fx-loops/warm/:mode/:id/:name?sha=<hex>` — файл на диск заранее; 204, когда он там. */
    async warm(request, response) {
      const found = await lookup(request);
      response.setHeader("Cache-Control", "no-store");
      if (!found) return response.status(404).end();
      try {
        await ensure(found, "warm");
      } catch (error) {
        return response.status(error.status || 502).end();
      }
      return response.status(204).end();
    },

    /** Итог самоочистки кэша после принятия манифеста (`{ files, bytes }`; для тестов и замеров). */
    swept: () => swept,
  };
}

/** Обработчики с медиа-хостом из `ASTRAL_MEDIA_ORIGIN` и кэшем в runtime. */
export function fxLoopsFromEnv(runtimeRoot, env = process.env, { pool } = {}) {
  return createFxLoopsHandlers({ origin: cloudMediaOrigin(env.ASTRAL_MEDIA_ORIGIN), cacheRoot: path.join(runtimeRoot, "fx-loops"), ...(pool ? { pool } : {}) });
}
