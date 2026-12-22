/*
 * Вторая папка игры и рабочая игра: чем отличаются, одной строкой в журнал (тикет 8, 21.12.2026).
 *
 * Игрок присылал журнал, из которого было видно только размеры `update.rpf` и `update2.rpf` — а различаться «копия (Astral)» и
 * рабочая игра могли чем угодно. Теперь Astral сам сверяет вторую папку (`@modovik/install-engine/linked-copy-compare.js`) и пишет
 * в журнал:
 *   — оригинал второй папки пропал (игрок удалил «… — копия», из которой её собирали): словами, и какие найденные игры годятся,
 *     чтобы собрать её заново, а сверка идёт уже с ними;
 *   — оригинал на месте: сверка с ним.
 *
 * Лёгкая сверка (имена, размеры, время, один и тот же файл на диске) идёт один раз за запуск для каждой пары, не блокирует окно
 * и ничего не читает целиком. После «Вернуть игру» читается содержимое только того, что мог писать Astral (`update.rpf`,
 * `update2.rpf` и архивы из состояния движка этой игры), не больше 8 ГБ за сверку: вся игра — больше 200 ГБ, а у «полной копии»
 * и у чужой игры ссылок нет. Оригинал пропал — только лёгкая сверка. Запущена игра или клиент сервера — сверка не начинается,
 * а начатое чтение прерывается. Модуль грузится по вызову (потолок исходников старта главного процесса).
 */
import fs from "node:fs/promises";
import path from "node:path";

import { warmBlockedBy } from "./weapon-warm-guard.js";

const LIST_LIMIT = 10;
/* Сюда Astral пишет всегда; остальные архивы называет состояние движка. */
const ALWAYS_DEEP = ["update/update.rpf", "update/update2.rpf"];

const gigabytes = (bytes) => (bytes / 1e9).toFixed(1).replace(".", ",");

/* Почему сейчас не читать диск: имя игры или клиента сервера; не узнали список процессов — тоже не читаем. */
async function busyReason() {
  const name = await warmBlockedBy();
  if (!name) return "";
  return name === "tasklist"
    ? "не удалось узнать, запущена ли игра"
    : `запущена ${name}`;
}

const done = new Set();
const keyOf = (...parts) =>
  parts.map((part) => path.resolve(String(part || "")).toLowerCase()).join("|");
const isFolder = async (folder) =>
  Boolean((await fs.stat(folder).catch(() => null))?.isDirectory());

function listed(items, describe) {
  const shown = items.slice(0, LIST_LIMIT).map(describe).join(", ");
  return items.length > LIST_LIMIT
    ? `${shown} и ещё ${items.length - LIST_LIMIT}`
    : shown;
}

/** Строка журнала по итогу сверки (`compareGameFolders`). */
export function compareLine(report, { deep = false } = {}) {
  const parts = [
    `файлов ${report.files}`,
    `тот же файл, что у игры: ${report.linked}`,
  ];
  if (report.sameByStat)
    parts.push(`размер и время совпали: ${report.sameByStat}`);
  if (report.hashedSame)
    parts.push(`содержимое сверено и совпало: ${report.hashedSame}`);
  if (report.readBytes)
    parts.push(`прочитано ${gigabytes(report.readBytes)} ГБ`);
  parts.push(
    report.differing.length
      ? `отличаются ${report.differing.length}: ${listed(report.differing, (item) => `${item.relative} (${item.reason === "size" ? `${item.size} Б против ${item.referenceSize} Б` : `размер ${item.size} Б, содержимое другое`})`)}`
      : "отличающихся нет",
  );
  for (const [reason, label] of [
    ["time", "размер тот же, время правки другое, содержимое не читали"],
    ["budget", "не прочитаны из-за предела чтения"],
    ["stopped", "не успели прочитать"],
  ]) {
    const items = report.unchecked.filter((item) => item.reason === reason);
    if (items.length)
      parts.push(
        `${label} ${items.length}: ${listed(items, (item) => item.relative)}`,
      );
  }
  if (report.onlyInFolder.length)
    parts.push(
      `только во второй папке ${report.onlyInFolder.length}: ${listed(report.onlyInFolder, (item) => item.relative)}`,
    );
  if (report.onlyInReference.length)
    parts.push(
      `только в рабочей игре ${report.onlyInReference.length}: ${listed(report.onlyInReference, (item) => item.relative)}`,
    );
  const how = `${deep ? " (с чтением файлов)" : ""}${report.stopped ? `, прервана (${report.stopped})` : ""}`;
  return `Сверка второй папки «${report.folder}» с игрой «${report.reference}»${how}: ${parts.join("; ")}; ${(report.ms / 1000).toFixed(1).replace(".", ",")} с`;
}

