/*
 * Анимация NPC (13.12.2026): что пед играет, стоя без дела, какие анимации игры можно поставить вместо неё и кто ещё в игре играет ту
 * же. Заплатка — целый вложенный архив `clip_amb@.rpf` в `update.rpf:x64/anim/ingame/` (~29 МБ): словарь педа в нём заменён копией
 * клипа выбранной анимации (`ycd-graft.js` переносит анимацию как есть, без пересборки каналов). Сам `x64c.rpf` и жёсткие ссылки на
 * него не трогаются.
 *
 * Словарь меняется для всех, кто его играет: у парковщика это шесть сценариев игры, поэтому окно показывает их списком («кто ещё это
 * играет») до записи. Чтение — функции потока чтения игры; сборка — часть `npc-package.js`.
 */

import path from "node:path";
import { graftClip } from "../animations/ycd-graft.js";
import { humanizeAnimation } from "../animations/animation-catalog.js";
import { patchNestedArchive } from "./npc-nested.js";
import {
  AMBIENT_CLIP_ARCHIVE,
  CLIPS_ID,
  animationSourceName,
  npcModelById,
} from "./npc-models.js";

const refusal = (code, message) => Object.assign(new Error(message), { code });
const lower = (value) => String(value || "").toLowerCase();

/** Годится ли словарь педу по полу: мужскому — без `@female@`, женскому — без `@male@`. */
export function animationFits(model, dictionary) {
  const name = lower(dictionary);
  if (!animationSourceName(name) || name === lower(model.idle?.dictionary))
    return false;
  return model.gender === "female"
    ? !name.includes("@male@")
    : !name.includes("@female@");
}

const archiveEntry = (name) =>
  `${AMBIENT_CLIP_ARCHIVE.label}:${AMBIENT_CLIP_ARCHIVE.nested}/${name}`;

/** Анимации игры, которые можно поставить вместо стоячей этого педа: `[{ dictionary, name }]`, по названию. */
export async function animationSources(reader, model) {
  const entries = await reader.list(
    `${AMBIENT_CLIP_ARCHIVE.label}:${AMBIENT_CLIP_ARCHIVE.nested}`,
  );
  const found = new Map();
  for (const entry of entries || []) {
    const dictionary = lower(path.posix.basename(String(entry?.name ?? entry)));
    if (animationFits(model, dictionary))
      found.set(
        dictionary,
        humanizeAnimation(dictionary.replace(/\.ycd$/, ""), ""),
      );
  }
  return [...found]
    .map(([dictionary, name]) => ({ dictionary, name }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

/**
 * Кто в игре играет этот набор клипов: имена сценариев из `scenarios.meta` (текстовый XML). Только чтение; нет файла или он не
 * текстовый — пусто (окно честно говорит, что узнать не вышло, а не молчит).
 */
export async function scenarioUsers(reader, clipSet) {
  const bytes = await reader
    .read("update:common/data/ai/scenarios.meta")
    .catch(() => null);
  if (!bytes || !clipSet) return [];
  const text = Buffer.from(bytes).toString("utf8");
  const upper = text.toUpperCase();
  const wanted = String(clipSet).toUpperCase();
  const starts = [...text.matchAll(/<Name>([^<]+)<\/Name>/g)].filter((match) =>
    /CScenarioPlayAnimsInfo/.test(
      text.slice(Math.max(0, match.index - 80), match.index),
    ),
  );
  const names = new Set();
  for (
    let at = upper.indexOf(wanted);
    at >= 0;
    at = upper.indexOf(wanted, at + 1)
  ) {
    let owner = null;
    for (const match of starts) {
      if (match.index < at) owner = match[1];
      else break;
    }
    if (owner) names.add(owner);
  }
  return [...names];
}

/**
 * Заплатка архива анимаций: `entries` — `{ <id педа>: <словарь-источник> }`. Ответ как у заплатки педа (`npc-package.js`):
 * `{ id, target, file, sha256, bytes, sourceBytes, present, presentBytes, edits, options }`.
 */
export async function buildClipsOutput({
  entries,
  reader,
  native,
  keysDirectory,
  root,
  fs,
  sha256,
}) {
  const archive = await reader.read(
    `${AMBIENT_CLIP_ARCHIVE.label}:${AMBIENT_CLIP_ARCHIVE.nested}`,
  );
  if (!archive) throw refusal("NPC_ARCHIVE", "Не вынулся архив анимаций игры.");
  const edits = [];
  const existing = new Set();
  const options = {};
  for (const [id, source] of Object.entries(entries)) {
    const model = npcModelById(id);
    if (!model?.idle || !animationFits(model, source))
      throw refusal("NPC_ANIMATION", "Эта анимация не подходит этому педу.");
    const target = await reader.read(archiveEntry(model.idle.dictionary));
    const donor = await reader.read(archiveEntry(source));
    if (!target || !donor)
      throw refusal("NPC_ANIMATION", "Анимации нет в архиве вашей игры.");
    let grafted;
    try {
      grafted = graftClip({
        target,
        targetClip: model.idle.clip,
        source: donor,
        sourceClip: "base",
        pedBones: null,
        requireBody: false,
      });
    } catch (error) {
      throw refusal(
        "NPC_ANIMATION",
        `Эта анимация не переносится: ${error.message}`,
      );
    }
    edits.push({ name: model.idle.dictionary, bytes: grafted.bytes });
    existing.add(lower(model.idle.dictionary));
    options[id] = source;
  }
  const work = path.join(root, "work-clips");
  await fs.mkdir(work, { recursive: true });
  const fileName = path.basename(AMBIENT_CLIP_ARCHIVE.nested);
  const bytes = await patchNestedArchive({
    native,
    work: path.join(work, "nested"),
    keysDirectory,
    nested: archive,
    fileName,
    edits,
    existing,
  });
  const directory = path.join(root, CLIPS_ID);
  await fs.mkdir(directory, { recursive: true });
  const file = path.join(directory, fileName);
  await fs.writeFile(file, bytes);
  await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  const presentBytes = await reader
    .sizeOf(`update:${AMBIENT_CLIP_ARCHIVE.overlay}`)
    .catch(() => null);
  return {
    id: CLIPS_ID,
    target: AMBIENT_CLIP_ARCHIVE.overlay,
    file,
    sha256: sha256(bytes),
    bytes: bytes.length,
    sourceBytes: archive.length,
    present: presentBytes !== null && presentBytes !== undefined,
    presentBytes: presentBytes ?? null,
    edits: edits.map((edit) => edit.name),
    options,
  };
}
