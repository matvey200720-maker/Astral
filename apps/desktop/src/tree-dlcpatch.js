/*
 * Копии вложенных архивов паков с новыми описаниями деревьев — для GTA 5 RP
 * (`install-engine/tree-dlcpatch-names.js`, 04.12.2026).
 *
 * Свой пакет `astral_trees` RAGE MP не подключает, поэтому для паков из списка
 * подмен игры то же описание кладётся ещё и копией вложенного архива пака в
 * `update.rpf:dlc_patch/<пак>/…`: архив берётся из пака самого игрока, описание
 * в нём заменяется тем же файлом, что едет в свой пакет. Копии идут в тот же
 * пакет деревьев, поэтому ставятся и снимаются вместе с ним, а чужой мод на тот
 * же архив ложится слоем: действует поставленное последним.
 *
 * Копия стареет вместе с паком: обновление игры меняет архив, а старая копия
 * перекрыла бы новый. Поэтому запись `tree-dlcpatch/<игра>.json` помнит
 * отпечаток исходного архива каждой копии; страж (`tree-dlcpatch-heal.js`)
 * считает его заново и пересобирает копию, а не вышло — снимает.
 *
 * Готовые копии лежат в кэше под отпечатками «архив пака + описание»: повторное
 * «Применить» с тем же их не пересобирает и даёт тот же пакет деревьев.
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { fingerprintSha256 } from "@modovik/install-engine/file-fingerprint.js";
import { treeDlcPatchFor } from "@modovik/install-engine/tree-dlcpatch-names.js";
import {
  archiveKeysDirectory,
  provisionArchiveSupport,
} from "./loader-provisioner.js";
import { callNativeEngine } from "./native-engine.js";
import { composeRpfArchive } from "./rpf-composer.js";

const OWNER = "@astral-trees-dlcpatch";
export const TREE_DLCPATCH_CACHE = "tree-dlcpatch-cache";
export const TREE_DLCPATCH_RECORDS = "tree-dlcpatch";
const RECORD_SCHEMA = 1;
/* Столько вмещает пакет деревьев на одну копию (`tree-package-manifest-trust.js`). */
const MAX_COPY_BYTES = 64 * 1024 * 1024;
const META_ENTRY = "common/data/extratitleupdatedata.meta";
const MOUNT = /<path>\s*update:\/dlc_patch\/([^/<\s]+)\/\s*<\/path>/gi;

export const defaultDlcPatchTools = () => ({
  native: callNativeEngine,
  archiveSupport: provisionArchiveSupport,
  compose: composeRpfArchive,
  sha256: fingerprintSha256,
});

export const treePackArchive = (gameRoot, pack) =>
  path.join(gameRoot, "update", "x64", "dlcpacks", pack, "dlc.rpf");

/** Одна запись архива во временную папку; нет архива или записи — `null`. */
export async function extractEntry(io, input, entry, directory) {
  const found = await fs.stat(input).then(
    (stat) => stat.isFile(),
    () => false,
  );
  if (!found) return null;
  await fs.mkdir(directory, { recursive: true });
  const result = await io.tools.native(
    "extract-archive-entries",
    {
      input,
      outputDirectory: directory,
      entries: [entry],
      gameRoot: io.gameRoot,
      keys: io.keys,
    },
    io.context,
  );
  const file = (result?.files || [])[0]?.file;
  return file ? path.join(directory, file) : null;
}

/** Папки паков, на которые игра накладывает `update.rpf:dlc_patch/` (строчными). */
async function listedPacks(io, directory) {
  const meta = await extractEntry(
    io,
    path.join(io.gameRoot, "update", "update.rpf"),
    META_ENTRY,
    path.join(directory, "meta"),
  );
  if (!meta) return new Set();
  const text = await fs.readFile(meta, "utf8");
  return new Set([...text.matchAll(MOUNT)].map((hit) => hit[1].toLowerCase()));
}

/**
 * Копия одного архива: `base` — вложенный архив пака, вынутый на диск, `ytyp` —
 * новое описание. Готовая копия берётся из кэша; свежая проверяется чтением
 * описания обратно.
 */
async function composedCopy(io, copy, base, ytyp, temp) {
  const baseSha256 = await io.tools.sha256(base);
  const ytypSha256 = await io.tools.sha256(ytyp);
  const key = createHash("sha256")
    .update(`${baseSha256}\n${ytypSha256}`)
    .digest("hex")
    .slice(0, 32);
  const folder = path.join(io.stateDir, TREE_DLCPATCH_CACHE, key);
  const ready = path.join(folder, copy.name);
  const cached = await fs.stat(ready).then(
    (stat) => stat.isFile() && stat.size > 16,
    () => false,
  );
  if (!cached) {
    /* Имя файла сборки — имя архива: от него и размера зависит шифрование. */
    const staging = path.join(folder, `.build-${randomUUID()}`);
    const output = path.join(staging, copy.name);
    await fs.mkdir(staging, { recursive: true });
    try {
      await io.tools.compose({
        baseArchive: base,
        outputArchive: output,
        archiveTarget: copy.archive,
        edition: "Legacy",
        gameRoot: io.gameRoot,
        operations: [
          {
            action: "replace",
            entry: copy.ytyp,
            source: ytyp,
            sha256: ytypSha256,
            modId: OWNER,
          },
        ],
        allowDeletes: false,
      });
      const back = await extractEntry(
        io,
        output,
        copy.ytyp,
        path.join(temp, `back-${key}`),
      );
      if (!back || (await io.tools.sha256(back)) !== ytypSha256)
        throw new Error(
          `в собранной копии ${copy.name} описание деревьев не то`,
        );
      if ((await fs.stat(output)).size > MAX_COPY_BYTES)
        throw new Error(`копия ${copy.name} больше предела пакета деревьев`);
      await fs.rename(output, ready);
    } finally {
      await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
    }
  }
  return { source: ready, baseSha256, ytypSha256 };
}

