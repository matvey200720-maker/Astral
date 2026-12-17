/*
 * Режим RP на Majestic (04.12.2026, ведущая; сборочный флаг `RP_MODE_MAJESTIC_KINDS` в `rp-mode-channel.js`, первой идёт альфа 136).
 * Замена штатного файла своим пакетом на Majestic не видна (3 случая: 25.10, 28.11, 04.12), причина не установлена; пакеты
 * `astral_audio` и `astral_places` клиент пропускает явно (журнал игрока 15.12.2026, `majestic-skipped-packs.js`). Один найденный Majestic (без RAGE MP) или выбор «Majestic» включают
 * только виды из списка, остальное идёт прежним путём; носители (`update2.rpf`, полосы) на Majestic не ставятся. Подробно и что
 * проверено в игре — `docs/RP-MODE-ALPHA.md`, раздел «Majestic: всё, кроме одежды».
 *
 * Модуль грузится по вызову (`import()` из `rp-mode-channel.js` и `install-state-ipc.js`): строки журнала при старте не нужны, а потолок
 * старта мал (`tests/main-startup-imports.test.js`).
 */

import fs from "node:fs/promises";
import path from "node:path";
import { rpModeKindsOn, rpModeSettled } from "./rp-mode-channel.js";
import {
  MAJESTIC_SKIPPED_PACKS,
  isMajesticRoute,
} from "./majestic-skipped-packs.js";
import { trackedWorker } from "./worker-census.js";

const KIND_WORDS = Object.freeze({
  weapons: "оружие",
  clothing: "одежда",
  roads: "дороги",
  vegetation: "растительность",
  places: "места",
  overlays: "тату и бороды",
});

/** Причина, общая для журнала и документа. */
export const MAJESTIC_WHY =
  "замена штатного файла своим пакетом на Majestic не видна (3 случая: 25.10, 28.11, 04.12), причина не установлена";

/** Строка журнала `info`: режим включён на части видов. `why` — выбор человека или найденный клиент. */
export function majesticLine(why, kinds) {
  const names = kinds.map((kind) => KIND_WORDS[kind] ?? kind).join(", ");
  return `${why}: режим RP включён только для видов ${names} (контейнер в update.rpf), остальное — прежним путём; ${MAJESTIC_WHY}`;
}

/* ---------- строка при старте: что по записям установки стоит в `astral_weapons` (вариант А ведущей, 04.12.2026) ---------- */

/*
 * Ганпак, поставленный до обновления, лежит в своём пакете `astral_weapons` и сам в контейнер не переезжает (`RP_MIGRATE_ALPHA_DEFAULT = false`):
 * на Majestic его не видно, человеку надо поставить его заново. Окно об этом молчит (решения 1.0.2 и 23.11), поддержке — одна строка в журнале.
 */

const WORKER_URL = new URL("./rp-weapon-pack-worker.js", import.meta.url);
/** Сколько работ назвать по имени; остальные — числом. */
const LIST_MAX = 20;
/**
 * Памятка рядом с записями установки (04.12.2026, ведущая): у людей `install-state.json` бывает ~21 МБ, и разбирать его на каждом
 * запуске незачем. В памятке — размер и время файла, прочитанный список и когда строка была в журнале.
 */
export const NOTE_MEMO = "rp-weapon-pack-note.json";
const DAY_MS = 24 * 60 * 60 * 1000;
let noted = false;

const memoFiles = {
  async read(file) {
    try {
      return JSON.parse(await fs.readFile(file, "utf8"));
    } catch {
      return null;
    }
  },
  async write(file, memo) {
    try {
      await fs.writeFile(file, JSON.stringify(memo));
    } catch {
      /* памятка только экономит разбор: не записалась — в следующий раз файл разберётся снова */
    }
  },
};

const spawnWorker = (url, options) =>
  trackedWorker("rp-weapon-pack", url, options);

/** Записи установки разбираются в потоке (`rp-weapon-pack-worker.js`); поток не поднялся или упал — пустой список, в главном процессе файл не разбирается. */
export function readWeaponPackWorks(
  file,
  { workerUrl = WORKER_URL, spawn = spawnWorker, skipped = false } = {},
) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (works) => {
      if (done) return;
      done = true;
      resolve(Array.isArray(works) ? works : []);
    };
    let worker;
    try {
      worker = spawn(workerUrl, {
        workerData: { file, ...(skipped ? { skipped: true } : {}) },
      });
    } catch {
      finish([]);
      return;
    }
    worker.once("message", (works) => {
      finish(works);
      void Promise.resolve(worker.terminate?.()).catch(() => {});
    });
    worker.once("error", () => finish([]));
    worker.once("exit", () => finish([]));
  });
}

/** Строка `info`: оружие идёт контейнером, а в `astral_weapons` стоят работы, поставленные раньше. */
export function weaponPackLine(works) {
  const ids = [...new Set(works.map((work) => work.modId))];
  const more = ids.length > LIST_MAX ? ` и ещё ${ids.length - LIST_MAX}` : "";
  return `режим RP: оружие ставится контейнером в update.rpf, а в пакете astral_weapons по записям установки стоят работы, поставленные раньше (${ids.length}): ${ids.slice(0, LIST_MAX).join(", ")}${more}. На серверах RP их не видно, их нужно поставить заново: клиент RAGE MP пакеты astral_* не подключает, а на Majestic ${MAJESTIC_WHY}`;
}

/**
 * Не раньше, чем режим RP применён (`rpModeSettled`), и не больше раза за запуск: если оружие идёт контейнером, а по записям установки
 * в `astral_weapons` стоят работы, — одна строка `info` в журнал (`[install]`). Файл записей разбирается в потоке только тогда, когда
 * он изменился с прошлого разбора (размер или время); тот же файл — список из памятки, и строка тогда не чаще раза в сутки.
 * Пусто, оружие не контейнером или файла нет — строки нет. Ответ — строка или `null`.
 */
