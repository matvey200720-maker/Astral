/*
 * «Дальность прорисовки» в файлах (задача 7 ТЗ 06.10.2026).
 *
 * Пакет — два файла (`@modovik/optimizer/draw-distance.js`):
 *   • `timecycle_mods_2.xml` с одним модификатором `AstralDrawDistance`
 *     (дальность отсечения и туман-стена по ползунку и цвету) — движок
 *     кладёт его поверх файла игрока объединением по имени;
 *   • `astral_draw_distance.ymap` — карта с одной коробкой этого
 *     модификатора на всю карту. Карта от ползунка не зависит: собирается
 *     нативным хостом (`compile-timecycle-box`) один раз и лежит в кэше.
 *
 * Файлов игры сборка не читает: модификатор и коробка — свои.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import {
  DRAW_DISTANCE_MAP,
  DRAW_DISTANCE_MODIFIER,
  DRAW_DISTANCE_TIMECYCLE_FILE,
  drawDistanceBoxRequest,
  drawDistanceModifierXml,
  drawDistanceValues,
  normalizeDrawDistance,
} from "@modovik/optimizer/draw-distance.js";
import { parseTimecycleModifierXml } from "@modovik/install-engine/timecycle-merge.js";
import { buildDrawDistanceManifest, isDrawDistanceModId, isLocalDrawDistanceManifest } from "@modovik/install-engine/draw-distance-manifest-trust.js";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function atomicWrite(file, bytes) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, bytes, { flag: "wx" });
  try {
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

/* Карта с коробкой: под отпечатком запроса — один раз, дальше из кэша. */
async function boxMap(stateDir, compile) {
  const request = drawDistanceBoxRequest();
  const key = sha256(Buffer.from(JSON.stringify(request), "utf8")).slice(0, 16);
  const cached = path.join(stateDir, "optimization", "draw-distance", "box", `${key}.ymap`);
  const existing = await fs.readFile(cached).catch(() => null);
  if (existing?.length) return existing;
  if (typeof compile !== "function") throw new Error("Сборщик карты дальности не подключён — обновите Astral.");
  const work = path.join(stateDir, "optimization", "draw-distance", "work", randomUUID());
  await fs.mkdir(work, { recursive: true });
  try {
    const input = path.join(work, "request.json");
    await fs.writeFile(input, JSON.stringify(request), { flag: "wx" });
    await compile("compile-timecycle-box", { input, output: work });
    const bytes = await fs.readFile(path.join(work, `${DRAW_DISTANCE_MAP}.ymap`)).catch(() => null);
    if (!bytes?.length) throw new Error("Карта дальности прорисовки не собралась.");
    await atomicWrite(cached, bytes);
    return bytes;
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Пакет под настройки: `{ manifest, packageRoot, settings }`. «Как в игре»
 * (дальности нет) — отказ: такой пакет не собирается, его снимают.
 */
export async function buildDrawDistancePackage(input, stateDir, { compile = null } = {}) {
  const settings = normalizeDrawDistance(input);
  if (settings.distance === null) throw new Error("«Как в игре» — ставить нечего.");
  const files = [
    { name: DRAW_DISTANCE_TIMECYCLE_FILE, bytes: Buffer.from(drawDistanceModifierXml(settings), "utf8") },
    { name: `${DRAW_DISTANCE_MAP}.ymap`, bytes: await boxMap(stateDir, compile) },
  ];
  const described = files.map((file) => ({ name: file.name, size: file.bytes.length, sha256: sha256(file.bytes) }));
  const manifest = buildDrawDistanceManifest(settings.distance, described);
  if (!isLocalDrawDistanceManifest(manifest, "Legacy")) throw new Error("Собранная дальность прорисовки не прошла строгую проверку доверия.");
  const packageRoot = path.join(stateDir, "optimization", "draw-distance", "packages", manifest.drawDistance.sourceDigest.slice(7, 23));
  for (const file of files) {
    const target = path.join(packageRoot, "payload", file.name);
    const current = await fs.readFile(target).catch(() => null);
    if (!current || !current.equals(file.bytes)) await atomicWrite(target, file.bytes);
  }
  return { manifest, packageRoot, settings };
}

/** Пакеты дальности, которые движок числит за этой игрой. */
export async function installedDrawDistance(readState, stateDir, targetId) {
  const state = await readState({ stateDir });
  return (state?.targets?.[targetId]?.installed || []).filter((item) => isDrawDistanceModId(item?.modId));
}

/* ------------------------------------------------------------------ *
 * Живой файл игры (тикет игрока 21.12.2026: «ставлю 450 м, а в игре как раньше»)
 * ------------------------------------------------------------------ */

const TIMECYCLE_ENTRY = `common/data/timecycle/${DRAW_DISTANCE_TIMECYCLE_FILE}`;
const ENTRY_MISSING = /not found|нет записи|не найден|missing|no such/i;

/* Прочитать запись живого архива во временный файл; пропажа записи — `null`, любой другой сбой — наружу. */
async function readLiveEntry(extract, archivePath, entry, workDirectory) {
  const output = path.join(workDirectory, path.posix.basename(entry));
  try {
    await extract({ archivePath, entry, output });
  } catch (error) {
    if (ENTRY_MISSING.test(String(error?.message || error))) return null;
    throw error;
  }
  return fs.readFile(output, "utf8").catch(() => null);
}

/*
 * Записи о том, что движок поставил дальность, мало: `timecycle_mods_2.xml` в живом `update.rpf` может быть переписан
 * целиком мимо слоёв движка (файл автора таймцикла патчем мастерской, чужой пересбор игры, возврат копии), и тогда запись
 * «стоит» остаётся, а модификатора `AstralDrawDistance` в игре нет — «Установить» отвечало «ничего не изменилось» и чинить
 * не бралось. Здесь сверяется то, что реально лежит в игре: модификатор с нужным `far_clip` и строка контейнера в `content.xml`.
 *
 * `intact`: `true` — на месте; `false` — точно нет чего-то из этого; `null` — прочитать не вышло (ничего не утверждаем).
 */
export async function drawDistanceLiveState({ gameRoot, settings, extract, stateDir }) {
  const expected = drawDistanceValues(settings)?.far_clip ?? null;
  const archivePath = path.join(gameRoot, "update", "update.rpf");
  const work = path.join(stateDir, "optimization", "draw-distance", "work", randomUUID());
  await fs.mkdir(work, { recursive: true });
  const problems = [];
  let unknown = false;
  let readError = null;
  let farClip = null;
  try {
    try {
      const xml = await readLiveEntry(extract, archivePath, TIMECYCLE_ENTRY, work);
      if (xml === null) problems.push("в update.rpf нет timecycle_mods_2.xml");
      else {
        const modifier = parseTimecycleModifierXml(xml).modifiers.find((item) => item.name === DRAW_DISTANCE_MODIFIER);
        if (!modifier) problems.push(`в timecycle_mods_2.xml нет ${DRAW_DISTANCE_MODIFIER}`);
        else {
          farClip = Number(String(modifier.fields.find((field) => field.name === "far_clip")?.text ?? "").trim().split(/\s+/)[0]);
          if (!Number.isFinite(farClip)) problems.push(`у ${DRAW_DISTANCE_MODIFIER} нет far_clip`);
          else if (expected !== null && Math.abs(farClip - expected) > 0.5) problems.push(`far_clip ${farClip} вместо ${expected}`);
        }
      }
    } catch (error) {
      unknown = true;
      readError ??= String(error?.message || error).split("\n")[0];
    }
    try {
      const content = await readLiveEntry(extract, archivePath, "content.xml", work);
      if (content === null) unknown = true;
      else if (!/astral_draw_distance\.rpf/i.test(content)) problems.push("контейнер astral_draw_distance.rpf не записан в content.xml");
    } catch (error) {
      unknown = true;
      readError ??= String(error?.message || error).split("\n")[0];
    }
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
  return { intact: problems.length ? false : unknown ? null : true, problems, farClip, expected, ...(readError ? { error: readError } : {}) };
}
