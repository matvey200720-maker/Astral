/*
 * В выбранной копии игры нет `update\update.rpf`.
 *
 * Журнал игрока 09.12.2026 (1.0.29): цель — «Grant Theft Auto V (Astral)», вторая папка без `update\update.rpf`;
 * вода, эффекты и оружие отказывали сырым `ENOENT: no such file or directory, open '…\update\update.rpf'`, а чтение
 * архивов — английским «Archive was not found: update/update.rpf». Вторая папка Astral собирается из файлов исходной
 * игры один в один (`install-engine/linked-copy.js`), так что без файла в исходной игре его нет и в копии.
 *
 * Здесь — один перевод таких отказов в слова с кодом `ASTRAL_GAME_UPDATE_MISSING`. Он стоит на входе всех каналов
 * (`electron-boundary.js: handleIpc`), а не в каждом сборщике: сборщиков десятки и открывают файл они по-разному.
 * Отказ не угадывается — перед ним проверяется на диске: папка есть, в ней лежит игра (GTA5.exe или PlayGTAV.exe,
 * GTA5_Enhanced.exe), а `update\update.rpf` в ней нет. Иначе (файл на месте, или это чужая папка — рабочая папка
 * Astral, копия оригинала) ошибка идёт дальше как была.
 *
 * Код через IPC окну не доходит, а метка в конце текста доходит: окно говорит своё на языке человека
 * (`apps/web/src/utils/installFailure.js`, семейство «game-update-missing»). Метка — последнее в тексте, папка в ней
 * идёт до конца строки: в пути бывают пробелы («Grant Theft Auto V (Astral)»).
 *
 * Журнал игрока 10.12.2026 (1.0.31, папка игры без update.rpf): «Установить» отказывал сырым «Базовый RPF-архив для
 * проверки не найден: update/update.rpf» (план установки, пути в тексте нет, а окно шлёт только `targetId`), дым колёс —
 * «В update.rpf нет ядра частиц core.ypt», одежда — «Archive entry was not found: models/cdimages/streamedpeds_mp.rpf/…».
 * Поэтому признак шире (любое упоминание update.rpf и отказы чтения архивов игры — всё равно решает диск), папку можно
 * узнать и по цели (`resolve`: `findGame(targetId)` у `main.js`), а штатного файла базовой игры нет — отказ «копия игры
 * неполная» (`ASTRAL_GAME_INCOMPLETE`), без диска: такие записи лежат только в базовых архивах `x64*.rpf`.
 *
 * Тот же журнал, четыре минуты спустя: редукс каталога дошёл до записи и упал сырым «RPF entry not found:
 * common/data/dlclist.xml» (`install-engine/astral-layer.js: inspectAstralRegistrations`). Установка теперь проверяет
 * update.rpf на шаге «проверка игры», до плана и копий (`assertGameUpdatePresent`, `installer-ipc.js`), а update.rpf без
 * реестра DLC — отказ «update.rpf повреждён или не от этой игры» (`ASTRAL_GAME_UPDATE_BROKEN`), если файл на месте.
 *
 * Журнал игрока 11.12.2026 (1.0.29, Majestic): 09.12 update.rpf пропал, пока его держал у себя лаунчер Majestic, Astral собрал
 * архив заново и поставил поверх ещё 20 работ, а Majestic потом вернул свою копию — всё поставленное в игре пропало. Движок
 * больше не собирает пропавший update.rpf (`install-engine/direct-update-rebase.js`), а отказ говорит, что сделать: рядом
 * лаунчер RP (Majestic, RAGE MP) — закрыть его полностью и повторить (`ASTRAL_GAME_UPDATE_HELD holder=…`), нет — проверка
 * файлов игры (`ASTRAL_GAME_UPDATE_MISSING`).
 */

import fs from "node:fs/promises";
import path from "node:path";
import {
  RP_MODE_AUTO_ENV,
  RP_SERVER_ENV,
  findMajestic,
} from "./rp-mode-channel.js";

export const GAME_UPDATE_MISSING_CODE = "ASTRAL_GAME_UPDATE_MISSING";

/** Исполняемые файлы, по которым папка считается папкой игры. */
const GAME_EXECUTABLES = ["GTA5.exe", "PlayGTAV.exe", "GTA5_Enhanced.exe"];

