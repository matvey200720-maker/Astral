import { useSyncExternalStore } from "react";
import { weaponGroupsOf, weaponGroupsOfBlood } from "@modovik/fx-loops/weapon-groups.js";
import { partKindOf } from "../catalog/part-kind.js";
import { isCatalogBundle } from "../../catalog-utils.js";
import { hasPartPackage, partWorkshopKind, readPartFiles } from "../catalog/part-workshop.js";
import { importPart } from "../catalog/part-covers/part-import.js";
import { hitKitDescriptor } from "@modovik/fx-loops/hit-kit.js";
import { authorCardOf, authorZones } from "./author-hit-base.js";
import { loadHitKit } from "./hit-kit-source.js";
import { LOOP_PREVIEW_MODES, loopAvailabilityKnown, loopModeAvailable } from "./loop-availability.js";

/*
 * Что нужно живой петле от части редукса (`docs/fx-loops.md`, «Полный предпросмотр» и карточка каталога): не весь пакет и не проект мастерской, а ровно то, что рисует эффект автора поверх записи
 * из игры.
 *
 *   tracer → картинка следа (`tracer.dds` / `ptfx_bullet_tracer*.dds`) или код работы с профилем трассера;
 *   hit    → зоны попаданий из правил крови автора (`bloodfx.dat` / `bloodfx-routing.json`, штатная база — из игры игрока);
 *   kill   → проект килл-эффекта из `timecycle_mods_*.xml` и `visualsettings.dat`.
 *
 * Если часть называет своё оружие, в ответе есть `weaponGroups` — по ним выбирается запись и вкладки (`loop-pick.js`): у трассера это стволы его
 * трассеров (и `looks` — какой трассер на каком стволе), у попаданий — группы правил крови. Картинка следа и килл оружия не называют: любое.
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
const lookOf = (profile) => ({ profile: Object.fromEntries(TRACER_FIELDS.map((field) => [field, profile[field]])), off: profile.off === true });
const withGroups = (groups) => (groups ? { weaponGroups: groups } : {});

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

/* Трассер-работа пакета не несёт: в каталоге у него только код мастерской, из него петля и берёт след. */
const tracerWorkCode = (part) =>
  part?.publicationMode === "work" && part.work?.kind === "tracer" && typeof part.work.code === "string" && partKindOf(part) === "tracers" ? part.work.code : "";

/** Режим петли у части или `""`: эффект-часть трассера, попаданий или килла; мини-карта и прицел с файлами автора. */
export const loopModeOfPart = (part) =>
  part?.id && !isCatalogBundle(part) && (hasPartPackage(part) || tracerWorkCode(part))
    ? MODE_OF_SLOT[partKindOf(part)] || MODE_OF_VIEW[partWorkshopKind(part)] || ""
    : "";

/** Нужна ли карточке петля вообще: хоть у одного мода из списка (мод и части сборки) есть режим петли. Нет — манифест петель не читается. */
export const modsWantLoops = (mods) => Array.isArray(mods) && mods.some((mod) => loopModeOfPart(mod) !== "");

/*
 * Попадания, что живая петля честно сыграть не может (16.12.2026, GRAY WORLD «Эффекты (файлы)»): правила крови автора ведут на его собственные частицы, редактор попаданий их не повторяет
 * (`importPart` → `refused: "blood"`), а кита ядра автора (`domain.hitKit`, `station-hit-kit.mjs`) у части нет. Печь обложек такую часть снимает (её ядро у печи под рукой), поэтому
 * карточка показывает обложку печи, а не пустой кадр со словами: часть, о которой это узнали по её файлам, вида петли больше не получает — ни ролика на кадре, ни значка запуска.
 * Узнаётся при первом чтении (кадр карточки читает файлы сам, `LoopCardFrame`), живёт до перезапуска окна; ключ — номер и версия части.
 */
const ownRefused = new Set();
const refusalWatchers = new Set();
let refusalCount = 0;
const refusalKeyOf = (part) => `${part?.id || ""}|${part?.version || part?.manifest?.version || ""}`;
function markOwnEffect(part) {
  const key = refusalKeyOf(part);
  if (ownRefused.has(key)) return;
  ownRefused.add(key);
  refusalCount += 1;
  for (const listener of [...refusalWatchers]) listener();
}
const watchRefusals = (listener) => {
  refusalWatchers.add(listener);
  return () => refusalWatchers.delete(listener);
};

