/*
 * «Интерьеры серверов»: служба набора интерьера для окна (27.11.2026, только alpha и dev). Окно просит `{ project, pack, action }`:
 *   ensure (по умолчанию) — набор готов на диске и стоит источником проекта → `{ ok: true }` либо `{ ok: false, error: { code, retryAfterSec } }`;
 *   status — `{ phase, received, total, error }` идущей загрузки; cancel — отмена;
 *   warm — человек вошёл в раздел проекта: новые версии уже открытых наборов качаются заранее в полосе прогрева (`remote-source.js`), сразу `{ ok: true }`.
 * Откуда файлы: `SERVER_INTERIORS_SOURCE` (`server-interiors-source.js`) — «server»: набор сервера по аккаунту (`remote-source.js`);
 * «disk»: готовое зеркало на ПК (разработка и песочница), сети нет.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { addServerPackSource } from "../project-interiors/store.js";
import { ensureServerInteriorSources } from "../project-interiors/server-interiors-sources.js";
import {
  serverInteriorDiskFolder,
  serverInteriorsSource,
} from "../project-interiors/server-interiors-source.js";
import { createRemoteInteriors } from "./remote-source.js";

const services = new Map();

const STUB_ORIGIN = /^http:\/\/127\.0\.0\.1:\d{2,5}$/;

/**
 * Проверка без боевого сервера (только не в собранном приложении): `ASTRAL_SERVER_INTERIORS_STUB_ORIGIN=http://127.0.0.1:<порт>` — запросы идут на
 * локальную заглушку (`scripts/server-interiors/stub-api.mjs`) тем же клиентом API беты и с настоящей подписью DPoP, но ключом устройства,
 * заведённым на этот запуск. Активации аккаунта это не заменяет и боевой сервер не касается.
 */
const stubGuards = new Map();

async function stubGuardOf(origin) {
  if (stubGuards.has(origin)) return stubGuards.get(origin);
  const { createBetaApi } = await import("../beta/api.js");
  const { generateDeviceKey } = await import("../beta/dpop.js");
  const key = generateDeviceKey();
  const api = createBetaApi({
    origin,
    getKey: () => key,
    userAgent: "AstralBeta/stub",
  });
  const guard = {
    active: () => ({ activationId: "s".repeat(32), channels: ["alpha"] }),
    signedFetch: (target, init) => api.send(target, init),
  };
  stubGuards.set(origin, guard);
  return guard;
}

async function guardOf(env = {}) {
  if (STUB_ORIGIN.test(String(env.ASTRAL_SERVER_INTERIORS_STUB_ORIGIN || "")))
    return stubGuardOf(env.ASTRAL_SERVER_INTERIORS_STUB_ORIGIN);
  const module = await import("../beta/guard.js");
  return module.betaGuard ?? module.default ?? null;
}

async function appVersionOf() {
  try {
    return String((await import("electron")).app.getVersion() || "");
  } catch {
    return "";
  }
}

async function remoteOf(stateDir, deps, env) {
  if (!services.has(stateDir)) {
    services.set(
      stateDir,
      createRemoteInteriors({
        getGuard: deps.getGuard || (() => guardOf(env)),
        cacheRoot: path.join(stateDir, "server-interiors"),
        appVersion: deps.appVersion ?? (await appVersionOf()),
        log: deps.log || (() => {}),
      }),
    );
  }
  return services.get(stateDir);
}

/** Среда для выбора источника: в собранном приложении переменные не читаются (боевой источник — сервер). */
export async function sourceEnv() {
  try {
    return (await import("electron")).app.isPackaged ? {} : process.env;
  } catch {
    return process.env;
  }
}

export async function serverInteriorsPack({ stateDir, input, env, deps = {} }) {
  env ??= await sourceEnv();
  const project = String(input?.project || "");
  const pack = String(input?.pack || "");
  const action = String(input?.action || "ensure");
  const gameRoot = String(input?.gameRoot || "");
  if (serverInteriorsSource(env) === "disk") {
    if (action !== "ensure")
      return { phase: "ready", received: 0, total: 0, error: null };
    await ensureServerInteriorSources({
      stateDir,
      project,
      gameRoot,
      env,
    }).catch(() => 0);
    const have = serverInteriorDiskFolder(project, pack);
    const present =
      have && (await fs.stat(have).catch(() => null))?.isDirectory();
    return present
      ? { ok: true, folder: have, version: "disk" }
      : { ok: false, error: { code: "NOT_FOUND", retryAfterSec: 0 } };
  }
  const remote = await remoteOf(stateDir, deps, env);
  /* Вход в раздел проекта: новые версии уже открытых наборов греются в фоне (`warmUpdates`), окно ответа не ждёт. */
  if (action === "warm") {
    remote.warmUpdates(project).catch(() => {});
    return { ok: true };
  }
  if (action === "status") return remote.status(project, pack);
  if (action === "cancel") {
    remote.cancel(project, pack);
    return remote.status(project, pack);
  }
  const done = await remote.ensure(project, pack);
  if (!done.ok) return done;
  await addServerPackSource(stateDir, { project, folder: done.folder });
  return {
    ok: true,
    folder: done.folder,
    version: done.version,
    cached: done.cached,
  };
}
