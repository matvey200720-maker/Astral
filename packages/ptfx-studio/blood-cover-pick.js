// Запасной выбор эффекта крови для ОБЛОЖКИ части (01.12.2026). Импорт мастерской (`impactFromBloodRouting`) держит один эффект на зону
// и выбирает его по большинству из всех клеток «кость × оружие × состояние × сторона»; у пробного редукса competitive v2 так голова осталась
// без эффекта, хотя в игре у пистолета, SMG и автомата выход пули из головы — своя частица автора (`scr_clown_bul`, запись 105).
// Обложка снимает выстрел обычным оружием, поэтому для неё зона без слоёв смотрит только клетки ходового оружия:
//   1. оружие по порядку: пистолеты (малый, большой, с глушителем) → SMG → автомат;
//   2. своя частица автора — правило клетки отличается от базы, не «ничего» и выражается слоем редактора;
//   3. берётся самая частая по этим клеткам (правило и сторона), при равенстве — первая по порядку оружия;
//   4. своей частицы нет — зона остаётся пустой, ничего не выдумывается.
// Проект редактора не меняется: функцию зовёт только путь обложки (`part-import.js`, обложка части в каталоге и в печи).
import {
  BLOODFX_EMPTY_NAME,
  BLOODFX_TABLES,
  applyBloodRouting,
  findBloodZone,
  normalizeBloodRouting,
  parseBloodFx,
  referenceBloodFxDocument,
  weaponClassIndex,
} from "@modovik/bloodfx";
import { IMPACT_ZONES } from "./impact.js";
import { SIDES, bloodColourOfTint, layerForRule, readGrid } from "./mod-import.js";
import { parseProject } from "./project.js";

/** Ходовое оружие обложки, по порядку выбора при равенстве. */
export const COVER_WEAPON_CLASSES = Object.freeze(["PISTOL_SMALL", "PISTOL_LARGE", "PISTOL_SILENCED", "SMG", "RIFLE_ASSAULT"]);

// База и мод так же, как у импорта: правки, чьих строк нет в базе, отсеиваются.
function readBoth(input, baseText) {
  let patch;
  try {
    patch = normalizeBloodRouting(input);
  } catch {
    return null;
  }
  const fresh = () => (baseText ? parseBloodFx(baseText) : referenceBloodFxDocument({ spare: true }));
  const base = fresh();
  const effects = patch.effects.filter(({ section, id }) => base.records[section]?.rows.has(id));
  const routes = patch.routes.filter((route) => base.records.entry.rows.has(route.entry));
  const mod = fresh();
  applyBloodRouting(mod, { ...patch, routes, effects });
  return { base: readGrid(base), mod: readGrid(mod) };
}

function pickInZone(read, zone) {
  const bones = zone.bloodZones.flatMap((id) => findBloodZone(id)?.parts ?? []);
  const states = BLOODFX_TABLES.map((table) => table.id);
  const tally = new Map();
  for (const weapon of COVER_WEAPON_CLASSES) {
    const classIndex = weaponClassIndex(weapon);
    for (const side of SIDES) {
      for (const state of states) {
        for (const bone of bones) {
          const cell = [side.section, state, bone, classIndex];
          const played = read.mod(...cell);
          if (played.rule === BLOODFX_EMPTY_NAME || played.rule === read.base(...cell).rule) continue;
          if (layerForRule(zone.id, played.rule, side.id) === null) continue;
          const key = `${played.rule}\u0000${side.id}`;
          const seen = tally.get(key) ?? { rule: played.rule, side: side.id, cells: 0, tint: played.tint };
          seen.cells += 1;
          tally.set(key, seen);
        }
      }
    }
  }
  // Map хранит порядок первого появления — это и есть порядок оружия при равенстве.
  let best = null;
  for (const seen of tally.values()) if (best === null || seen.cells > best.cells) best = seen;
  if (best === null) return null;
  const layer = layerForRule(zone.id, best.rule, best.side);
  if (layer.kind === "blood" && best.tint) layer.colour = bloodColourOfTint(best.tint);
  return { layer, rule: best.rule, side: best.side, cells: best.cells };
}

/**
 * Слой обложки для зоны по клеткам ходового оружия: `{ layer, rule, side, cells }` или `null` (своей частицы автора там нет).
 * @param {unknown} input правка крови мода (blood-routing-v1)
 * @param {{ zoneId: string, baseText?: string }} options зона редактора (`head`, `body`) и текст bloodfx.dat игры
 */
export function bloodCoverLayer(input, { zoneId, baseText = "" } = {}) {
  const zone = IMPACT_ZONES.find((candidate) => candidate.id === zoneId);
  if (!zone) return null;
  const read = readBoth(input, baseText);
  return read ? pickInZone(read, zone) : null;
}

/**
 * Проект для обложки: зоны без слоёв получают слой запасного выбора, остальное — как в проекте импорта. Ничего не нашлось — тот же проект.
 * @param {object} project проект `impactFromBloodRouting`
 */
export function bloodCoverProject(project, input, { baseText = "" } = {}) {
  const impact = project?.impact;
  if (!impact?.enabled || impact.removeAll === true) return project;
  const empty = IMPACT_ZONES.filter((zone) => (impact.zones?.[zone.id]?.layers?.length ?? 0) === 0);
  if (empty.length === 0) return project;
  const read = readBoth(input, baseText);
  if (!read) return project;
  const zones = { ...impact.zones };
  let changed = false;
  for (const zone of empty) {
    const picked = pickInZone(read, zone);
    if (!picked) continue;
    zones[zone.id] = { ...zones[zone.id], enabled: true, layers: [picked.layer] };
    changed = true;
  }
  return changed ? parseProject({ ...project, impact: { ...impact, zones } }) : project;
}
