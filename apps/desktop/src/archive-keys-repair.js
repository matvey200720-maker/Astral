/*
 * Повреждённый файл набора ключей ArchiveFix (журнал игрока 17.12.2026, Astral 1.0.39).
 *
 * Подготовка игры прошла, а помощник отказал: «RPF key checksum mismatch: gtav_ng_encrypt_luts.dat» — хосты оружия и одежды не встали.
 * Поставка набора (`provisionArchiveSupport`) такого не видит: она сверяет файл по отпечатку (размер, время правки, номер записи), а
 * скачанному файлу отпечаток выдаёт сама закачка по сумме потока (`rememberSha256`) — на диск она при этом не смотрит. Файл, что сменился
 * на диске под тем же размером, считался готовым, помощник читал его целиком и расходился с закреплённой суммой. Дальше никто не чинил:
 * «Подготовить набор» отвечал «готово», в окне набор оставался «не тот», установка падала сырой строкой. Чем файл стал плохим — по журналу
 * не доказано (подготовка игры молча глотает отказ поставки, журнал об этом молчал), чинится то, что доказано: сверка читает диск.
 *
 * Модуль грузится по вызову (`import()`), не на старте: потолок исходников старта главного процесса — `tests/main-startup-imports.test.js`.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { sha256File as diskSha256 } from "@modovik/install-engine";
import { forgetSha256 } from "@modovik/install-engine/file-fingerprint.js";
import { appLog } from "./app-log.js";
import {
  ARCHIVE_SUPPORT_FILES,
  archiveKeysDirectoryOverride,
  archiveSupportDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";

const KEY_MISMATCH = /RPF key checksum mismatch:\s*([\w.-]+)/i;
const LUTS = "gtav_ng_encrypt_luts.dat";

/** Имя файла набора из отказа помощника («RPF key checksum mismatch: …»); не наш файл или другой отказ — `null`. */
export function archiveKeyMismatchOf(error, files = ARCHIVE_SUPPORT_FILES) {
  const named = KEY_MISMATCH.exec(String(error?.message ?? error ?? ""))?.[1];
  return named && files.some(({ name }) => name === named) ? named : null;
}

/** Сверка с диска, мимо отпечатков: размер и SHA-256 прочитанного файла. */
async function matchesOnDisk(directory, { name, size, sha256 }) {
  const file = path.join(directory, name);
  forgetSha256(file);
  try {
    return (
      (await fs.stat(file)).size === size && (await diskSha256(file)) === sha256
    );
  } catch {
    return false;
  }
}

/**
 * Чинит названные файлы набора (без имён — весь набор): сверяет их с диска, плохие убирает и докачивает.
 * `{ status, repaired, still }`: `repaired` — что оказалось плохим и поставлено заново, `still` — что и после поставки не сошлось
 * (сама поставка при сбое сети бросает, как `provisionArchiveSupport`). Целый файл не трогается: так ведёт себя гонка, когда соседний
 * поток успел поставить файл между отказом помощника и ремонтом, — повтор помощника просто пройдёт.
 */
export async function repairArchiveSupport({
  names = [],
  stateDir,
  fetchImpl = globalThis.fetch,
  signal = null,
  files = ARCHIVE_SUPPORT_FILES,
  retryDelayMs = 1500,
  background = false,
} = {}) {
  /* Каталог из `MODOVIK_RPF_KEYS_DIR` (стенды): чужой набор не правится и не качается. */
  if (archiveKeysDirectoryOverride())
    return { status: "external", repaired: [], still: [] };
  const directory = archiveSupportDirectory();
  const wanted = names.length
    ? files.filter(({ name }) => names.includes(name))
    : files;
  const damaged = [];
  for (const source of wanted) {
    if (await matchesOnDisk(directory, source)) continue;
    const file = path.join(directory, source.name);
    await fs.rm(file, { force: true }).catch(() => {});
    await fs
      .rm(`${file}.${source.sha256}.part`, { force: true })
      .catch(() => {});
    damaged.push(source.name);
  }
  if (!damaged.length) return { status: "intact", repaired: [], still: [] };
  const provisioned = await provisionArchiveSupport({
    stateDir,
    fetchImpl,
    signal,
    scope: "full",
    files,
    retryDelayMs,
    background,
  });
  const still = [];
  for (const source of wanted) {
    if (
      damaged.includes(source.name) &&
      !(await matchesOnDisk(directory, source))
    )
      still.push(source.name);
  }
  return {
    ...provisioned,
    repaired: damaged.filter((name) => !still.includes(name)),
    still,
  };
}

/**
 * Слова про повреждённый файл набора: ими отвечает установка, когда файл не сошёлся и заново не встал. Окно узнаёт их по тексту
 * (`apps/web/src/utils/installFailure.js`, семейство `archive-keys-damaged`) и говорит на шести языках; сырая строка помощника — хвост для журнала.
 */
export const damagedArchiveKeyWords = (name) =>
  name === LUTS
    ? "Справочник шифрования повреждён — Astral скачает его заново."
    : `Файл набора ключей ${name} повреждён — Astral скачает его заново.`;

/**
 * Помощник отказал «RPF key checksum mismatch: <файл>»: файл набора сверяется с диска (`repairArchiveSupport`), плохой скачивается заново,
 * и тот же запрос идёт ещё раз — один раз. Второй отказ с тем же файлом честно называет причину, а не крутится. Любой другой отказ — как был.
 */
export async function withArchiveKeyRepair(
  run,
  { repair = repairArchiveSupport, log = (entry) => appLog.record(entry) } = {},
) {
  try {
    return await run();
  } catch (error) {
    const name =
      error?.name === "AbortError" ? null : archiveKeyMismatchOf(error);
    if (!name) throw error;
    log({
      level: "warn",
      source: "install",
      message: `Набор ключей: ${name} не сошёлся с закреплённой суммой — сверяю файл с диска и скачиваю заново.`,
    });
    let outcome;
    try {
      outcome = await repair({ names: [name] });
    } catch (repairError) {
      const why = String(repairError?.message || repairError).slice(0, 300);
      throw Object.assign(
        new Error(
          `${damagedArchiveKeyWords(name)} Скачать заново не вышло: ${why} (RPF key checksum mismatch: ${name})`,
        ),
        { cause: repairError },
      );
    }
    log({
      level: "info",
      source: "install",
      message: outcome?.repaired?.length
        ? `Набор ключей: ${name} скачан заново, запрос идёт ещё раз.`
        : `Набор ключей: ${name} на диске цел (его успели поставить), запрос идёт ещё раз.`,
    });
    try {
      return await run();
    } catch (again) {
      if (archiveKeyMismatchOf(again) !== name) throw again;
      throw Object.assign(
        new Error(
          `${damagedArchiveKeyWords(name)} После повторной проверки файл всё ещё не сходится с закреплённой суммой (RPF key checksum mismatch: ${name})`,
        ),
        { cause: again },
      );
    }
  }
}