export async function noteWeaponPackStanding({
  withInstallState,
  env = process.env,
  settled = rpModeSettled,
  kindsOn = rpModeKindsOn,
  read = readWeaponPackWorks,
  stat = fs.stat,
  memo = memoFiles,
  now = Date.now,
  note = null,
} = {}) {
  if (noted) return null;
  noted = true;
  await settled();
  if (kindsOn(env).weapons !== true) return null;
  const { stateDir } = await withInstallState();
  const dir = path.resolve(String(stateDir || ""));
  const file = path.join(dir, "install-state.json");
  let mark;
  try {
    const info = await stat(file);
    mark = { size: info.size, mtimeMs: Math.trunc(info.mtimeMs) };
  } catch {
    return null;
  }
  const memoFile = path.join(dir, NOTE_MEMO);
  const last = await memo.read(memoFile);
  const same =
    last?.size === mark.size &&
    last?.mtimeMs === mark.mtimeMs &&
    Array.isArray(last?.works);
  const at = now();
  const since = at - Number(last?.notedAt || 0);
  if (same && since >= 0 && since < DAY_MS) return null;
  const works = same ? last.works : await read(file);
  const line = works.length ? weaponPackLine(works) : null;
  await memo.write(memoFile, { ...mark, works, notedAt: line ? at : 0 });
  if (!line) return null;
  if (note) note(line);
  else
    (await import("./app-log.js")).appLog.record({
      level: "info",
      source: "install",
      message: line,
    });
  return line;
}

export function resetWeaponPackNoteForTests() {
  noted = false;
  notedSkipped = false;
  skippedMemo.mark = "";
  skippedMemo.result = null;
}

/* ---------- работы, что стоят в пакетах, которые клиент Majestic пропускает (15.12.2026, `majestic-skipped-packs.js`) ---------- */

/*
 * Клиент Majestic явно пропускает `astral_audio` и `astral_places` («Skipping game DLC … not whitelisted»). Что поставлено туда раньше (режим Majestic выключен, выбран другой сервер, откат контейнера до
 * 15.12.2026), само в контейнер не переезжает. Окну об этом новых слов нет (запрет владельца 23.11.2026), поддержке уходит одна строка журнала.
 * Файл записей установки разбирается в потоке; список держится, пока размер и время файла те же.
 */
let standingSource = null;
let notedSkipped = false;
const skippedMemo = { mark: "", result: null };

/** Откуда брать папку записей установки (`withInstallState`, как у `noteWeaponPackStanding`); ставит проводка старта. */
export function setSkippedStandingSource(withInstallState) {
  standingSource =
    typeof withInstallState === "function" ? withInstallState : null;
}

/**
 * `{ astral_audio: [modId…], astral_places: [modId…] }` — какие работы по записям установки стоят в пакетах, которые Majestic пропускает; пустой ответ — выбран не Majestic, записей нет или файл не прочитался.
 * Только при режиме Majestic (`ASTRAL_RP_SERVER=majestic`); иначе файл не открывается.
 */
export async function skippedPackStanding({
  env = process.env,
  source = standingSource,
  read = readWeaponPackWorks,
  stat = fs.stat,
} = {}) {
  if (!isMajesticRoute(env) || typeof source !== "function") return {};
  let file;
  try {
    const { stateDir } = await source();
    file = path.join(
      path.resolve(String(stateDir || "")),
      "install-state.json",
    );
  } catch {
    return {};
  }
  let mark;
  try {
    const info = await stat(file);
    mark = `${file}|${info.size}|${Math.trunc(info.mtimeMs)}`;
  } catch {
    return {};
  }
  if (skippedMemo.mark === mark && skippedMemo.result)
    return skippedMemo.result;
  const works = await read(file, { skipped: true });
  const result = {};
  for (const { pack, modId } of works) {
    if (!MAJESTIC_SKIPPED_PACKS.includes(pack)) continue;
    result[pack] = [...new Set([...(result[pack] || []), String(modId)])];
  }
  skippedMemo.mark = mark;
  skippedMemo.result = result;
  return result;
}

/** Строка `info` для поддержки: Majestic пропускает пакет, а по записям установки в нём стоят работы. */
export function skippedPackLine(standing) {
  const parts = MAJESTIC_SKIPPED_PACKS.filter(
    (pack) => standing?.[pack]?.length,
  ).map(
    (pack) =>
      `${pack} (${standing[pack].length}): ${standing[pack].slice(0, LIST_MAX).join(", ")}${standing[pack].length > LIST_MAX ? ` и ещё ${standing[pack].length - LIST_MAX}` : ""}`,
  );
  if (!parts.length) return null;
  return `режим RP (Majestic): по записям установки в пакетах, которые клиент Majestic пропускает («Skipping game DLC … not whitelisted»), стоят работы — ${parts.join("; ")}. На сервере их не видно: места нужно поставить заново (контейнером в update.rpf), звук из студии на Majestic поставить нельзя`;
}

/** Не больше раза за запуск, после `rpModeSettled`: строка в журнал `[install]`. Ответ — строка или `null`. */
export async function noteSkippedPackStanding({
  settled = rpModeSettled,
  note = null,
  ...rest
} = {}) {
  if (notedSkipped) return null;
  notedSkipped = true;
  await settled();
  const line = skippedPackLine(await skippedPackStanding(rest));
  if (!line) return null;
  if (note) note(line);
  else
    (await import("./app-log.js")).appLog.record({
      level: "info",
      source: "install",
      message: line,
    });
  return line;
}
