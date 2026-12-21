import fs from "node:fs";
import * as nativeEngine from "./native-engine.js";
import * as appLog from "./app-log.js";

import path from "node:path";
import { newestMajesticClientLog, newestRageMpLog } from "./game-crash/client-logs.js";
import { scrubGameText } from "./game-crash/scrub.js";

/*
 * Правила для Windows (ТЗ 11.11.2026, «Журнал падений игры»): хвосты журналов клиентов уходят в выгрузку для тикета —
 * чтобы поддержка видела, что писал клиент перед падением. Только чтение, предел байт — общий (`sourceBytes`), текст
 * проходит общую вычистку журнала и ещё `scrubGameText` (куки, ключи, адреса). Отчёт о самих падениях — отдельный
 * источник `game-crashes` (`game-crash/index.js`), в событиях журнала они стоят записями `kind: "game-crash"`.
 */
const underAppData = (env, ...parts) => (env.APPDATA ? path.join(env.APPDATA, ...parts) : "");
const underLocal = (env, ...parts) => (env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, ...parts) : "");

export const WINDOWS_LOCATORS = Object.freeze([
  { id: "majestic-client", label: "Журнал клиента Majestic (последний запуск игры)", scrub: true, locate: ({ env }) => newestMajesticClientLog({ env }) },
  { id: "majestic-launcher", label: "Журнал лаунчера Majestic", scrub: true, locate: ({ env }) => underAppData(env, "majestic-launcher", "logs", "main.log") },
  { id: "ragemp-client", label: "Журнал RAGE MP (GTA 5 RP)", scrub: true, locate: ({ env }) => newestRageMpLog({ env }) },
  { id: "rockstar-launcher", label: "Rockstar Games Launcher (stub.log)", scrub: true, locate: ({ env }) => underLocal(env, "Rockstar Games", "Launcher", "stub.log") },
]);

// Последний кусок файла: сколько байт взять и с какой позиции.
function tailWindow(limit, size) {
  const count = Math.min(limit, size);
  return { count, from: size - count };
}

// Последние байты файла: размер, выделение буфера под них, чтение с нужной позиции. Буфер не обрезается по bytesRead.
async function pullTail(handle, limit) {
  const { size } = await handle.stat();
  const { count, from } = tailWindow(limit, size);
  const target = Buffer.alloc(count);
  const request = [target, 0, count, from];
  await handle.read(...request);
  return target.toString("utf8");
}

const ignoreFailure = () => {};

// Читает хвост и закрывает дескриптор при любом исходе.
async function pullAndClose(handle, limit) {
  try {
    return await pullTail(handle, limit);
  } finally {
    await handle?.close().catch(ignoreFailure);
  }
}

// Открывает файл и читает хвост; отказ на любом шаге возвращается как значение.
async function readOpened(fsImpl, file, limit) {
  try {
    const handle = await fsImpl.open(file, "r");
    return { text: await pullAndClose(handle, limit) };
  } catch (failure) {
    return { failure };
  }
}

export async function readTail(file, options = {}) {
  const limit = options.bytes === undefined ? appLog.APP_LOG_LIMITS.sourceBytes : options.bytes;
  const fsImpl = options.fsImpl === undefined ? fs.promises : options.fsImpl;
  const outcome = await readOpened(fsImpl, file, limit);
  if (!("failure" in outcome)) return outcome.text;
  if (outcome.failure?.code === "ENOENT") return "";
  throw outcome.failure;
}

// async нужен, чтобы сбой locate стал отказом; сам locate вызывается синхронно.
async function readLocated(locator, env, fsImpl) {
  return Promise.resolve(locator.locate({ env }))
    .then((file) => (file ? readTail(file, { fsImpl }) : ""))
    .then((text) => (locator.scrub ? scrubGameText(text, { limit: appLog.APP_LOG_LIMITS.sourceBytes * 2 }) : text));
}

function sourceFor(locator, env, fsImpl) {
  const read = () => readLocated(locator, env, fsImpl);
  const { id, label } = locator;
  return { id, label, read };
}

export function sourcesFromLocators(locators, options = {}) {
  const env = options.env === undefined ? process.env : options.env;
  const fsImpl = options.fsImpl === undefined ? fs.promises : options.fsImpl;
  return locators.map((locator) => sourceFor(locator, env, fsImpl));
}

const hostRule = () => ({
  id: "native-host",
  label: "Журнал нативного хоста (установка)",
  locate() {
    return nativeEngine.hostLogPath();
  },
});

