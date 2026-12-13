/*
 * Сборка заплаток NPC для «Применить» (13.12.2026) — функция потока чтения игры (`game-read-host.js`): главный процесс
 * игру не читает. Берёт файлы модели из слоя, который игра смонтирует последним, правит их на частной копии вложенного
 * архива и кладёт готовый архив-заплатку в папку состояния. В игру ничего не пишет: в `update.rpf` заплатку кладёт
 * служба главного процесса (`npc-service.js`) после всех проверок.
 *
 * Запрос: `{ gameRoot, project: { models: { <id>: { colour?, opacity?, donor?, pin? } } } }`
 *   colour  — `{ hex, strength, brightness }`: перекраска листов `uppr_*`/`lowr_*`;
 *   opacity — 0…1 (меньше 1 — прозрачность всех листов тела);
 *   donor   — id другой модели того же пака: её файлы ложатся под именами этой;
 *   animation — словарь анимации игры: пед играет её вместо своей стоячей (одна заплатка архива анимаций на всех педов);
 *   pin     — закрепить вариацию (одна вещь и одна расцветка на часть тела), без неё игра выбирает вид сама.
 */

import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { createHash, randomUUID } from "node:crypto";
import { callNativeEngine } from "../native-engine.js";
import { provisionArchiveSupport } from "../loader-provisioner.js";
import { readerCall } from "../game-archive-reader.js";
import { donorsOf, modelFiles } from "./npc-reads.js";
import { checkNpcModel } from "./npc-check.js";
import { donorEdits, recolourNpc, transparentNpc } from "./npc-build.js";
import { buildClipsOutput } from "./npc-animation.js";
import { patchNestedArchive } from "./npc-nested.js";
import {
  effectiveLayer,
  layerEntryAt,
  npcModelById,
  overlayTarget,
} from "./npc-models.js";
import { normalizeProject } from "./npc-project.js";
import { pinVariation } from "./npc-variation.js";

export const NPC_BUILD = 1;

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const refusal = (code, message) => Object.assign(new Error(message), { code });

/** Папка пакетов плана: `<state>/npc/packages`. */
export const npcPackagesRoot = (stateDir) =>
  path.join(path.resolve(String(stateDir || "")), "npc", "packages");

/**
 * Собрать заплатки. Ответ: `{ buildId, root, outputs: [{ id, target, file, sha256, bytes, present, presentBytes, edits }] }`;
 * `present` — лежит ли уже запись по этой цели в `update.rpf` (чужая или наша — решает служба по своему состоянию).
 */