/**
 * Одна копия из пака игрока: `ytyp` — новое описание (файл), `temp` — временная
 * папка. Ответ — `{ source, record }`; причина отказа — исключением.
 */
export async function buildOneCopy(io, copy, ytyp, temp) {
  const pack = treePackArchive(io.gameRoot, copy.pack);
  const stamp = await fs.stat(pack);
  const base = await extractEntry(
    io,
    pack,
    copy.archive,
    path.join(temp, "base", copy.pack, copy.name),
  );
  if (!base) throw new Error(`в паке ${copy.pack} нет архива ${copy.archive}`);
  const stock = await extractEntry(
    io,
    base,
    copy.ytyp,
    path.join(temp, "stock", copy.pack, copy.name),
  );
  if (!stock)
    throw new Error(`в паке ${copy.pack} нет описания деревьев ${copy.ytyp}`);
  const built = await composedCopy(io, copy, base, ytyp, temp);
  return {
    source: built.source,
    record: {
      name: copy.name,
      pack: copy.pack,
      archive: copy.archive,
      ytyp: copy.ytyp,
      packSize: stamp.size,
      packMtimeMs: stamp.mtimeMs,
      baseSha256: built.baseSha256,
      stockYtypSha256: await io.tools.sha256(stock),
      ytypSha256: built.ytypSha256,
    },
  };
}

/**
 * Копии для заказа деревьев. `ytypFiles` — описания листопада
 * (`{ ytyp, name, source, models?, extensions? }`). Возвращает
 * `{ files: [{ name, source }], copies, failed }`: копии для пакета, их записи и
 * то, что собрать не вышло (с названиями деревьев). Пак вне списка подмен сюда
 * не входит и отказом не считается: об этих деревьях окно говорит само.
 */
export async function buildTreeDlcPatch(
  { gameRoot, keys, ytypFiles, stateDir },
  context,
  tools = {},
) {
  const wanted = (ytypFiles || [])
    .map((file) => ({ file, copy: treeDlcPatchFor(file.ytyp) }))
    .filter((item) => item.copy);
  const result = { files: [], copies: [], failed: [] };
  if (!wanted.length) return result;
  const t = { ...defaultDlcPatchTools(), ...tools };
  const io = {
    tools: t,
    gameRoot,
    context,
    stateDir: path.resolve(stateDir || os.tmpdir()),
    keys: await archiveKeysDirectory({
      keys,
      stateDir,
      provision: t.archiveSupport,
    }),
  };
  const temp = path.join(os.tmpdir(), `astral-tree-dlcpatch-${randomUUID()}`);
  try {
    const listed = await listedPacks(io, temp);
    for (const { file, copy } of wanted) {
      const models = file.models || [];
      try {
        if (!listed.has(copy.pack))
          throw new Error(
            `пака ${copy.pack} нет в списке подмен этой копии игры`,
          );
        const built = await buildOneCopy(io, copy, file.source, temp);
        result.files.push({ name: copy.name, source: built.source });
        result.copies.push({
          ...built.record,
          models,
          extensions: file.extensions || null,
        });
      } catch (error) {
        console.warn(
          `[astral-trees] копия ${copy.pack}/${copy.name} не собрана: ${error?.message || error}`,
        );
        result.failed.push({
          name: copy.name,
          pack: copy.pack,
          ytyp: copy.ytyp,
          models,
          reason: String(error?.message || error),
        });
      }
    }
    return result;
  } finally {
    await fs.rm(temp, { recursive: true, force: true }).catch(() => {});
  }
}

const recordFile = (stateDir, gameRoot) =>
  path.join(
    path.resolve(stateDir || os.tmpdir()),
    TREE_DLCPATCH_RECORDS,
    `${createHash("sha256")
      .update(path.resolve(gameRoot).toLowerCase())
      .digest("hex")
      .slice(0, 16)}.json`,
  );

/** Запись о копиях этой игры или `null`. */
export async function readTreeDlcPatchRecord(stateDir, gameRoot) {
  try {
    const record = JSON.parse(
      await fs.readFile(recordFile(stateDir, gameRoot), "utf8"),
    );
    return record?.schema === RECORD_SCHEMA && Array.isArray(record.copies)
      ? record
      : null;
  } catch {
    return null;
  }
}

/** Запомнить копии пакета `modId` и все имена его файлов; копий нет — запись убрать. */
export async function writeTreeDlcPatchRecord(
  stateDir,
  gameRoot,
  { modId, copies = [], names = [] } = {},
) {
  const file = recordFile(stateDir, gameRoot);
  if (!modId || !copies.length) {
    await fs.rm(file, { force: true });
    return;
  }
  await fs.mkdir(path.dirname(file), { recursive: true });
  const staging = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(
    staging,
    `${JSON.stringify({ schema: RECORD_SCHEMA, gameRoot: path.resolve(gameRoot), modId, names, copies }, null, 2)}\n`,
  );
  await fs.rename(staging, file);
}