/* `open 'D:\…\update\update.rpf'`, `stat '…'` и так далее: путь в кавычках, по нему видна и сама папка игры. */
const ENOENT_ON_UPDATE =
  /ENOENT[^\n]*?['"`]([^'"`\n]*[\\/]update[\\/]update\.rpf)['"`]/i;
/* Тексты движка и сборщиков без пути: помощник («Archive was not found»), сборка выборочного архива, слой Astral. */
const NAMED_WITHOUT_PATH =
  /Archive was not found:\s*update[\\/]update\.rpf|Не найден исходный RPF-архив[^\n]*update[\\/]update\.rpf|update[\\/]update\.rpf не найден/i;
/* Любое упоминание update.rpf («Базовый RPF-архив для проверки не найден: update/update.rpf» плана установки, «В update.rpf
   нет ядра частиц» дыма колёс) и отказы чтения архивов игры: без update.rpf они все — следствие, а решает диск. */
const MENTIONS_UPDATE = /update\.rpf/i;
const GAME_READ_REFUSAL =
  /Archive (?:entry )?was not found|RPF directory not found|RPF entry not found|Базовый RPF-архив для проверки не найден/i;
const UPDATE_TAIL = /[\\/]update[\\/]update\.rpf$/i;

const messageOf = (error) => String(error?.message ?? error ?? "");

/** Текст ошибки говорит о том, что `update\update.rpf` не открылся (ещё не проверено на диске). */
export function mentionsMissingUpdate(error) {
  const text = messageOf(error);
  return (
    ENOENT_ON_UPDATE.test(text) ||
    NAMED_WITHOUT_PATH.test(text) ||
    MENTIONS_UPDATE.test(text) ||
    GAME_READ_REFUSAL.test(text)
  );
}

/** Папка игры из пути в тексте `ENOENT`; пути нет — `null`. */
export function folderFromError(error) {
  const found = ENOENT_ON_UPDATE.exec(messageOf(error));
  return found ? found[1].replace(UPDATE_TAIL, "") : null;
}

async function isFile(file) {
  try {
    return (await fs.stat(file)).isFile();
  } catch {
    return false;
  }
}

/** `update\update.rpf` в папке игры: `"missing"` или `"present"`; в папке нет игры — `null`. */
async function updateRpfState(folder) {
  if (!folder) return null;
  const root = path.resolve(String(folder));
  const present = await Promise.all(
    GAME_EXECUTABLES.map((name) => isFile(path.join(root, name))),
  );
  if (!present.some(Boolean)) return null;
  return (await isFile(path.join(root, "update", "update.rpf")))
    ? "present"
    : "missing";
}

/** Папка игры, в которой нет `update\update.rpf`: `true`; нет самой игры или файл на месте — `false`. */
export async function lacksUpdateRpf(folder) {
  return (await updateRpfState(folder)) === "missing";
}

/** Отказ «в этой копии игры нет update\update.rpf»: слова для человека, код и папка в метке. */
export function gameUpdateMissingRefusal(folder, { cause = null } = {}) {
  const root = path.resolve(String(folder));
  const error = new Error(
    `В папке игры нет основного файла GTA V update\\update.rpf — восстановите его проверкой целостности в Steam, Epic Games или Rockstar Games Launcher и перезапустите Astral. Папка: ${root}. ${GAME_UPDATE_MISSING_CODE} folder=${root}`,
  );
  return Object.assign(error, {
    code: GAME_UPDATE_MISSING_CODE,
    folder: root,
    ...(cause ? { cause } : {}),
  });
}

export const isGameUpdateMissing = (error) =>
  error?.code === GAME_UPDATE_MISSING_CODE;

/**
 * Шаг «проверка игры» любой установки (`installer-ipc.js`): игра в папке есть, а `update\update.rpf` нет — отказ словами
 * до плана и копий. Почти любой пакет Astral пишет в update.rpf или регистрируется в нём (dlclist.xml), а игра без него
 * не запускается; раньше отказ приходил из середины записи сырым текстом движка.
 */
export async function assertGameUpdatePresent(folder, { holderOf } = {}) {
  if (await lacksUpdateRpf(folder))
    throw await missingRefusal(folder, { holderOf });
}

/* ---- update.rpf держит у себя лаунчер RP ---- */

export const GAME_UPDATE_HELD_CODE = "ASTRAL_GAME_UPDATE_HELD";

/** Кто держит update.rpf — имя в тексте журнала (окно называет его своими словами по метке `holder=`). */
const HOLDER_NAMES = Object.freeze({
  majestic: "Majestic Launcher",
  ragemp: "RAGE MP",
  both: "Majestic Launcher / RAGE MP",
});

/**
 * Лаунчер RP рядом — по решению режима RP при запуске (`rp-mode-channel.js: applyRpModeDefault`, строка журнала «найден
 * только Majestic»), без нового поиска клиентов: режим Majestic ставит `ASTRAL_RP_SERVER=majestic`, режим, включённый сам
 * (найден RAGE MP или выбрано «GTA 5 RP»), — `ASTRAL_RP_MODE_AUTO`; тогда Majestic ищется по его папке (оба клиента).
 * Ответ: `"majestic"`, `"ragemp"`, `"both"`; режим RP не включён — `null`.
 */
export async function updateHolder(
  env = process.env,
  { findMajestic: probe = findMajestic } = {},
) {
  if (
    String(env?.[RP_SERVER_ENV] ?? "")
      .trim()
      .toLowerCase() === "majestic"
  )
    return "majestic";
  if (!String(env?.[RP_MODE_AUTO_ENV] ?? "").trim()) return null;
  const majestic = await Promise.resolve()
    .then(probe)
    .then(Boolean, () => false);
  return majestic ? "both" : "ragemp";
}

/** Отказ «update.rpf держит у себя лаунчер RP»: слова для журнала, код, лаунчер и папка в метке (папка — до конца строки). */
export function gameUpdateHeldRefusal(folder, holder, { cause = null } = {}) {
  const root = path.resolve(String(folder));
  const who = Object.hasOwn(HOLDER_NAMES, holder) ? holder : "both";
  const name = HOLDER_NAMES[who];
  const error = new Error(
    `update.rpf нет на месте — его держит у себя ${name}: закройте ${name} полностью (и в трее) и повторите. Файл не вернулся — проверьте файлы игры в Steam или Rockstar Games Launcher. Astral архив заново не собирает: ${name} потом положил бы свою копию поверх, и поставленное пропало бы. Папка: ${root}. ${GAME_UPDATE_HELD_CODE} holder=${who} folder=${root}`,
  );
  return Object.assign(error, {
    code: GAME_UPDATE_HELD_CODE,
    holder: who,
    folder: root,
    ...(cause ? { cause } : {}),
  });
}

export const isGameUpdateHeld = (error) =>
  error?.code === GAME_UPDATE_HELD_CODE;

/**
 * «Вернуть GTA V без модов» (ведущая, 11.12.2026: единообразно с установкой): update.rpf нет, а рядом лаунчер RP — отказ
 * «держит у себя» до записи. Иначе сброс положил бы свой оригинал, а лаунчер потом вернул бы поверх свою копию — как с
 * установкой 09.12. Лаунчера рядом нет — сброс идёт: оригинал на место пропавшего файла и есть починка.
 */
export async function assertUpdateNotHeld(
  folder,
  { holderOf = updateHolder } = {},
) {
  if (!(await lacksUpdateRpf(folder))) return;
  const holder = await Promise.resolve()
    .then(() => holderOf())
    .catch(() => null);
  if (holder) throw gameUpdateHeldRefusal(folder, holder);
}

/** Нет update.rpf в папке игры: рядом лаунчер RP — «держит у себя», нет — «нет основного файла». Сбой поиска — второе. */
async function missingRefusal(
  folder,
  { cause = null, holderOf = updateHolder } = {},
) {
  const holder = await Promise.resolve()
    .then(() => holderOf())
    .catch(() => null);
  return holder
    ? gameUpdateHeldRefusal(folder, holder, { cause })
    : gameUpdateMissingRefusal(folder, { cause });
}

/* ---- update.rpf на месте, но без реестров игры ---- */

export const GAME_UPDATE_BROKEN_CODE = "ASTRAL_GAME_UPDATE_BROKEN";

/* Реестр DLC `common/data/dlclist.xml` есть в любом update.rpf игры: путь от `common/` — раскладка update.rpf (у базового
   common.rpf запись `common:/data/dlclist.xml`). Архив открылся, а записи нет — update.rpf повреждён или подменён файлом
   не от этой игры. Про content.xml update.rpf говорит слой Astral (`install-engine/astral-layer.js`): там известно, какой
   архив читали, а по одному тексту `content.xml` не отличить от пакета DLC. */
const UPDATE_REGISTRY_MISSING =
  /(?:RPF entry not found|Archive entry was not found):\s*(?:update:\/)?(common\/data\/dlclist\.xml)/i;

/** Реестр update.rpf, которого не оказалось в открытом архиве; не тот отказ — `null`. */
export function missingUpdateRegistry(error) {
  const found = UPDATE_REGISTRY_MISSING.exec(messageOf(error));
  return found ? found[1].toLowerCase() : null;
}

/** Отказ «update.rpf повреждён или не от этой игры»: слова для журнала, код и запись в метке (последняя в тексте). */
export function gameUpdateBrokenRefusal(
  entry,
  folder = null,
  { cause = null } = {},
) {
  const root = folder ? path.resolve(String(folder)) : null;
  const error = new Error(
    `update.rpf повреждён или не от этой игры: в нём нет ${entry} — проверьте целостность файлов игры в Steam, Epic Games или Rockstar Games Launcher и перезапустите Astral.${root ? ` Папка: ${root}.` : ""} ${GAME_UPDATE_BROKEN_CODE} entry=${entry}`,
  );
  return Object.assign(error, {
    code: GAME_UPDATE_BROKEN_CODE,
    entry,
    ...(root ? { folder: root } : {}),
    ...(cause ? { cause } : {}),
  });
}

export const isGameUpdateBroken = (error) =>
  error?.code === GAME_UPDATE_BROKEN_CODE;

/* ---- Копия игры неполная: нет штатного файла базовой игры ---- */

export const GAME_INCOMPLETE_CODE = "ASTRAL_GAME_INCOMPLETE";

/* Запись базового архива игры: `x64v:/models/…` (журнал игрока 10.12.2026: одежда в «Оружие в руках»), `common:/data/…`, или путь
   от `models/`, `levels/`, `anim/` без архива — такие лежат только в базовых `x64a…x64w.rpf` и `common.rpf`. В update.rpf и
   пакетах DLC (`update:/x64/…`, `x64/…`, `common/…`) записи переделывают редуксы (окно: «game-file-missing»). Нет записи
   базового архива — копия игры урезана или недокачана. */
const STOCK_ENTRY_MISSING =
  /Archive entry was not found:\s*((?:(?:x64[a-z]|common):\/|(?:models|levels|anim)\/)[^\s'"`]+)/i;
