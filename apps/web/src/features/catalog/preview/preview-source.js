import { readPartFiles } from "../part-workshop.js";
import { importPart } from "../part-covers/part-import.js";
import { LOOP_PREVIEW_MODES } from "../../live-loop/loop-availability.js";
import { loadLoopPreview } from "../../live-loop/loop-preview-source.js";
import { cloudSourcesOf } from "../part-covers/cloud-sky-project.js";
import { forgetSkyFiles, readSkyFiles } from "./card-sky-source.js";
import { partPreviewKey } from "./preview-revision.js";

/*
 * Данные «Предпросмотра» части редукса (Каталог 2.0, часть 2): проект части из её файлов — для сцен мастерской (миникарта, небо, прицел), которые рисуют его в размер окна каталога.
 *
 * Путь без мастерской и без записи в игру: `readPartFiles` (файлы пакета части; облачному моду нужен грант на скачивание) → `importPart` (чистый разбор в проект редактора).
 * `openPartInWorkshop` и `partWork` не зовутся — они пишут работу в библиотеку человека. Читается только по нажатию «Предпросмотр»; разобранное запоминается в окне на сессию.
 */

/** Какие виды частей показывает предпросмотр. */
export const PREVIEW_VIEW_KINDS = Object.freeze([
  "minimap",
  "timecycle",
  "crosshair",
  "arenas",
  "places",
]);

/* Трассер, попадания и килл-эффект — живая петля из игры с эффектом автора поверх (`features/live-loop`): виды окна, но не части списка выше: у них своё условие показа (записанная
   петля режима, `previewKindOfMod`) и свой список (`LOOP_PREVIEW_MODES`). */
const LOOP_KINDS = new Set(LOOP_PREVIEW_MODES);

/*
 * Виды без разбора файлов в окне: сцену собирает Astral Desktop целиком и по запросу самого вида (арена — зал автора, `ArenaView`, `arena-preview-hall.js`; места — штатная сцена мастерской
 * с листами автора, `PlacesView`, `place-preview.js`, WP5). Окно ничего не читает и не качает до открытия вида — отдаёт ему часть.
 */
const OWN_SCENE_KINDS = Object.freeze(new Set(["arenas", "places"]));

// Проект, который кладёт в снимок обложка части: строка JSON или уже объект.
const projectOf = (state) => {
  if (!state) return null;
  try {
    return typeof state === "string" ? JSON.parse(state) : state;
  } catch {
    return null;
  }
};

/**
 * Что нужно сцене вида из разбора части; `null` — разбор ничего для неё не дал (файл без нужного: прицел нарисован не линиями, небо не из `w_*.xml`).
 *   minimap   → { config, look }   проект мини-карты и вид полос из `minimap.gfx` автора;
 *   timecycle → { project }        проект неба;
 *   crosshair → { config }         настройки обычного прицела.
 * У арены и мест разбора нет (`OWN_SCENE_KINDS`): окно отдаёт виду саму часть, `{ part }`.
 */
export function viewDataOf(kind, imported) {
  if (!imported) return null;
  if (kind === "minimap") {
    const project = projectOf(imported.cover?.state);
    const config = project?.modules?.minimap;
    if (!config) return null;
    return {
      config,
      look: project.minimapLook?.version === 1 ? project.minimapLook : null,
    };
  }
  if (kind === "timecycle") {
    const work = imported.work;
    return work?.kind === "sky" && work.project
      ? { project: work.project }
      : null;
  }
  if (kind === "crosshair") {
    const config =
      imported.work?.kind === "reticle"
        ? imported.work.project?.modules?.crosshair
        : null;
    return config ? { config } : null;
  }
  return null;
}

/* Картинки словаря `minimap.ytd` автора, которые фильм зовёт по имени (`health_hit`, `bordertexture`…); словаря нет или он не читается — пусто. */
async function authorTextures(part, gfxBytes, read) {
  try {
    const files = await read(part, "minimap-author");
    const ytd = files?.find((file) => /^minimap\.ytd$/i.test(file.name || ""));
    if (!ytd?.bytes) return null;
    const [{ readGfx }, { namedTextureRasters }] = await Promise.all([import("@modovik/gfx"), import("../part-covers/part-assets.js")]);
    const names = [...readGfx(gfxBytes).externalImages.values()].map((image) => image.exportName);
    return namedTextureRasters(ytd.bytes, names);
  } catch {
    return null;
  }
}

const cache = new Map();

/** Читает и разбирает часть; одинаковые запросы в одном окне делят один ответ (номер + версия + вид). Отказ в кэше не живёт. */
export function loadPartPreview(part, kind, deps = {}) {
  if (OWN_SCENE_KINDS.has(kind)) return Promise.resolve({ part });
  /* Трассер, попадания и килл-эффект — живая петля из игры с эффектом автора поверх: читаются только файлы, нужные рисовальщику (`loop-preview-source.js`), ход — в `deps.onProgress`. */
  if (LOOP_KINDS.has(kind)) return (deps.loadLoop || loadLoopPreview)(part, kind, deps);
  const key = partPreviewKey(part, kind);
  if (!cache.has(key)) {
    const read = deps.readPartFiles || readPartFiles;
    const parse = deps.importPart || importPart;
    const job = (async () => {
      /* Небо читается одним запросом с кадром карточки (`card-sky-source.js`): часть качается один раз. */
      const files = await (kind === "timecycle" ? readSkyFiles(part, read) : read(part, kind));
      /* У прицела разбор в настройки необязателен: файл автора показывается и без них, поэтому сбой разбора не отказ. */
      const parsing = Promise.resolve().then(() => parse(kind, files, { name: part.name || "" }));
      const data = viewDataOf(kind, await (kind === "crosshair" ? parsing.catch(() => null) : parsing));
      /* Прицел: сам файл автора рядом с настройками — его исполняет проигрыватель, как игра (`ReticleView` → `ReticleGfxLive`). Настройки — запасной путь, если файл не
         исполнится. Прицел, который разбор в настройки не узнал или на котором разбор упал, всё равно показывается файлом: раньше окно отказывало ему словами
         «Файлы части не удалось прочитать», хотя файл был прочитан (снимок TRIPZ владельца, 19.12.2026). */
      if (kind === "crosshair" && files?.[0]?.bytes) return { config: data?.config ?? null, gfx: files[0].bytes };
      if (!data) throw new Error("PREVIEW_EMPTY");
      /* Мини-карта: сам `minimap.gfx` автора — проигрыватель исполняет его как игра (`MinimapGfxLive`); внешние картинки фильма — из `minimap.ytd` автора, если он есть. */
      if (kind === "minimap" && files?.[0]?.bytes) return { ...data, gfx: files[0].bytes, textures: await authorTextures(part, files[0].bytes, read) };
      /* Небо: файлы облаков части рядом с проектом — петля суток рисует облака автора, а без них — облака игры (`SkyLoopView`). */
      if (kind === "timecycle") return { ...data, cloudSources: cloudSourcesOf(files) };
      return data;
    })();
    job.catch(() => cache.delete(key));
    cache.set(key, job);
  }
  return cache.get(key);
}

/** Только для тестов. */
export const forgetPreviews = () => {
  cache.clear();
  forgetSkyFiles();
};
