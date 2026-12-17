/*
 * Композиция `timecycle_mods_*.xml` из слоёв каталога — поверх файла игрока.
 *
 * Слой `timecycle-modifier-v1` — это не файл целиком, а модификаторы по
 * именам: таймцикл из каталога, его килл-эффект, «без эффекта алкоголя».
 * Движок без этого сборщика складывал файл только из слоёв, и слой, в
 * котором дюжина модификаторов, оставлял в игре дюжину вместо трёхсот:
 * у игрока пропадали переходы между персонажами, интерьеры, кинотеатр
 * (`rpf-inspector/refine.js` о таких «огрызках» и предупреждает). Теперь
 * основа — файл из той базы update.rpf, на которую складываются все слои,
 * и слои меняют в нём только свои модификаторы. Файла в этой базе нет, а в
 * common.rpf он есть — основа оттуда (`baseSource`, `common-base.js` движка):
 * его и читает игра, а «огрызок» из одних слоёв её роняет.
 *
 * Сверху ложатся правки мастерской (`workshop-overlays.js`): килл-эффект,
 * поставленный своим патчем, переживает пересборку каталога и выигрывает у
 * килл-модификатора редукса так же, как выиграл бы пакет слота
 * `kill-effects`. Правка берётся, только если в основе лежит ровно она.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
/* Отпечаток основы из памяти (`file-fingerprint.js`): установка пересобирает все записи архива, и каждая читала двухгигабайтный update.rpf заново (02.11.2026). */
import { fingerprintSha256 as sha256File } from "@modovik/install-engine/file-fingerprint.js";
import {
  mergeTimecycleModifierXml,
  parseTimecycleModifierXml,
} from "@modovik/install-engine/timecycle-merge.js";
import { installTraceActive, traceNote } from "@modovik/install-engine/install-trace.js";
import { extractRpfEntry } from "./rpf-composer.js";
import { readTimecycleOverlays } from "./workshop-overlays.js";

/*
 * Файл таймцикла, который не разобрать и с поправками на игру (`timecycle-merge.js`: комментарии, заголовок, лишний закрывающий тег), — словами:
 * основа игрока — «испорчен другим модом» с файлом и строкой, как у мастерской килл-эффекта (`kill-effect-customizer.js`, `timecycleBreak`):
 * окно узнаёт этот текст (`installFailure.js`, семейство «timecycle-broken») и говорит на языке человека; пакет каталога — изъян публикации
 * (семейство «timecycle-package»: проверка целостности игры его не чинит).
 * Сырое «7:13: unexpected close tag.» человеку не показывается (журнал тестера 27.11.2026).
 */
const XML_POSITION = /^(\d+):(\d+):\s*([\s\S]+)$/;

function timecycleRefusal(error, owner, entry) {
  if (!owner || error?.name === "AbortError") return error;
  const file = path.posix.basename(String(entry || "").replaceAll("\\", "/"));
  const message = String(error?.message || error || "").trim();
  const position = XML_POSITION.exec(message);
  const where = position ? `: строка ${position[1]}, столбец ${position[2]} (${position[3].trim()})` : ` (${message})`;
  const text =
    owner.role === "layer"
      ? `Файл ${file} в пакете мода «${owner.modId || "?"}» не по правилам XML${where}. Это изъян публикации в каталоге: файлы игры тут ни при чём.`
      : `Файл ${file} в игре испорчен другим модом${where}`;
  return Object.assign(new Error(text, { cause: error }), {
    file,
    line: position ? Number(position[1]) : null,
    column: position ? Number(position[2]) : null,
    timecycleOwner: owner.role,
  });
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw signal.reason || new Error("Операция отменена.");
}

const fieldsKey = (modifier) =>
  JSON.stringify(
    (modifier?.fields || []).map((field) => [
      field.name,
      String(field.text || "").trim().split(/\s+/).join(" "),
    ]),
  );