const TRAILING_PUNCTUATION = /[.,;:)'"»]+$/;

/** Запись базового архива игры, которой нет; не тот отказ — `null`. */
export function missingStockEntry(error) {
  const found = STOCK_ENTRY_MISSING.exec(messageOf(error));
  return found ? found[1].replace(TRAILING_PUNCTUATION, "") : null;
}

/** Отказ «копия игры неполная»: слова для журнала, код и запись в метке (последняя в тексте). */
export function gameIncompleteRefusal(entry, { cause = null } = {}) {
  const error = new Error(
    `Копия игры неполная: в архивах GTA V нет штатного файла ${entry} — восстановите игру проверкой целостности в Steam, Epic Games или Rockstar Games Launcher и перезапустите Astral. ${GAME_INCOMPLETE_CODE} entry=${entry}`,
  );
  return Object.assign(error, {
    code: GAME_INCOMPLETE_CODE,
    entry,
    ...(cause ? { cause } : {}),
  });
}

export const isGameIncomplete = (error) => error?.code === GAME_INCOMPLETE_CODE;

/* Подсказки, где искать папку игры: строка — `gameRoot` из запроса окна; объект — `{ hint, resolve }`, где `resolve()`
   отдаёт папку цели (окно шлёт только `targetId`: установка, план), `holderOf()` — кто держит update.rpf (тесты; по умолчанию
   `updateHolder`). */
