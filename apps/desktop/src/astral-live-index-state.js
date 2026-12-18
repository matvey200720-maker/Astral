/*
 * Указатель штатных текстур: «стоит ли он по игре человека» (15.12.2026, Astral ReShade, только альфа).
 *
 * Лёгкий модуль без архивов и пакетов разбора: нужен окну и обработчикам каналов, которые грузятся при
 * запуске, а построитель (`astral-live-index.js`) тянет читатель архивов и разбор текстур и грузится только
 * тогда, когда указатель правда строится.
 *
 * Указатель описывает файлы игры такими, какими они лежат СЕЙЧАС (с модами человека): сменился `update.rpf`
 * или `x64c.rpf` — отпечатки в нём уже чужие. Поэтому в записи установки и в самом документе хранятся метки
 * архивов-источников (размер и время правки), а «устарел» — это расхождение меток с тем, что лежит в игре.
 */

import fs from "node:fs/promises";
import path from "node:path";

/* Версия построителя: меняется, когда у документа появились новые поля или другие правила разбора. */
export const LIVE_BUILDER = "astral-live-index/3";

/* Архив, по которому узнаётся, что игра по-прежнему та же: без него указателю строиться не из чего. */
const PRIMARY_ARCHIVE = "update/update.rpf";

/** Размер и время правки (мс, целое) файла архива верхнего уровня папки игры; нет файла — `null`. */
export async function archiveStamp(gameRoot, label) {
  try {
    const { size, mtimeMs } = await fs.stat(
      path.join(gameRoot, ...String(label).split("/")),
    );
    return { size, mtimeMs: Math.round(mtimeMs) };
  } catch {
    return null;
  }
}

/**
 * Что про указатель знает запись установки места: `{ builder, builtAt, gameRoot, game }` или `null`, если
 * указателя нет. `gameRoot` — корень игры, по файлам которого он построен.
 */
export function liveIndexInfo(document, gameRoot) {
  return {
    builder: String(document?.builder ?? LIVE_BUILDER),
    builtAt: String(document?.builtAt ?? ""),
    gameRoot: String(gameRoot ?? ""),
    game: Object.fromEntries(
      Object.entries(document?.game ?? {}).map(([label, stamp]) => [
        label,
        { size: Number(stamp?.size), mtimeMs: Number(stamp?.mtimeMs) },
      ]),
    ),
  };
}

/**
 * Устарел ли указатель места.
 *   - игры нет рядом (корень неизвестен или её архива нет) — перестраивать не из чего, не устарел;
 *   - указателя нет, а игра есть — «устарел»: «Обновить» его создаст;
 *   - построен другим построителем или метка архива не та — устарел.
 */
export async function liveIndexStale(info, gameRoot) {
  const root = gameRoot || info?.gameRoot || "";
  if (!root) return false;
  if (!(await archiveStamp(root, PRIMARY_ARCHIVE))) return false;
  if (!info) return true;
  if (info.builder !== LIVE_BUILDER) return true;
  for (const [label, was] of Object.entries(info.game ?? {})) {
    const now = await archiveStamp(root, label);
    if (!now) continue;
    if (now.size !== was.size || now.mtimeMs !== was.mtimeMs) return true;
  }
  return false;
}
