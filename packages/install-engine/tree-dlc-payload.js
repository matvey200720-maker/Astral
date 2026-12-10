import fs from "node:fs/promises";
import path from "node:path";

/*
 * Файлы пакета деревьев и отказ словами, если это не ресурсы игры.
 *
 * Манифест держит имя, размер и sha256 каждого файла, но не говорит, что внутри
 * ресурс игры: правленая модель дерева (`.ydr`, `.yft`) и описание архетипов
 * (`.ytyp`) — файлы-ресурсы Legacy (gen8), с 16-байтным заголовком RSC7:
 *
 *   0  «RSC7»          сигнатура
 *   4  версия ресурса  зависит от вида: у `.ydr` 165, у `.yft` 162, у `.ytyp` 2
 *   8  флаги системной страницы
 *   12 флаги графической страницы
 *
 * Версия лежит в заголовке рядом с сигнатурой и определяет, как игра читает
 * тело: ресурс с чужой версией игра не откроет, а на месте модели дерева
 * осталась бы пустота. Поэтому перед установкой пакета деревьев движок читает
 * первые 16 байт каждого файла и отказывает, если сигнатура или версия не те,
 * что у вида файла, — игра остаётся нетронутой.
 *
 * Версии сверены с настоящими файлами игры (27.11.2026, только чтение): `.ydr`
 * из `x64f.rpf` и из пака `patchday2ng` — 165, `.yft` из `x64c.rpf` и из
 * `patchday2ng` — 162, `.ytyp` из `x64f.rpf` и из `patchday2ng` — 2; сигнатура
 * RSC7 у всех шести. Те же 165 и 162 стоят в моделях, что собирает движок
 * гирлянд (`tree-garland`).
 *
 * Копия вложенного архива пака (`.rpf`, `tree-dlcpatch-names.js`) — не ресурс, а
 * архив: у неё проверяется сигнатура RPF7.
 */
export const TREE_RESOURCE_MAGIC = "RSC7";
export const TREE_RESOURCE_HEADER_BYTES = 16;
export const TREE_RESOURCE_VERSIONS = Object.freeze({
  ydr: 165,
  yft: 162,
  ytyp: 2,
});

/** Код отказа: по нему окно (`apps/web/src/utils/installFailure.js`) подбирает слова на шести языках. */
export const TREE_DLC_REFUSED_CODE = "ASTRAL_TREE_DLC_REFUSED";

const REFUSAL_TEXT =
  "Деревья Astral не записаны в игру: файлы пакета не подходят.";

/** Отказ с кодом: сообщение — русская фраза, причина (`reason`) и код — в конце, как у соседних отказов. */
export function treeDlcRefusal(reason = "") {
  const detail = String(reason || "").trim();
  const error = new Error(
    `${REFUSAL_TEXT}${detail ? ` ${detail}` : ""} (${TREE_DLC_REFUSED_CODE})`,
  );
  error.code = TREE_DLC_REFUSED_CODE;
  error.reason = detail;
  return error;
}

const extensionOf = (name) => {
  const dot = String(name).lastIndexOf(".");
  return dot < 0
    ? ""
    : String(name)
        .slice(dot + 1)
        .toLowerCase();
};

/**
 * Что не так с началом файла: `null` — заголовок годится. Чистая проверка:
 * `head` — первые байты файла, `name` — его имя (по расширению берётся версия).
 */
export function treeResourceProblem(head, name) {
  if (extensionOf(name) === "rpf")
    return Buffer.from(head || []).toString("latin1", 0, 4) === "7FPR"
      ? null
      : `Файл ${name}: не архив игры (нет заголовка RPF7).`;
  const version = TREE_RESOURCE_VERSIONS[extensionOf(name)];
  if (version === undefined) return `Файл ${name}: такого вида у деревьев нет.`;
  const bytes = Buffer.from(head || []);
  if (bytes.length < TREE_RESOURCE_HEADER_BYTES)
    return `Файл ${name}: короче заголовка ресурса.`;
  if (bytes.toString("latin1", 0, 4) !== TREE_RESOURCE_MAGIC)
    return `Файл ${name}: не ресурс игры (нет заголовка ${TREE_RESOURCE_MAGIC}).`;
  const found = bytes.readUInt32LE(4);
  if (found !== version)
    return `Файл ${name}: версия ресурса ${found}, у этого вида нужна ${version}.`;
  return null;
}

/**
 * Прочитать заголовки файлов манифеста из корня пакета и отказать с кодом, если
 * какой-то не ресурс нужной версии. Без корня пакета читать нечего — отказ.
 */
export async function assertTreeDlcPayload(manifest, packageRoot) {
  if (typeof packageRoot !== "string" || !packageRoot)
    throw treeDlcRefusal("Нет папки с файлами пакета.");
  for (const file of manifest.files) {
    const name = String(file.entry).slice(
      String(file.entry).lastIndexOf("/") + 1,
    );
    const full = path.join(packageRoot, ...String(file.source).split("/"));
    let head = Buffer.alloc(0);
    let handle = null;
    try {
      handle = await fs.open(full, "r");
      const buffer = Buffer.alloc(TREE_RESOURCE_HEADER_BYTES);
      const { bytesRead } = await handle.read(
        buffer,
        0,
        TREE_RESOURCE_HEADER_BYTES,
        0,
      );
      head = buffer.subarray(0, bytesRead);
    } catch {
      throw treeDlcRefusal(`Файл ${name} не найден в пакете.`);
    } finally {
      await handle?.close();
    }
    const problem = treeResourceProblem(head, name);
    if (problem) throw treeDlcRefusal(problem);
  }
}