function hintsOf(hints) {
  if (typeof hints === "string" || hints === null || hints === undefined)
    return { hint: hints ?? null, resolve: null, holderOf: undefined };
  return {
    hint: hints.hint ?? null,
    resolve: hints.resolve ?? null,
    holderOf: hints.holderOf,
  };
}

/**
 * Ошибка канала — отказом «нет update\update.rpf» (рядом лаунчер RP — «держит у себя»), если это он и диск это подтверждает; update.rpf на месте, но без реестра
 * DLC — «update.rpf повреждён»; нет штатного файла базовой игры — «копия игры неполная»; иначе та же ошибка. Папка ищется по порядку: путь в тексте, `error.gameRoot`, `gameRoot`
 * запроса, папка цели (`resolve`, только если раньше не нашлось).
 */
export async function asGameUpdateMissing(error, hints = null) {
  if (
    isGameUpdateMissing(error) ||
    isGameUpdateHeld(error) ||
    isGameIncomplete(error) ||
    isGameUpdateBroken(error)
  )
    return error;
  const registry = missingUpdateRegistry(error);
  if (mentionsMissingUpdate(error) || registry) {
    const { hint, resolve, holderOf } = hintsOf(hints);
    const seen = new Set();
    const tryFolder = async (folder) => {
      if (typeof folder !== "string" || !folder || seen.has(folder))
        return null;
      seen.add(folder);
      const state = await updateRpfState(folder);
      if (state === "missing")
        return missingRefusal(folder, { cause: error, holderOf });
      if (state === "present" && registry)
        return gameUpdateBrokenRefusal(registry, folder, { cause: error });
      return null;
    };
    for (const folder of [folderFromError(error), error?.gameRoot, hint]) {
      const refusal = await tryFolder(folder);
      if (refusal) return refusal;
    }
    if (typeof resolve === "function") {
      const folder = await Promise.resolve()
        .then(resolve)
        .catch(() => null);
      const refusal = await tryFolder(folder);
      if (refusal) return refusal;
    }
  }
  const entry = missingStockEntry(error);
  return entry ? gameIncompleteRefusal(entry, { cause: error }) : error;
}
