/*
 * `crashcontext.log` игры (09.12.2026): рядом с дампом фатальной ошибки GTA V (`%LOCALAPPDATA%\Rockstar Games\GTAV\CrashLogs`) игра пишет небольшой текст — состояние в момент падения.
 * Он не называет ресурс, который грузился (запросы потоковой загрузки — только числом), зато говорит, КОГДА и НА ЧЁМ игра упала: сколько прожила, какой скрипт и какое окно работали, открыта
 * ли сеть, не кончилась ли память, какие хранилища ресурсов забиты и какие наши контейнеры `astral_*` смонтированы. Для поддержки этого хватает, чтобы отличить раннюю загрузку от игры на
 * сервере и увидеть, что хранилища у предела, ещё до разбора дампа.
 *
 * Только чтение: файл маленький (сотни килобайт), читается целиком и не дольше потолка размера. Дамп `.dmp` здесь не читается. Папки нет или файла нет — `null`.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { gameCrashLogsDir } from "./client-logs.js";

export const CRASH_CONTEXT_NAME = "crashcontext.log";
/** Файл больше — не читаем: на настоящих падениях он 150–200 КБ. */
export const CRASH_CONTEXT_MAX_BYTES = 2 * 1024 * 1024;
/** Хранилище считается забитым с этой доли; совсем маленькие (на единицу-две записи) не в счёт. */
export const STORE_FULL_PERCENT = 90;
const STORE_MIN_SIZE = 100;
const ASTRAL_PACKS_LISTED = 12;

const SECTION = /^=+\s*([A-Z][A-Z ]*?)\s*=+\s*$/;

function sectionsOf(text) {
  const result = new Map();
  let name = "HEADER";
  let lines = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const match = SECTION.exec(raw.trim());
    if (match) {
      result.set(name, lines);
      name = match[1];
      lines = [];
    } else lines.push(raw);
  }
  result.set(name, lines);
  return result;
}

/** Строка хранилищ склеена без разделителей: `Имя, размер, занято` подряд, следующее имя сразу за числом. */
function storesOf(lines) {
  const stores = [];
  const text = lines.join("\n");
  for (const match of text.matchAll(/([A-Za-z][A-Za-z0-9]*), (\d+), (\d+)/g)) {
    const size = Number(match[2]);
    const used = Number(match[3]);
    if (size >= STORE_MIN_SIZE)
      stores.push({
        name: match[1],
        size,
        used,
        percent: Math.round((used / size) * 100),
      });
  }
  return stores;
}

/** Разбор текста `crashcontext.log` в короткую запись. Незнакомые разделы пропускаются: формат правят обновления игры. */
export function parseCrashContext(text) {
  const sections = sectionsOf(text);
  const system = (sections.get("SYSTEM INFO") || []).join("\n");
  const streaming = (sections.get("STREAMING INFO") || []).join("\n");
  const network = (sections.get("NETWORK INFO") || []).join("\n");
  const scaleform = (sections.get("SCALEFORM INFO") || []).join("\n");
  const scripts = (sections.get("SCRIPT THREAD INFO") || []).join("\n");

  const time = /System Time \((\d+)h (\d+)m (\d+)s\)/.exec(system);
  const yes = (source, label) => {
    const match = new RegExp(`${label}\\s*:\\s*(Yes|No)`, "i").exec(source);
    return match ? match[1].toLowerCase() === "yes" : null;
  };
  const packs = [];
  for (const line of sections.get("PACK INFO") || []) {
    const match = /^0x[0-9A-Fa-f]+ : (.+?)\s*$/.exec(line);
    if (match) packs.push(match[1]);
  }
  const astral = [...new Set(packs.filter((name) => /^astral/i.test(name)))];
  const requests = /Streaming Requests \((\d+)\)/.exec(system);
  const queued = /Loading Requested\s*:\s*(\d+)/.exec(streaming);
  return {
    state: /^Game State\s*:\s*(.+?)\s*$/m.exec(system)?.[1] || "",
    uptimeSec: time
      ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3])
      : null,
    frame: Number(/^Frame \((\d+)\)/m.exec(system)?.[1] ?? NaN),
    streamingRequests: requests ? Number(requests[1]) : null,
    loadingRequested: queued ? Number(queued[1]) : null,
    outOfMemory: yes(streaming, "Is Out of memory"),
    networkOpen: network
      ? yes(network, "Network Open") === true ||
        yes(network, "Network Opening") === true ||
        yes(network, "Game In Progress") === true
      : null,
    scripts: [...scripts.matchAll(/scr:\s*([A-Za-z0-9_]+)/g)].map(
      (match) => match[1],
    ),
    movies: [...scaleform.matchAll(/Filename\(([^)]+)\)/g)].map(
      (match) => match[1],
    ),
    lastMovie: /Last Movie\s*:\s*(\S+)/.exec(scaleform)?.[1] || "",
    stores: storesOf(sections.get("ASSET STORES INFO") || []).filter(
      (store) => store.name !== "Store",
    ),
    packs: { count: packs.length, astral },
  };
}