/** Строка журнала про пропавший оригинал второй папки: что случилось и из каких найденных игр её можно собрать заново. */
export function sourceGoneLine({ folder, source, alternatives }) {
  const next = alternatives.length
    ? `Собрать её заново можно из найденной игры: ${alternatives.join("; ")} (Настройки → Игра → «Собрать заново»).`
    : "Другой игры, из которой её можно собрать заново, Astral не нашёл.";
  return `Вторая папка «${folder}» собрана из «${source}», а этой папки больше нет: сверять её и обновлять не с чем. ${next}`;
}

/**
 * Сверка второй папки каждой игры списка. `games` — ответ поиска игр (`discoverGames`), `record` — запись в журнал.
 * `deep` — после «Вернуть игру»: читать то, что мог писать Astral (`engineArchives` плюс update.rpf и update2.rpf), если
 * оригинал второй папки на месте. `isBusy` — причина не трогать диск. Ошибка одной папки в журнал не мешает остальным.
 */
export async function noteCopyCompare(
  games,
  record,
  {
    deep = false,
    engineArchives = [],
    compare = null,
    onlyFolder = "",
    isBusy = busyReason,
  } = {},
) {
  const list = Array.isArray(games)
    ? games.filter((game) => typeof game?.path === "string")
    : [];
  const only = onlyFolder ? path.resolve(onlyFolder).toLowerCase() : "";
  const copies = list.filter(
    (game) =>
      game.linkedCopy?.source &&
      (!only || path.resolve(game.path).toLowerCase() === only),
  );
  if (!copies.length) return;
  const mode = deep ? "after-reset" : "light";
  const busy = await isBusy();
  if (busy) {
    const key = keyOf("busy", busy, mode);
    if (!done.has(key)) {
      done.add(key);
      record({
        level: "info",
        source: "game",
        message: `Сверка второй папки отложена: ${busy} — диск сейчас нужнее игре.`,
      });
    }
    return;
  }
  const run =
    compare ||
    (await import("@modovik/install-engine/linked-copy-compare.js"))
      .compareGameFolders;
  for (const copy of copies) {
    try {
      const source = String(copy.linkedCopy.source);
      const sourceThere = await isFolder(source);
      const alternatives = list.filter(
        (game) =>
          !game.linkedCopy &&
          path.resolve(game.path).toLowerCase() !==
            path.resolve(copy.path).toLowerCase(),
      );
      const references = sourceThere
        ? [source]
        : alternatives.slice(0, 2).map((game) => game.path);
      if (!sourceThere) {
        const goneKey = keyOf(copy.path, source, "gone");
        if (!done.has(goneKey)) {
          done.add(goneKey);
          record({
            level: "warn",
            source: "game",
            message: sourceGoneLine({
              folder: path.resolve(copy.path),
              source: path.resolve(source),
              alternatives: alternatives.map((game) => path.resolve(game.path)),
            }),
          });
        }
      }
      /* С чужой игрой ссылок нет: чтение дало бы две игры целиком — только имена, размеры и время. */
      const read = deep && sourceThere;
      for (const reference of references) {
        const key = keyOf(copy.path, reference, mode);
        if (done.has(key)) continue;
        done.add(key);
        const report = await run({
          folder: copy.path,
          reference,
          deepFiles: read
            ? [...new Set([...ALWAYS_DEEP, ...engineArchives])]
            : [],
          shouldStop: isBusy,
        });
        record({
          level: "info",
          source: "game",
          message: compareLine(report, { deep: read }),
        });
        /* Прерванную можно повторить, когда игра закроется. */
        if (report.stopped) {
          done.delete(key);
          return;
        }
      }
    } catch (error) {
      record({
        level: "warn",
        source: "game",
        message: `Сверка второй папки «${path.resolve(copy.path)}» не вышла: ${error?.message || error}`,
      });
    }
  }
}

/**
 * Звать ДО «Вернуть игру»: после возврата записи движка пустеют, а читать глубже надо именно то, что он писал. Возвращает
 * запуск сверки для фона после возврата: `(discover, record)`.
 */
export async function prepareCompareAfterReset({
  game,
  stateDir,
  targetId,
  readState = null,
}) {
  const read =
    readState ||
    (await import("@modovik/install-engine/engine-state.js")).readStateShared;
  const target = (await read(stateDir).catch(() => null))?.targets?.[targetId];
  const engineArchives = [
    ...new Set([
      ...Object.keys(target?.resources || {}),
      ...Object.keys(target?.archives || {}),
    ]),
  ].filter((name) => /\.rpf$/i.test(name));
  return async (discover, record, options = {}) =>
    noteCopyCompare(await discover({ fresh: true }), record, {
      deep: true,
      engineArchives,
      onlyFolder: game.gameRoot || game.path,
      ...options,
    });
}

/** Для проверок: забыть, что пары уже сверялись. */
export const forgetComparedCopies = () => done.clear();