/** Попадание части — свои частицы автора без кита: живой петли у неё нет (узнано по её файлам). */
export const ownEffectRefused = (part) => Boolean(part?.id) && ownRefused.has(refusalKeyOf(part));

/** Перерисовка, когда о новой части узнали, что петли у неё нет (`ownEffectRefused`): карточка меняет ролик на обложку. */
export const useOwnEffectRefusals = () => useSyncExternalStore(watchRefusals, () => refusalCount);

const playable = (part, mode) => (mode === "hit" && ownEffectRefused(part) ? "" : mode);

/** Режим, у которого сейчас есть и часть, и записанная петля (синхронно); иначе `""` — вид не показывается. */
export const loopPreviewModeOfPart = (part) => {
  const mode = loopModeOfPart(part);
  return mode && loopModeAvailable(mode) ? playable(part, mode) : "";
};

/**
 * Режим, чей ролик будет стоять на кадре карточки: записан — или манифест ещё не ответил. Тогда на кадре ждут постер ролика, а не показывают обложку,
 * которая через миг сменится.
 */
export const loopCardModeOfPart = (part) => {
  const mode = loopModeOfPart(part);
  return LOOP_PREVIEW_MODES.includes(mode) && (!loopAvailabilityKnown() || loopModeAvailable(mode)) ? playable(part, mode) : "";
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
    const first = project?.tracer?.profiles?.[0];
    if (first) {
      /* Трассеров в работе может быть несколько — свой у пистолетов, свой у винтовок. В кадре по умолчанию первый из тех, у кого есть оружие. */
      const { tracerAssignments } = await import("@modovik/ptfx-studio");
      const looks = tracerAssignments(project.tracer).map(({ profile, weapons }) => ({ weapons, ...lookOf(profile) }));
      const { profile, off } = looks[0] ?? lookOf(first);
      return { mode: "tracer", dds: null, profile, off, ...(looks.length > 1 ? { looks } : {}), ...withGroups(weaponGroupsOf(looks.flatMap((look) => look.weapons))) };
    }
  }
  const picture = files.find((file) => file.name !== TRACER_CODE);
  return picture ? { mode: "tracer", dds: picture.bytes, profile: null, off: false } : null;
}

/*
 * Шаблоны зоны, чьи листы — словарь миссии Rockstar (`scr_rcbarry2`: клоунские `muz_clown`, `scr_clown_bul`). Правило с таким именем вне миссии в игре
 * не определено — его играет ядро автора со СВОИМИ листами: у NICK REDUX V4 это пустышки 4×4 (видимое попадание — его выход `exp_grd_grenade_lod`), у
 * 0-38, KALYVAN и COMPETITIVE пусты все листы, у Majestic — перерисованные звёзды. Живая петля ядра автора не читает (его разбирает печь обложек,
 * `cover-stage.js: authorHitShot`), и штатный шаблон показал бы жёлто-сине-красную комикс-звезду Rockstar вместо дыма автора (жалоба владельца 12.12.2026).
 * Нечего честно показать — не рисуем образец: слой такого шаблона из маршрутов автора в петлю не идёт; в предпросмотре остаётся то, что правило
 * автора не заменяет (вспышка ствола, след, попадание в стену).
 */
let dictionaryTemplates = null;
async function dictionaryTemplateIds() {
  if (!dictionaryTemplates) {
    const { IMPACT_TEMPLATES } = await import("@modovik/ptfx-studio");
    dictionaryTemplates = new Set(IMPACT_TEMPLATES.filter((item) => item.file).map((item) => item.id));
  }
  return dictionaryTemplates;
}

/** Зоны без слоёв-шаблонов из словаря миссии и список снятых шаблонов (`[]` — зоны те же, тот же объект). */
export async function withoutDictionaryLayers(zones) {
  const ids = await dictionaryTemplateIds();
  const withheld = [];
  const next = Object.fromEntries(
    Object.entries(zones).map(([zoneId, zone]) => {
      const layers = zone?.layers;
      if (!Array.isArray(layers) || !layers.some((layer) => layer?.kind === "template" && ids.has(layer.template))) return [zoneId, zone];
      const kept = layers.filter((layer) => {
        const drop = layer?.kind === "template" && ids.has(layer.template);
        if (drop && !withheld.includes(layer.template)) withheld.push(layer.template);
        return !drop;
      });
      return [zoneId, { ...zone, layers: kept }];
    }),
  );
  return { zones: withheld.length ? next : zones, withheld };
}