const yesNo = (value, yesText, noText) =>
  value === true ? yesText : value === false ? noText : "";

/** Строки для отчёта поддержки (по-русски): состояние, загрузка, забитые хранилища, наши смонтированные контейнеры. */
export function crashContextLines(context) {
  if (!context) return [];
  const lines = [];
  const state = [
    context.state || "состояние не названо",
    context.uptimeSec === null ? "" : `${context.uptimeSec} с`,
    Number.isFinite(context.frame) ? `кадр ${context.frame}` : "",
    context.scripts.length ? `скрипт ${context.scripts.join(", ")}` : "",
    context.movies.length
      ? `окна ${context.movies.slice(0, 4).join(", ")}`
      : "",
    yesNo(context.networkOpen, "сеть открыта", "сеть не открыта"),
  ].filter(Boolean);
  lines.push(`игра: ${state.join(", ")}`);
  const loading = [
    context.streamingRequests === null
      ? ""
      : `запросов загрузки ${context.streamingRequests}`,
    context.loadingRequested === null ? "" : `ждёт ${context.loadingRequested}`,
    yesNo(context.outOfMemory, "память кончилась", "память не кончилась"),
  ].filter(Boolean);
  if (loading.length) lines.push(`загрузка: ${loading.join(", ")}`);
  const full = context.stores
    .filter((store) => store.percent >= STORE_FULL_PERCENT)
    .sort((a, b) => b.percent - a.percent);
  if (full.length)
    lines.push(
      `хранилища ресурсов заполнены от ${STORE_FULL_PERCENT} %: ${full.map((store) => `${store.name} ${store.used}/${store.size} (${store.percent} %)`).join("; ")}`,
    );
  if (context.packs.count) {
    const names = context.packs.astral;
    lines.push(
      `паков смонтировано ${context.packs.count}; наших astral_*: ${names.length}${names.length ? ` (${names.slice(0, ASTRAL_PACKS_LISTED).join(", ")}${names.length > ASTRAL_PACKS_LISTED ? ", …" : ""})` : ""}`,
    );
  }
  return lines;
}

/** Одна строка для журнала Astral: то же, что строки отчёта, через «; ». */
export const crashContextSummary = (context) =>
  crashContextLines(context).join("; ");

/**
 * Читает `crashcontext.log` из папки CrashLogs игры. `sinceMs` — не старше. Возвращает `{ file, mtimeMs, size, context }` или `null`. Ошибка чтения не бросается: падение запишется и без контекста.
 */
export async function readCrashContext({
  env = process.env,
  sinceMs = 0,
  fsImpl = fs,
} = {}) {
  const dir = gameCrashLogsDir(env);
  if (!dir) return null;
  const file = path.join(dir, CRASH_CONTEXT_NAME);
  try {
    const info = await fsImpl.stat(file);
    if (
      !info.isFile() ||
      info.mtimeMs < sinceMs ||
      info.size > CRASH_CONTEXT_MAX_BYTES
    )
      return null;
    const context = parseCrashContext(await fsImpl.readFile(file, "utf8"));
    return {
      file: CRASH_CONTEXT_NAME,
      mtimeMs: info.mtimeMs,
      size: info.size,
      context,
    };
  } catch {
    return null;
  }
}
