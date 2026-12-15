/*
 * Зал арены мода для редактора (Хелпер 7, 25.10.2026): «Редактировать» у арены каталога открывает готовый зал самого мода — его
 * модели и его листы поверх зала игры, — а не штатную арену сервера.
 *
 * Зал собирает тот же конвейер, что рисует кадр каталога (`arena-hall-cover.js`: файлы мода → папка зала → провайдер → сцена
 * ARS1), только нужна одна сцена — «внутри» — и у материалов остаются игровые имена листов мода (`sheet`, `mine`), по которым
 * редактор красит. Файлы мода берутся из пакета каталога доверенным путём (подпись, размер и sha256 каждого файла, разрешённые
 * хосты — `downloadSignedPackage`, как у остальных частей): сначала скачивание в кэш загрузок (тот же пакет потом ставит
 * установка), потом сборка. Окну уходят сцена и листы — не файлы мода: пакет арены — сотни мегабайт.
 *
 * Арена Majestic (28.10.2026, круг 5): зал из ПАПКИ — файлы стандартной арены сервера рядом с приложением и файлы мода поверх (`arena-hall-cover.js: ARENA_COVER_VENUE`);
 * игра ему не нужна. Папка в поставке — часть арены (оболочки, словари, типы): модели мода и его листы в зале есть, мелкой расстановки сервера — нет.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { downloadSignedPackage } from "@modovik/install-engine";

import { ARENA_COVER_VENUE, arenaHallCover } from "./arena-hall-cover.js";
import { modNamesOf } from "./part-sheets.js";

/** Файлы мода, из которых собирается зал: модели, словари и расстановка. */
export const ARENA_MOD_HALL_FILES = /\.(ydr|yft|ydd|ytd|ytyp)$/i;

const MOD_ID = /^[a-z0-9][a-z0-9._-]{0,95}$/i;
/* Зал мода — до пары сотен мегабайт файлов (314 — 83 МБ, Sakura — 132 МБ); с запасом, но не весь диск. */
const MAX_BYTES = 640 * 1024 * 1024;

/*
 * Отказы зала (27.11.2026): у каждой причины свой код из закрытого списка, слова человеческие, а технический текст (что ответил поставщик зала, ошибка диска) едет отдельно в `detail` —
 * окну он нужен для журнала, игроку не показывается. Прежде любой сбой сборки сводился к «у арены нет зала»: «нет зала» теперь только когда в пакете нечего собирать.
 * Окно, умеющее читать отказ значением, просит `refusals: "result"` и получает `{ refused: { code, message, cause?, detail? } }`; остальные (редактор арены, прежние окна) по-прежнему
 * получают ошибку с этими же словами.
 */
export const ARENA_REFUSAL_CODES = Object.freeze([
  "ARENA_GAME", // игры нет
  "ARENA_GAME_ARCHIVES", // игра есть, файлов, из которых строится зал, в её папке нет
  "ARENA_GAME_KEYS", // игра есть, ключи для чтения её файлов не подготовились
  "ARENA_GAME_READ", // игра есть, файлы на месте, но не прочитались
  "ARENA_PACKAGE",
  "ARENA_TOO_LARGE",
  "ARENA_NO_HALL", // в пакете арены нет того, из чего собирается зал
  "ARENA_NO_CATALOG",
  "ARENA_FAILED", // сбой, которого мы не знаем
]);

const NO_HALL_WORDS = "У этой арены нет зала, который можно открыть: останется штатная арена сервера.";
const failedWords = (cause) => (cause ? `Не удалось собрать зал арены: ${cause}` : "Не удалось собрать зал арены.");

function refusal(code, message, detail = "") {
  const error = new Error(message);
  error.code = code;
  if (detail) error.detail = String(detail);
  return error;
}

/**
 * Причина «словами» из текста чужой ошибки: только русская фраза нашего кода и без путей диска. Английские тексты движка и `ENOENT` с путём к папке игры
 * игроку не идут — они остаются в `detail`.
 */
