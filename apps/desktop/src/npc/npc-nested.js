/*
 * Правка вложенного архива и заплатка `update.rpf` (проверка редактора NPC, 12.12.2026).
 *
 * Игру не трогают ни чтение, ни сборка: вложенный архив вынимается из игры, правится на ЧАСТНОЙ копии (папка с пустым `GTA5.exe` — так
 * штатный движок узнаёт «установку»), а в игру едет только `update.rpf` — одним вызовом `install-rpf-patch` (точка отката, пересборка,
 * проверка). Тот же вызов делает установщик анимаций (`animations/animation-install.js`).
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

import { ARCHIVE_PATH_LIMIT } from "../archivefix-retry.js";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function sha256File(file) {
  const hash = createHash("sha256");
  const handle = await fs.open(file);
  try {
    for await (const chunk of handle.createReadStream()) hash.update(chunk);
  } finally {
    await handle.close().catch(() => {});
  }
  return hash.digest("hex");
}
const refusal = (code, message) => Object.assign(new Error(message), { code });

/** Цель заплатки — только вложенный архив внутри `update.rpf`, без выходов из него. */
export function checkTarget(target) {
  if (
    !/^[a-z0-9_@.\-/]+$/i.test(String(target)) ||
    String(target).includes("..") ||
    !/\.rpf$/i.test(String(target))
  )
    throw refusal("NPC_TARGET", `Недопустимый путь заплатки: ${target}`);
}

/*
 * Рабочая папка огней паков лежит глубоко в профиле: при имени пользователя от 14 знаков файл в частной копии выходил длиннее
 * предела ArchiveFix (`ARCHIVE_PATH_LIMIT`), набор пака не собирался, и вдали оставался свет из игры (19.12.2026). С запасом до
 * предела такая сборка уходит в короткую временную папку Windows.
 */
export const nestedTooDeep = (work, stem) =>
  path.resolve(work, "root-00000000", "t", stem).length >
  ARCHIVE_PATH_LIMIT - 12;

/** Папка-«игра» для штатного движка: пустой `GTA5.exe` и вложенный архив как верхний. */
async function privateRoot(work, name, bytes) {
  const root = path.join(work, `root-${randomUUID().slice(0, 8)}`);
  await fs.mkdir(path.join(root, "t"), { recursive: true });
  await fs.writeFile(path.join(root, "GTA5.exe"), "");
  await fs.writeFile(path.join(root, "t", name), bytes);
  return root;
}

async function writeManifest(directory, title, actions, payloads) {
  const payloadDirectory = path.join(directory, "payload");
  await fs.mkdir(payloadDirectory, { recursive: true });
  let total = 0;
  const written = [];
  for (const [index, action] of actions.entries()) {
    const payload = payloads[index];
    /* Delete: данных нет, в описи только тип и цель. */
    if (!payload) {
      written.push({ ...action });
      continue;
    }
    const file = `${String(index).padStart(3, "0")}.bin`;
    const destination = path.join(payloadDirectory, file);
    let size;
    let hash;
    if (payload.file) {
      /* Готовый архив с диска: копия без чтения в память; отпечаток и размер — те, что посчитала сборка. */
      await fs.copyFile(payload.file, destination, fs.constants.COPYFILE_EXCL);
      size = payload.size ?? (await fs.stat(destination)).size;
      hash = payload.sha256 || (await sha256File(destination));
    } else {
      const bytes = payload.bytes ?? payload;
      await fs.writeFile(destination, bytes, { flag: "wx" });
      size = bytes.length;
      hash = sha256(bytes);
    }
    total += size;
    written.push({
      ...action,
      SourcePath: `payload/${file}`,
      Size: size,
      Sha256: hash,
    });
  }
  await fs.writeFile(
    path.join(directory, "manifest.json"),
    `${JSON.stringify({ ReduxName: title, ParsedAt: new Date().toISOString(), TotalPatchSize: total, Actions: written }, null, 2)}\n`,
    { flag: "wx" },
  );
  return directory;
}

