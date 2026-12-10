import { partKindOf } from "../catalog/part-kind.js";
import { isCatalogBundle } from "../../catalog-utils.js";
import { hasPartPackage, partWorkshopKind, readPartFiles } from "../catalog/part-workshop.js";
import { importPart } from "../catalog/part-covers/part-import.js";
import { loopModeAvailable } from "./loop-availability.js";

/*
 * Что нужно живой петле от части редукса (`docs/fx-loops.md`, «Полный предпросмотр» и карточка каталога): не весь пакет и не проект мастерской, а ровно то, что рисует эффект автора поверх записи
 * из игры.
 *
 *   tracer → картинка следа (`tracer.dds` / `ptfx_bullet_tracer*.dds`) или код работы с профилем трассера;
 *   hit    → зоны попаданий из правил крови автора (`bloodfx.dat` / `bloodfx-routing.json`, штатная база — из игры игрока);
 *   kill   → проект килл-эффекта из `timecycle_mods_*.xml` и `visualsettings.dat`.
 *
 * Файлы читаются тем же узким путём, что у «Редактировать» (`readPartFiles`): Desktop качает только записи манифеста, подходящие виду, облачному моду нужен грант; ход «МБ из МБ» идёт
 * через `onProgress({ done, total })`. Ничего не пишется ни в игру, ни в библиотеку работ.
 */

export { LOOP_PREVIEW_MODES } from "./loop-availability.js";

/** Слот части → режим петли. */
const MODE_OF_SLOT = Object.freeze({
  tracers: "tracer",
  "blood-routing": "hit",
  "hit-effects": "hit",
  "kill-effects": "kill",
});

/** Режим → вид файлов части (`PART_FILES`). */
export const FILE_KIND_OF_MODE = Object.freeze({ tracer: "tracers", hit: "blood-routing", kill: "kill-effects" });

const TRACER_CODE = "tracer-work.code";
const TRACER_FIELDS = Object.freeze(["style", "colours", "colourMode", "coreColour", "glow", "thickness", "length"]);

/*
 * Вид правки → режим петли под HUD автора (06.12.2026): мини-карта (`minimap`) — один кадр записи `aim` без HUD игры как фон, без прогулки (владелец 06.12.2026), прицел — на стрельбе (`aim`). Эффекта поверх записи нет, рисуют
 * их свои виды (`MinimapLoopView`, `ReticleLoopView`), данные — те же, что у «Предпросмотра» (`preview-source.js`), а не `loadLoopPreview`.
 *
 * С 08.12.2026 у мини-карты и прицела записи игры нет (владелец: «видео должны быть только у эффектов, трассеров и килл-эффектов»,
 * мини-карта — «так, как на фото», как на плитке каталога; прицел — на тёмном фоне предпросмотра). Виды остаются для `HUD_LOOP_MODES`, режим части — пустой.
 */
const MODE_OF_VIEW = Object.freeze({});

/** Режимы петли, у которых поверх записи HUD автора, а не эффект. */
export const HUD_LOOP_MODES = Object.freeze(["minimap", "aim"]);

/** Режим петли у части или `""`: эффект-часть трассера, попаданий или килла; мини-карта и прицел с файлами автора. */
export const loopModeOfPart = (part) =>
  part?.id && !isCatalogBundle(part) && hasPartPackage(part) ? MODE_OF_SLOT[partKindOf(part)] || MODE_OF_VIEW[partWorkshopKind(part)] || "" : "";

/** Нужна ли карточке петля вообще: хоть у одного мода из списка (мод и части сборки) есть режим петли. Нет — манифест петель не читается. */
export const modsWantLoops = (mods) => Array.isArray(mods) && mods.some((mod) => loopModeOfPart(mod) !== "");

/** Режим, у которого сейчас есть и часть, и записанная петля (синхронно); иначе `""` — вид не показывается. */
export const loopPreviewModeOfPart = (part) => {
  const mode = loopModeOfPart(part);
  return mode && loopModeAvailable(mode) ? mode : "";
};

const utf8 = new TextDecoder();

const jsonOf = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

async function tracerData(files) {
  const code = files.find((file) => file.name === TRACER_CODE);
  if (code) {
    const { readWorkCode } = await import("../workshop/works/work-transfer.js");
    const read = await readWorkCode(utf8.decode(code.bytes), { accept: ["tracer"] });
    const state = read?.templates?.[0]?.state;
    const project = typeof state === "string" ? jsonOf(state) : state;
    const profile = project?.tracer?.profiles?.[0];
    if (profile) return { mode: "tracer", dds: null, profile: Object.fromEntries(TRACER_FIELDS.map((field) => [field, profile[field]])), off: profile.off === true };
  }
  const picture = files.find((file) => file.name !== TRACER_CODE);
  return picture ? { mode: "tracer", dds: picture.bytes, profile: null, off: false } : null;
}

async function hitData(files, name) {
  const imported = await importPart("blood-routing", files, { name });
  const state = imported?.cover?.state;
  const project = typeof state === "string" ? jsonOf(state) : state;
  const impact = project?.impact;
  if (!impact) return null;
  const { effectiveImpact } = await import("@modovik/ptfx-studio");
  const zones = impact.removeAll === true ? effectiveImpact(impact).zones : impact.zones;
  return zones ? { mode: "hit", zones } : null;
}

async function killData(files, name) {
  const imported = await importPart("kill-effects", files, { name });
  const raw = imported?.work?.project;
  if (!raw) return null;
  const { createKillEffectProject } = await import("@modovik/kill-effects");
  return { mode: "kill", project: createKillEffectProject(raw) };
}

const BUILD = { tracer: (files) => tracerData(files), hit: hitData, kill: killData };

const cache = new Map();
const keyOf = (part, mode) => `${part?.id || ""}|${part?.version || part?.manifest?.version || ""}|${mode}`;

/**
 * Читает часть и собирает данные рисовальщика; `null`-ответ — отказ (`PREVIEW_EMPTY`). Одинаковые запросы делят один ответ; отказ в кэше не живёт.
 * @param {object} part — запись мода из каталога
 * @param {"tracer"|"hit"|"kill"} mode
 * @param {{ readPartFiles?: Function, partDeps?: object, onProgress?: (p: { done: number, total: number }) => void }} [deps] — `partDeps`: грант и чтение Desktop для `readPartFiles` (тесты)
 */
export function loadLoopPreview(part, mode, deps = {}) {
  const build = BUILD[mode];
  if (!build) return Promise.reject(new Error("PREVIEW_KIND"));
  const key = keyOf(part, mode);
  if (!cache.has(key)) {
    const read = deps.readPartFiles || readPartFiles;
    const job = (async () => {
      const files = await read(part, FILE_KIND_OF_MODE[mode], { ...deps.partDeps, onProgress: deps.onProgress });
      const data = await build(files, part.name || "");
      if (!data) throw new Error("PREVIEW_EMPTY");
      return data;
    })();
    job.catch(() => cache.delete(key));
    cache.set(key, job);
  }
  return cache.get(key);
}

/** Только для тестов. */
export const forgetLoopPreviews = () => cache.clear();
