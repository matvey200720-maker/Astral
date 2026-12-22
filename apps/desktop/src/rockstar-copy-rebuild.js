/*
 * «Собрать заново» у самой второй папки (20.12.2026, жалоба игрока): удалить и собрать из оригинала одним шагом — прежде
 * «Удалить» было только у оригинала в списке «Вторые папки этой игры», а подсказки отправляли человека к кнопке, которой у
 * выбранной им папки нет. Всё, что может отказать, проверяется до удаления (оригинал найден, режим Rockstar выключен, игра
 * закрыта, план сборки без отказов): сбой плана не стоит человеку рабочей папки. Лаунчеры серверов на время сборки
 * возвращаются на оригинал, а после — на новую папку (то же, что «Удалить» и «Собрать вторую папку» по очереди); моды
 * Astral из update.rpf второй папки уходят вместе с ней — в «Библиотеке» их возвращают заново.
 * Отказ — `LINKED_COPY_REFUSED: коды`; сбой сборки после удаления — `ASTRAL_COPY_REBUILD_LOST: причина` (папки уже нет).
 * Модуль грузится по вызову (`rockstar-delivery.js`): на старте главного процесса он не нужен (потолок исходников старта).
 */
import fs from "node:fs/promises";

import {
  isSelfLinkedCopy,
  planLinkedCopy,
  readLinkedCopy,
} from "@modovik/install-engine/linked-copy.js";
import { rootKey } from "./rockstar-mode/settings.js";

/* Оригинал второй папки на месте? Пропал (папку удалили) — какие найденные игры годятся, чтобы собрать её заново (`from`). */
export async function copySourceState(game, games) {
  const there = Boolean(
    (await fs.stat(game.linkedCopy.source).catch(() => null))?.isDirectory(),
  );
  if (there) return { sourceMissing: false, alternatives: [] };
  const alternatives = games
    .filter(
      (item) =>
        item?.path &&
        !item.linkedCopy &&
        item.rockstarLauncher &&
        rootKey(item.path) !== rootKey(game.path),
    )
    .slice(0, 3)
    .map((item) => ({ id: item.id, path: item.path }));
  return { sourceMissing: true, alternatives };
}

export async function rebuildLinkedCopy(
  {
    listGames,
    modeOf,
    gameAliveNow,
    removeCopy,
    createCopy,
    record,
    modeError,
    firstLine,
    swapMode,
  },
  { path: folder, onProgress = null, signal = null, from = "" },
) {
  const marker = await readLinkedCopy(folder);
  if (!marker) throw new Error("Это не вторая папка Astral.");
  if (isSelfLinkedCopy(folder, marker))
    throw new Error(
      "ASTRAL_LINKED_COPY_SELF: метка второй папки указывает на саму папку — пересобирать нечего.",
    );
  /* Оригинал пропал (игрок удалил папку, из которой её собирали, тикет 8, 21.12.2026): собрать можно из другой найденной игры, `from`. */
  const wanted = from ? rootKey(from) : rootKey(marker.source);
  const original = (await listGames().catch(() => [])).find(
    (item) => item?.path && !item.linkedCopy && rootKey(item.path) === wanted,
  );
  if (!original)
    throw new Error(
      "Оригинал второй папки не найден среди игр Astral — соберите её заново, когда игра найдётся.",
    );
  if (rootKey(original.path) === rootKey(folder))
    throw new Error("Оригиналом второй папки не может быть она сама.");
  if (!original.rockstarLauncher)
    throw new Error(
      "Вторая папка нужна только игре из Rockstar Games Launcher.",
    );
  if ((await modeOf(original.path)) === swapMode)
    throw modeError(
      "ROCKSTAR_MODE_BLOCKS_COPY",
      "Режим Rockstar включён, и вторая папка ему не нужна. Чтобы собрать её, сначала выключите режим.",
    );
  if (await gameAliveNow())
    throw new Error("Закройте GTA V перед сборкой второй папки заново.");
  const mode = marker.mode === "copy" ? "copy" : "link";
  const plan = await planLinkedCopy({
    source: original.path,
    destination: folder,
    mode,
  });
  if (plan.problems.length)
    throw Object.assign(
      new Error(`LINKED_COPY_REFUSED: ${plan.problems.join(",")}`),
      { code: "LINKED_COPY_REFUSED", problems: plan.problems },
    );
  await removeCopy({ path: folder });
  try {
    const made = await createCopy({
      targetId: original.id,
      destination: folder,
      mode,
      onProgress,
      signal,
    });
    return { ...made, rebuilt: true };
  } catch (error) {
    record({
      level: "warn",
      message: `Вторая папка собрана заново не до конца: ${firstLine(error)} (папка удалена, лаунчеры серверов на оригинале)`,
    });
    throw new Error(`ASTRAL_COPY_REBUILD_LOST: ${firstLine(error)}`);
  }
}