/**
 * Заменить файлы во вложенном архиве: `edits` — `[{ name, bytes }]`; возвращает новые байты ВСЕГО вложенного архива.
 * Имена, которых в архиве нет, добавляются (`Import`), остальные заменяются (`Replace`).
 */
export async function patchNestedArchive({
  native,
  work,
  keysDirectory,
  nested,
  fileName,
  edits,
  existing,
}) {
  if (!edits.length) return nested;
  /* Имя файла — настоящее: ключ шифрования заголовка выбирается по имени и размеру. */
  const stem = path.basename(fileName);
  /* Глубокая рабочая папка — всё частное (копия, опись, точка отката) уходит в короткую временную. */
  const short = nestedTooDeep(work, stem)
    ? await fs.mkdtemp(path.join(os.tmpdir(), "astral-rpf-"))
    : null;
  const place = short ?? work;
  const made = [];
  try {
    const root = await privateRoot(place, stem, nested);
    made.push(root);
    const actions = edits.map((edit) => ({
      Type: existing.has(edit.name.toLowerCase()) ? "Replace" : "Import",
      TargetPath: `t/${stem.replace(/\.rpf$/i, "")}:/${edit.name}`,
      IsWholeReplaceNestedRpf: false,
    }));
    const patch = await writeManifest(
      path.join(place, `patch-${randomUUID().slice(0, 8)}`),
      "Astral NPC nested",
      actions,
      edits.map((edit) => edit.bytes),
    );
    const restore = path.join(place, "restore");
    made.push(patch, restore);
    const before = process.env.ASTRAL_RESTORE_POINTS_ROOT;
    process.env.ASTRAL_RESTORE_POINTS_ROOT = restore;
    try {
      await native(
        "install-rpf-patch",
        {
          patch,
          gameRoot: root,
          archiveFix: path.join(keysDirectory, "ArchiveFix.exe"),
          keys: keysDirectory,
        },
        {},
      );
    } finally {
      if (before === undefined) delete process.env.ASTRAL_RESTORE_POINTS_ROOT;
      else process.env.ASTRAL_RESTORE_POINTS_ROOT = before;
    }
    return await fs.readFile(path.join(root, "t", stem));
  } finally {
    /* Частное убирается и после отказа. */
    for (const one of short ? [short] : made)
      await fs.rm(one, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Изменить заплатки в `update.rpf` одним вызовом движка (одна точка отката):
 *   overlays — `[{ target, bytes | file, sha256?, size? }]`, целые вложенные архивы: цели, что уже есть, заменяются, новые
 *              добавляются; `file` — путь к готовому архиву (в память он не читается, копируется в опись);
 *   removals — `[target]`: записи, которых до нас в `update.rpf` не было, удаляются.
 * `target` — путь внутри `update.rpf`. Ответ движка (в нём номер точки отката).
 */
export async function installOverlays({
  native,
  work,
  gameRoot,
  keysDirectory,
  overlays = [],
  removals = [],
  existingTargets = new Set(),
  title = "Astral NPC",
}) {
  if (!overlays.length && !removals.length)
    throw refusal("NPC_EMPTY", "Нечего менять в update.rpf.");
  for (const overlay of overlays) checkTarget(overlay.target);
  for (const target of removals) checkTarget(target);
  const actions = [
    ...overlays.map((overlay) => ({
      Type: existingTargets.has(overlay.target.toLowerCase())
        ? "Replace"
        : "Import",
      TargetPath: `update:/${overlay.target}`,
      IsWholeReplaceNestedRpf: true,
    })),
    ...removals.map((target) => ({
      Type: "Delete",
      TargetPath: `update:/${target}`,
    })),
  ];
  const patch = await writeManifest(
    path.join(work, `overlay-${randomUUID().slice(0, 8)}`),
    title,
    actions,
    [...overlays, ...removals.map(() => null)],
  );
  try {
    return await native(
      "install-rpf-patch",
      {
        patch,
        gameRoot,
        archiveFix: path.join(keysDirectory, "ArchiveFix.exe"),
        keys: keysDirectory,
      },
      {},
    );
  } finally {
    await fs.rm(patch, { recursive: true, force: true }).catch(() => {});
  }
}
