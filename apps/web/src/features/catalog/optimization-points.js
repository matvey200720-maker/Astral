import { tr } from "../../locales/ui.js";
import { OPTIMIZATION_FPS } from "@modovik/optimizer/layers.js";
import { OPTIMIZATION_PART_KINDS } from "@modovik/optimizer/bundle-domain.js";
import { optimizationLayerText, optimizationPart } from "./optimization-part.js";

/*
 * Что оптимизация меняет в игре — коротким списком на языке игрока (слайд и плитка оптимизации, 12.12.2026, слово владельца: «понятнее и приятнее»).
 * Берётся только то, что записано в самой части, ничего не додумывается:
 *   1. слои оптимизации части (`domain.optimization.layers`) — их короткая строка (`summary`) на языке окна;
 *   2. строки автора (`domain.optimization.facts`) — как есть;
 *   3. вид правки (когда слоёв и строк нет) (`kind`: следы, экран, взрывы, погода, облака, трава);
 *   4. часть без записей — общая строка своего рода: «настройки игры» (слот `optimization-toggles`) или облегчённый мир (архив автора).
 * Слов «до/после» и чисел кадров тут нет: прирост зависит от железа (`OPTIMIZATION_FPS`), честная метка — «+FPS» или «немного FPS».
 */

export const MAX_POINTS = 4;

// Вид правки → строка. Строки идут через `tr`, поэтому читаются при показе, а не при загрузке модуля.
const kindPoint = (kind) => {
  switch (kind) {
    case "decals":
      return tr("Облегчённые следы от пуль и взрывов");
    case "screen":
      return tr("Лёгкие эффекты на экране при попадании");
    case "explosions":
      return tr("Облегчённые взрывы и огонь");
    case "weather":
      return tr("Облегчённые дождь и непогода");
    case "clouds":
      return tr("Облегчённые облака");
    case "grass":
      return tr("Меньше травы на земле");
    default:
      return "";
  }
};

// Общие строки части, у которой нет ни слоёв, ни строк автора.
const plainPoints = (part) => {
  const slots = [...(part?.manifest?.slots ?? [])];
  if (slots.includes("optimization-toggles")) {
    return [tr("Отключает лишнее в настройках игры"), tr("Выше FPS"), tr("Снять можно в любой момент")];
  }
  return [tr("Тяжёлые объекты города заменены облегчёнными"), tr("Вид города почти тот же"), tr("Выше FPS"), tr("Снять можно в любой момент")];
};

/**
 * `{ points: string[], more: number, fps: string }` — что покажет слайд. `points` не длиннее `MAX_POINTS`, `more` — сколько строк не вошло,
 * `fps` — метка прироста («+FPS», «немного FPS») или пустая строка. `null` — это не оптимизация.
 */
export function optimizationPoints(part, language = "ru") {
  const info = optimizationPart(part);
  if (!info) return null;
  const all = [];
  const fps = new Set();
  for (const id of info.layers) {
    const text = optimizationLayerText(id, language);
    if (!text) continue;
    all.push(text.summary || text.title);
    if (text.fps) fps.add(text.fps);
  }
  all.push(...info.facts);
  /* Вид без слоёв и строк: `normalizeOptimizationDomain` такую запись отбрасывает, вид читается из записи как есть. */
  const rawKind = part?.domain?.optimization?.kind;
  const kind = info.kind || (OPTIMIZATION_PART_KINDS.includes(rawKind) ? rawKind : "");
  const points = [...new Set(all.filter(Boolean))];
  if (points.length === 0 && kindPoint(kind)) points.push(kindPoint(kind));
  const list = points.length > 0 ? points : plainPoints(part);
  const shown = list.slice(0, MAX_POINTS);
  const label = fps.has(OPTIMIZATION_FPS.more[language] ?? OPTIMIZATION_FPS.more.en)
    ? OPTIMIZATION_FPS.more[language] ?? OPTIMIZATION_FPS.more.en
    : [...fps][0] || "";
  return { points: shown, more: Math.max(list.length - shown.length, 0), fps: label };
}