export function plainCause(text) {
  const words = String(text || "").replace(/\s+/g, " ").trim();
  if (!words || !/[а-яё]/i.test(words) || /[A-Za-z]:[\\/]|\\\\|\/(?:Users|home)\//.test(words)) return "";
  return words.slice(0, 200);
}

/** Сбой без известной причины: «не удалось собрать зал», с причиной словами, если она есть, и с техническим текстом в `detail`. */
function failure(cause, detail) {
  const error = refusal("ARENA_FAILED", failedWords(cause), detail);
  if (cause) error.humanCause = cause;
  return error;
}

/**
 * Отказ значением для окна: `{ code, message, cause?, detail? }`. Ошибка с кодом из списка — как есть; любая другая (диск, сеть, сбой движка) — `ARENA_FAILED`, а не «нет зала».
 * `cause` — у `ARENA_FAILED` причина словами (только если её можно показать человеку), `detail` — технический текст не длиннее 600 знаков.
 */
export function arenaRefusalOf(error) {
  const code = String(error?.code || "");
  if (ARENA_REFUSAL_CODES.includes(code)) {
    return {
      code,
      message: String(error.message || ""),
      ...(error.humanCause ? { cause: String(error.humanCause) } : {}),
      ...(error.detail ? { detail: String(error.detail).slice(0, 600) } : {}),
    };
  }
  const text = String(error?.message || error || "");
  const cause = plainCause(text);
  return { code: "ARENA_FAILED", message: failedWords(cause), ...(cause ? { cause } : {}), ...(text ? { detail: text.slice(0, 600) } : {}) };
}

/**
 * Зал не собрался (`build` ответил `null`), а `problems` — что он сказал по дороге (`arena-hall-cover.js: deps.onError`). Зал игры (`stadium`) не собрался оттого, что поставщик зала
 * ответил «нет» (`hallStatus`: `unavailable` — файлов игры в папке нет, `failed` — они не прочитались) — это файлы игры, а не отсутствие зала. Другой сбой по дороге — «не удалось».
 * Ни слова по дороге — собирать было не из чего (в пакете нет моделей зала): это и есть «у арены нет зала».
 */
function absentHall(problems, server) {
  const files = server === "majestic" ? null : problems.find((problem) => problem?.hallStatus === "unavailable" || problem?.hallStatus === "failed");
  if (files) {
    const missing = files.hallStatus === "unavailable";
    return refusal(
      missing ? "ARENA_GAME_ARCHIVES" : "ARENA_GAME_READ",
      missing ? "В папке вашей игры нет файлов, из которых строится зал арены." : "Файлы вашей игры не удалось прочитать, зал арены не собрался.",
      files.hallReason || files.message,
    );
  }
  if (problems.length) return failure("", problems.map((problem) => String(problem?.message || problem)).join("; "));
  return refusal("ARENA_NO_HALL", NO_HALL_WORDS);
}

/** Поза первого взгляда зала мода (`{ eye, yaw, pitch, fov }`) или `null`. */
export function firstLook(server, views) {
  const pose = server === "majestic" ? views?.cover : views?.coverPool?.[0];
  return Array.isArray(pose?.eye) && pose.eye.length === 3 ? pose : null;
}

const arrayBufferOf = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/**
 * Зал из файлов мода: `{ server, scene, sheets: [{ key, bytes }], named: [{ name, key, uses }], stats }` или `null` — зала у этой
 * арены нет (Majestic: свой интерьер, в игре его нет) или он не собрался. Байты — `ArrayBuffer`, как ждёт окно.
 * `files` — `[{ name, bytes }]`, `source` — `{ root, keys }` игры, `deps` — подмена зависимостей зала для проверок, `onError(ошибка)` — что сказал сборщик, пока не собрал (почему `null`).
 */
export async function buildArenaModHall({ files = [], server = "gta5rp", source, cacheRoot, deps = {}, onError = null } = {}) {
  const own = files.filter((file) => ARENA_MOD_HALL_FILES.test(String(file?.name || "")) && file.bytes?.length);
  if (!own.length) return null;
  const names = await (deps.modNames || modNamesOf)({ files: own });
  const hall = await arenaHallCover({
    files: own,
    server,
    source,
    deps: { ...(cacheRoot ? { cacheRoot } : {}), ...(onError ? { onError } : {}), ...deps },
    parts: ["inside"],
    venues: ARENA_COVER_VENUE,
    modSheets: new Set(names),
  });
  if (!hall?.inside) return null;
  return {
    server,
    scene: arrayBufferOf(hall.inside.bytes),
    sheets: hall.inside.sheets.map((sheet) => ({ key: sheet.key, bytes: arrayBufferOf(sheet.bytes) })),
    named: hall.inside.named || [],
    stats: hall.inside.stats,
    /* Первый взгляд живого кадра — поза обложки (14.12.2026: на звезду): у стадиона GTA 5 RP — первая из `coverPool` (`arena-stadium-views.js: withStarCover`),
       у зала Majestic — `cover` планировщика (`arena-view-plan.js: planMajesticViews`, широкий кадр на звезду). Нет плана — окно ставит глаз описи. */
    ...(firstLook(server, hall.views) ? { pose: firstLook(server, hall.views) } : {}),
  };
}

/* Последний собранный зал: повторное открытие того же мода в сеансе не пересобирает. */
let last = null;

/**
 * `input` — `{ manifest, baseUrl, server }` (манифест и адрес пакета — из разрешения на скачивание каталога), `deps` — `{ stateDir,
 * downloadsDir, publicKey, allowedHosts, allowInsecureLocalhost, source: { root, keys }, download?, build? }`.
 */
export async function readArenaModHall(input, context, deps) {
  const manifest = input?.manifest;
  const id = String(manifest?.id || "");
  if (!MOD_ID.test(id) || !manifest?.version) throw refusal("ARENA_PACKAGE", "У этой арены нет пакета.");
  /* Зал GTA 5 RP — модели игры; зал Majestic — папка стандартной арены сервера, игра ему не нужна. */
  if (!deps?.source?.root && (input?.server || "gta5rp") !== "majestic") throw refusal("ARENA_GAME", "Зал мода собирается из файлов вашей игры — подключите GTA V.");
  const key = `${id}@${manifest.version}`;
  if (last?.key === key && last.server === (input.server || "gta5rp")) return last.result;
  const downloaded = await (deps.download || downloadSignedPackage)({
    manifest,
    baseUrl: String(input?.baseUrl || ""),
    publicKey: deps.publicKey,
    stateDir: deps.stateDir,
    downloadsDir: deps.downloadsDir || null,
    allowInsecureLocalhost: Boolean(deps.allowInsecureLocalhost),
    allowedHosts: deps.allowedHosts ?? null,
    onProgress: context?.onProgress || null,
  });
  const root = path.resolve(downloaded.packageRoot);
  const files = [];
  let total = 0;
  for (const file of downloaded?.manifest?.files || manifest.files || []) {
    if (!file?.source || file.action === "delete") continue;
    const entry = String(file.entry || file.target || "");
    const name = entry.split(/[\\/]/).pop();
    if (!ARENA_MOD_HALL_FILES.test(name)) continue;
    const from = path.resolve(root, file.source);
    if (!from.startsWith(root + path.sep)) continue;
    const bytes = await fs.readFile(from);
    total += bytes.byteLength;
    if (total > MAX_BYTES) throw refusal("ARENA_TOO_LARGE", "Файлы арены слишком большие для мастерской.");
    files.push({ name, bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) });
  }
  const server = input.server || "gta5rp";
  /* Что сказал сборщик по дороге (первые 50 слов): по ним «зала нет» отличается от «файлы игры не читаются» и от неизвестного сбоя (`absentHall`). */
  const problems = [];
  const result = await (deps.build || buildArenaModHall)({
    files,
    server,
    source: deps.source,
    cacheRoot: deps.cacheRoot,
    onError: (problem) => {
      if (problems.length < 50) problems.push(problem);
    },
  });
  if (!result) throw absentHall(problems, server);
  last = { key, server, result };
  return result;
}