/* Документ из одного модификатора — у правки мастерской нет своего файла. */
const overlayDocument = (rootAttributes, nodes) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<timecycle_modifier_data${Object.entries(rootAttributes || {})
      .map(([name, value]) => ` ${name}="${String(value).replaceAll('"', "&quot;")}"`)
      .join("")}>`,
    ...nodes,
    "</timecycle_modifier_data>",
    "",
  ].join("\n");

/**
 * Какие правки мастерской кладутся поверх: те, чьи модификаторы в основе
 * совпадают с записанными. Остальные — след прошлой установки.
 */
export function validTimecycleOverlays(baseXml, overlays) {
  if (!baseXml || !overlays?.length) return [];
  const base = parseTimecycleModifierXml(baseXml, { repairStrayCloseTags: true });
  const byName = new Map(
    base.modifiers.map((modifier) => [modifier.name.toLowerCase(), modifier]),
  );
  const accepted = [];
  for (const overlay of overlays) {
    const nodes = [];
    for (const [name, xml] of Object.entries(overlay.modifiers || {})) {
      let parsed;
      try {
        parsed = parseTimecycleModifierXml(
          overlayDocument(base.rootAttributes, [xml]),
        ).modifiers[0];
      } catch {
        continue;
      }
      const current = byName.get(name.toLowerCase());
      if (!parsed || !current || fieldsKey(parsed) !== fieldsKey(current)) continue;
      nodes.push(xml);
    }
    if (nodes.length)
      accepted.push({
        owner: overlay.owner,
        priority: overlay.priority,
        xml: overlayDocument(base.rootAttributes, nodes),
      });
  }
  return accepted;
}

export async function materializeTimecycleEntry(
  {
    layers,
    entry,
    archiveTarget,
    baseArchive,
    baseSource = null,
    baseSha256 = null,
    targetKey,
    edition,
    gameRoot,
    stateDir,
    resolveLayerSource = (cachePath) => cachePath,
    signal,
  },
  { extract = extractRpfEntry, overlays = readTimecycleOverlays } = {},
) {
  throwIfAborted(signal);
  /* Та же граница, что у движка: слой без стратегии слияния — это файл
     целиком, и всё, что ниже него, им закрыто. */
  const lastBaseIndex = layers.findLastIndex(
    (layer, index) =>
      index < layers.length - 1 && (!layer.merge || layer.action === "delete"),
  );
  const composition = layers
    .slice(Math.max(0, lastBaseIndex))
    .filter((layer) => layer.action !== "delete" && layer.cachePath);
  if (!composition.length)
    throw new Error(`Нет активных слоёв таймцикла: ${entry}`);
  const needsBase = Boolean(composition[0].merge);

  const workshop = await overlays(stateDir, gameRoot, entry).catch(() => []);
  const base = baseSha256 || (await sha256File(baseArchive));
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        format: 1,
        entry,
        base: needsBase ? base : null,
        ...(baseSource ? { common: await sha256File(baseSource.archivePath) } : {}),
        layers: composition.map((layer, index) => ({
          sha256: layer.sha256,
          priority: layer.merge?.priority ?? 0,
          includeNames: layer.merge?.includeNames || null,
          ...(layer.merge?.excludeNames ? { excludeNames: layer.merge.excludeNames } : {}),
          index,
        })),
        workshop,
      }),
    )
    .digest("hex");
  const output = path.join(
    stateDir,
    "payloads",
    "_timecycle-composites",
    targetKey,
    `${fingerprint}.xml`,
  );
  try {
    const stat = await fs.lstat(output);
    if (stat.isFile() && stat.size > 32) return output;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  await fs.mkdir(path.dirname(output), { recursive: true });
  const work = path.join(path.dirname(output), `.stage-${randomUUID()}`);
  await fs.mkdir(work, { recursive: true });
  try {
    const documents = [];
    let baseXml = null;
    if (needsBase || workshop.length) {
      const file = path.join(work, "base.xml");
      try {
        await extract({
          archivePath: baseArchive,
          entry,
          archiveTarget,
          ...baseSource,
          output: file,
          edition,
          gameRoot,
        });
        baseXml = await fs.readFile(file, "utf8");
      } catch (error) {
        /* Файла в основе нет — слои складываются как прежде, сами по себе. */
        if (!/not.*found|не найден|missing/i.test(String(error?.message)))
          throw error;
      }
    }
    /* Чей каждый документ — для слов об испорченном файле (`timecycleRefusal`). */
    const owners = [];
    if (needsBase && baseXml) {
      documents.push({ xml: baseXml, priority: -1 });
      owners.push({ role: "base" });
    }
    for (const [index, layer] of composition.entries()) {
      const source = resolveLayerSource(layer.cachePath);
      const bytes = await fs.readFile(source);
      if (
        layer.sha256 &&
        createHash("sha256").update(bytes).digest("hex") !== layer.sha256
      )
        throw new Error(`Payload timecycle повреждён: ${entry}`);
      owners.push({ role: "layer", modId: layer.modId || null });
      documents.push({
        xml: bytes.toString("utf8"),
        priority: layer.merge?.priority ?? 0,
        includeNames: layer.merge?.includeNames || null,
        excludeNames: layer.merge?.excludeNames || null,
        index,
      });
    }
    let overlays;
    try {
      overlays = validTimecycleOverlays(baseXml, workshop);
    } catch (error) {
      throw timecycleRefusal(error, { role: "base" }, entry);
    }
    for (const overlay of overlays) {
      documents.push({ xml: overlay.xml, priority: overlay.priority });
      owners.push({ role: "workshop" });
    }
    throwIfAborted(signal);
    let merged;
    try {
      merged = mergeTimecycleModifierXml(documents, {
        /* Лишний закрывающий тег убран, как его не видит игра: в журнал — чей файл и сколько. */
        onRepaired: ({ document, removed }) => {
          if (installTraceActive())
            traceNote(
              `таймцикл ${path.posix.basename(entry)}`,
              `${owners[document]?.role === "base" ? "основа игры" : owners[document]?.modId || "слой"}: лишний закрывающий тег убран (${removed})`,
            );
        },
      });
    } catch (error) {
      throw timecycleRefusal(error, owners[error?.timecycleDocument], entry);
    }
    const staged = path.join(work, "result.xml");
    await fs.writeFile(staged, merged, "utf8");
    await fs.rename(staged, output);
    return output;
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }
}
