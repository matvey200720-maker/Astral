/*
 * Описание правок NPC от окна (13.12.2026): что именно меняется у каждого педа, приведённое к безопасному виду. Чистый JS без
 * зависимостей: им пользуются и служба главного процесса (`npc-service.js`), и сборка в потоке (`npc-package.js`).
 *
 * Запрос окна: `{ models: { <id педа>: { colour?, opacity?, donor?, pin? } } }`
 *   colour  — `{ hex, strength, brightness }`: перекраска листов `uppr_*`/`lowr_*`;
 *   opacity — 0…1 (меньше 1 — прозрачность всех листов тела);
 *   donor   — id другой модели того же пака: её файлы ложатся под именами этой;
 *   pin     — закрепить вариацию (одна вещь и одна расцветка на часть тела);
 *   animation — словарь анимации игры (`amb@world_human_…@base.ycd`): пед играет её вместо своей стоячей.
 */

import { animationSourceName, npcModelById } from "./npc-models.js";

const refusal = (code, message) => Object.assign(new Error(message), { code });
const MODEL_ID = /^[a-z0-9_]{3,48}$/;
const HEX = /^#[0-9a-f]{6}$/i;

/** Что в запросе меняется на самом деле: пустая запись модели ничего не собирает. */
export function normalizeEntry(entry) {
  const colour = entry?.colour;
  const opacity = Number(entry?.opacity);
  const normalized = {};
  if (colour && HEX.test(String(colour.hex || ""))) {
    const strength = Number.isFinite(Number(colour.strength))
      ? Math.max(0, Math.min(1, Number(colour.strength)))
      : 1;
    const brightness = Number.isFinite(Number(colour.brightness))
      ? Math.max(0.2, Math.min(2, Number(colour.brightness)))
      : 1;
    if (strength > 0)
      normalized.colour = {
        hex: String(colour.hex).toLowerCase(),
        strength,
        brightness,
      };
  }
  if (Number.isFinite(opacity) && opacity < 1)
    normalized.opacity = Math.max(0.05, Math.min(0.99, opacity));
  const donor = String(entry?.donor || "").toLowerCase();
  if (donor) {
    if (!MODEL_ID.test(donor))
      throw refusal("NPC_DONOR", "Недопустимое имя подставляемой модели.");
    normalized.donor = donor;
  }
  if (entry?.pin === true) normalized.pin = true;
  const animation = String(entry?.animation || "").toLowerCase();
  if (animation) {
    if (!animationSourceName(animation))
      throw refusal("NPC_ANIMATION", "Недопустимое имя анимации.");
    normalized.animation = animation;
  }
  return normalized;
}

/** Описание запроса: id модели → нормализованная запись; пустые записи отброшены. */
export function normalizeProject(project) {
  const entries = {};
  for (const [id, entry] of Object.entries(project?.models || {})) {
    const model = npcModelById(id);
    if (!model)
      throw refusal("NPC_UNKNOWN", `Такого педа нет в списке: ${id}.`);
    const normalized = normalizeEntry(entry);
    if (normalized.animation && !model.idle)
      throw refusal(
        "NPC_ANIMATION",
        "У этого педа нет анимации, которую можно заменить.",
      );
    if (Object.keys(normalized).length) entries[model.id] = normalized;
  }
  return entries;
}