/*
 * Какие DLC клиент Majestic подключил (04.12.2026, тикет: «ганпак встал, а на Majestic его нет»). Клиент в начале запуска
 * пишет белый список («DLC <имя> added to whitelist») и пропускает остальные паки `dlclist.xml` («Skipping game DLC:
 * dlcpacks:/<имя>/ (not whitelisted)») — в списке только паки Rockstar, свои паки Astral (`astral_weapons`, `astral_clothing`)
 * туда не входят. Эти строки стоят в голове журнала, а выгрузка берёт хвост: без сводки поддержка этого не видит.
 */
const WHITELISTED = /DLC (\S+) added to whitelist/;
const SKIPPED = /Skipping game DLC: dlcpacks:\/([^/\s]+)\/? \(not whitelisted\)/i;
const DIGEST_HEAD_BYTES = 1024 * 1024;

/* Факты клиента Majestic (`majestic-client-facts.js`, ~7 КБ) нужны только при сборке отчёта игрока — грузятся `import()`, а не на старте (21.12.2026: потолок `tests/main-startup-imports.test.js`). */
const loadClientFacts = () => import("./majestic-client-facts.js");

/** `prefs` — разобранный prefs лаунчера (`parseLauncherPrefs`): к сводке добавляются сборка клиента, папка игры и путь лаунчера. */
export async function majesticDlcDigest(text, prefs = null) {
  const { majesticAssetFactLines, majesticClientFactLines, parseClientAssets, parseClientHead } = await loadClientFacts();
  const allowed = new Set();
  const skipped = new Set();
  for (const line of String(text || "").split(/\r?\n/)) {
    const added = WHITELISTED.exec(line);
    if (added) allowed.add(added[1].toLowerCase());
    const skip = SKIPPED.exec(line);
    if (skip) skipped.add(skip[1].toLowerCase());
  }
  const lines = majesticClientFactLines({ client: parseClientHead(text), prefs });
  lines.push(...majesticAssetFactLines(parseClientAssets(text)));
  if (!allowed.size && !skipped.size) return lines.join("\n");
  const own = [...skipped].filter((name) => name.startsWith("astral"));
  lines.push(`Белый список клиента: ${allowed.size} DLC. Пропущено паков: ${skipped.size}.`);
  if (own.length) lines.push(`Паки Astral, которые клиент Majestic НЕ подключил (их содержимого на сервере не видно): ${own.join(", ")}.`);
  else lines.push("Паков Astral среди пропущенных нет.");
  if (skipped.size) lines.push(`Пропущены: ${[...skipped].join(", ")}.`);
  return lines.join("\n");
}

async function readHead(file, fsImpl, limit) {
  let handle;
  try {
    handle = await fsImpl.open(file, "r");
    const buffer = Buffer.alloc(limit);
    const { bytesRead } = await handle.read(buffer, 0, limit, 0);
    return buffer.subarray(0, bytesRead).toString("utf8");
  } catch (failure) {
    if (failure?.code === "ENOENT") return "";
    throw failure;
  } finally {
    await handle?.close().catch(ignoreFailure);
  }
}

/* Настройки лаунчера Majestic: нет файла или не читается — сводка идёт без них. */
async function readLauncherPrefs(env, fsImpl) {
  const base = env.APPDATA;
  if (!base || typeof fsImpl.readFile !== "function") return null;
  try {
    const { parseLauncherPrefs } = await loadClientFacts();
    return parseLauncherPrefs(await fsImpl.readFile(path.join(base, "majestic-launcher", "prefs.latest.json"), "utf8"));
  } catch {
    return null;
  }
}

export function majesticDlcSource(options = {}) {
  const env = options.env === undefined ? process.env : options.env;
  const fsImpl = options.fsImpl === undefined ? fs.promises : options.fsImpl;
  return {
    id: "majestic-dlc",
    label: "Клиент Majestic: сборка, папка игры и какие DLC подключены (последний запуск игры)",
    read: async () => {
      const file = await newestMajesticClientLog({ env });
      return file ? await majesticDlcDigest(await readHead(file, fsImpl, DIGEST_HEAD_BYTES), await readLauncherPrefs(env, fsImpl)) : "";
    },
  };
}

export function defaultLogSources(options = {}) {
  const rules = [hostRule()];
  if (process.platform === "win32") rules.push(...WINDOWS_LOCATORS);
  const sources = sourcesFromLocators(rules, options);
  if (process.platform === "win32") sources.push(majesticDlcSource(options));
  return sources;
}