export async function buildNpcPackage(input, context, stateDir, extra = {}) {
  const gameRoot = String(input?.gameRoot || "");
  if (!gameRoot || !path.isAbsolute(gameRoot))
    throw refusal("NPC_GAME", "Выберите папку GTA V Legacy.");
  const entries = normalizeProject(input?.project);
  if (!Object.keys(entries).length)
    throw refusal("NPC_EMPTY", "Нечего собирать: у педов нет изменений.");
  const support =
    extra.support || (await provisionArchiveSupport({ stateDir }));
  const keysDirectory = support.directory;
  const reader =
    extra.reader ||
    Object.fromEntries(
      ["has", "read", "list", "sizeOf"].map((method) => [
        method,
        (at) => readerCall(gameRoot, keysDirectory, method, [at]),
      ]),
    );
  const native =
    extra.native || ((name, args) => callNativeEngine(name, args, context));
  const buildId = randomUUID();
  const root = path.join(npcPackagesRoot(stateDir), buildId);
  await fs.mkdir(root, { recursive: true });
  const outputs = [];
  try {
    const animations = {};
    for (const [id, entry] of Object.entries(entries)) {
      if (entry.animation) animations[id] = entry.animation;
      /* Запись только про анимацию: файлы педа не трогаются, заплатки пака нет. */
      if (
        entry.donor ||
        entry.colour ||
        entry.opacity !== undefined ||
        entry.pin
      )
        outputs.push(
          await buildModel({
            id,
            entry,
            reader,
            native,
            keysDirectory,
            root,
            gameRoot,
          }),
        );
    }
    if (Object.keys(animations).length)
      outputs.push(
        await buildClipsOutput({
          entries: animations,
          reader,
          native,
          keysDirectory,
          root,
          fs,
          sha256,
        }),
      );
  } catch (error) {
    await fs.rm(root, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
  return { buildId, root, build: NPC_BUILD, outputs };
}

async function buildModel({
  id,
  entry,
  reader,
  native,
  keysDirectory,
  root,
  gameRoot,
}) {
  const model = npcModelById(id);
  const layer = effectiveLayer(model);
  if (entry.donor && !(await donorsOf(reader, model)).includes(entry.donor))
    throw refusal("NPC_DONOR", "Такой модели нет в архиве этого педа.");
  const own = await modelFiles(reader, model);
  if (!own.ydd || !own.ytd || !own.yft || !own.ymt)
    throw refusal("NPC_MISSING", `В вашей игре нет файлов педа ${id}.`);
  const source = entry.donor
    ? await modelFiles(reader, model, entry.donor)
    : own;
  const files = { ...source };
  const work = path.join(root, `work-${id}`);
  await fs.mkdir(work, { recursive: true });
  if (entry.donor) {
    const verdict = checkNpcModel({ files });
    if (!verdict.ok)
      throw refusal(
        "NPC_DONOR",
        `Модель ${entry.donor} не подходит: ${verdict.errors.join("; ")}`,
      );
  }
  const changed = new Set(entry.donor ? ["ydd", "yft", "ytd", "ymt"] : []);
  if (entry.colour) {
    const painted = await recolourNpc({
      ytd: files.ytd,
      colour: entry.colour,
      work: path.join(work, "colour"),
      native,
      gameRoot,
    });
    files.ytd = painted.bytes;
    changed.add("ytd");
  }
  if (entry.opacity !== undefined) {
    const clear = await transparentNpc({
      ydd: files.ydd,
      ytd: files.ytd,
      opacity: entry.opacity,
      work: path.join(work, "alpha"),
      native,
    });
    files.ytd = clear.ytd;
    files.ydd = clear.ydd;
    changed.add("ytd").add("ydd");
  }
  if (entry.pin) {
    files.ymt = pinVariation(files.ymt, {
      inflateRaw: (bytes) => zlib.inflateRawSync(bytes),
      deflateRaw: (bytes) => zlib.deflateRawSync(bytes),
    });
    changed.add("ymt");
  }
  const edits = entry.donor
    ? donorEdits(id, files)
    : [...changed].sort().map((extension) => ({
        name: `${id}.${extension}`,
        bytes: files[extension],
      }));
  const nested = await reader.read(`${layer.label}:${layer.nested}`);
  if (!nested)
    throw refusal("NPC_ARCHIVE", `Не вынулся архив ${layer.nested}.`);
  const fileName = path.basename(layer.nested);
  const existing = new Set();
  for (const edit of edits)
    if (await reader.has(layerEntryAt(layer, edit.name)).catch(() => false))
      existing.add(edit.name.toLowerCase());
  const bytes = await patchNestedArchive({
    native,
    work: path.join(work, "nested"),
    keysDirectory,
    nested,
    fileName,
    edits,
    existing,
  });
  const directory = path.join(root, id);
  await fs.mkdir(directory, { recursive: true });
  const file = path.join(directory, fileName);
  await fs.writeFile(file, bytes);
  await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  const target = overlayTarget(layer);
  const presentBytes = await reader
    .sizeOf(`update:${target}`)
    .catch(() => null);
  return {
    id,
    target,
    file,
    sha256: sha256(bytes),
    bytes: bytes.length,
    sourceBytes: nested.length,
    present: presentBytes !== null && presentBytes !== undefined,
    presentBytes: presentBytes ?? null,
    edits: edits.map((edit) => edit.name),
  };
}