/**
 * Ответ канала зала окну (27.11.2026): то же чтение (`readArenaModHall`) с проверками до него — каталог, игра, ключи архивов. Не нашлась игра — `ARENA_GAME`, ключи не подготовились — `ARENA_GAME_KEYS`.
 * Окно с `request.refusals === "result"` получает отказ ЗНАЧЕНИЕМ `{ refused: { code, message, cause?, detail? } }`: код через мост окна ошибкой не доезжает, а по тексту причину не разобрать.
 * Остальные (редактор арены мода, прежние окна) — ошибку со словами, как раньше.
 * `env` — `{ catalogPackages, installOptions, discoverGames, provisionArchiveSupport, context, readHall? }`; всё из главного процесса, в проверках подменяется.
 */
export async function answerArenaModHall(input, env) {
  const request = input && typeof input === "object" ? input : {};
  try {
    return await readHallFor(request, env);
  } catch (error) {
    if (request.refusals !== "result") throw error;
    return { refused: arenaRefusalOf(error) };
  }
}

async function readHallFor(request, env) {
  if (!env.catalogPackages) throw refusal("ARENA_NO_CATALOG", "Каталог недоступен в этой сборке.");
  const storage = await env.installOptions();
  const trust = env.catalogPackages();
  const game = (await env.discoverGames()).find((item) => item?.path);
  const needsGame = request.server !== "majestic";
  /* Зал Majestic — из папки сервера: игра ему не нужна (`readArenaModHall`). */
  if (!game && needsGame) throw refusal("ARENA_GAME", "Установка GTA V не найдена.");
  let support;
  try {
    support = await env.provisionArchiveSupport({ stateDir: storage.stateDir });
  } catch (error) {
    /* Ключи нужны залу из игры; у Majestic их сбой — не «файлы игры», пусть идёт как есть. */
    if (!needsGame) throw error;
    throw refusal("ARENA_GAME_KEYS", "Не удалось подготовить ключи для чтения файлов игры.", error?.message);
  }
  return (env.readHall || readArenaModHall)(request, env.context(), {
    stateDir: storage.stateDir,
    downloadsDir: storage.downloadsDir,
    publicKey: await trust.publicKey(),
    allowedHosts: trust.allowedHosts,
    allowInsecureLocalhost: trust.allowInsecureLocalhost,
    source: { root: game?.path || "", keys: support.directory },
    cacheRoot: path.join(storage.stateDir, "arena-editor", "mod-hall"),
  });
}

/** Для тестов: забыть последний зал. */
export function forgetArenaModHall() {
  last = null;
}