/* Ответ `hitData`: редактор отказал, потому что эффект — свои частицы автора. Файлы прочитаны, показать его без кита нечем. */
const OWN_EFFECT = Object.freeze({ ownEffect: true });

async function hitData(files, name) {
  const imported = await importPart("blood-routing", files, { name });
  if (imported?.refused === "blood") return OWN_EFFECT;
  const state = imported?.cover?.state;
  const project = typeof state === "string" ? jsonOf(state) : state;
  const impact = project?.impact;
  if (!impact) return null;
  const { effectiveImpact } = await import("@modovik/ptfx-studio");
  /* Как уйдут в игру: «Без эффектов» — пустые зоны, скрытые глазом слои — без них. */
  const effective = effectiveImpact(impact).zones;
  if (!effective) return null;
  const { zones, withheld } = await withoutDictionaryLayers(effective);
  return { mode: "hit", zones, ...(withheld.length ? { withheld } : {}), ...withGroups(weaponGroupsOfBlood(impact.weaponGroups)) };
}

async function killData(files, name) {
  const imported = await importPart("kill-effects", files, { name });
  const raw = imported?.work?.project;
  if (!raw) return null;
  const { createKillEffectProject } = await import("@modovik/kill-effects");
  return { mode: "kill", project: createKillEffectProject(raw) };
}

/*
 * Ядро автора у попаданий (12.12.2026): дескриптор `domain.hitKit` части ведёт к киту, что сделала сборка редукса. Кит есть — правило
 * автора играет его клон (`author-hit-base.js`), а зоны по маршрутам (штатные шаблоны по имени правила) отпадают: они и были неверной картинкой. Кита нет — прежнее:
 * шаблоны из словаря миссии в петлю не идут (`withoutDictionaryLayers`).
 */
async function withAuthorCore(data, part, deps) {
  if (!hitKitDescriptor(part?.domain?.hitKit)) return data;
  const files = await (deps.loadHitKit || loadHitKit)(part.domain.hitKit);
  const card = files ? authorCardOf(files) : null;
  return card ? { ...(data ?? { mode: "hit" }), zones: authorZones(), authorHit: { card, id: part.domain.hitKit.id } } : data;
}

const BUILD = { tracer: (files) => tracerData(files), hit: hitData, kill: killData };

const cache = new Map();
/* Группы оружия уже прочитанных частей: по ним постер на карточке выбирает ту же запись, что проигрыватель. */
const readGroups = new Map();
const groupWatchers = new Set();
const watchGroups = (listener) => {
  groupWatchers.add(listener);
  return () => groupWatchers.delete(listener);
};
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
    const code = mode === "tracer" ? tracerWorkCode(part) : "";
    const job = (async () => {
      const files = code
        ? [{ name: TRACER_CODE, bytes: new TextEncoder().encode(code) }]
        : await read(part, FILE_KIND_OF_MODE[mode], { ...deps.partDeps, onProgress: deps.onProgress });
      const built = await build(files, part.name || "");
      /* Кит спрашивается и тогда, когда зоны из маршрутов не собрались: у VEX и GODMODE все правила — свои частицы автора, и без кита это был отказ, хотя кит есть. */
      const own = built === OWN_EFFECT;
      const data = mode === "hit" ? await withAuthorCore(own ? null : built, part, deps) : built;
      if (!data && own) markOwnEffect(part);
      if (!data) throw new Error(own ? "PREVIEW_OWN_EFFECT" : "PREVIEW_EMPTY");
      return data;
    })();
    job.then(
      (data) => {
        readGroups.set(key, data.weaponGroups ?? null);
        for (const listener of [...groupWatchers]) listener();
      },
      () => cache.delete(key),
    );
    cache.set(key, job);
  }
  return cache.get(key);
}

/** Группы оружия части, если её файлы уже читали; `null` — любое оружие или ещё не читали. */
export const knownWeaponGroups = (part, mode) => readGroups.get(keyOf(part, mode)) ?? null;

export const useKnownWeaponGroups = (part, mode) => useSyncExternalStore(watchGroups, () => (part && mode ? knownWeaponGroups(part, mode) : null));

/** Только для тестов. */
export const forgetLoopPreviews = () => {
  cache.clear();
  readGroups.clear();
  ownRefused.clear();
};
